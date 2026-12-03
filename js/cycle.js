"use strict";
// 저장, 경제(가격·구매), 사람과 졸음, 판의 흐름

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
// 2단계 사이클 모드: 사람 10명 재우기 → 엔딩 → 환생(영구 스킬) → 다시
// ============================================================
const CY = () => C.cycle;
const fmtNum = n => Math.floor(n).toLocaleString("en-US");
const fmtTime = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
const hitRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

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
  const m = state.meta, r = state.run;
  storeSet(CY().saveKey, JSON.stringify({
    v: CY().saveVersion, kulkul: m.kulkul, perm: m.perm, cycles: m.cycles, bestTime: m.bestTime,
    run: r ? {
      elapsed: r.elapsed, jjalpjjak: r.jjalpjjak, owned: r.owned, autoAcc: r.autoAcc, upgrades: r.upgrades,
      gauges: state.people.map(p => p.gauge),
    } : null,
  }));
}

function applySave(d) {
  const m = state.meta;
  m.kulkul = d.kulkul | 0;
  m.perm = Object.assign({ sleep: 0, discount: 0, start: 0 }, d.perm);
  m.cycles = d.cycles | 0;
  m.bestTime = d.bestTime == null ? null : +d.bestTime;
  state.run = null;
  if (d.run) {
    const r = d.run, n = CY().devices.length;
    state.run = {
      elapsed: +r.elapsed || 0, jjalpjjak: +r.jjalpjjak || 0,
      owned: CY().devices.map((_, i) => (r.owned && r.owned[i]) | 0),
      autoAcc: CY().devices.map((_, i) => +(r.autoAcc && r.autoAcc[i]) || 0),
      upgrades: { speed: (r.upgrades && r.upgrades.speed) | 0, carry: (r.upgrades && r.upgrades.carry) | 0, range: (r.upgrades && r.upgrades.range) | 0 },
    };
    state.people = CY().people.map((need, i) => {
      const g = clamp(+(r.gauges && r.gauges[i]) || 0, 0, need);
      return { need, gauge: g, asleep: g >= need };
    });
  }
}

// ---------- 규칙과 능력치 ----------
function applyStats() {
  const up = state.run ? state.run.upgrades : { speed: 0, carry: 0, range: 0 };
  const u = CY().upgrades;
  state.stats.moveSpeed = 1 + u.speed.step * up.speed;
  state.stats.carryCapacity = C.carryCapacity + u.carry.step * up.carry;
  state.stats.throwRange = 1 + u.range.step * up.range;
}

// ---------- 경제: 가격, 해금, 구매 ----------
function priceMult() { return 1 - CY().perm.discount.per * state.meta.perm.discount; }
function sleepMult() { return 1 + CY().perm.sleep.per * state.meta.perm.sleep; }
function deviceOpen(i) { return i <= state.meta.perm.start || state.run.owned[i - 1] >= CY().unlockCount; }
function deviceCost(i) { return Math.ceil(CY().devices[i].cost * Math.pow(CY().priceGrowth, state.run.owned[i]) * priceMult()); }
function upgradeCost(k) {
  const u = CY().upgrades[k], lv = state.run.upgrades[k];
  return lv >= u.max ? null : Math.ceil(u.costs[lv] * priceMult());
}
function canBuyDevice(i) { return !!state.run && deviceOpen(i) && state.run.jjalpjjak >= deviceCost(i); }
function canBuyUpgrade(k) { const c = state.run ? upgradeCost(k) : null; return c != null && state.run.jjalpjjak >= c; }
function permCost(k) { const p = CY().perm[k], lv = state.meta.perm[k]; return lv >= p.max ? null : p.costs[lv]; }
function canBuyPerm(k) { const c = permCost(k); return c != null && state.meta.kulkul >= c; }

