"use strict";
// 캔버스, 입력, 메인 루프, 시작

// ============================================================
// 캔버스, 입력, 루프
// ============================================================
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
let viewScale = 1;

// 화면 비율에 맞춰요: 짧은 쪽을 720으로 두고 긴 쪽을 기기 비율대로 늘려요 (너무 극단적인 비율만 여백을 둬요)
function resize() {
  const iw = window.innerWidth, ih = window.innerHeight;
  const a = clamp(iw / ih, 0.42, 2.6);
  if (a >= 1) { C.height = 720; C.width = Math.round(720 * a); }
  else { C.width = 720; C.height = Math.round(720 / a); }
  const s = Math.min(iw / C.width, ih / C.height);
  const dpr = window.devicePixelRatio || 1;
  canvas.style.width = C.width * s + "px";
  canvas.style.height = C.height * s + "px";
  canvas.width = Math.round(C.width * s * dpr);
  canvas.height = Math.round(C.height * s * dpr);
  viewScale = canvas.width / C.width;
  layoutScreen();
}
window.addEventListener("resize", resize);

const GAME_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", ]);
const MENU_KEYS = { Digit1: 0, Numpad1: 0, Digit2: 1, Numpad2: 1 };
window.addEventListener("keydown", e => {
  const code = e.code, ph = state.phase, confirm = code === "Enter" || code === "Space";
  setInputMode("kbm");
  if (code === "Escape") {                       // 일시정지 / 한 화면 뒤로
    e.preventDefault();
    if (e.repeat) return;
    if (ph === "playing") {
      if (state.paused) state.paused = false;
      else if (state.panelOpen) state.panelOpen = false;       // 열린 창부터 닫아요
      else state.paused = true;
    } else if (ph === "title" && state.confirmNew) state.confirmNew = false;
    return;
  }
  if (ph === "title") {
    if (state.confirmNew) {                        // 확인 창: 1 새로 시작, 2 취소 (Enter와 Space는 받지 않아요)
      e.preventDefault();
      if (!e.repeat && (code === "Digit1" || code === "Numpad1")) { state.confirmNew = false; startGame(true, true); }
      else if (!e.repeat && (code === "Digit2" || code === "Numpad2")) state.confirmNew = false;
      return;
    }
    if (code in MENU_KEYS) { e.preventDefault(); const it = menuItems()[MENU_KEYS[code]]; if (it) runMenu(it.id); }
    else if (confirm) { e.preventDefault(); if (!e.repeat) runMenu(menuItems()[0].id); }
    return;
  }
  if (ph === "ending") { if (confirm) { e.preventDefault(); if (!e.repeat && endingReady()) goTitle(); } return; }
  if (state.paused) { if (code === "Enter" && !e.repeat) state.paused = false; return; }
  // 업그레이드 창: Tab으로 열고 닫기, Q / E로 탭 바꾸기(닫혀 있으면 같이 열려요)
  if (code === "Tab") { e.preventDefault(); if (!e.repeat) togglePanel(); return; }
  if (code === "KeyQ") { state.tab = panelTabs()[0][0]; state.panelSel = null; state.panelScroll = 0; state.panelOpen = true; return; }
  if (code === "KeyE") {                              // 탭이 둘 이상이면 두 번째 탭, 하나뿐이면 목록 맨 아래
    state.panelSel = null; state.panelOpen = true;
    if (panelTabs()[1]) { state.tab = panelTabs()[1][0]; state.panelScroll = 0; } else state.panelScroll = panelMaxScroll();
    return;
  }
  if (code === "KeyR") { if (!e.repeat) toggleAutoThrow(); return; }          // 자동 던지기 ON/OFF (산 뒤에)
  if (GAME_KEYS.has(code)) e.preventDefault();
  state.keys[code] = true;
});
window.addEventListener("keyup", e => { state.keys[e.code] = false; });
window.addEventListener("blur", () => {
  state.keys = {};
  if (state.player.mouseDown) state.player.onMouseUp();
});

