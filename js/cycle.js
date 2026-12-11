"use strict";
// 저장, 경제(가격·구매), 구간과 졸음, 게임의 흐름, 튜토리얼

// ============================================================
// 저장소: localStorage를 못 쓰는 환경(예: data: 주소)에서는 오류 없이 메모리에만 둬요
// ============================================================
const memStore = {};
function storeGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return key in memStore ? memStore[key] : null; }
}
function storeSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { memStore[key] = value; }
}

// ============================================================
// 3단계: 한 판이 끝까지 이어져요 (환생도, 판 초기화도 없어요)
// ============================================================
const CY = () => C.game;
const fmtNum = n => Math.floor(n).toLocaleString("en-US");
// 큰 수는 줄여서 보여 줘요: 1,234,567 → 1.23M, 1,000,000,000 → 1.00B
function fmtBig(n) {
  n = Math.floor(n);
  if (n < 1e6) return n.toLocaleString("en-US");
  const b = n >= 999.5e6, v = b ? n / 1e9 : n / 1e6;
  return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + (b ? "B" : "M");
}
// 인구는 우리말 단위로: 90,000 → 9만, 1,000,000,000 → 10억
function fmtPop(n) {
  n = Math.floor(n);
  const t = v => String(Math.round(v * 100) / 100);
  if (n >= 1e8) return t(n / 1e8) + "억";
  if (n >= 1e4) return t(n / 1e4) + "만";
  return n.toLocaleString("en-US");
}
const fmtTime = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
const hitRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

// ---------- 구간 ----------
const ZONE_END = [];                                   // 구간이 끝나는 누적 인원 (집 1, 단독주택 5, 빌라 20 …)
{ let s = 0; for (const z of C.game.zones) { s += z.people; ZONE_END.push(s); } }
const TOTAL_PEOPLE = ZONE_END[ZONE_END.length - 1];
const zoneStart = i => (i ? ZONE_END[i - 1] : 0);
function zoneIndexOf(asleep) {
  for (let i = 0; i < ZONE_END.length; i++) if (asleep < ZONE_END[i]) return i;
  return ZONE_END.length - 1;
}
const curZone = () => zoneIndexOf(state.game ? state.game.asleep : 0);

// ---------- 저장 (JSON 한 덩어리) ----------
function loadSave() {
  const raw = storeGet(CY().saveKey);
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    if (!d || d.v !== CY().saveVersion) { console.warn("저장 데이터 버전이 달라서 새로 시작해요"); return null; }
    return d;
  } catch (e) {
    console.warn("저장 데이터가 깨져서 새로 시작해요");
    return null;
  }
}

function saveGame() {
  const g = state.game;
  storeSet(CY().saveKey, JSON.stringify({
    v: CY().saveVersion, tutorialDone: state.tutorialDone,
    game: g ? { elapsed: g.elapsed, jjalpjjak: g.jjalpjjak, kulkul: g.kulkul, asleep: g.asleep, gauge: g.gauge, up: g.up, autoOn: g.autoOn, finished: g.finished, buys: g.buys } : null,
  }));
}

function applySave(d) {
  state.tutorialDone = !!d.tutorialDone;
  state.game = null;
  if (d.game) {
    const r = d.game, up = {};
    for (const k in CY().upgrades) up[k] = clamp(((r.up && r.up[k]) | 0), 0, CY().upgrades[k].costs.length);
    state.game = {
      elapsed: +r.elapsed || 0, jjalpjjak: +r.jjalpjjak || 0, kulkul: +r.kulkul || 0,
      asleep: clamp(Math.floor(+r.asleep || 0), 0, TOTAL_PEOPLE), gauge: clamp(Math.round((+r.gauge || 0) * 10) / 10, 0, 99.9),
      up, autoOn: r.autoOn !== false, finished: !!r.finished, buys: Math.max(0, r.buys | 0),
    };
  }
}

