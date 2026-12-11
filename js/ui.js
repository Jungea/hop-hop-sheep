"use strict";
// 화면 구성: 조작 안내, 메뉴, 업그레이드 창, 조이스틱, 엔딩, 영구 스킬

// ============================================================
// 2단계 화면: 시작 메뉴, 업그레이드 창, 사람 게이지, 엔딩, 영구 스킬, 일시정지
// ============================================================
const MOON_PATH = new Path2D("M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z");   // Lucide moon
// 업그레이드 창: 화면 오른쪽 위의 버튼(또는 Tab)으로 열고 닫아요. 평소에는 화면을 가리지 않아요
// 업그레이드 창: WIN은 창 안쪽 좌표 (왼쪽 위가 0,0)이고, 화면 어디에 얼마나 크게 놓이는지는 PANEL이 정해요 (layoutScreen)
// 휴대폰처럼 작은 화면에서는 창을 키워요
const WIN = { x: 0, y: 0, w: 440, h: 334 };
const PANEL = { x: 820, y: 80, s: 1, cols: 3, phone: false, portrait: false };
const pmx = () => (state.mouse.x - PANEL.x) / PANEL.s, pmy = () => (state.mouse.y - PANEL.y) / PANEL.s;   // 창 안쪽 좌표로 바꾼 마우스 위치
const toReal = r => ({ x: PANEL.x + r.x * PANEL.s, y: PANEL.y + r.y * PANEL.s, w: r.w * PANEL.s, h: r.h * PANEL.s });   // 창 안쪽 좌표 → 화면 좌표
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
const WIN_CLOSE = { x: WIN.w - 44, y: 6, w: 36, h: 30 };

// 화면 크기에 따른 배치. 논리 화면은 짧은 쪽이 720이고 긴 쪽이 기기 비율만큼 늘어나요
// UI: 시작·영구 스킬·일시정지 화면은 1280x720 틀로 설계했으니, 그 틀을 화면 가운데에 맞추는 이동량이에요
const UI = { ox: 0, oy: 0 };
const umx = () => state.mouse.x - UI.ox, umy = () => state.mouse.y - UI.oy;   // 그 틀 안에서의 마우스 위치
function layoutScreen() {
  const W = C.width, H = C.height;
  UI.ox = (W - 1280) / 2; UI.oy = (H - 720) / 2;
  // 업그레이드 창 배치. 화면에 실제로 보이는 크기(k)가 작으면 휴대폰으로 보고 키워요
  const k = Math.min(innerWidth / W, innerHeight / H), portrait = W < H;
  PANEL.phone = k < 0.75; PANEL.portrait = portrait;
  WIN.w = 440; WIN.h = viewTop() + VIEW_H + 18;         // 칸은 3열 × 2줄이 보이고 더 많으면 스크롤
  PANEL.s = 1; PANEL.y = 80;
  if (PANEL.phone) {                                  // 세로: 너비를 꽉 채우고 설명 상자는 아래 / 가로: 설명 상자는 왼쪽
    PANEL.s = Math.min(2.4, portrait ? (W - 16) / WIN.w : (W - 16) / (WIN.w + 272), (H - 96) / (WIN.h + (portrait ? 230 : 0)));
    PANEL.x = portrait ? (W - WIN.w * PANEL.s) / 2 : W - 8 - WIN.w * PANEL.s;
  } else PANEL.x = W - 460;
  WIN_CLOSE.x = WIN.w - 44; WIN_CLOSE.y = 6;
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
  ctx.font = `${size}px ${C.font}`;                      // 글꼴은 굵기가 한 가지라서 weight는 쓰지 않아요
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
  const g = state.game;
  if (!g) return [{ id: "start", label: "시작", sub: "양을 넘겨서 모두를 재워요" }];
  if (g.finished) return [{ id: "restart", label: "새 게임", sub: "엔딩을 봤어요. 처음부터 다시 시작해요" }];
  return [
    { id: "cycle", label: "이어하기", sub: `${CY().zones[curZone()].name} · ${fmtBig(g.asleep)}명 잠듦 · ${fmtTime(g.elapsed)}` },
    { id: "newgame", label: "새 게임", sub: "지금 진행을 버리고 처음부터 시작해요" },
  ];
}
function menuRect(i) { return { x: 370, y: 300 + i * 88, w: 540, h: 72 }; }
function runMenu(id) {
  if (id === "cycle" || id === "start") startGame(false);
  else if (id === "restart") startGame(true, true);
  else if (id === "newgame") state.confirmNew = true;      // 바로 지우지 않고 확인부터 물어요
}

