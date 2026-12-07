"use strict";
// 화면 구성: 조작 안내, 메뉴, 업그레이드 창, 조이스틱, 엔딩, 영구 스킬

// ============================================================
// 2단계 화면: 시작 메뉴, 업그레이드 창, 사람 게이지, 엔딩, 영구 스킬, 일시정지
// ============================================================
const MOON_PATH = new Path2D("M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z");   // Lucide moon
// 업그레이드 창: 화면 오른쪽 위의 버튼(또는 Tab)으로 열고 닫아요. 평소에는 화면을 가리지 않아요
const WIN = { x: 880, y: 80, w: 380, h: 546 };   // x는 화면 오른쪽 끝에 맞춰 layoutScreen()이 정해요           // 창 위치와 크기 (논리 좌표)
const UPG_BTN = { x: 1136, y: 12, w: 60, h: 60 };        // 창을 여닫는 아이콘 버튼 (위쪽 화살표)
const SET_BTN = { x: 1204, y: 12, w: 60, h: 60 };        // 환경설정(톱니바퀴) 버튼: 맨 오른쪽. 누르면 일시정지 메뉴가 열려요

// 가상 조이스틱 두 개 (터치 모드에서만): 왼쪽 이동, 오른쪽 던지기
function drawSticks(ctx) {
  if (state.inputMode !== "touch") return;
  const carry = !!state.player.carry;
  for (const k of ["move", "aim"]) {
    const s = STICK[k], st = sticks[k], on = st.id !== null;
    const ready = k === "aim" && on && Math.hypot(st.x, st.y) >= STICK.min && carry;
    const col = ready ? COLORS.yellow : COLORS.white;
    ctx.save();
    ctx.globalAlpha = on ? 0.9 : (k === "aim" && !carry ? 0.25 : 0.5);
    ctx.fillStyle = "rgba(10,16,32,0.45)";
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = ready ? COLORS.yellow : "rgba(255,255,255,0.55)";
    ctx.beginPath(); ctx.arc(s.x + st.x * s.r * 0.75, s.y + st.y * s.r * 0.75, STICK.knob, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// 톱니바퀴 아이콘 (이빨 8개, 가운데 구멍)
function drawGearButton(ctx) {
  const b = SET_BTN, hover = hitRect(b, state.mouse.x, state.mouse.y);
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, R = b.w / 2 - 2;
  ctx.save();
  ctx.fillStyle = hover ? "rgba(245,196,81,0.22)" : "rgba(10,16,32,0.72)";
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = COLORS.white; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 3.5; ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.beginPath();
  const n = 8, ro = 17, ri = 12.5;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 - Math.PI / 2, w = Math.PI / n * 0.5;
    const pts = [[ri, a - w * 1.3], [ro, a - w * 0.8], [ro, a + w * 0.8], [ri, a + w * 1.3]];
    pts.forEach(([r, ang], k) => {
      const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
      if (i === 0 && k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
  }
  ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
const WIN_CLOSE = { x: WIN.x + WIN.w - 44, y: WIN.y + 6, w: 36, h: 30 };

// 화면 크기에 따른 배치. 논리 화면은 짧은 쪽이 720이고 긴 쪽이 기기 비율만큼 늘어나요
// UI: 시작·영구 스킬·일시정지 화면은 1280x720 틀로 설계했으니, 그 틀을 화면 가운데에 맞추는 이동량이에요
const UI = { ox: 0, oy: 0 };
const umx = () => state.mouse.x - UI.ox, umy = () => state.mouse.y - UI.oy;   // 그 틀 안에서의 마우스 위치
function layoutScreen() {
  const W = C.width, H = C.height;
  UI.ox = (W - 1280) / 2; UI.oy = (H - 720) / 2;
  WIN.x = W - 400;
  WIN_CLOSE.x = WIN.x + WIN.w - 44; WIN_CLOSE.y = WIN.y + 6;
  UPG_BTN.x = W - 144; SET_BTN.x = W - 76;
  STICK.move.x = 170; STICK.aim.x = W - 170;
  STICK.move.y = STICK.aim.y = H - 124;
}

// 24x24 아이콘 path를 (x, y)에 scale 배로 그려요
function drawIcon(ctx, path, x, y, scale, color, fill) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.lineWidth = 2; ctx.lineCap = "round"; ctx.lineJoin = "round";
  if (fill) { ctx.fillStyle = color; ctx.fill(path); }
  else { ctx.strokeStyle = color; ctx.stroke(path); }
  ctx.restore();
}

function txt(ctx, s, x, y, size, color, align = "center", weight = "bold") {
  ctx.font = `${weight} ${size}px 'Courier New', monospace`;
  ctx.textAlign = align; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function drawButton(ctx, r, label, sub, hover, primary) {
  ctx.save();
  ctx.fillStyle = hover ? "rgba(245,196,81,0.22)" : "rgba(42,47,82,0.85)";
  ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill();
  ctx.strokeStyle = hover || primary ? COLORS.yellow : "rgba(255,255,255,0.35)";
  ctx.lineWidth = hover ? 3 : 2;
  ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.stroke();
  txt(ctx, label, r.x + r.w / 2, r.y + (sub ? 32 : r.h / 2 + 9), 26, COLORS.white);
  if (sub) txt(ctx, sub, r.x + r.w / 2, r.y + 56, 15, "rgba(255,255,255,0.65)", "center", "normal");
  ctx.restore();
}

// 조작 안내 막대 (아이콘). cx: 막대 가운데 x
function drawControlBar(ctx, cx, bottom = C.height) {
  ctx.save();
  ctx.fillStyle = "rgba(10,16,32,0.5)";
  ctx.beginPath(); ctx.roundRect(cx - 350, bottom - 84, 700, 76, 12); ctx.fill();
  ctx.restore();
  drawControls(ctx, cx, bottom - 60, 0.5, 0.95);
}

// ---------- 시작 화면 메뉴 ----------
function menuItems() {
  const n = CY().people.length;
  return [
    { id: "cycle", label: state.run ? "이어하기" : "시작",
      sub: state.run ? `${asleepCount()} / ${n}명 잠듦 · ${fmtTime(state.run.elapsed)}`
        : (state.meta.cycles ? `${state.meta.cycles}번 클리어 · 사람 ${n}명을 모두 재워요` : `사람 ${n}명을 모두 재워요`) },
    ...(state.run ? [{ id: "newgame", label: "새 게임", sub: "지금 판을 버리고 처음부터 시작해요" }] : []),   // 진행 중인 판이 있을 때만
    { id: "skills", label: "영구 스킬", sub: `쿨쿨 ${state.meta.kulkul}` },
  ];
}
function menuRect(i) { return { x: 370, y: 300 + i * 88, w: 540, h: 72 }; }
function runMenu(id) {
  if (id === "cycle") startCycle(false);
  else if (id === "newgame") state.confirmNew = true;      // 바로 지우지 않고 확인부터 물어요
  else openSkills("title");
}

function drawTitleMenu(ctx) {
  ctx.fillStyle = "rgba(10,16,32,0.78)"; ctx.fillRect(-UI.ox, -UI.oy, C.width, C.height);
  txt(ctx, "폴짝폴짝 양", 640, 200, 76, COLORS.white);
  menuItems().forEach((it, i) => {
    const r = menuRect(i);
    drawButton(ctx, r, it.label, it.sub, hitRect(r, umx(), umy()), i === 0);
    txt(ctx, String(i + 1), r.x + 28, r.y + 44, 24, COLORS.yellow);       // 숫자 키로도 고를 수 있어요
  });
  const mi = menuItems().length;
  txt(ctx, mi === 3 ? "1 / 2 / 3 키로도 고를 수 있어요" : "1 / 2 키로도 고를 수 있어요", 640, 520 + (mi - 2) * 88, 16, "rgba(255,255,255,0.55)", "center", "normal");
  drawControlBar(ctx, 640, 720);
  if (state.confirmNew) drawConfirmNew(ctx);
}

// ---------- 새 게임 확인 창 ----------
function confirmRect(i) { return { x: 380 + i * 280, y: 414, w: 240, h: 64 }; }
function drawConfirmNew(ctx) {
  ctx.fillStyle = "rgba(10,16,32,0.88)"; ctx.fillRect(-UI.ox, -UI.oy, C.width, C.height);
  ctx.fillStyle = "rgba(42,47,82,0.96)";
  ctx.beginPath(); ctx.roundRect(300, 230, 680, 290, 16); ctx.fill();
  ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(300, 230, 680, 290, 16); ctx.stroke();
  txt(ctx, "새 게임을 시작할까요?", 640, 292, 34, COLORS.white);
  txt(ctx, "지금 판을 버리고 처음부터 시작해요", 640, 338, 19, COLORS.white, "center", "normal");
  txt(ctx, "폴짝, 수단, 강화가 사라져요. 영구 스킬과 쿨쿨은 그대로예요", 640, 368, 16, "rgba(255,255,255,0.65)", "center", "normal");
  ["새로 시작", "취소"].forEach((label, i) => {
    const r = confirmRect(i);
    drawButton(ctx, r, label, null, hitRect(r, umx(), umy()), i === 1);       // 실수를 줄이려고 취소 쪽이 눈에 띄어요
    txt(ctx, String(i + 1), r.x + 24, r.y + 40, 20, COLORS.yellow);
  });
  txt(ctx, "튜토리얼도 처음부터 다시 나와요", 640, 394, 16, COLORS.yellow, "center", "normal");
  txt(ctx, "Esc로도 취소할 수 있어요", 640, 504, 14, "rgba(255,255,255,0.55)", "center", "normal");
}

// ---------- 일시정지 ----------
function pauseRect(i) { return { x: 440, y: 320 + i * 88, w: 400, h: 72 }; }
function drawPause(ctx) {
  ctx.fillStyle = "rgba(10,16,32,0.8)"; ctx.fillRect(-UI.ox, -UI.oy, C.width, C.height);
  txt(ctx, "일시정지", 640, 250, 56, COLORS.white);
  ["계속하기", "시작 화면으로"].forEach((label, i) => {
    const r = pauseRect(i);
    drawButton(ctx, r, label, null, hitRect(r, umx(), umy()), i === 0);
  });
  // 조작 모드 슬라이드 토글: 왼쪽 키마, 오른쪽 터치
  const t = MODE_TOGGLE, touch = state.inputMode === "touch", hov = hitRect(t, umx(), umy());
  ctx.fillStyle = "rgba(42,47,82,0.85)";
  ctx.beginPath(); ctx.roundRect(t.x, t.y, t.w, t.h, 12); ctx.fill();
  ctx.strokeStyle = hov ? COLORS.yellow : "rgba(255,255,255,0.35)"; ctx.lineWidth = hov ? 3 : 2;
  ctx.beginPath(); ctx.roundRect(t.x, t.y, t.w, t.h, 12); ctx.stroke();
  txt(ctx, "조작 모드", t.x + 20, t.y + 34, 20, COLORS.white, "left");
  const sw = { x: t.x + t.w - 190, y: t.y + 12, w: 170, h: 32 };      // 슬라이드 몸통
  ctx.fillStyle = "rgba(10,16,32,0.9)";
  ctx.beginPath(); ctx.roundRect(sw.x, sw.y, sw.w, sw.h, 16); ctx.fill();
  const kx = sw.x + (touch ? sw.w / 2 : 0);                              // 움직이는 알약
  ctx.fillStyle = COLORS.yellow;
  ctx.beginPath(); ctx.roundRect(kx + 2, sw.y + 2, sw.w / 2 - 4, sw.h - 4, 14); ctx.fill();
  txt(ctx, "키마", sw.x + sw.w / 4, sw.y + 22, 15, touch ? "rgba(255,255,255,0.7)" : "#1a1f3a");
  txt(ctx, "터치", sw.x + sw.w * 3 / 4, sw.y + 22, 15, touch ? "#1a1f3a" : "rgba(255,255,255,0.7)");
  txt(ctx, "Esc로도 계속할 수 있어요", 640, 600, 16, "rgba(255,255,255,0.55)", "center", "normal");
}
const MODE_TOGGLE = { x: 440, y: 496, w: 400, h: 56 };
// 직접 고른 조작 모드는 저장하고, 고른 뒤에는 입력이 바뀌어도 자동 전환하지 않아요
function chooseInputMode(mode) {
  state.modeLocked = false; setInputMode(mode); state.modeLocked = true;
  storeSet("hop-hop-sheep:input", mode);
}

// ---------- 집과 사람 게이지 ----------
function drawPeopleHouses(ctx) {
  const w = CY().houseWidth;
  state.people.forEach((p, i) => {
    const h = 26 + ((i * 7) % 3) * 5, x = houseX(i), y = C.horizon - h; // 바닥이 지평선에 딱 붙어요
    ctx.fillStyle = COLORS.house; ctx.fillRect(x, y, w, h);
    ctx.save();
    if (!p.asleep) { ctx.shadowColor = COLORS.window; ctx.shadowBlur = 8; }
    ctx.fillStyle = p.asleep ? COLORS.windowOff : COLORS.window;              // 잠들면 창문이 꺼져요
    ctx.fillRect(x + w / 2 - 5, y + h / 2 - 6, 10, 10);
    ctx.restore();
  });
}

function drawPeopleBars(ctx) {
  const w = CY().houseWidth, h = CY().gaugeHeight;
  state.people.forEach((p, i) => {
    const x = houseX(i);
    ctx.fillStyle = COLORS.navy; ctx.fillRect(x, C.horizon + 3, w, h);
    ctx.fillStyle = COLORS.yellow; ctx.fillRect(x, C.horizon + 3, w * (p.gauge / p.need), h);
  });
  for (const p of state.screenPopups) {
    ctx.globalAlpha = 1 - p.life / 1.1;
    txt(ctx, p.text, p.x, p.y, 20, "#cfd8ff");
  }
  ctx.globalAlpha = 1;
}

// 자동으로 넘어가는 양: 작은 흰 원이 던지기와 같은 포물선으로 울타리를 넘어가요 (월드 좌표)
function drawAutoFx(ctx) {
  for (const f of state.autoFx) {
    const x = lerp(f.x0, f.x1, f.t), h = 4 * 50 * f.t * (1 - f.t);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath(); ctx.ellipse(x, f.y, 5, 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLORS.sheep;
    ctx.beginPath(); ctx.arc(x, f.y - h - 6, 5, 0, Math.PI * 2); ctx.fill();
  }
}

// ---------- 오른쪽 탭 패널 ----------
function tabRect(i) { return { x: WIN.x + 10 + i * 185, y: WIN.y + 108, w: 175, h: 34 }; }
function panelRow(i) { return { x: WIN.x + 10, y: WIN.y + 154 + i * 94, w: WIN.w - 20, h: 86 }; }
function tabCanBuy(tab) {
  return tab === "devices" ? CY().devices.some((_, i) => canBuyDevice(i)) : Object.keys(CY().upgrades).some(canBuyUpgrade);
}
function anyCanBuy() { return tabCanBuy("devices") || tabCanBuy("upgrades"); }
function togglePanel() { state.panelOpen = !state.panelOpen; }
function panelClick(mx, my) {
  if (hitRect(WIN_CLOSE, mx, my)) { state.panelOpen = false; return; }
  for (let i = 0; i < 2; i++) if (hitRect(tabRect(i), mx, my)) { state.tab = i ? "upgrades" : "devices"; return; }
  if (state.tab === "devices") CY().devices.forEach((_, i) => { if (hitRect(panelRow(i), mx, my)) buyDevice(i); });
  else Object.keys(CY().upgrades).forEach((k, i) => { if (hitRect(panelRow(i), mx, my)) buyUpgrade(k); });
}

// 수단·강화 아이콘 (도형)
function drawPanelIcon(ctx, id, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = COLORS.white; ctx.fillStyle = COLORS.white; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath();
  if (id === "throw") {                       // 손으로 던지는 포물선
    ctx.arc(-12, 10, 5, 0, Math.PI * 2);
    ctx.moveTo(-6, 4); ctx.quadraticCurveTo(4, -22, 18, 6);
  } else if (id === "seesaw") {               // 받침 삼각형 + 기운 널
    ctx.moveTo(-6, 16); ctx.lineTo(0, 6); ctx.lineTo(6, 16); ctx.closePath();
    ctx.moveTo(-18, 12); ctx.lineTo(18, -4);
  } else if (id === "sling") {                // Y자 새총
    ctx.moveTo(0, 17); ctx.lineTo(0, 3); ctx.lineTo(-9, -12); ctx.moveTo(0, 3); ctx.lineTo(9, -12);
    ctx.moveTo(-9, -12); ctx.lineTo(9, -12);
  } else if (id === "catapult") {             // 바퀴 + 팔
    ctx.arc(-6, 12, 5, 0, Math.PI * 2);
    ctx.moveTo(-14, 6); ctx.lineTo(10, 6); ctx.moveTo(-4, 6); ctx.lineTo(14, -14);
  } else if (id === "speed") {                // >>
    ctx.moveTo(-14, -12); ctx.lineTo(-2, 0); ctx.lineTo(-14, 12);
    ctx.moveTo(2, -12); ctx.lineTo(14, 0); ctx.lineTo(2, 12);
  } else if (id === "carry") {                // 쌓인 양
    ctx.arc(0, 9, 7, 0, Math.PI * 2); ctx.moveTo(7, -3); ctx.arc(0, -3, 7, 0, Math.PI * 2);
    ctx.moveTo(7, -15); ctx.arc(0, -15, 7, 0, Math.PI * 2);
  } else if (id === "range") {                // 끝이 있는 화살표
    ctx.moveTo(-16, 0); ctx.lineTo(14, 0); ctx.moveTo(6, -8); ctx.lineTo(14, 0); ctx.lineTo(6, 8);
    ctx.moveTo(16, -10); ctx.lineTo(16, 10);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPanelRow(ctx, r, flash, can, dimmed, id, name, sub, right, locked) {
  ctx.save();
  ctx.globalAlpha = locked ? 0.45 : (can ? 1 : 0.6);
  ctx.fillStyle = "rgba(42,47,82,0.88)";
  ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 10); ctx.fill();
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 1.4})`; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 10); ctx.fill(); }
  ctx.strokeStyle = can ? COLORS.yellow : "rgba(255,255,255,0.2)"; ctx.lineWidth = can ? 2.5 : 1.5;
  ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 10); ctx.stroke();
  if (locked) {                                                       // 자물쇠
    ctx.strokeStyle = COLORS.white; ctx.lineWidth = 2.5;
    ctx.strokeRect(r.x + 24, r.y + 40, 24, 18);
    ctx.beginPath(); ctx.arc(r.x + 36, r.y + 40, 8, Math.PI, 0); ctx.stroke();
  } else {
    drawPanelIcon(ctx, id, r.x + 36, r.y + 43);
  }
  txt(ctx, name, r.x + 70, r.y + 34, 20, COLORS.white, "left");
  txt(ctx, sub, r.x + 70, r.y + 58, 14, "rgba(255,255,255,0.75)", "left", "normal");
  if (right) txt(ctx, right, r.x + r.w - 14, r.y + 34, 20, can ? COLORS.yellow : COLORS.white, "right");
  ctx.restore();
}

// 화면 오른쪽 위의 업그레이드 버튼: 글자 없이 위쪽 화살표 아이콘이에요. 살 수 있는 게 있으면 노란색으로 빛나고 점이 떠요
function drawUpgradeButton(ctx) {
  const b = UPG_BTN, hover = hitRect(b, state.mouse.x, state.mouse.y), can = anyCanBuy();
  const col = can ? COLORS.yellow : COLORS.white;
  ctx.save();
  // 위쪽 화살표만 (살 수 있을 때는 노랗게, 살짝 위아래로 움직여요). 올리거나 창이 열리면 흐릿한 바탕이 깔려요
  const mx = b.x + b.w / 2, my = b.y + b.h / 2;
  const R = b.w / 2 - 2;
  ctx.fillStyle = state.panelOpen ? "rgba(255,255,255,0.22)" : (hover ? "rgba(245,196,81,0.22)" : "rgba(10,16,32,0.72)");
  ctx.beginPath(); ctx.arc(mx, my, R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = can ? 4 : 3.5;
  ctx.beginPath(); ctx.arc(mx, my, R, 0, Math.PI * 2); ctx.stroke();
  const bob = can ? Math.sin(state.time * 5) * 2 : 0, cx = mx, cy = my + bob;
  // 테두리만 있는 굵은 블록 화살표
  ctx.strokeStyle = col; ctx.lineWidth = 4.5; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 20);
  ctx.lineTo(cx + 16, cy - 2); ctx.lineTo(cx + 7, cy - 2); ctx.lineTo(cx + 7, cy + 18);
  ctx.lineTo(cx - 7, cy + 18); ctx.lineTo(cx - 7, cy - 2); ctx.lineTo(cx - 16, cy - 2);
  ctx.closePath(); ctx.stroke();
  ctx.shadowBlur = 0;
  if (can) { ctx.fillStyle = COLORS.yellow; ctx.beginPath(); ctx.arc(b.x + b.w - 8, b.y + 8, 7, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

// 업그레이드 창 (열려 있을 때만). 게임은 뒤에서 계속 돌아가요
function drawPanel(ctx) {
  if (!state.panelOpen) return;
  const x0 = WIN.x, y0 = WIN.y, r = state.run;
  ctx.save();
  ctx.fillStyle = "rgba(10,16,32,0.93)";
  ctx.beginPath(); ctx.roundRect(WIN.x, WIN.y, WIN.w, WIN.h, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(WIN.x, WIN.y, WIN.w, WIN.h, 14); ctx.stroke();
  // 제목 줄: 제목, 닫기(X)
  txt(ctx, "업그레이드", x0 + 18, y0 + 28, 20, COLORS.white, "left");
  const cl = WIN_CLOSE, hov = hitRect(cl, state.mouse.x, state.mouse.y);
  ctx.strokeStyle = hov ? COLORS.yellow : COLORS.white; ctx.lineWidth = 2.5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(cl.x + 11, cl.y + 8); ctx.lineTo(cl.x + 25, cl.y + 22); ctx.moveTo(cl.x + 25, cl.y + 8); ctx.lineTo(cl.x + 11, cl.y + 22); ctx.stroke();
  // 폴짝(구름)과 쿨쿨(달): 이름 없이 아이콘과 숫자만
  drawIcon(ctx, CLOUD_PATH, x0 + 16, y0 + 46, 1.4, COLORS.white);
  txt(ctx, fmtNum(r.jjalpjjak), x0 + 56, y0 + 74, 26, COLORS.white, "left");
  drawIcon(ctx, MOON_PATH, x0 + 196, y0 + 46, 1.4, COLORS.yellow);
  const kk = state.panelFlash.kulkul ? 1 + state.panelFlash.kulkul * 0.5 : 1;
  ctx.save(); ctx.translate(x0 + 236, y0 + 74); ctx.scale(kk, kk);
  txt(ctx, fmtNum(state.meta.kulkul), 0, 0, 26, COLORS.yellow, "left"); ctx.restore();
  txt(ctx, `초당 ${autoRate().toFixed(1)}`, x0 + WIN.w - 14, y0 + 98, 13, "rgba(255,255,255,0.6)", "right", "normal");
  // 탭
  [["devices", "수단"], ["upgrades", "강화"]].forEach(([id, label], i) => {
    const t = tabRect(i), on = state.tab === id;
    ctx.fillStyle = on ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.07)";
    ctx.beginPath(); ctx.roundRect(t.x, t.y, t.w, t.h, 8); ctx.fill();
    if (on) { ctx.strokeStyle = COLORS.white; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(t.x, t.y, t.w, t.h, 8); ctx.stroke(); }
    txt(ctx, label, t.x + t.w / 2, t.y + 24, 18, on ? COLORS.white : "rgba(255,255,255,0.6)");
    if (tabCanBuy(id)) { ctx.fillStyle = COLORS.yellow; ctx.beginPath(); ctx.arc(t.x + t.w - 14, t.y + 11, 5, 0, Math.PI * 2); ctx.fill(); }
  });
  // 줄
  if (state.tab === "devices") {
    CY().devices.forEach((d, i) => {
      const open = deviceOpen(i), cost = deviceCost(i);
      drawPanelRow(ctx, panelRow(i), state.panelFlash["d" + i] || 0, open && r.jjalpjjak >= cost, false, d.id,
        open ? d.name : "???",
        open ? `보유 ${r.owned[i]} · 초당 ${(r.owned[i] * d.rate).toFixed(1)}` : `이전 수단 ${CY().unlockCount}대`,
        open ? fmtNum(cost) : "", !open);
    });
  } else {
    Object.keys(CY().upgrades).forEach((k, i) => {
      const u = CY().upgrades[k], cost = upgradeCost(k);
      drawPanelRow(ctx, panelRow(i), state.panelFlash["u" + k] || 0, canBuyUpgrade(k), false, k,
        u.name, `${r.upgrades[k]}/${u.max} · ${u.desc}`, cost == null ? "최대" : fmtNum(cost), false);
    });
  }
  ctx.restore();
}

// ---------- 사이클 HUD ----------
function drawCycleHUD(ctx) {
  const r = state.run, bump = 1 + 0.25 * state.hudBump;
  drawIcon(ctx, CLOUD_PATH, 30, 28, 2, COLORS.white);
  ctx.save(); ctx.translate(90, 54); ctx.scale(bump, bump);
  txt(ctx, fmtNum(r.jjalpjjak), 0, 0, 36, COLORS.white, "left"); ctx.restore();
  drawIcon(ctx, MOON_PATH, 30, 78, 2, COLORS.yellow);
  txt(ctx, fmtNum(state.meta.kulkul), 90, 104, 30, COLORS.yellow, "left");
  // 잠든 사람 수와 경과 시간 (위 가운데)
  const cx = C.width / 2;
  txt(ctx, `${asleepCount()} / ${state.people.length}`, cx, 60, 48, COLORS.white);
  txt(ctx, fmtTime(r.elapsed), cx, 86, 20, "rgba(255,255,255,0.7)", "center", "normal");
  if (!(state.inputMode === "touch" && C.width < 1100)) drawControlBar(ctx, C.width / 2);   // 좁은 터치 화면에서는 조이스틱을 가려서 숨겨요
}

// ---------- 엔딩 ----------
function drawMiniSheep(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = COLORS.sheepFace; ctx.lineWidth = 3; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-5, -6); ctx.lineTo(-5, 0); ctx.moveTo(5, -6); ctx.lineTo(5, 0); ctx.stroke();
  ctx.fillStyle = COLORS.sheep;
  for (const [cx, cy, r] of [[-7, -11, 8], [7, -11, 8], [0, -18, 8], [0, -11, 9]]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = COLORS.sheepFace; ctx.beginPath(); ctx.ellipse(13, -11, 5, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function endingReady() { return state.time - state.endingAt > CY().endingLockTime; }

function drawEnding(ctx) {
  const t = state.time - state.endingAt, W = C.width, H = C.height, e = state.ending, oy = UI.oy;
  ctx.fillStyle = `rgba(6,9,24,${Math.min(0.9, t * 0.45)})`; ctx.fillRect(0, 0, W, H);    // 서서히 어두워져요
  const sa = clamp((t - 0.8) / 1.5, 0, 1);
  for (let i = 0; i < 60; i++) {                                                              // 작은 별
    ctx.fillStyle = `rgba(255,255,255,${sa * (0.35 + 0.35 * Math.sin(t * 2 + i))})`;
    ctx.fillRect(hash2(i, 1) * W, hash2(i, 2) * H * 0.62, 2, 2);
  }
  ctx.globalAlpha = sa; drawIcon(ctx, MOON_PATH, W - 250, 70, 5, COLORS.yellow, true); ctx.globalAlpha = 1;   // 달
  for (let i = 0; i < 6; i++) {                                                               // 줄지어 넘는 양
    const x = ((t * 70 + i * 230) % (W + 240)) - 120;
    const hop = Math.abs(Math.sin(x / 90 * Math.PI)) * 40;
    ctx.globalAlpha = sa; drawMiniSheep(ctx, x, H - 50 - hop, 1.1);
  }
  ctx.globalAlpha = 1;
  const a2 = clamp((t - 1.0) / 0.8, 0, 1);
  ctx.globalAlpha = a2;
  txt(ctx, "모두 잠들었어요. 좋은 밤!", W / 2, 210 + oy, 48, COLORS.white);
  txt(ctx, `이번 시간  ${fmtTime(e.time)}`, W / 2, 300 + oy, 30, COLORS.white);
  txt(ctx, e.newRecord ? "새 기록!" : `최고 ${fmtTime(e.best)}`, W / 2, 344 + oy, 28, COLORS.yellow);
  txt(ctx, `${e.cycle}번째 밤`, W / 2, 392 + oy, 22, "rgba(255,255,255,0.75)", "center", "normal");
  drawIcon(ctx, MOON_PATH, W / 2 - 62, 408 + oy, 1.4, COLORS.yellow);
  txt(ctx, `+${e.kulkul}`, W / 2 - 22, 436 + oy, 30, COLORS.yellow, "left");
  ctx.globalAlpha = endingReady() ? 0.55 + 0.45 * Math.sin(state.time * 3.5) : 0.25;
  txt(ctx, "클릭하거나 Enter를 눌러 영구 스킬로", W / 2, 520 + oy, 24, COLORS.yellow);
  ctx.globalAlpha = 1;
}

// ---------- 영구 스킬 ----------
const PERM_KEYS = ["sleep", "discount", "start"];
function skillRow(i) { return { x: 320, y: 196 + i * 112, w: 640, h: 96 }; }
function skillButtons() {
  return state.run ? [{ id: "back", label: "돌아가기", x: 520, y: 560, w: 240, h: 64 }]
    : [{ id: "restart", label: "다시 시작", x: 380, y: 560, w: 240, h: 64 }, { id: "back", label: "돌아가기", x: 660, y: 560, w: 240, h: 64 }];
}
function skillClick(mx, my) {
  PERM_KEYS.forEach((k, i) => { if (hitRect(skillRow(i), mx, my)) buyPerm(k); });
  for (const b of skillButtons()) if (hitRect(b, mx, my)) {
    if (b.id === "restart") startCycle(true); else goTitle();
  }
}
function permEffect(k) {
  const p = CY().perm[k], lv = state.meta.perm[k];
  if (k === "sleep") return `현재 졸음 x${(1 + p.per * lv).toFixed(1)}`;
  if (k === "discount") return `현재 가격 -${Math.round(p.per * lv * 100)}%`;
  return `현재 수단 ${lv + 1}단계까지 열려 있어요`;
}
function drawSkills(ctx) {
  ctx.fillStyle = "rgba(10,16,32,0.95)"; ctx.fillRect(-UI.ox, -UI.oy, C.width, C.height);
  txt(ctx, "영구 스킬", 640, 96, 52, COLORS.white);
  drawIcon(ctx, MOON_PATH, 640 - 70, 116, 1.8, COLORS.yellow);
  txt(ctx, fmtNum(state.meta.kulkul), 640 - 16, 152, 34, COLORS.yellow, "left");
  PERM_KEYS.forEach((k, i) => {
    const p = CY().perm[k], r = skillRow(i), lv = state.meta.perm[k], cost = permCost(k), can = canBuyPerm(k);
    ctx.save();
    ctx.globalAlpha = can || cost == null ? 1 : 0.6;
    ctx.fillStyle = "rgba(42,47,82,0.9)"; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 14); ctx.fill();
    const fl = state.panelFlash["p" + k] || 0;
    if (fl > 0) { ctx.fillStyle = `rgba(255,255,255,${fl * 1.4})`; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 14); ctx.fill(); }
    ctx.strokeStyle = can ? COLORS.yellow : "rgba(255,255,255,0.25)"; ctx.lineWidth = can ? 3 : 2;
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 14); ctx.stroke();
    txt(ctx, p.name, r.x + 24, r.y + 36, 26, COLORS.white, "left");
    txt(ctx, `${p.desc} (${lv}/${p.max})`, r.x + 24, r.y + 62, 16, "rgba(255,255,255,0.75)", "left", "normal");
    txt(ctx, permEffect(k), r.x + 24, r.y + 84, 14, "rgba(255,255,255,0.55)", "left", "normal");
    if (cost == null) txt(ctx, "최대", r.x + r.w - 24, r.y + 56, 26, COLORS.white, "right");
    else { txt(ctx, fmtNum(cost), r.x + r.w - 24, r.y + 58, 30, can ? COLORS.yellow : COLORS.white, "right");
      drawIcon(ctx, MOON_PATH, r.x + r.w - 96 - String(cost).length * 18, r.y + 34, 1.3, can ? COLORS.yellow : COLORS.white); }
    ctx.restore();
  });
  skillButtons().forEach(b => drawButton(ctx, b, b.label, null, hitRect(b, umx(), umy()), b.id === "restart"));
  if (!state.run) txt(ctx, "다시 시작하면 폴짝, 수단, 강화가 처음으로 돌아가요", 640, 656, 16, "rgba(255,255,255,0.55)", "center", "normal");
}

// ---------- 튜토리얼 안내 ----------
// 안내 띠는 하늘 아래 가운데에 떠요. 업그레이드 창이 열려 있으면 창을 피해요
function tutLayout() {
  const W = C.width, H = C.height, h = 106;
  let x, y = 176, w;
  if (state.panelOpen && W < 1000) { x = 20; w = W - 40; y = Math.min(WIN.y + WIN.h + 10, H - h - 8); }   // 좁은 화면: 창 아래로
  else { const avail = state.panelOpen ? WIN.x : W; w = Math.min(600, avail - 24); x = (avail - w) / 2; }
  return { box: { x, y, w, h }, skip: { x: x + w - 92, y: y + 8, w: 84, h: 26 } };
}
function tutSkipHit(mx, my) { return !!state.tut && state.tut.step < TUT_DONE && hitRect(tutLayout().skip, mx, my); }

// 띄어쓰기 기준으로 줄을 나눠요
function wrapLines(ctx, s, maxW) {
  ctx.font = "normal 15px 'Courier New', monospace";
  const out = []; let line = "";
  for (const word of s.split(" ")) {
    const t = line ? line + " " + word : word;
    if (line && ctx.measureText(t).width > maxW) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

// 눌러야 할 곳을 깜빡이는 노란 테두리로 알려요
function tutPulse(ctx, r, rad) {
  ctx.save();
  ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(state.time * 5));
  ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10, rad); ctx.stroke();
  ctx.restore();
}

// 집기 단계: 가장 가까운 느긋한 양 머리 위에 화살표 (월드 좌표, 카메라 안에서 그려요)
function drawTutorialWorld(ctx) {
  const t = state.tut;
  if (!t || t.step !== 1) return;
  const p = state.player, v = viewRect();
  let best = null, bd = Infinity;
  for (const s of state.sheep) {
    if (s.kind !== "lazy" || s.black || !s.isField() || !inRect(s.x, s.y, v)) continue;
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d < bd) { bd = d; best = s; }
  }
  if (!best) return;
  const x = best.x, y = best.y - 58 + Math.sin(state.time * 6) * 5;
  ctx.save();
  ctx.fillStyle = COLORS.yellow; ctx.strokeStyle = "#1a1f3a"; ctx.lineWidth = 2; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.lineTo(x - 11, y - 6); ctx.lineTo(x + 11, y - 6); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawTutorial(ctx) {
  const t = state.tut;
  if (!t) return;
  const T = CY().tutorial, st = T.steps[t.step], last = t.step === TUT_DONE;
  if (t.step === TUT_HOPS) tutPulse(ctx, { x: 14, y: 10, w: 176, h: 54 }, 14);                       // 폴짝 숫자
  else if (t.step === TUT_OPEN) tutPulse(ctx, UPG_BTN, UPG_BTN.w / 2 + 5);                             // 업그레이드 버튼
  else if (t.step === TUT_BUY && state.panelOpen) tutPulse(ctx, state.tab === "devices" ? panelRow(0) : tabRect(0), 12);
  const L = tutLayout(), b = L.box, n = Math.min(state.run.jjalpjjak, T.hopGoal);
  const sub = ((state.inputMode === "touch" ? st.touch : st.kbm) || st.all).replace("{n}", n).replace("{goal}", T.hopGoal);
  ctx.save();
  ctx.globalAlpha = last ? clamp((T.doneTime - t.t) / 0.5, 0, 1) : 1;
  ctx.fillStyle = "rgba(10,16,32,0.9)";
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 14); ctx.fill();
  ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 14); ctx.stroke();
  txt(ctx, st.title, b.x + 18, b.y + 34, 22, COLORS.yellow, "left");
  wrapLines(ctx, sub, b.w - 36).slice(0, 3).forEach((ln, i) => txt(ctx, ln, b.x + 18, b.y + 62 + i * 20, 15, "rgba(255,255,255,0.9)", "left", "normal"));
  if (!last) {
    const s = L.skip, hov = hitRect(s, state.mouse.x, state.mouse.y);
    ctx.fillStyle = hov ? "rgba(245,196,81,0.22)" : "rgba(255,255,255,0.08)";
    ctx.beginPath(); ctx.roundRect(s.x, s.y, s.w, s.h, 8); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(s.x, s.y, s.w, s.h, 8); ctx.stroke();
    txt(ctx, "건너뛰기", s.x + s.w / 2, s.y + 18, 13, COLORS.white, "center", "normal");
  }
  ctx.restore();
}

// 화면 단계에 따라 덮어 그리는 화면
function drawScreens(ctx) {
  if (state.phase === "ending") { drawEnding(ctx); return; }
  // 시작, 영구 스킬, 일시정지는 1280x720 틀을 화면 가운데에 맞춰 그려요 (눌림 판정도 같은 만큼 옮겨요)
  const fn = state.phase === "title" ? drawTitleMenu : state.phase === "skills" ? drawSkills : state.paused ? drawPause : null;
  if (!fn) return;
  ctx.save(); ctx.translate(UI.ox, UI.oy); fn(ctx); ctx.restore();
}

function render(ctx) {
  // 순서: 하늘·집(화면 고정) → 땅·울타리(지평선 아래만 그려요, 자르지 않아요) → 그림자 → y정렬 개체
  // 땅은 지평선에서 끝나고, 양과 플레이어는 그 위에 그려요. 그래서 몸이 지평선 위로 올라와도 배경에 안 덮여요
  drawSky(ctx);
  ctx.save();
  ctx.translate(-state.cam.x, -state.cam.y);
  drawGround(ctx);
  drawFence(ctx);

  // 지평선(언덕) 너머로 넘어간 양: 지평선 위로 간 만큼 아래로 가라앉으면서, 지평선 아래 부분은 언덕에 가려져요.
  // 그래서 발부터 서서히 안 보이다가(머리가 마지막) 다 가라앉으면 사라져요. 반대로 넘어올 때는 머리부터 올라와요
  const horizonY = viewRect().top;
  const v = viewRect();
  const sinking = state.sheep.filter(s => s.y < horizonY && s.y > horizonY - C.hillSink);
  if (sinking.length) {
    ctx.save();
    ctx.beginPath(); ctx.rect(v.left - 100, v.top - C.height, C.width + 200, C.height); ctx.clip(); // 지평선 위쪽만 보여요
    for (const s of sinking) {
      const oy = s.y;
      s.y = horizonY + (horizonY - oy); // 넘어간 만큼 아래로 가라앉아요
      s.draw(ctx);
      s.y = oy;
    }
    ctx.restore();
  }
  const visibleSheep = state.sheep.filter(s => s.y >= horizonY);

  // 그림자와 흙먼지
  state.player.drawShadow(ctx);
  for (const s of visibleSheep) s.drawShadow(ctx);
  Particles.drawDust(ctx);

  // 조준 점선 (개체 아래, 땅 표시 포함)
  state.player.drawAim(ctx);

  // y좌표 기준 정렬
  const items = [{ key: state.player.y, obj: state.player }];
  for (const s of visibleSheep) {
    const stack = s.state === "held" ? 0.5 + state.player.carried.indexOf(s) * 0.01 : 0; // 위에 쌓인 양이 앞에 그려져요
    items.push({ key: s.y + stack, obj: s });
  }
  items.sort((a, b) => a.key - b.key);
  for (const it of items) it.obj.draw(ctx);

  Particles.drawPopups(ctx);
  drawAutoFx(ctx);
  if (state.phase === "playing" && state.run) drawTutorialWorld(ctx);
  ctx.restore();
  // HUD는 플레이 중에만 보여요 (사람 게이지, 업그레이드 버튼과 창도 같이)
  if (state.phase === "playing" && state.run) { drawCycleHUD(ctx); drawPeopleBars(ctx); drawSticks(ctx); drawGearButton(ctx); drawUpgradeButton(ctx); drawPanel(ctx); drawTutorial(ctx); }
  drawScreens(ctx);
}