// ---------- 규칙과 능력치 ----------
const upLevel = k => (state.game ? state.game.up[k] | 0 : 0);
function applyStats() {
  const U = CY().upgrades, s = state.stats;
  s.moveSpeed = 1 + U.speed.step * upLevel("speed");
  s.carryCapacity = C.carryCapacity + upLevel("carry");
  s.throwRange = 1 + U.range.step * upLevel("range");
  s.hopMult = upLevel("hopUp") ? U.hopUp.values[upLevel("hopUp") - 1] : 1;
  s.batchCoef = upLevel("batch") ? U.batch.values[upLevel("batch") - 1] : 0;
  s.sleepGauge = upLevel("sleepUp") ? U.sleepUp.values[upLevel("sleepUp") - 1] : CY().gaugePerSheep;
  s.autoThrow = upLevel("autoThrow") > 0;
}

// ---------- 경제: 가격, 구매 ----------
function priceMult() { const l = upLevel("discount"); return l ? CY().upgrades.discount.values[l - 1] : 1; }
function upgradeCost(k) {
  const u = CY().upgrades[k], lv = upLevel(k);
  if (lv >= u.costs.length) return null;
  const T = CY().tutorial;
  if (state.tut && k === T.firstUpgrade && lv === 0) return T.firstPrice;      // 튜토리얼 동안 첫 구매는 싸요
  if (u.currency !== "hop") return u.costs[lv];
  const early = state.game.buys < CY().earlyDiscount.count ? CY().earlyDiscount.mult : 1;     // 튜토리얼 직후 몇 번은 싸요
  return Math.ceil(u.costs[lv] * priceMult() * early);
}
const upgradeMoney = k => (CY().upgrades[k].currency === "hop" ? state.game.jjalpjjak : state.game.kulkul);
function canBuyUpgrade(k) { const c = state.game ? upgradeCost(k) : null; return c != null && upgradeMoney(k) >= c; }
function buyUpgrade(k) {
  if (!canBuyUpgrade(k)) return false;
  const g = state.game, c = upgradeCost(k);
  const tutBuy = !!state.tut && k === CY().tutorial.firstUpgrade && g.up[k] === 0;          // 튜토리얼의 첫 구매는 세지 않아요
  if (CY().upgrades[k].currency === "hop") { g.jjalpjjak -= c; if (!tutBuy) g.buys++; } else g.kulkul -= c;
  g.up[k]++;
  state.panelFlash[k] = 0.35;
  applyStats();
  saveGame();
  return true;
}
// 창의 탭(폴짝 / 쿨쿨)에 나오는 업그레이드 목록
const panelKeys = tab => Object.keys(CY().upgrades).filter(k => (CY().upgrades[k].currency === "hop") === (tab === "hop"));

// ---------- 집 ----------
// 집의 화면 x. 하늘·집은 화면에 붙은 벽지라서 카메라가 움직여도 늘 같은 자리예요
function houseX(i) {
  const w = CY().houseWidth, g = CY().houseGap, n = CY().houseCount;
  return C.width / 2 - (n * w + (n - 1) * g) / 2 + i * (w + g);
}

// ---------- 졸음 ----------
// 졸음 게이지를 쌓아요 (%). 100이 차면 사람 1명이 잠들고, 넘친 만큼은 다음 사람으로 이어져요
function addSleep(amount) {
  const g = state.game;
  if (!g || g.finished || state.endingPending || amount <= 0) return;
  g.gauge = Math.round((g.gauge + amount) * 10) / 10;                   // 0.1% 단위로만 쌓아서 소수 오차를 막아요
  if (g.gauge >= 100) {
    const n = Math.floor(g.gauge / 100);
    g.gauge -= n * 100;
    state.gaugeWrap = true;                  // 막대가 100%까지 찼다가 비워져요
    wakeToSleep(n);
  }
}

// ---------- 하늘 집의 창문 ----------
// 창문은 집마다 따로 랜덤으로 켜졌다 꺼져요. 켜진 창문을 누르면 졸음이 조금 차고 한동안 꺼져요
const houseHeight = i => 28 + Math.round(((i * 7) % 5) * 1.5);
function houseWindowLit(i) {
  if (state.time < (state.houseOff[i] || 0)) return false;
  const slot = Math.floor(state.time * 0.3 + hash2(i, 7) * 20);
  return hash2(i, slot) > 0.35;
}
function houseClick(mx, my) {
  const g = state.game;
  if (state.phase !== "playing" || state.paused || !g || g.finished || state.endingPending || state.tut) return false;
  const w = CY().houseWidth;
  for (let i = 0; i < CY().houseCount; i++) {
    const h = houseHeight(i);
    if (!hitRect({ x: houseX(i) - 4, y: C.horizon - h - 4, w: w + 8, h: h + 4 }, mx, my) || !houseWindowLit(i)) continue;
    const W = CY().windowTap, gain = W.gain;
    state.houseOff[i] = state.time + W.offTime[0] + Math.random() * (W.offTime[1] - W.offTime[0]);
    Particles.screenPopup(houseX(i) + w / 2, C.horizon - h - 8, "+" + gain + "%");
    addSleep(gain);
    return true;
  }
  return false;
}