function buyDevice(i) {
  if (!canBuyDevice(i)) return false;
  state.run.jjalpjjak -= deviceCost(i);
  state.run.owned[i]++;
  state.panelFlash["d" + i] = 0.35;
  saveGame();
  return true;
}
function buyUpgrade(k) {
  if (!canBuyUpgrade(k)) return false;
  state.run.jjalpjjak -= upgradeCost(k);
  state.run.upgrades[k]++;
  state.panelFlash["u" + k] = 0.35;
  applyStats();
  saveGame();
  return true;
}
function buyPerm(k) {
  if (!canBuyPerm(k)) return false;
  state.meta.kulkul -= permCost(k);
  state.meta.perm[k]++;
  state.panelFlash["p" + k] = 0.35;
  saveGame();
  return true;
}
function autoRate() { return CY().devices.reduce((s, d, i) => s + (state.run ? state.run.owned[i] : 0) * d.rate, 0); }

// ---------- 사람과 졸음 ----------
// 집의 화면 x. 하늘·집은 화면에 붙은 벽지라서 카메라가 움직여도 늘 같은 자리예요
function houseX(i) {   // 화면 가운데에 가로로 늘어놓아요
  const w = CY().houseWidth, g = CY().houseGap, n = CY().people.length;
  return C.width / 2 - (n * w + (n - 1) * g) / 2 + i * (w + g);
}
function asleepCount() { return state.people.filter(p => p.asleep).length; }

// 졸음 쌓기: 앞 사람부터 차고 넘친 만큼은 다음 사람으로 이어져요. 음수면(검은 양) 지금 채우는 사람의 졸음이 내려가요
function addSleep(amount) {
  const ppl = state.people;
  if (amount < 0) {
    const p = ppl.find(q => !q.asleep);          // 잠든 사람은 다시 깨지 않고, 0 아래로는 안 내려가요
    if (p) p.gauge = Math.max(0, p.gauge + amount);
    return;
  }
  let left = amount;
  for (let i = 0; i < ppl.length && left > 1e-9; i++) {
    const p = ppl[i];
    if (p.asleep) continue;
    const take = Math.min(left, p.need - p.gauge);
    p.gauge += take; left -= take;
    if (p.gauge >= p.need - 1e-9) { p.gauge = p.need; fallAsleep(i); }
  }
  if (!state.endingPending && state.phase === "playing" && ppl.length && ppl.every(p => p.asleep)) {
    state.endingPending = true; state.endingTimer = CY().endingDelay;
  }
}

function fallAsleep(i) {
  state.people[i].asleep = true;
  state.meta.kulkul += 1;                         // 사람이 잠들 때마다 쿨쿨 +1
  state.panelFlash.kulkul = 0.5;
  Particles.screenPopup(houseX(i) + CY().houseWidth / 2, C.horizon - 36, "z");
}

// 울타리를 넘은 양 하나를 처리하는 곳 (규칙은 여기 한 곳에만 있어요). 직접 던진 양이 해당돼요
function onSheepCleared(sheep) {
  state.hudBump = 1;
  if (!state.run) return;                          // 판이 없을 때(시작 화면 뒤)는 세지 않아요
  state.run.jjalpjjak += 1; state.hop += 1;
  addSleep(sheep.black ? -CY().blackPenalty : sleepMult());
}

// 자동 수단이 넘긴 양 하나. 실제 양을 쓰지 않고 연출만 보여 줘요 (검은 양은 넘기지 않아요)
function onAutoCleared() {
  state.run.jjalpjjak += 1; state.hop += 1;
  addSleep(sleepMult());
  if (state.autoFx.length < CY().autoFxCap) {
    const v = viewRect();
    state.autoFx.push({ t: 0, dur: 0.5, x0: C.fenceX - 40, x1: C.fenceX + 45, y: rand(v.top + 40, v.bottom - 40) });
  }
}

// ---------- 판의 흐름 ----------
const makePeople = () => CY().people.map(need => ({ need, gauge: 0, asleep: false }));
function newRun() {
  state.run = {
    elapsed: 0, jjalpjjak: 0,
    owned: CY().devices.map(() => 0), autoAcc: CY().devices.map(() => 0),
    upgrades: { speed: 0, carry: 0, range: 0 },
  };
  state.people = makePeople();
  state.saveTimer = 0;
}

