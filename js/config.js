"use strict";
// 설정값과 공통 도우미 (CONFIG, 색, 터치 조이스틱 값)


// ============================================================
// CONFIG: 모든 수치는 여기서 조정해요
// ============================================================
const CONFIG = {
  width: 1280, height: 720,
  fenceX: 640,
  horizon: 150,           // 지평선(화면 y). 그 위는 하늘과 집 배경이에요. 위아래로 움직여도 안 변해요
  hillSink: 52,            // 지평선을 넘은 양이 이만큼(px) 더 가면 완전히 가라앉아 안 보여요 (양 키 정도)
  // 들판은 왼쪽·위·아래로 끝이 없어요. 오른쪽은 울타리까지예요
  fieldBounds: { left: -Infinity, right: 600, top: -Infinity, bottom: Infinity },
  // 건너편은 위·아래로 끝이 없고, 오른쪽만 막혀 있어요
  landBounds:  { left: 670, right: 1240, top: -Infinity, bottom: Infinity },

  playerSpeed: 200,        // px/s (시작 값. 스피드 업그레이드를 3~4번 하는 걸 전제로 잡은 값이에요)
  carrySpeedRatio: 0.5,    // 양을 들었을 때 속도 배율 (기본값). '힘' 업그레이드로 1에 가깝게 올라가요
  pickupRadius: 48,
  touchRadius: 28,         // 이 거리 안으로 스치면 자동으로 잡아요
  grabCooldown: 0.6,       // 던지거나 내려놓은 뒤 자동 잡기를 쉬는 시간(초)

  throwDist: 75,           // 던지는 거리(px). 늘 최대 사거리로 던져요. 업그레이드로 늘릴 기본값
  throwDuration: 0.45,     // 비행 시간(초)
  fenceClearHeight: 45,    // 울타리를 지나는 순간 이 높이(px)보다 낮으면 울타리에 부딪혀 튕겨요 (말뚝 높이 34)
  throwArcHeight: 60,      // 최고 높이(px). 힘과 상관없이 늘 같아요
  bounceZone: 45,          // 울타리 앞 이 거리 안에 떨어지면 튕겨요(px)
  bounceDist: 70,          // 튕겨서 되돌아오는 거리(px)
  bounceHeight: 35,        // 튕길 때 포물선 최고 높이(px)
  bounceDuration: 0.4,     // 튕겨서 돌아오는 시간(초)
  aimDots: 14,            // 점선 점 개수
  throwStartHeight: 50,    // 던지는 순간 양의 높이(머리 위에서 출발)
  carryHeight: 58,         // 든 양의 높이
  carryCapacity: 1,        // 한 번에 들 수 있는 양 수 (기본값). 업그레이드로 늘릴 값이에요
  carryStackGap: 22,       // 여러 마리를 들 때 양끼리 쌓이는 간격(px)

  landedCap: 20,           // 건너편에 머무는 양의 최대 수. 넘으면 가장 오래된 양이 사라져요
  // 활성 공간: 시야(화면)에 좌우로 이만큼 더한 영역. 이 밖의 양은 사라지고,
  // 시야 밖~활성 공간 안에서 새 양이 나타나요
  activeMargin: 250,       // 시야 사방(좌우·위아래)으로 더하는 거리(px)
  maxSheep: 20,            // 활성 공간 안 양의 최대 수 (업그레이드로 늘릴 기본값)
  spawnInterval: 0.15,     // 양이 모자랄 때 새 양이 나타나는 간격(초)
  spawnAheadChance: 0.8,   // 걷고 있을 때 새 양이 걷는 방향 앞쪽에서 나타날 확률 (서 있으면 골고루)
  spawnAheadDepth: 350,    // 앞쪽에서 나타날 때 시야 바깥으로 이만큼(px) 안에서 골라요 (activeMargin 이하)
  initInViewRatio: 0.8,    // 시작할 때 시야 안에 두는 양의 비율. 나머지는 시야 밖 활성 공간

  speedStep: 0.15,         // 스피드 업그레이드 한 번에 오르는 배수 (스피드 단계 계산용)

  sheepTypes: {
    lazy:    { speed: 55, fleeRadius: 105, fleeSpeed: 115 },
    timid:   { speed: 60, fleeRadius: 150, fleeSpeed: 210 }, // 시작 이동 속도(200)보다 빨라서 초반엔 못 잡아요
    spinner: { speed: 70, fleeRadius: 100, fleeSpeed: 165 },
  },

  // ---------- 2단계: 사이클 모드 (사람 10명 재우기 → 엔딩 → 환생) ----------
  // 수치는 경제 시뮬레이션으로 맞췄어요: 첫 판 약 8분, 영구 스킬을 사면 여섯째 판은 첫 판의 절반
  cycle: {
    autoFxCap: 12,            // 자동으로 넘어가는 양 연출 동시 최대 수
    priceGrowth: 1.15,         // 수단을 살 때마다 가격 배율
    unlockCount: 10,           // 이전 수단을 이만큼 사면 다음 수단이 열려요
    blackPenalty: 3,           // 검은 양을 넘기면 내려가는 졸음
    blackRatio: 0.08,          // 검은 양 비율 (종류가 아니라 양에 붙는 속성)
    lazyToSpinner: [0.6, 0.4], // 겁 많은 양을 뺀 나머지 중 느긋한 : 빙글빙글
    timidRatio: [0.05, 0.20, 0.30], // 겁 많은 양 비율: 스피드 단계 0 / 2 / 4번 (사이는 직선)
    endingDelay: 0.8,          // 마지막 사람이 잠든 뒤 엔딩 시작까지(초)
    endingLockTime: 1.2,       // 엔딩에서 이 시간(초) 동안은 다음 화면 입력을 받지 않아요

    people: [400, 550, 700, 850, 1100, 1400, 1700, 2100, 2500, 3500], // 사람별 고민(필요한 졸음), 합계 14,800
    houseWidth: 24, houseGap: 5, gaugeHeight: 4,

    devices: [
      { id: "throw",    name: "던지기", rate: 0.5, cost: 15 },
      { id: "seesaw",   name: "시소",   rate: 2.5, cost: 120 },
      { id: "sling",    name: "새총",   rate: 10,  cost: 700 },
      { id: "catapult", name: "투석기", rate: 40,  cost: 5000 },
    ],
    upgrades: {
      speed: { name: "스피드",      max: 4, step: 0.15, costs: [40, 100, 250, 600], desc: "이동 속도 +15%" },
      carry: { name: "운반",        max: 2, step: 1,    costs: [80, 300],           desc: "한 번에 드는 양 +1" },
      range: { name: "던지기 거리", max: 3, step: 0.15, costs: [60, 180, 500],       desc: "던지는 거리 +15%" },
    },
    perm: {
      sleep:    { name: "졸음 상승량", max: 5, per: 0.3,  costs: [2, 3, 4, 5, 6], desc: "양 한 마리가 채우는 졸음 +30%" },
      discount: { name: "가격 할인",   max: 3, per: 0.15, costs: [3, 5, 8],       desc: "수단과 강화 가격 -15%" },
      start:    { name: "시작 해금",   max: 3, per: 1,    costs: [4, 7, 10],      desc: "처음부터 열려 있는 수단 +1단계" },
    },

    // 첫 판에서 한 번만 나오는 튜토리얼: 이동 → 집기 → 던지기 → 폴짝 모으기 → 업그레이드 열기 → 던지기 구매
    tutorial: {
      moveDist: 150,           // 이동 단계를 넘기는 데 필요한 이동 거리(px)
      hopGoal: 5,              // 폴짝을 이만큼 모으면 업그레이드 안내로 넘어가요 (그때까지 느긋한 양만 나와요)
      firstPrice: 5,           // 튜토리얼 동안 첫 던지기의 가격
      // 시작할 때 고정해 두는 양(hopGoal마리)의 자리: 플레이어 시작 위치 기준 [dx, dy]. 업그레이드를 열기 전까지 안 움직여요
      sheepSpots: [[120, -90], [200, -30], [140, 50], [230, 110], [270, -110]],
      doneTime: 2.5,           // 마지막 문구가 떠 있는 시간(초)
      steps: [
        { title: "움직여 보세요", kbm: "방향키 또는 W A S D 키로 움직여요", touch: "왼쪽 조이스틱으로 움직여요" },
        { title: "양을 잡아요", kbm: "화살표가 가리키는 양에게 다가가서 잡아요. 가까이서 클릭해도 잡혀요", touch: "화살표가 가리키는 양에게 다가가면 저절로 잡혀요" },
        { title: "울타리 너머로 던져요", kbm: "마우스를 꾹 눌러 조준하고, 떼면 던져요", touch: "오른쪽 조이스틱을 밀었다 놓으면 던져요" },
        { title: "폴짝을 모아요", all: "울타리를 넘긴 양마다 폴짝이 1개씩 쌓여요 ({n} / {goal})" },
        { title: "업그레이드를 열어요", kbm: "오른쪽 위 버튼을 눌러요 (Tab 키도 돼요)", touch: "오른쪽 위 버튼을 눌러요" },
        { title: "던지기를 사요", all: "폴짝 {goal}개로 던지기를 사면 양이 저절로 넘어가요" },
        { title: "잘했어요!", all: "이제 양이 알아서 넘어가요. 폴짝을 모아 더 사 보세요" },
      ],
    },

    saveKey: "hop-hop-sheep:save",
    saveVersion: 1,
    autoSaveInterval: 5,       // 자동 저장 간격(초)
  },
};