// 사람 n명이 잠들었어요: 쿨쿨 +n, 구간이 바뀌었는지 보고, 모두 잠들면 엔딩으로
function wakeToSleep(n) {
  const g = state.game;
  n = Math.min(n, TOTAL_PEOPLE - g.asleep);
  if (n <= 0) return;
  const before = zoneIndexOf(g.asleep);
  g.asleep += n;
  g.kulkul += n;
  state.panelFlash.kulkul = 0.5;
  for (let i = 0; i < Math.min(n, 3); i++) {                            // 작은 z가 집 위로 떠올라요 (많이 잠들어도 3개까지만)
    const h = Math.floor(Math.random() * CY().houseCount);
    Particles.screenPopup(houseX(h) + CY().houseWidth / 2, C.horizon - 36, "z");
  }
  if (g.asleep >= TOTAL_PEOPLE) {
    g.gauge = 0;
    state.endingPending = true; state.endingTimer = CY().endingDelay;
  } else {
    const after = zoneIndexOf(g.asleep);
    if (after > before) state.zoneToast = { text: CY().zones[after].name, t: 0 };
  }
}

// 울타리를 넘은 양 하나를 처리하는 곳 (규칙은 여기 한 곳에만 있어요). 위에 뜨는 숫자 글자를 돌려줘요
function onSheepCleared(sheep) {
  state.hudBump = 1;
  const g = state.game;
  if (!g || g.finished) return "";                          // 게임이 없을 때(시작 화면 뒤)는 세지 않아요
  const K = CY().sheepKinds[sheep.black ? "black" : sheep.kind] || CY().sheepKinds.normal;
  const n = sheep.batch || 1;                               // 한꺼번에 던진 마리 수 (모아 던지기)
  const hop = CY().hopPerSheep * K.hop * state.stats.hopMult * (1 + state.stats.batchCoef * (n - 1));
  g.jjalpjjak += hop; state.hop += 1;
  addSleep(state.stats.sleepGauge * K.gauge);
  if (hop <= 0) return "0";
  const r = Math.round(hop * 10) / 10;
  return "+" + (Number.isInteger(r) ? r : r.toFixed(1));
}

// ---------- 게임의 흐름 ----------
function newGame() {
  const up = {};
  for (const k in CY().upgrades) up[k] = 0;
  state.game = { elapsed: 0, jjalpjjak: 0, kulkul: 0, asleep: 0, gauge: 0, up, autoOn: true, finished: false, buys: 0 };
  state.saveTimer = 0;
}

function resetWorld() {
  state.sheep = []; state.particles = []; state.popups = []; state.screenPopups = []; state.zoneToast = null; state.houseOff = [];
  state.hop = 0; state.hudBump = 0; state.spawnTimer = 0;
  state.keys = {}; state.paused = false; state.endingPending = false;
}

// fresh: 새 게임, false: 저장된 게임 이어하기. replayTutorial: 새 게임이면 튜토리얼도 다시
function startGame(fresh, replayTutorial) {
  if (fresh || !state.game) newGame();
  if (replayTutorial) state.tutorialDone = false;
  if (state.game.up[CY().tutorial.firstUpgrade] > 0) state.tutorialDone = true;      // 이미 사 봤다면 튜토리얼은 끝난 걸로 봐요
  state.tut = state.tutorialDone ? null : { step: 0, moved: 0, t: 0, px: null, py: null };   // init()보다 먼저 정해야 처음 양이 일반 양으로만 깔려요
  resetWorld();
  state.gaugeShown = state.game.gauge; state.gaugeWrap = false; state.gaugeFlash = 0;
  state.tab = "hop"; state.panelOpen = false;
  applyStats();
  init();
  state.phase = "playing";
  saveGame();
}