function resetWorld() {
  state.sheep = []; state.particles = []; state.popups = []; state.autoFx = []; state.screenPopups = [];
  state.hop = 0; state.hudBump = 0; state.spawnTimer = 0;
  state.keys = {}; state.paused = false; state.endingPending = false;
}

function startCycle(fresh) {          // fresh: 새 판(환생 뒤), false: 저장된 판 이어하기
  if (fresh || !state.run) newRun();
  resetWorld();
  state.tab = "devices"; state.panelOpen = false;
  applyStats();
  init();
  state.phase = "playing";
  saveGame();
}

function goTitle() {
  if (state.run) saveGame();
  state.panelOpen = false;
  resetWorld(); applyStats(); init();   // 시작 화면 뒤의 들판 (진행 중인 판이 있어도 양만 새로 뿌려요)
  state.phase = "title";
}

function openSkills(from) { state.skillsFrom = from; state.phase = "skills"; }

function finishRun() {                // 10명이 모두 잠들었어요: 기록을 남기고 엔딩으로
  const t = state.run.elapsed, m = state.meta;
  const isNew = m.bestTime == null || t < m.bestTime;
  m.cycles += 1;
  if (isNew) m.bestTime = t;
  state.ending = { time: t, best: m.bestTime, newRecord: isNew, cycle: m.cycles, kulkul: CY().people.length };
  state.run = null;                   // 진행 중인 판 저장은 지워요 (쿨쿨, 회차, 기록만 남아요)
  state.endingPending = false; state.paused = false; state.panelOpen = false;
  state.phase = "ending"; state.endingAt = state.time;
  saveGame();
}

// 사이클 모드에서 매 프레임 하는 일: 경과 시간, 자동 수단, 엔딩 대기, 자동 저장
function updateCycle(dt) {
  const r = state.run;
  if (!r) return;
  if (!state.endingPending) {
    r.elapsed += dt;                                      // 클리어 시간은 마지막 사람이 잠든 순간에 멈춰요
    CY().devices.forEach((d, i) => {
      if (!r.owned[i]) return;
      r.autoAcc[i] += r.owned[i] * d.rate * dt;           // 초당 값은 소수라서 쌓아 두고 1이 넘을 때마다 처리해요
      while (r.autoAcc[i] >= 1 && !state.endingPending) { r.autoAcc[i] -= 1; onAutoCleared(); }
    });
  } else {
    state.endingTimer -= dt;
    if (state.endingTimer <= 0) finishRun();
  }
  state.saveTimer += dt;
  if (state.saveTimer >= CY().autoSaveInterval) { state.saveTimer = 0; saveGame(); }
}

function update(dt) {
  const player = state.player;
  state.time += dt;
  if (state.phase === "playing" && !state.paused) updateCycle(dt);
  // 패널 반짝임, 자동 연출, 화면 팝업
  for (const k in state.panelFlash) state.panelFlash[k] = Math.max(0, state.panelFlash[k] - dt);
  for (const f of state.autoFx) f.t += dt / f.dur;
  state.autoFx = state.autoFx.filter(f => f.t < 1);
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
  state.sheep = state.sheep.filter(s => !(s.isField() || s.state === "landed") || inRect(s.x, s.y, act));

  // 활성 공간 안 양이 최대 수보다 적으면, 시야 밖 ~ 활성 공간 안에서 새 양이 나타나요
  // 어떤 종류를 만들지는 종류별 목표 마릿수에서 모자란 쪽으로 골라요
  const pool = state.sheep.filter(s => s.isField() || s.state === "held" ||
    (s.state === "flying" && !s.fl.over));
  const count = pool.length;
  state.spawnTimer -= dt;
  if (count < state.stats.maxSheep && state.spawnTimer <= 0) {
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