function drawTitleMenu(ctx) {
  ctx.fillStyle = "rgba(10,16,32,0.78)"; ctx.fillRect(-UI.ox, -UI.oy, C.width, C.height);
  txt(ctx, "폴짝폴짝 양", 640, 200, 76, COLORS.white);
  const items = menuItems();
  items.forEach((it, i) => {
    const r = menuRect(i);
    drawButton(ctx, r, it.label, it.sub, hitRect(r, umx(), umy()), i === 0);
    txt(ctx, String(i + 1), r.x + 28, r.y + 44, 24, COLORS.yellow);       // 숫자 키로도 고를 수 있어요
  });
  txt(ctx, items.length > 1 ? "1 / 2 키로도 고를 수 있어요" : "1 키나 Enter로도 시작할 수 있어요", 640, 344 + items.length * 88, 16, "rgba(255,255,255,0.55)", "center", "normal");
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
  txt(ctx, "지금까지의 진행을 버리고 처음부터 시작해요", 640, 338, 19, COLORS.white, "center", "normal");
  txt(ctx, "폴짝, 쿨쿨, 업그레이드가 모두 처음으로 돌아가요", 640, 368, 16, "rgba(255,255,255,0.65)", "center", "normal");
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
  if (state.game) txt(ctx, `진행 시간  ${fmtTime(state.game.elapsed)}`, 640, 292, 22, COLORS.yellow);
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
  const ct = CONTROLS_TOGGLE, on = state.showControls, chov = hitRect(ct, umx(), umy());
  ctx.fillStyle = "rgba(42,47,82,0.85)"; ctx.beginPath(); ctx.roundRect(ct.x, ct.y, ct.w, ct.h, 12); ctx.fill();
  ctx.strokeStyle = chov ? COLORS.yellow : "rgba(255,255,255,0.35)"; ctx.lineWidth = chov ? 3 : 2;
  ctx.beginPath(); ctx.roundRect(ct.x, ct.y, ct.w, ct.h, 12); ctx.stroke();
  txt(ctx, "조작 안내", ct.x + 20, ct.y + 34, 20, COLORS.white, "left");
  const cs = { x: ct.x + ct.w - 190, y: ct.y + 12, w: 170, h: 32 };
  ctx.fillStyle = "rgba(10,16,32,0.9)"; ctx.beginPath(); ctx.roundRect(cs.x, cs.y, cs.w, cs.h, 16); ctx.fill();
  ctx.fillStyle = on ? COLORS.yellow : "rgba(255,255,255,0.25)";
  ctx.beginPath(); ctx.roundRect(cs.x + (on ? 0 : cs.w / 2) + 2, cs.y + 2, cs.w / 2 - 4, cs.h - 4, 14); ctx.fill();
  txt(ctx, "켜기", cs.x + cs.w / 4, cs.y + 22, 15, on ? "#1a1f3a" : "rgba(255,255,255,0.7)");
  txt(ctx, "끄기", cs.x + cs.w * 3 / 4, cs.y + 22, 15, on ? "rgba(255,255,255,0.7)" : "#1a1f3a");
  txt(ctx, "Esc로도 계속할 수 있어요", 640, 660, 16, "rgba(255,255,255,0.55)", "center", "normal");
}
const MODE_TOGGLE = { x: 440, y: 496, w: 400, h: 56 };
const CONTROLS_TOGGLE = { x: 440, y: 564, w: 400, h: 56 };
function toggleControls() { state.showControls = !state.showControls; storeSet("hop-hop-sheep:controls", state.showControls ? "1" : "0"); }
// 직접 고른 조작 모드는 저장하고, 고른 뒤에는 입력이 바뀌어도 자동 전환하지 않아요
function chooseInputMode(mode) {
  state.modeLocked = false; setInputMode(mode); state.modeLocked = true;
  storeSet("hop-hop-sheep:input", mode);
}

// ---------- 하늘의 집 ----------
// 세모 지붕에 네모 몸통, 창문 하나. 창문은 가끔 켜지고 꺼지고, 켜졌을 때 누르면 졸음이 조금 차요
function drawPeopleHouses(ctx) {
  const w = CY().houseWidth, n = CY().houseCount;
  for (let i = 0; i < n; i++) {
    const h = houseHeight(i), x = houseX(i), y = C.horizon - h, top = y + 9;     // 바닥이 지평선에 딱 붙어요
    ctx.fillStyle = i % 2 === 1 ? "#343a66" : COLORS.house;
    ctx.fillRect(x, top, w, h - 9);
    ctx.beginPath(); ctx.moveTo(x - 3, top); ctx.lineTo(x + w / 2, y); ctx.lineTo(x + w + 3, top); ctx.closePath(); ctx.fill();
    const on = houseWindowLit(i);
    ctx.save();
    if (on) { ctx.shadowColor = COLORS.window; ctx.shadowBlur = 7; }
    ctx.fillStyle = on ? COLORS.window : COLORS.windowOff;
    ctx.fillRect(x + w / 2 - 4, top + (h - 9) / 2 - 3, 8, 8);
    ctx.restore();
  }
}

// 집에서 떠오르는 z와 새 구간 안내 (화면 좌표)
function drawScreenPopups(ctx) {
  for (const p of state.screenPopups) {
    ctx.globalAlpha = 1 - p.life / 1.1;
    txt(ctx, p.text, p.x, p.y, 20, "#cfd8ff");
  }
  ctx.globalAlpha = 1;
  const zt = state.zoneToast;
  if (zt) {
    ctx.save();
    ctx.globalAlpha = clamp(Math.min(zt.t / 0.3, (CY().zoneToastTime - zt.t) / 0.5), 0, 1);
    txt(ctx, zt.text, C.width / 2, 250, 54, COLORS.yellow);
    txt(ctx, "구간이 열렸어요", C.width / 2, 284, 20, COLORS.white, "center", "normal");
    ctx.restore();
  }
}