function goTitle() {
  if (state.game) saveGame();
  state.tut = null;                     // 이어하기를 누르면 다시 정해져요
  state.panelOpen = false;
  resetWorld(); applyStats(); init();   // 시작 화면 뒤의 들판 (진행 중인 게임이 있어도 양만 새로 뿌려요)
  state.phase = "title";
}

function finishGame() {               // 모두 잠들었어요: 엔딩 (소풍 날)
  const g = state.game;
  g.finished = true;
  state.tutorialDone = true; state.tut = null;
  state.ending = { time: g.elapsed };
  state.endingPending = false; state.paused = false; state.panelOpen = false;
  state.phase = "ending"; state.endingAt = state.time;
  saveGame();
}

// 매 프레임 하는 일: 경과 시간, 엔딩 대기, 자동 저장
function updateCycle(dt) {
  const g = state.game;
  if (!g) return;
  updateTutorial(dt);
  if (!state.endingPending) g.elapsed += dt;
  else { state.endingTimer -= dt; if (state.endingTimer <= 0) finishGame(); }
  // 졸음 막대: 실제 값을 부드럽게 따라가요. 사람이 잠들면 100%까지 차고 반짝인 뒤 비워져요
  if (state.gaugeWrap) {
    state.gaugeShown = Math.min(100, state.gaugeShown + dt * 260);
    if (state.gaugeShown >= 100) { state.gaugeShown = 0; state.gaugeWrap = false; state.gaugeFlash = 0.7; }
  } else {
    state.gaugeShown += (g.gauge - state.gaugeShown) * Math.min(1, dt * 12);
    if (Math.abs(g.gauge - state.gaugeShown) < 0.05) state.gaugeShown = g.gauge;
  }
  state.gaugeFlash = Math.max(0, state.gaugeFlash - dt);
  if (state.zoneToast) { state.zoneToast.t += dt; if (state.zoneToast.t > CY().zoneToastTime) state.zoneToast = null; }
  state.saveTimer += dt;
  if (state.saveTimer >= CY().autoSaveInterval) { state.saveTimer = 0; saveGame(); }
}

// ---------- 튜토리얼: 첫 게임에서 한 번만 ----------
// 단계: 0 이동 → 1 집기 → 2 던지기 → 3 폴짝 모으기 → 4 업그레이드 열기 → 5 스피드 구매 → 6 마무리 문구
const TUT_HOPS = 3, TUT_OPEN = 4, TUT_BUY = 5, TUT_DONE = 6;
const tutLazyOnly = () => !!state.tut && state.tut.step < TUT_OPEN;   // 폴짝을 모으는 동안은 일반 양만 나와요
function skipTutorial() { state.tutorialDone = true; state.tut = null; for (const s of state.sheep) s.frozen = false; saveGame(); }

// 고정된 양 n마리를 플레이어 앞(울타리 쪽)에 놓아요
function placeTutorialSheep(n) {
  const p = state.player, spots = CY().tutorial.sheepSpots;
  for (let i = 0; i < n; i++) {
    const o = spots[i % spots.length];
    const s = new Sheep(Math.min(p.x + o[0], C.fieldBounds.right - 40), p.y + o[1], "normal");
    s.frozen = true;
    state.sheep.push(s);
  }
}
// 남은 폴짝만큼의 고정된 양이 늘 있게 해요 (튕기거나 멀어져도 5개를 못 채우는 일이 없도록)
function tutorialTopUp() {
  const need = Math.max(1, CY().tutorial.hopGoal - Math.floor(state.game.jjalpjjak));
  const have = state.sheep.filter(s => s.frozen && (s.isField() || s.state === "held" || (s.state === "flying" && s.fl && (!s.fl.over || !s.fl.crossed)))).length;   // 아직 울타리를 안 넘은 비행 중인 양도 세요
  if (have < need) placeTutorialSheep(need - have);
}

