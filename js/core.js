"use strict";
// 게임 상태, 파티클, 공통 움직임 보조

// ============================================================
// 게임 상태 (그리기와 분리)
// ============================================================
const state = {
  time: 0,           // 경과 시간(초)
  hop: 0,            // 폴짝 카운터
  hudBump: 0,
  phase: "title",    // 게임 단계: "title"(시작 화면) → "playing"(플레이) → "ending"(엔딩) → 다시 "title"
  player: null,
  sheep: [],
  particles: [],     // 흙먼지
  popups: [],        // 숫자 팝업
  spawnTimer: 0,
  keys: {},
  // 업그레이드로 바뀔 값들. 지금은 기본값 고정
  stats: { throwRange: 1, maxSheep: C.maxSheep, carrySpeedRatio: C.carrySpeedRatio, moveSpeed: 1, carryCapacity: C.carryCapacity,
           hopMult: 1, batchCoef: 0, sleepGauge: C.game.gaugePerSheep, autoThrow: false },
  cam: { x: 0, y: 0 },       // 카메라 왼쪽 위 모서리(월드 좌표). 시야 = (cam.x, cam.y) 에서 1280x720
  mouse: { x: 900, y: 440 }, // 논리 좌표(1280x720)의 커서(또는 손가락) 위치
  inputMode: "kbm",          // "kbm"(키보드+마우스) | "touch"(터치). 마지막에 쓴 입력으로 자동 전환돼요

  // ---------- 3단계: 이어지는 한 판 ----------
  paused: false,            // 일시정지 메뉴가 떠 있는지
  confirmNew: false,        // 시작 화면에서 "새 게임" 확인 창이 떠 있는지
  game: null,                // 진행 중인 게임 { elapsed, jjalpjjak, kulkul, asleep, gauge, up{}, autoOn, finished }. 없으면 null
  tutorialDone: false,       // 튜토리얼을 마쳤는지 (저장돼요)
  tut: null,                 // 튜토리얼 진행 { step, moved, t }. 안 하는 중이면 null
  tab: "boost",              // 업그레이드 창 탭 (CONFIG.game.tabs의 id)
  panelScroll: 0,            // 업그레이드 목록을 스크롤한 만큼 (창 안쪽 좌표)
  panelDrag: null,           // 목록을 끌고 있는 손가락/마우스
  panelOpen: false,          // 업그레이드 창이 열려 있는지 (열어도 게임은 계속 돌아가요)
  panelFlash: {},            // 구매한 줄이 반짝이는 시간
  panelSel: null,            // 터치에서 한 번 눌러 설명을 열어 둔 업그레이드 (한 번 더 누르면 사요)
  screenPopups: [],          // 화면 좌표 팝업(집의 z)
  houseOff: [],              // 누른 집 창문이 다시 켜질 수 있는 시간 (집마다)
  zoneToast: null,           // 새 구간 안내 { text, t }
  endingPending: false, endingTimer: 0, endingAt: 0, ending: null,
  saveTimer: 0,
  showControls: false,       // 아래 조작법 안내 바를 보일지 (일시정지 메뉴에서 켜고 꺼요)
  gaugeShown: 0, gaugeWrap: false, gaugeFlash: 0,   // 졸음 막대 연출: 화면에 보이는 값, 100%를 채우고 비우는 중인지, 반짝임
};

// ============================================================
// Particles: 흙먼지와 숫자 팝업
// ============================================================
const Particles = {
  dust(x, y, n = 1, spread = 1) {
    for (let i = 0; i < n; i++) {
      state.particles.push({
        x: x + rand(-4, 4) * spread, y: y + rand(-2, 2),
        vx: rand(-25, 25) * spread, vy: rand(-30, -8),
        life: 0, max: rand(0.35, 0.6), r: rand(1.5, 3),
      });
    }
  },
  popup(x, y, text) {
    state.popups.push({ x, y, text, life: 0, max: 0.8 });
  },
  screenPopup(x, y, text) {       // 화면 좌표 팝업 (집에서 떠오르는 z)
    state.screenPopups.push({ x, y, text, life: 0 });
  },
  update(dt) {
    for (const p of state.particles) {
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 40 * dt;
    }
    state.particles = state.particles.filter(p => p.life < p.max);
    for (const p of state.popups) { p.life += dt; p.y -= 50 * dt; }
    state.popups = state.popups.filter(p => p.life < p.max);
  },
  drawDust(ctx) {
    const top = viewRect().top;
    for (const p of state.particles) {
      if (p.y < top) continue; // 지평선 위(하늘)에는 흙먼지가 안 보여요
      const a = 1 - p.life / p.max;
      ctx.fillStyle = `rgba(200,205,225,${0.5 * a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.6 + 0.6 * (1 - a)), 0, Math.PI * 2); ctx.fill();
    }
  },
  drawPopups(ctx) {
    ctx.textAlign = "center";
    ctx.font = `26px ${C.font}`;
    for (const p of state.popups) {
      const k = p.life / p.max;
      const pop = k < 0.2 ? 0.6 + k / 0.2 * 0.6 : 1.2 - (k - 0.2) * 0.25;
      ctx.save();
      ctx.globalAlpha = 1 - Math.max(0, (k - 0.5) / 0.5);
      ctx.translate(p.x, p.y); ctx.scale(pop, pop);
      ctx.fillStyle = COLORS.yellow;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
  },
};

// ============================================================
// 공통: 통통 튀기 / 찌그러짐 / 기울기 보조
// ============================================================
function updateMotion(e, dt, vx, vy, maxSpeed) {
  const spd = Math.hypot(vx, vy);
  const frac = clamp(spd / maxSpeed, 0, 1.5);
  e.spd = spd;
  e.walkPhase += dt * (6 + 10 * frac) * (spd > 5 ? 1 : 0);
  e.bob = spd > 5 ? Math.abs(Math.sin(e.walkPhase)) * (2 + 4 * Math.min(frac, 1)) : 0;
  const targetTilt = clamp(vx / maxSpeed, -1, 1) * (10 * Math.PI / 180);
  e.tilt += (targetTilt - e.tilt) * Math.min(1, dt * 12);
  e.squash += (0 - e.squash) * Math.min(1, dt * 11);
  // 달릴 때 흙먼지
  e.dustTimer -= dt;
  if (spd > maxSpeed * 0.6 && e.dustTimer <= 0 && e.h === 0) {
    Particles.dust(e.x, e.y, 1);
    e.dustTimer = 0.09;
  }
}