// 마우스: 화면 좌표를 논리 좌표(C.width x C.height)로 변환
function updateMouse(e) {
  const r = canvas.getBoundingClientRect();
  state.mouse.x = (e.clientX - r.left) / r.width * C.width;
  state.mouse.y = (e.clientY - r.top) / r.height * C.height;
}
// 입력 모드는 마지막에 쓴 입력으로 정해져요: 손가락/펜이면 터치, 마우스나 키보드면 키마
function setInputMode(mode) {
  if (state.inputMode === mode || state.modeLocked) return;
  state.inputMode = mode;
  state.player.touchCancel();
  if (mode === "touch") state.keys = {};
}
// 조이스틱: 손가락 위치를 -1~1 범위의 밀린 정도로 바꿔요
function setStick(k, e) {
  const r = canvas.getBoundingClientRect(), s = STICK[k];
  let dx = ((e.clientX - r.left) / r.width * C.width - s.x) / s.r;
  let dy = ((e.clientY - r.top) / r.height * C.height - s.y) / s.r;
  const m = Math.hypot(dx, dy);
  if (m > 1) { dx /= m; dy /= m; }
  sticks[k].x = dx; sticks[k].y = dy;
}
window.addEventListener("pointermove", e => {
  if (e.pointerType === "mouse") setInputMode("kbm");
  updateMouse(e);
  for (const k of ["move", "aim"]) if (sticks[k].id === e.pointerId) setStick(k, e);
  const d = state.panelDrag;                          // 업그레이드 목록 끌기 (조금 움직이면 스크롤, 그대로 떼면 눌림)
  if (d && d.id === e.pointerId) {
    const dy = state.mouse.y - d.y0;
    if (Math.abs(dy) > 10) d.moved = true;
    if (d.moved) state.panelScroll = clamp(d.s0 - dy / PANEL.s, 0, panelMaxScroll());
  }
});
canvas.addEventListener("wheel", e => {               // PC: 휠로 업그레이드 목록 스크롤
  if (!state.panelOpen || state.phase !== "playing" || state.paused) return;
  updateMouse(e);
  if (!hitRect(WIN, pmx(), pmy())) return;
  e.preventDefault();
  panelScrollBy(e.deltaY / PANEL.s * 0.6);
}, { passive: false });
canvas.addEventListener("pointerdown", e => {
  setInputMode(e.pointerType !== "mouse" ? "touch" : "kbm");
  const touch = state.inputMode === "touch";       // 모드를 직접 골랐다면 마우스도 손가락처럼 쓸 수 있어요
  if (e.pointerType !== "mouse") { try { canvas.setPointerCapture(e.pointerId); } catch (_) {} }
  updateMouse(e);
  const ph = state.phase, left = e.button === 0;
  const framed = ph === "title" || state.paused;        // 1280x720 틀로 그린 화면은 틀 안 좌표로 판정해요
  const mx = state.mouse.x - (framed ? UI.ox : 0), my = state.mouse.y - (framed ? UI.oy : 0);
  if (ph === "title") {
    if (!left) return;
    if (state.confirmNew) {
      if (hitRect(confirmRect(0), mx, my)) { state.confirmNew = false; startGame(true, true); }
      else if (hitRect(confirmRect(1), mx, my)) state.confirmNew = false;
      return;
    }
    menuItems().forEach((it, i) => { if (hitRect(menuRect(i), mx, my)) runMenu(it.id); });
    return;
  }
  if (ph === "ending") { if (left && endingReady()) goTitle(); return; }
  if (state.paused) {
    if (left) {
      if (hitRect(pauseRect(0), mx, my)) state.paused = false;
      else if (hitRect(pauseRect(1), mx, my)) goTitle();
      else if (hitRect(MODE_TOGGLE, mx, my)) chooseInputMode(state.inputMode === "touch" ? "kbm" : "touch");
      else if (hitRect(CONTROLS_TOGGLE, mx, my)) toggleControls();
    }
    return;
  }
  if (tutSkipHit(mx, my)) { if (left) skipTutorial(); return; }       // 튜토리얼 건너뛰기
  // 버튼과 열린 창 위의 클릭은 게임 입력이 아니에요
  if (hitRect(SET_BTN, mx, my)) { if (left) { state.paused = true; state.player.touchCancel(); } return; }
  if (hitRect(UPG_BTN, mx, my)) { if (left) togglePanel(); return; }
  if (state.panelOpen && hitRect(WIN, pmx(), pmy())) { if (left) state.panelDrag = { id: e.pointerId, y0: state.mouse.y, s0: state.panelScroll, moved: false, mx: pmx(), my: pmy() }; return; }
  if (left && houseClick(mx, my)) return;            // 하늘 집의 켜진 창문을 눌렀어요
  if (touch) {                                       // 조이스틱을 잡아요 (두 손가락으로 둘 다 동시에 가능)
    if (!left) return;
    for (const k of ["move", "aim"]) {
      const s = STICK[k];
      if (sticks[k].id === null && Math.hypot(mx - s.x, my - s.y) <= s.r * STICK.zone) { sticks[k].id = e.pointerId; setStick(k, e); break; }
    }
    return;
  }
  if (left) state.player.onMouseDown();
  else if (e.button === 2) state.player.onRightClick();
});
function pointerEnd(e) {
  const d = state.panelDrag;
  if (d && d.id === e.pointerId) { state.panelDrag = null; if (!d.moved && e.type === "pointerup") panelClick(d.mx, d.my); return; }
  const p = state.player, playing = state.phase === "playing" && !state.paused;
  if (state.inputMode === "touch") {
    for (const k of ["move", "aim"]) {
      if (sticks[k].id !== e.pointerId) continue;
      if (k === "aim" && playing && e.type === "pointerup") p.aimStickUp();
      sticks[k].id = null; sticks[k].x = 0; sticks[k].y = 0;
    }
    p.aiming = false;
    return;
  }
  if (e.button !== 0 || e.type === "pointercancel") return;
  if (playing) p.onMouseUp();
  else { p.mouseDown = false; p.aiming = false; p.needRelease = false; }      // 화면이 바뀌었다면 던지지 않고 정리만 해요
}
window.addEventListener("pointerup", pointerEnd);
window.addEventListener("pointercancel", pointerEnd);