const C = CONFIG;
const COLORS = {
  ground: "#1a2740", sky: "#18204a",
  wood: "#c9b38a", woodDark: "#9c8865",
  sheep: "#f4f1ea", sheepFace: "#2a2440",
  skin: "#f2d2b4", body: "#7aa7e8",
  house: "#2a2f52", window: "#f5c451",
  white: "#ffffff", yellow: "#f5c451", gray: "#8a93a8",
  sheepBlack: "#4a4566", sheepBlackFace: "#0f0c18", // 검은 양: 어두운 몸 + 더 어두운 얼굴 + 흰 눈
  windowOff: "#161a33", navy: "#2a2f52",
};

// ---------- 유틸 ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 마우스의 월드 좌표 (화면 좌표 + 카메라)
// 터치 모드 조작 값 (논리 좌표 px)
const TOUCH = { chestY: 30, doubleTap: 0.35 };
// 가상 조이스틱 (터치 모드): 왼쪽은 이동, 오른쪽은 던질 방향 (밀었다 놓으면 던지기)
const STICK = { move: { x: 170, y: 596, r: 72 }, aim: { x: 1110, y: 596, r: 72 },   // 위치는 화면 크기에 맞춰 layoutScreen()이 정해요
   knob: 30, dead: 0.15, min: 0.4, zone: 1.35 };
const sticks = { move: { id: null, x: 0, y: 0 }, aim: { id: null, x: 0, y: 0 } };   // x, y: -1~1 (밀린 정도)
const mouseWorld =() => ({ x: state.mouse.x + state.cam.x, y: state.mouse.y + state.cam.y });
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