// ---------- 오른쪽 업그레이드 창 ----------
function tabRect(i) { const n = panelTabs().length, w = (WIN.w - 20 - (n - 1) * 10) / n; return { x: 10 + i * (w + 10), y: 108, w, h: 34 }; }
// 업그레이드 칸: 3열이고 2줄이 보여요. 더 많으면 스크롤해요 (PC는 휠, 터치는 끌기)
const VIEW_H = 208;                                                   // 보이는 목록 높이 (칸 2줄)
const panelTabs = () => CONFIG.game.tabs.filter(t => panelKeys(t.id).length).map(t => [t.id, t.name]);   // 업그레이드가 있는 탭만 보여요
const hasTabs = () => panelTabs().length > 1;                          // 탭이 하나뿐이면 탭 줄을 안 보여요
const viewTop = () => hasTabs() ? 154 : 108;                          // 목록이 시작하는 높이
const inView = my => my >= viewTop() && my <= viewTop() + VIEW_H;
const panelMaxScroll = () => Math.max(0, Math.ceil(panelKeys(state.tab).length / PANEL.cols) * 108 - 8 - VIEW_H);
// 고른 칸이 목록 안에 온전히 보이도록 스크롤해요
function panelReveal(i) {
  const top = Math.floor(i / PANEL.cols) * 108;
  if (top < state.panelScroll) state.panelScroll = top;
  else if (top + 100 > state.panelScroll + VIEW_H) state.panelScroll = top + 100 - VIEW_H;
  state.panelScroll = clamp(state.panelScroll, 0, panelMaxScroll());
}
// 누를 수 있는 곳은 네모 칸이 아니라 동그라미 아이콘이에요 (손가락이 닿기 쉽게 조금 넉넉하게)
function panelHit(i, mx, my) { const r = panelRow(i); return inView(my) && Math.hypot(mx - (r.x + 44), my - (r.y + 40)) <= 38; }
// 자동 던지기를 산 뒤에는 아이콘 오른쪽에 ON/OFF 스위치가 생겨요 (아이콘은 다른 업그레이드처럼 눌러서 설명을 봐요)
function panelSwitch(i) { const r = panelRow(i); return { x: r.x + 84, y: r.y + 18, w: 46, h: 44 }; }
function panelRow(i) { const n = PANEL.cols; return { x: 10 + (i % n) * 140, y: viewTop() + Math.floor(i / n) * 108 - state.panelScroll, w: 130, h: 100 }; }
function tabCanBuy(tab) { return panelKeys(tab).some(canBuyUpgrade); }
function anyCanBuy() { return !!state.game && panelTabs().some(([id]) => tabCanBuy(id)); }
function togglePanel() { state.panelOpen = !state.panelOpen; state.panelSel = null; state.panelScroll = 0; state.panelDrag = null; }
// 목록을 스크롤해요 (창 안쪽 좌표 기준 dy)
function panelScrollBy(dy) { state.panelScroll = clamp(state.panelScroll + dy, 0, panelMaxScroll()); }
function panelClick(mx, my) {
  if (hitRect(WIN_CLOSE, mx, my)) { state.panelOpen = false; state.panelSel = null; return; }
  if (hasTabs()) for (let i = 0; i < panelTabs().length; i++) if (hitRect(tabRect(i), mx, my)) { state.tab = panelTabs()[i][0]; state.panelSel = null; state.panelScroll = 0; return; }
  panelKeys(state.tab).forEach((k, i) => {
    if (k === "autoThrow" && upLevel(k) > 0 && inView(my) && hitRect(panelSwitch(i), mx, my)) { toggleAutoThrow(); return; }
    if (!panelHit(i, mx, my)) return;
    if (state.panelSel !== k) { state.panelSel = k; panelReveal(i); return; }                 // 첫 클릭(터치)은 선택하고 설명 고정, 같은 줄을 한 번 더 누르면 구매
    buyUpgrade(k);
  });
}

// 설명 상자가 보여 줄 업그레이드: 클릭해서 고른 줄 (PC·터치 모두 같아요)
function panelFocusKey() {
  return panelKeys(state.tab).includes(state.panelSel) ? state.panelSel : null;
}
function wrapText(ctx, s, maxW) {
  const out = []; let line = "";
  for (const ch of s) {
    if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch.trim() ? ch : ""; } else line += ch;
  }
  if (line) out.push(line);
  return out;
}
function drawUpgradeTip(ctx) {
  const k = panelFocusKey();
  if (!k) return;
  const u = CY().upgrades[k], lv = upLevel(k), max = u.costs.length, cost = upgradeCost(k);
  const portraitPhone = PANEL.phone && PANEL.portrait, w = portraitPhone ? WIN.w : 262, pad = 14, idx = panelKeys(state.tab).indexOf(k);
  ctx.save();                                                                                       // (drawPanel이 이미 창 배율을 걸어 둬요)
  ctx.font = `14px ${C.font}`;
  const desc = wrapText(ctx, u.desc || "", w - pad * 2);
  const unit = u.currency === "hop" ? "폴짝" : "쿨쿨";
  const rows = [["지금", lv ? u.effects[lv - 1] : (u.base || "아직 없음")], ["다음", lv < max ? u.effects[lv] + nextGain(u, lv) : "최대 단계"],
                ["가격", cost == null ? "-" : `${fmtBig(cost)} ${unit}`]];
  const h = 44 + desc.length * 20 + 10 + rows.length * 24 + 26;
  const x = portraitPhone ? 0 : Math.max((8 - PANEL.x) / PANEL.s, -w - 10);        // 세로 휴대폰은 창 아래, 나머지는 창 왼쪽
  const y = portraitPhone ? WIN.h + 10 : clamp(panelRow(idx).y, 0, WIN.h - h);
  ctx.fillStyle = "rgba(10,16,32,0.96)"; ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.stroke();
  txt(ctx, u.name, x + pad, y + 28, 19, COLORS.white, "left");
  desc.forEach((l, i) => txt(ctx, l, x + pad, y + 54 + i * 20, 14, "rgba(255,255,255,0.8)", "left", "normal"));
  let yy = y + 44 + desc.length * 20 + 18;
  for (const [a, b] of rows) {
    txt(ctx, a, x + pad, yy, 14, "rgba(255,255,255,0.55)", "left", "normal");
    txt(ctx, b, x + pad + 46, yy, 14, a === "다음" ? COLORS.yellow : COLORS.white, "left");
    yy += 24;
  }
  const ready = state.panelSel === k && !(k === "autoThrow" && lv > 0) && lv < max;
  txt(ctx, ready ? "한 번 더 누르면 사요" : (k === "autoThrow" && lv > 0 ? "오른쪽 스위치로 켜고 꺼요" : (lv >= max ? "끝까지 샀어요" : "눌러서 선택")), x + w / 2, y + h - 12, 13, ready ? COLORS.yellow : "rgba(255,255,255,0.6)", "center", "normal");
  ctx.restore();
}
function toggleAutoThrow() { if (state.game && upLevel("autoThrow") > 0) { state.game.autoOn = !state.game.autoOn; saveGame(); } }

