"use strict";
// 월드 그리기: 하늘, 땅, 울타리, 렌더 순서

// ============================================================
// render(): 배경 → 울타리 → 그림자 → y정렬 개체 → HUD
// ============================================================
const CLOUD_PATH = new Path2D("M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z");

// 위치마다 같은 값이 나오는 간단한 해시 (땅 무늬를 고정시키려고)
function hash2(a, b) {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// 하늘과 집: 화면에 붙은 벽지예요. 위아래로 움직여도 안 변하고, 집만 좌우 카메라를 따라 움직여요
function drawSky(ctx) {
  ctx.fillStyle = COLORS.sky; ctx.fillRect(0, 0, C.width, C.horizon);
  drawPeopleHouses(ctx);                       // 사람 10명의 작은 집
}

// 땅: 월드 좌표로 그려요 (카메라 이동이 보이도록 풀 조각 무늬를 흩뿌려요)
function drawGround(ctx) {
  const v = viewRect();
  ctx.fillStyle = COLORS.ground;
  ctx.fillRect(v.left - 2, v.top, C.width + 4, v.bottom - v.top + 2);
  const cell = 90;
  ctx.fillStyle = "#22314f";
  for (let ix = Math.floor(v.left / cell) - 1; ix <= Math.floor(v.right / cell) + 1; ix++) {
    for (let iy = Math.floor(v.top / cell) - 1; iy <= Math.floor(v.bottom / cell) + 1; iy++) {
      const px = ix * cell + hash2(ix, iy) * cell;
      const py = iy * cell + hash2(iy + 77, ix) * cell;
      if (py - 3 < v.top) continue; // 지평선 위(하늘)에는 풀 조각을 그리지 않아요
      ctx.fillRect(px, py, 12, 2);
      ctx.fillRect(px + 3, py - 3, 2, 3);
    }
  }
}

function drawFence(ctx) {
  const x = C.fenceX, v = viewRect();
  // 가로대: 위아래로 끝없이 이어지는 두 줄
  ctx.fillStyle = COLORS.woodDark;
  ctx.fillRect(x - 3, v.top, 6, v.bottom - v.top + 2);
  ctx.fillStyle = COLORS.wood;
  ctx.fillRect(x - 1.5, v.top, 3, v.bottom - v.top + 2);
  const post = (y) => {
    ctx.fillStyle = COLORS.woodDark;
    ctx.fillRect(x - 8, y - 34, 16, 34);
    ctx.fillStyle = COLORS.wood;
    ctx.fillRect(x - 8, y - 34, 11, 34);
    ctx.fillStyle = COLORS.woodDark;
    ctx.fillRect(x - 10, y - 24, 20, 4);
  };
  // 말뚝 (월드 y가 60의 배수인 곳마다). 지평선 아래에 서 있는 말뚝은 그대로 그려요
  const first = Math.floor((v.top - C.hillSink) / 60) * 60;
  const sunk = [];
  for (let y = first; y < v.bottom + 60; y += 60) {
    if (y >= v.top) post(y); else if (y > v.top - C.hillSink) sunk.push(y);
  }
  // 지평선을 넘어간 말뚝은 양처럼 언덕 너머로 가라앉아요 (넘어간 만큼 내려가고, 지평선 아래는 가려져요)
  if (sunk.length) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x - 20, v.top - C.height, 40, C.height); ctx.clip();
    for (const y of sunk) post(v.top + (v.top - y));
    ctx.restore();
  }
}

// ---------- 조작 안내 아이콘 (도형으로 그려요) ----------
// 키보드 키: 게임 화면처럼 납작한 스타일. 어두운 남색 바탕 + 흰 테두리 + 흰 글자 (마우스 아이콘과 같은 선 굵기)
function drawKeycap(ctx, x, y, s, letter, hl) {          // hl: 눌린 모양(노란 칸)
  ctx.save();
  ctx.lineJoin = "round";
  ctx.fillStyle = hl ? COLORS.yellow : COLORS.house;   // 집과 같은 어두운 남색, 눌리면 노랑
  ctx.beginPath(); ctx.roundRect(x, y, s, s, s * 0.2); ctx.fill();
  ctx.strokeStyle = COLORS.white; ctx.lineWidth = Math.max(2, s * 0.075);
  ctx.beginPath(); ctx.roundRect(x, y, s, s, s * 0.2); ctx.stroke();
  ctx.fillStyle = hl ? "#1a1f3a" : COLORS.white;
  ctx.font = `${Math.round(s * 0.5)}px ${C.font}`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(letter, x + s / 2, y + s * 0.53);
  ctx.restore();
}