// 클릭할 수 있는 곳 위에서는 손가락 커서
function updateCursor() {
  const ph = state.phase, framed = ph === "title" || state.paused;
  const mx = state.mouse.x - (framed ? UI.ox : 0), my = state.mouse.y - (framed ? UI.oy : 0);
  let p = false;
  if (ph === "title") p = state.confirmNew ? [0, 1].some(i => hitRect(confirmRect(i), mx, my)) : menuItems().some((_, i) => hitRect(menuRect(i), mx, my));
  else if (state.paused) p = [0, 1].some(i => hitRect(pauseRect(i), mx, my)) || hitRect(MODE_TOGGLE, mx, my) || hitRect(CONTROLS_TOGGLE, mx, my);
  else if (ph === "playing")
    p = tutSkipHit(mx, my) || hitRect(UPG_BTN, mx, my) || hitRect(SET_BTN, mx, my) || (state.panelOpen && (hitRect(WIN_CLOSE, pmx(), pmy()) ||
      (hasTabs() && panelTabs().some((_, i) => hitRect(tabRect(i), pmx(), pmy()))) || panelKeys(state.tab).some((k, i) => panelHit(i, pmx(), pmy()) || (k === "autoThrow" && upLevel("autoThrow") > 0 && inView(pmy()) && hitRect(panelSwitch(i), pmx(), pmy())))));
  canvas.style.cursor = p ? "pointer" : "default";
}

// 탭이 가려지거나 닫힐 때 저장
document.addEventListener("visibilitychange", () => { if (document.hidden && state.game) saveGame(); });
window.addEventListener("pagehide", () => { if (state.game) saveGame(); });
canvas.addEventListener("contextmenu", e => e.preventDefault());

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 20); // dt 클램프 (음수가 되지 않게도 막아요)
  last = now;
  // 시작·결과·엔딩 화면에서는 양만 가볍게 움직이고, 플레이어는 키 입력을 받지 않아요. 일시정지 중에는 아무것도 안 움직여요
  const keys = state.keys;
  if (state.phase !== "playing" || state.paused) state.keys = {};
  if (!state.paused) update(dt);
  state.keys = keys;
  updateCursor();
  ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  render(ctx);
  requestAnimationFrame(frame);
}

if (document.fonts) document.fonts.load(`20px ${C.font}`);   // 글꼴을 미리 불러와요 (매 프레임 그리니까 로드되면 바로 바뀌어요)
state.showControls = storeGet("hop-hop-sheep:controls") === "1";
{ const m = storeGet("hop-hop-sheep:input"); if (m === "kbm" || m === "touch") { state.inputMode = m; state.modeLocked = true; } }
{ const sv = loadSave(); if (sv) applySave(sv); }   // 저장된 영구 스킬, 쿨쿨, 진행 중인 판을 불러와요
applyStats();
resize();                                          // 화면 크기를 먼저 정해야 처음 카메라와 양 배치가 맞아요
init();
requestAnimationFrame(frame);