// 업그레이드 아이콘은 icons/ 폴더의 SVG 파일이에요 (파일 이름 = 업그레이드 id). 한 번만 불러와서 계속 써요
const UPGRADE_ICONS = {};
function upgradeIcon(id) {
  if (!UPGRADE_ICONS[id]) { const im = new Image(); im.src = "icons/" + id + ".svg"; UPGRADE_ICONS[id] = im; }
  return UPGRADE_ICONS[id];
}
Object.keys(CONFIG.game.upgrades).forEach(upgradeIcon);                // 시작할 때 모두 미리 불러와요 (탭을 바꿔도 안 비어요)
function drawPanelIcon(ctx, id, cx, cy) {
  const im = upgradeIcon(id);
  if (im.complete && im.naturalWidth) ctx.drawImage(im, cx - 23, cy - 23, 46, 46);
}

// 칸 하나: 테두리 없이 동그라미 안에 아이콘, 오른쪽에 세로 칸 막대 (산 단계가 위에서부터 노랗게 차요)
function drawPanelRow(ctx, r, flash, can, id, lv, max, sel, rightText, rightColor, cost, kul) {
  const cx = r.x + 44, cy = r.y + 40, rad = 31;                  // 선택 고리(바깥 한 겹)가 아래 가격과 안 겹치게 아이콘을 조금 위에 둬요
  ctx.save();
  ctx.globalAlpha = can || lv > 0 ? 1 : 0.75;
  ctx.fillStyle = "rgba(42,47,82,0.95)"; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();   // 아이콘 동그라미
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 1.4})`; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill(); }
  // 고리 색: 지금 살 수 있으면 노랑 > 한 단계라도 샀으면 흰색 > 아직이면 회색. 골라서 설명을 보는 중이면 바깥에 노란 고리를 한 겹 더
  const buyable = can && !rightText;
  ctx.strokeStyle = buyable ? COLORS.yellow : (lv > 0 ? COLORS.white : "rgba(255,255,255,0.35)");
  ctx.lineWidth = buyable ? 3.5 : (lv > 0 ? 3 : 2);
  ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
  if (sel) { ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy, rad + 5, 0, Math.PI * 2); ctx.stroke(); }
  drawPanelIcon(ctx, id, cx, cy);
  const sh = 12, gap = 4, bx = r.x + 94, by0 = cy - (max * sh + (max - 1) * gap) / 2;   // 막대 전체를 아이콘 가운데 높이에 맞춰요   // 세로 막대: 안 샀으면 안 보이고, 한 번 사면 최대 단계 수만큼 회색 칸이 생겨서 산 만큼 위에서부터 노랗게 차요
  for (let i = 0; i < (lv > 0 && max > 1 ? max : 0); i++) {         // 1단계짜리는 막대가 필요 없어요
    ctx.fillStyle = i < lv ? COLORS.yellow : "rgba(255,255,255,0.22)";
    ctx.beginPath(); ctx.roundRect(bx, by0 + i * (sh + gap), 16, sh, 4); ctx.fill();
  }
  if (rightText) {                                                                           // 자동 던지기 ON/OFF: 글씨 + 오른쪽 스위치
    txt(ctx, rightText, cx, r.y + r.h - 8, 14, rightColor);
    const on = rightText === "ON", sx = r.x + 90, sw = 34, shh = 20;
    ctx.fillStyle = on ? COLORS.yellow : "rgba(255,255,255,0.25)";
    ctx.beginPath(); ctx.roundRect(sx, cy - shh / 2, sw, shh, shh / 2); ctx.fill();
    ctx.fillStyle = COLORS.white; ctx.beginPath(); ctx.arc(on ? sx + sw - shh / 2 : sx + shh / 2, cy, shh / 2 - 3, 0, Math.PI * 2); ctx.fill();
  }
  else if (lv >= max) txt(ctx, "최대", cx, r.y + r.h - 8, 15, COLORS.yellow);                  // 끝까지 샀어요
  else if (cost != null) {                                                                   // 가격: 동그라미 아래에 작게 (재화 아이콘 + 숫자)
    const col = can ? COLORS.yellow : COLORS.white, s = fmtBig(cost);
    ctx.font = `15px ${C.font}`;
    const tw = ctx.measureText(s).width, x0 = cx - (tw + 18) / 2;
    drawIcon(ctx, kul ? MOON_PATH : CLOUD_PATH, x0, r.y + r.h - 21, 0.62, col);
    txt(ctx, s, x0 + 18, r.y + r.h - 8, 15, col, "left");
  }
  ctx.restore();
}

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
// 업그레이드 창 (열려 있을 때만). 게임은 뒤에서 계속 돌아가요
// '이동 200px/s → 이동 230px/s'처럼 앞이 겹치면 뒤쪽에서 겹친 말을 빼요 ('이동 200px/s → 230px/s')
function nextEffect(cur, next) {
  const a = cur.split(" "), b = next.split(" ");
  let i = 0;
  while (i < a.length - 1 && i < b.length - 1 && a[i] === b[i]) i++;
  return b.slice(i).join(" ");
}

// 수치형 업그레이드의 다음 단계가 지금보다 몇 % 늘어나는지 (예: ' (+15%)')
function nextGain(u, lv) {
  if (!u.nums) return "";
  const cur = lv ? u.nums[lv - 1] : u.baseNum, pct = Math.round((u.nums[lv] / cur - 1) * 100);
  return ` (+${pct}%)`;
}

// 스크롤 막대, 그리고 안 보이는 줄에 살 수 있는 업그레이드가 있으면 위/아래에 노란 점
function drawScrollHints(ctx) {
  const max = panelMaxScroll();
  if (max <= 0) return;
  const top = viewTop(), th = Math.max(24, VIEW_H * VIEW_H / (VIEW_H + max)), ty = top + (VIEW_H - th) * state.panelScroll / max;
  ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.beginPath(); ctx.roundRect(WIN.w - 9, top, 4, VIEW_H, 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.beginPath(); ctx.roundRect(WIN.w - 9, ty, 4, th, 2); ctx.fill();
  let above = false, below = false;
  panelKeys(state.tab).forEach((k, i) => {
    if (!canBuyUpgrade(k)) return;
    const r = panelRow(i);
    if (r.y + r.h < top + 6) above = true; else if (r.y > top + VIEW_H - 6) below = true;
  });
  ctx.fillStyle = COLORS.yellow;
  if (above) { ctx.beginPath(); ctx.arc(WIN.w - 20, top - 8, 5, 0, Math.PI * 2); ctx.fill(); }
  if (below) { ctx.beginPath(); ctx.arc(WIN.w - 20, top + VIEW_H + 9, 5, 0, Math.PI * 2); ctx.fill(); }
}
function drawPanel(ctx) {
  if (!state.panelOpen) return;
  const x0 = WIN.x, y0 = WIN.y, g = state.game, U = CY().upgrades;
  ctx.save(); ctx.translate(PANEL.x, PANEL.y); ctx.scale(PANEL.s, PANEL.s);
  ctx.fillStyle = "rgba(10,16,32,0.93)";
  ctx.beginPath(); ctx.roundRect(WIN.x, WIN.y, WIN.w, WIN.h, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(WIN.x, WIN.y, WIN.w, WIN.h, 14); ctx.stroke();
  // 제목 줄: 제목, 닫기(X)
  txt(ctx, "업그레이드", x0 + 18, y0 + 28, 20, COLORS.white, "left");
  const cl = WIN_CLOSE, hov = hitRect(cl, pmx(), pmy());
  ctx.strokeStyle = hov ? COLORS.yellow : COLORS.white; ctx.lineWidth = 2.5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(cl.x + 11, cl.y + 8); ctx.lineTo(cl.x + 25, cl.y + 22); ctx.moveTo(cl.x + 25, cl.y + 8); ctx.lineTo(cl.x + 11, cl.y + 22); ctx.stroke();
  // 폴짝(구름)과 쿨쿨(달): 이름 없이 아이콘과 숫자만
  drawIcon(ctx, CLOUD_PATH, x0 + 16, y0 + 46, 1.4, COLORS.white);
  txt(ctx, fmtBig(g.jjalpjjak), x0 + 56, y0 + 74, 26, COLORS.white, "left");
  drawIcon(ctx, MOON_PATH, x0 + 156, y0 + 46, 1.4, COLORS.white);
  const kk = state.panelFlash.kulkul ? 1 + state.panelFlash.kulkul * 0.5 : 1;
  ctx.save(); ctx.translate(x0 + 196, y0 + 74); ctx.scale(kk, kk);
  txt(ctx, fmtBig(g.kulkul), 0, 0, 26, COLORS.white, "left"); ctx.restore();
  // 탭
  if (hasTabs()) panelTabs().forEach(([id, label], i) => {
    const t = tabRect(i), on = state.tab === id;
    ctx.fillStyle = on ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.07)";
    ctx.beginPath(); ctx.roundRect(t.x, t.y, t.w, t.h, 8); ctx.fill();
    if (on) { ctx.strokeStyle = COLORS.white; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(t.x, t.y, t.w, t.h, 8); ctx.stroke(); }
    txt(ctx, label, t.x + t.w / 2, t.y + 24, 18, on ? COLORS.white : "rgba(255,255,255,0.6)");
    if (tabCanBuy(id)) { ctx.fillStyle = COLORS.yellow; ctx.beginPath(); ctx.arc(t.x + t.w - 14, t.y + 11, 5, 0, Math.PI * 2); ctx.fill(); }
  });
  // 줄: 한 줄이 업그레이드 하나예요 (보이는 영역 밖은 잘라요)
  ctx.save(); ctx.beginPath(); ctx.rect(0, viewTop(), WIN.w, VIEW_H); ctx.clip();
  panelKeys(state.tab).forEach((k, i) => {
    const u = U[k], lv = upLevel(k), max = u.costs.length, can = canBuyUpgrade(k), auto = k === "autoThrow" && lv > 0;
    drawPanelRow(ctx, panelRow(i), state.panelFlash[k] || 0, can || auto, k, lv, max, state.panelSel === k,
                 auto ? (g.autoOn ? "ON" : "OFF") : "", g.autoOn ? COLORS.yellow : COLORS.gray, upgradeCost(k), u.currency === "kulkul");
  });
  ctx.restore();
  drawScrollHints(ctx);
  drawUpgradeTip(ctx);
  ctx.restore();
}

// ---------- 게임 HUD ----------
// 왼쪽 위 인구 줄의 작은 아이콘 (선 도형, 가운데 x, y)
function drawGlobeIcon(ctx, x, y, color) {
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.moveTo(-7.5, 0); ctx.lineTo(7.5, 0);
  ctx.moveTo(0, -7.5); ctx.ellipse(0, 0, 3.4, 7.5, 0, -Math.PI / 2, Math.PI * 1.5); ctx.stroke(); ctx.restore();
}
function drawHomeIcon(ctx, x, y, color) {
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(0, -8); ctx.lineTo(8, 0); ctx.moveTo(-5.5, -2); ctx.lineTo(-5.5, 7); ctx.lineTo(5.5, 7); ctx.lineTo(5.5, -2); ctx.stroke(); ctx.restore();
}
function drawCycleHUD(ctx) {
  const g = state.game, bump = 1 + 0.25 * state.hudBump, zi = curZone();
  // 왼쪽 위 네 줄: 전체 · 구간 · 쿨쿨 · 폴짝. 아이콘과 글자 크기·색이 모두 같고, 튜토리얼에서 설명하는 줄만 노랗게 바뀌어요
  const t = state.tut, step = t ? t.step : -1;
  const hl = { all: step === TUT_DONE, zone: step === TUT_DONE, kul: step === TUT_DONE, hop: step === TUT_GOAL, bar: step === TUT_GOAL };   // 폴짝 모으기 단계에서 폴짝 줄과 졸음 막대를 같이 가리켜요
  const rows = [
    { key: "all", icon: drawGlobeIcon, text: fmtNum(g.asleep) + " / " + fmtNum(TOTAL_PEOPLE) },
    { key: "zone", icon: drawHomeIcon, text: fmtNum(g.asleep - zoneStart(zi)) + " / " + fmtNum(CY().zones[zi].people) },
    { key: "kul", icon: (c, x, y, col) => drawIcon(c, MOON_PATH, x - 8.4, y - 8.4, 0.7, col), text: fmtBig(g.kulkul) },
    { key: "hop", icon: (c, x, y, col) => drawIcon(c, CLOUD_PATH, x - 8.4, y - 8.4, 0.7, col), text: fmtBig(g.jjalpjjak), bump: true },
  ];
  rows.forEach((r, i) => {
    const y = 22 + i * 28, on = hl[r.key], col = on ? COLORS.yellow : COLORS.white;
    ctx.save();
    if (on) { ctx.translate(10, y); ctx.scale(1.2, 1.2); ctx.translate(-10, -y); }          // 튜토리얼에서 설명하는 줄은 조금 크게
    r.icon(ctx, 26, y, col);
    ctx.save(); ctx.translate(44, y + 6); if (r.bump) ctx.scale(bump, bump);
    txt(ctx, r.text, 0, 0, 18, col, "left"); ctx.restore();
    ctx.restore();
  });
  if (hl.hop) tutPulse(ctx, { x: 8, y: 94, w: 160, h: 26 }, 12);                              // 폴짝 줄
  if (hl.all) tutPulse(ctx, { x: 8, y: 8, w: 270, h: 84 }, 12);                               // 전체·구간·쿨쿨 세 줄
  // 가운데: 졸음 퍼센트 막대만. 퍼센트는 막대 안에 작게
  const cx = C.width / 2, bw = 280, bh = 24, bx = cx - bw / 2, by = 14, shown = clamp(state.gaugeShown, 0, 100);
  ctx.save();
  ctx.fillStyle = "rgba(10,16,32,0.78)"; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh / 2); ctx.fill();
  if (shown > 0.5) {
    ctx.fillStyle = state.gaugeFlash > 0 ? "#fff6d6" : COLORS.yellow;
    ctx.beginPath(); ctx.roundRect(bx, by, Math.max(bh, bw * shown / 100), bh, bh / 2); ctx.fill();
  }
  ctx.strokeStyle = state.gaugeFlash > 0 ? "#fff6d6" : (hl.bar ? COLORS.yellow : "rgba(255,255,255,0.4)"); ctx.lineWidth = hl.bar ? 3 : 2;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh / 2); ctx.stroke();
  txt(ctx, `${Math.floor(shown)}%`, cx, by + 17, 13, shown > 50 ? "#1a1f3a" : COLORS.white);
  ctx.restore();
  if (hl.bar) {                                                                           // 폴짝 설명 단계: 졸음 막대를 펄스와 화살표로 가리켜요
    ctx.save();
    ctx.fillStyle = "rgba(245,196,81,0.2)"; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh / 2); ctx.fill();
    ctx.restore();
    tutPulse(ctx, { x: bx, y: by, w: bw, h: bh }, bh / 2 + 5);
    const ay = by + bh + 16 + Math.sin(state.time * 6) * 4;
    ctx.save(); ctx.fillStyle = COLORS.yellow; ctx.strokeStyle = "#1a1f3a"; ctx.lineWidth = 2; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(cx, ay - 10); ctx.lineTo(cx - 10, ay + 6); ctx.lineTo(cx + 10, ay + 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  if (state.showControls && !(state.inputMode === "touch" && C.width < 1100)) drawControlBar(ctx, C.width / 2);   // 좁은 터치 화면에서는 조이스틱을 가려서 숨겨요
}

// 왼쪽 아래 쿨타임 스킬 칸 (스킬을 사면 아이콘과 쿨타임 원이 나와요. 지금은 잠긴 칸만)
function drawSkillSlots(ctx) {
  const list = CY().skills.filter(sk => state.game && state.game.skills && state.game.skills[sk.id]);   // 해금된 스킬만 (잠긴 칸은 숨겨요)
  if (!list.length) return;
  const size = 52, gap = 10, touch = state.inputMode === "touch";
  const x0 = 18, y0 = C.height - size - (touch ? 190 : 92);                              // 터치에서는 조이스틱을 피해 위로
  list.forEach((sk, i) => {
    const x = x0 + i * (size + gap);
    ctx.save();
    ctx.fillStyle = "rgba(10,16,32,0.7)"; ctx.beginPath(); ctx.roundRect(x, y0, size, size, 10); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.roundRect(x, y0, size, size, 10); ctx.stroke(); ctx.setLineDash([]);
    txt(ctx, sk.key, x + 8, y0 + 16, 13, "rgba(255,255,255,0.55)", "left");
    txt(ctx, sk.name, x + size / 2, y0 + size - 8, 11, "rgba(255,255,255,0.4)", "center", "normal");
    ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 2.2; ctx.lineCap = "round";           // 잠금 표시
    ctx.beginPath(); ctx.roundRect(x + size / 2 - 7, y0 + 24, 14, 10, 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + size / 2, y0 + 24, 5, Math.PI, 0); ctx.stroke();
    ctx.restore();
  });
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
  txt(ctx, "모두 잠들었어요. 소풍 날이에요!", W / 2, 230 + oy, 46, COLORS.white);
  txt(ctx, "내일이 왔어요", W / 2, 290 + oy, 26, COLORS.yellow);
  txt(ctx, `걸린 시간  ${fmtTime(e.time)}`, W / 2, 360 + oy, 28, COLORS.white);
  ctx.globalAlpha = endingReady() ? 0.55 + 0.45 * Math.sin(state.time * 3.5) : 0.25;
  txt(ctx, "클릭하거나 Enter를 눌러 시작 화면으로", W / 2, 470 + oy, 24, COLORS.yellow);
  ctx.globalAlpha = 1;
}

// ---------- 튜토리얼 안내 ----------
// 안내 띠는 하늘 아래 가운데에 떠요. 업그레이드 창이 열려 있으면 창을 피해요
function tutLayout() {
  const W = C.width, H = C.height, h = 106;
  let x, y = 176, w;
  const wr = toReal(WIN);
  if (state.panelOpen && W < 1000) { x = 20; w = W - 40; y = PANEL.phone ? H - h - 8 : Math.min(wr.y + wr.h + 10, H - h - 8); }   // 좁은 화면: 창 아래로 (휴대폰은 설명 상자가 창 아래라서 맨 아래로)
  else { const avail = state.panelOpen ? wr.x : W; w = Math.min(600, avail - 24); x = (avail - w) / 2; }
  return { box: { x, y, w, h }, skip: { x: x + w - 92, y: y + 8, w: 84, h: 26 } };
}
function tutSkipHit(mx, my) { return !!state.tut && state.tut.step < TUT_DONE && hitRect(tutLayout().skip, mx, my); }

// 띄어쓰기 기준으로 줄을 나눠요
function wrapLines(ctx, s, maxW) {
  ctx.font = `15px ${C.font}`;
  const out = [];
  for (const para of s.split("\n")) {                           // \n 으로 줄을 바꿀 수 있어요
    let line = "";
    for (const word of para.split(" ")) {
      const t = line ? line + " " + word : word;
      if (line && ctx.measureText(t).width > maxW) { out.push(line); line = word; } else line = t;
    }
    if (line) out.push(line);
  }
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
  if (t && t.step === 1 && state.inputMode !== "touch") {                    // 던질 곳: 울타리 너머의 노란 원 (플레이어 높이를 따라가요)
    const v0 = viewRect(), p0 = state.player;
    const tx = Math.min(C.fenceX + 90, v0.right - 50), ty = clamp(p0.y, v0.top + 60, v0.bottom - 60), pr = 22 + Math.sin(state.time * 5) * 4;
    ctx.save();
    ctx.fillStyle = "rgba(245,196,81,0.25)"; ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(tx, ty, pr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COLORS.yellow; ctx.beginPath(); ctx.arc(tx, ty, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (!t || t.step !== 0) return;
  const p = state.player, v = viewRect();
  let best = null, bd = Infinity;
  for (const s of state.sheep) {
    if (s.kind !== "normal" || s.black || !s.isField() || !inRect(s.x, s.y, v)) continue;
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

// 튜토리얼 상자 왼쪽에 보여 주는 조작 아이콘: 이동(움직이기, 양에게 가기) → WASD, 던지기 → 꾹 눌렀다 떼기 (터치는 조이스틱)
const TUT_ICON_W = 120;
const tutHasIcon = step => step <= 1;
const tutMoveIcon = step => step === 0;                   // 양에게 이동하기는 이동 아이콘, 던지기는 마우스 아이콘이에요
function drawTutIcon(ctx, b, step) {
  const cx = b.x + 18 + TUT_ICON_W / 2 - 6, cy = b.y + b.h / 2, tm = state.time, touch = state.inputMode === "touch";
  ctx.save();
  if (touch) {
    const r = 24;
    ctx.strokeStyle = COLORS.white; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    let dx = 0, dy = 0;
    if (tutMoveIcon(step)) { dx = Math.cos(tm * 3) * 10; dy = Math.sin(tm * 3) * 10; }                        // 왼쪽 조이스틱: 이리저리 움직여요
    else { const p = tm % 1.6; dx = p < 0.9 ? Math.min(1, p / 0.5) * 12 : 0; }                         // 오른쪽 조이스틱: 밀었다 놓아요
    ctx.fillStyle = COLORS.yellow; ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 9, 0, Math.PI * 2); ctx.fill();
  } else if (tutMoveIcon(step)) {
    const s = 28, g = 3, lit = Math.floor(tm * 2.5) % 4;                                              // W A S D가 차례로 눌려요
    drawKeycap(ctx, cx - s / 2, cy - s - g / 2, s, "W", lit === 0);
    drawKeycap(ctx, cx - s * 1.5 - g, cy + g / 2, s, "A", lit === 1);
    drawKeycap(ctx, cx - s / 2, cy + g / 2, s, "S", lit === 2);
    drawKeycap(ctx, cx + s / 2 + g, cy + g / 2, s, "D", lit === 3);
  } else {
    drawMouseIcon(ctx, cx, cy + 4, 62, tm % 2 < 1.2 ? "left" : null);                                 // 꾹 누르고(노랑) 떼면 던져요
  }
  ctx.restore();
}
function drawTutorial(ctx) {
  const t = state.tut;
  if (!t) return;
  const T = CY().tutorial, st = T.steps[t.step], last = t.step === TUT_DONE;
  if (t.step === TUT_OPEN) tutPulse(ctx, UPG_BTN, UPG_BTN.w / 2 + 5);                             // 업그레이드 버튼
  else if (t.step === TUT_BUY && state.panelOpen) tutPulse(ctx, toReal(state.tab === CY().upgrades[CY().tutorial.firstUpgrade].tab ? panelRow(Math.max(0, panelKeys(state.tab).indexOf(CY().tutorial.firstUpgrade))) : tabRect(panelTabs().findIndex(t => t[0] === CY().upgrades[CY().tutorial.firstUpgrade].tab))), 12 * PANEL.s);
  const L = tutLayout(), b = L.box, n = Math.min(Math.floor(state.game.jjalpjjak), T.hopGoal);
  const sub = ((state.inputMode === "touch" ? st.touch : st.kbm) || st.all).replace("{n}", n).replaceAll("{goal}", T.hopGoal);
  ctx.save();
  ctx.globalAlpha = last ? clamp((T.doneTime - t.t) / 0.5, 0, 1) : 1;
  ctx.fillStyle = "rgba(10,16,32,0.9)";
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 14); ctx.fill();
  ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 14); ctx.stroke();
  const ic = tutHasIcon(t.step), tx = b.x + 18 + (ic ? TUT_ICON_W : 0);
  if (ic) drawTutIcon(ctx, b, t.step);
  txt(ctx, st.title, tx, b.y + 34, 22, COLORS.yellow, "left");
  wrapLines(ctx, sub, b.w - 36 - (ic ? TUT_ICON_W : 0)).slice(0, 3).forEach((ln, i) => txt(ctx, ln, tx, b.y + 62 + i * 20, 15, "rgba(255,255,255,0.9)", "left", "normal"));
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
  const fn = state.phase === "title" ? drawTitleMenu : state.paused ? drawPause : null;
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
  if (state.phase === "playing" && state.game) drawTutorialWorld(ctx);
  ctx.restore();
  // HUD는 플레이 중에만 보여요 (사람 게이지, 업그레이드 버튼과 창도 같이)
  if (state.phase === "playing" && state.game) { drawCycleHUD(ctx); drawScreenPopups(ctx); drawSkillSlots(ctx); drawSticks(ctx); drawGearButton(ctx); drawUpgradeButton(ctx); drawPanel(ctx); drawTutorial(ctx); }
  drawScreens(ctx);
}