// 마우스: 둥근 몸통 + 버튼 구분선 + 선. highlight("left" 또는 "right")인 버튼은 노란색으로 채워요
function drawMouseIcon(ctx, cx, cy, h, highlight) {
  const w = h * 0.62, left = cx - w / 2, top = cy - h / 2, lineY = top + h * 0.42;
  ctx.save();
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  const body = () => { ctx.beginPath(); ctx.roundRect(left, top, w, h, w / 2); };
  // 눌리는 버튼 칠하기 (몸통 안으로 잘라서)
  if (highlight) {
    body(); ctx.save(); ctx.clip();
    ctx.fillStyle = COLORS.yellow;
    ctx.fillRect(highlight === "left" ? left : cx, top, w / 2, lineY - top);
    ctx.restore();
  }
  ctx.strokeStyle = COLORS.white; ctx.lineWidth = Math.max(2, h * 0.045);
  body(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(left, lineY); ctx.lineTo(left + w, lineY);   // 버튼과 몸통 경계
  ctx.moveTo(cx, top); ctx.lineTo(cx, lineY);                                // 왼쪽·오른쪽 버튼 경계
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, top);                                      // 줄
  ctx.bezierCurveTo(cx - h * 0.1, top - h * 0.1, cx + h * 0.1, top - h * 0.14, cx, top - h * 0.2);
  ctx.stroke();
  ctx.restore();
}

// 조작 안내 한 줄: [WASD] 이동 · [왼쪽 클릭 마우스] 조준·던지기 · [오른쪽 클릭 마우스] 취소·내려놓기
// cx: 가운데 x, cy: 아이콘 세로 가운데, sc: 크기 배율
function drawControls(ctx, cx, cy, sc, alpha) {
  if (state.inputMode === "touch") return drawTouchControls(ctx, cx, cy, sc, alpha);
  const s = 36 * sc, g = 4 * sc, spread = Math.max(330 * sc, 215);
  ctx.save();
  ctx.globalAlpha = alpha;
  const label = (text, x, y) => {
    ctx.fillStyle = COLORS.white;
    ctx.font = `${Math.max(13, Math.round(16 * sc))}px ${C.font}`;
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillText(text, x, y);
  };
  // 글자는 아이콘 맨 아래에서 충분히 띄워서 써요 (아이콘 맨 아래 + 간격 + 글자 높이)
  const fontPx = Math.max(13, Math.round(16 * sc));
  const ly = cy + s * 1.075 + Math.max(10, 14 * sc) + fontPx * 0.8;
  // WASD
  const x1 = cx - spread;
  drawKeycap(ctx, x1 - s / 2, cy - s - g / 2, s, "W");
  drawKeycap(ctx, x1 - s * 1.5 - g, cy + g / 2, s, "A");
  drawKeycap(ctx, x1 - s / 2, cy + g / 2, s, "S");
  drawKeycap(ctx, x1 + s / 2 + g, cy + g / 2, s, "D");
  label("이동", x1, ly);
  // 마우스 왼쪽 클릭
  const mh = s * 2.15;
  drawMouseIcon(ctx, cx, cy, mh, "left");
  label("꾹 눌러 조준 · 떼면 던지기", cx, ly);
  // 마우스 오른쪽 클릭
  const x3 = cx + spread;
  drawMouseIcon(ctx, x3, cy, mh, "right");
  label("조준 취소 · 한 번 더 내려놓기", x3, ly);
  ctx.restore();
}

// 터치 조작 안내: [탭] 이동 · [끌었다 놓기] 던지기 · [두 번 탭] 내려놓기
function drawTouchControls(ctx, cx, cy, sc, alpha) {
  const spread = Math.max(330 * sc, 215), r = 17 * sc * 2 / 2 + 6;
  const fontPx = Math.max(13, Math.round(16 * sc));
  const ly = cy + 36 * sc * 1.075 + Math.max(10, 14 * sc) + fontPx * 0.8;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = COLORS.white; ctx.fillStyle = COLORS.white; ctx.lineWidth = 3; ctx.lineCap = "round";
  const ring = (x, y, rad) => { ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.stroke(); };
  const dot = (x, y, rad) => { ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); };
  const label = (text, x) => {
    ctx.font = `${fontPx}px ${C.font}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillText(text, x, ly);
  };
  // 탭 = 이동
  const x1 = cx - spread; ring(x1, cy, r); dot(x1, cy, r * 0.35); label("왼쪽: 이동", x1);
  // 오른쪽 조이스틱을 밀었다 놓기 = 던지기
  ring(cx, cy, r); ctx.fillStyle = COLORS.yellow; dot(cx + r * 0.35, cy - r * 0.2, r * 0.4); ctx.fillStyle = COLORS.white;
  label("오른쪽: 밀었다 놓아 던지기", cx);
  // 두 번 탭 = 내려놓기
  const x3 = cx + spread; ring(x3, cy, r); ring(x3, cy, r * 0.55); dot(x3, cy, r * 0.2); label("오른쪽 두 번 탭: 놓기", x3);
  ctx.restore();
}