function updateTutorial(dt) {
  const t = state.tut, g = state.game, p = state.player;
  if (!t || !g || !p) return;
  const T = CY().tutorial;
  if (t.step === 0) {                                              // 이동
    if (t.px != null) t.moved += Math.hypot(p.x - t.px, p.y - t.py);
    t.px = p.x; t.py = p.y;
    if (t.moved >= T.moveDist) t.step = 1;
  } else if (t.step === 1) {                                       // 집기
    if (p.carried.length) t.step = 2;
  } else if (t.step === 2) {                                       // 첫 양 넘기기
    if (state.hop >= 1) t.step = TUT_HOPS;
  } else if (t.step === TUT_HOPS) {                                // 폴짝 모으기
    if (g.jjalpjjak >= T.hopGoal) { t.step = TUT_OPEN; for (const s of state.sheep) s.frozen = false; }   // 고정을 풀어요
  } else if (t.step === TUT_OPEN) {                                // 업그레이드 창 열기
    if (state.panelOpen) t.step = TUT_BUY;
  } else if (t.step === TUT_BUY) {                                 // 스피드 사기
    if (g.up[T.firstUpgrade] > 0) { t.step = TUT_DONE; t.t = 0; state.tutorialDone = true; saveGame(); }
    else if (!state.panelOpen) t.step = TUT_OPEN;                  // 창을 닫으면 다시 열라고 알려요
  } else {                                                         // 마무리 문구를 잠깐 보여 주고 끝
    t.t += dt;
    if (t.t >= T.doneTime) state.tut = null;
  }
}

// ---------- 월드 업데이트 ----------
function update(dt) {
  const player = state.player;
  state.time += dt;
  if (state.phase === "playing" && !state.paused) updateCycle(dt);
  // 패널 반짝임, 화면 팝업
  for (const k in state.panelFlash) state.panelFlash[k] = Math.max(0, state.panelFlash[k] - dt);
  for (const p of state.screenPopups) { p.life += dt; p.y -= 26 * dt; }
  state.screenPopups = state.screenPopups.filter(p => p.life < 1.1);
  player.update(dt);
  updateCamera(dt);
  for (const s of state.sheep) s.update(dt, player);

  // 양끼리 약하게 밀어내기 (들판의 양만)
  const field = state.sheep.filter(s => s.isField());
  for (let i = 0; i < field.length; i++) {
    for (let j = i + 1; j < field.length; j++) {
      const a = field[i], b = field[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d < 34 && d > 0.01) {
        const push = (34 - d) * 0.5 * Math.min(1, dt * 8);
        a.x -= dx / d * push; a.y -= dy / d * push;
        b.x += dx / d * push; b.y += dy / d * push;
      }
    }
  }
  state.sheep = state.sheep.filter(s => !s.dead);

  // 활성 공간 밖의 들판 양은 사라져요
  const act = activeRect();
  // 건너편에 넘어간 양도 같은 규칙이에요. 시야에서 멀어지면 사라져서 내 시야 근처에만 남아요
  state.sheep = state.sheep.filter(s => !(s.isField() || s.state === "landed") || inRect(s.x, s.y, act) || (s.frozen && s.isField()));   // 고정된 양은 멀어져도 안 사라져요

  // 활성 공간 안 양이 최대 수보다 적으면, 시야 밖 ~ 활성 공간 안에서 새 양이 나타나요
  // 어떤 종류를 만들지는 종류별 목표 마릿수에서 모자란 쪽으로 골라요
  const pool = state.sheep.filter(s => s.isField() || s.state === "held" || s.state === "autowalk" ||
    (s.state === "flying" && !s.fl.over));
  const count = pool.length;
  state.spawnTimer -= dt;
  if (tutLazyOnly()) tutorialTopUp();                    // 튜토리얼 초반: 고정된 양만 쓰고 새 양은 안 나와요
  if (!tutLazyOnly() && count < state.stats.maxSheep && state.spawnTimer <= 0) {
    const spot = pickOffscreenSpot();
    if (spot) {
      spawnSheepAt(spot.x, spot.y, pickKindToSpawn(pool));
      state.spawnTimer = C.spawnInterval;
    }
  }

  // 건너편 양 수 상한: 넘치면 가장 오래된 양부터 서서히 사라져요
  const resting = state.sheep.filter(s => s.state === "landed" && !s.leaving);
  if (resting.length > C.landedCap) {
    resting.sort((a, b) => a.landedAt - b.landedAt);
    for (let i = 0; i < resting.length - C.landedCap; i++) resting[i].leaving = true;
  }

  Particles.update(dt);
  state.hudBump = Math.max(0, state.hudBump - dt * 5);
}
