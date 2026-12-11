"use strict";
// 설정값과 공통 도우미 (CONFIG, 색, 터치 조이스틱 값)


// ============================================================
// CONFIG: 모든 수치는 여기서 조정해요
// ============================================================
const CONFIG = {
  font: "'Jua', 'Malgun Gothic', sans-serif",   // 게임 글꼴 한 곳 (fonts/Jua-Regular.ttf, OFL 라이선스). 굵기는 한 가지라서 bold를 쓰지 않아요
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
  batchSpread: 24,         // 여러 마리를 한꺼번에 던질 때 양끼리 벌어지는 간격(px)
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

  // 양 종류별 움직임. 일반 양 = 천천히 돌아다니는 기본 양, 겁 많은 양 = 다가가면 도망
  // (황금 양의 값은 엑셀에 "특히 빠르게 도망"만 있고 숫자가 없어서 임시예요)
  sheepTypes: {
    normal: { speed: 55, fleeRadius: 105, fleeSpeed: 115 },
    timid:  { speed: 60, fleeRadius: 150, fleeSpeed: 210 }, // 시작 이동 속도(200)보다 빨라서 초반엔 못 잡아요
    golden: { speed: 70, fleeRadius: 160, fleeSpeed: 260 }, // 임시
  },

  // ---------- 3단계: 이어지는 한 판 (엑셀 "업그레이드 표"가 원본이에요) ----------
  game: {
    // 졸음 게이지는 %로 세요: 사람 1명 = 100, 양 1마리 = 10 (졸음 게이지 상승량 업그레이드로 늘어요)
    gaugePerSheep: 10,
    hopPerSheep: 1,            // 양 1마리가 주는 폴짝 (기본)
    priceGrowth: 1.15,         // 설치형 아이템을 살 때마다 가격 배율 (설치형은 아직 안 만들었어요)

    // 구간 11개: 재운 사람 수로 열려요. "끝날 때 누적"은 인원을 차례로 더한 값이에요 (엑셀 "구간" 시트)
    zones: [
      { name: "집", people: 1 },
      { name: "단독주택", people: 4 },
      { name: "빌라", people: 15 },
      { name: "아파트", people: 80 },
      { name: "아파트 단지", people: 900 },
      { name: "동네", people: 9000 },
      { name: "도시", people: 90000 },
      { name: "대도시", people: 900000 },
      { name: "나라", people: 9000000 },
      { name: "대륙", people: 90000000 },
      { name: "세계", people: 900000000 },
    ],
    blackZone: 4,              // 검은 양이 나오기 시작하는 구간 (아파트 단지)
    goldenZone: 6,             // 황금 양이 나오기 시작하는 구간 (도시)

    // 양 종류별로 폴짝과 졸음 게이지가 기본의 몇 배인지 (엑셀 "양 종류" 시트)
    sheepKinds: {
      normal: { hop: 1,  gauge: 1 },
      timid:  { hop: 2,  gauge: 2 },       // 양 2마리와 같아요
      golden: { hop: 10, gauge: 10 },      // 양 10마리와 같아요 (게이지 +100%)
      black:  { hop: 0,  gauge: 0 },       // 폴짝 0, 졸음 0 (콤보가 끊기는 효과는 콤보를 만들 때 넣어요)
    },
    timidRatio: [0, 0.075, 0.15, 0.225, 0.30], // 겁 많은 양 비율: 스피드 0~4단계 (시작은 0%, 엑셀은 5%/12.5%/20%/25%/30%. docs/06 참고)
    blackRatio: 0.08,          // 검은 양: 모든 양에 붙는 속성
    goldenRatio: 0,            // 황금 양 비율: 엑셀에 아직 숫자가 없어요 (0이면 안 나와요)
    autoSheepChance: 0,        // 알아서 넘어가는 양 확률: 처음 0%이고 올리는 업그레이드는 엑셀에 숫자가 없어요

    // 업그레이드 (엑셀 "업그레이드" 시트). costs/effects는 단계마다 하나씩이에요. base는 레벨 0(안 샀을 때)의 값 설명이에요
    // currency: "hop"(폴짝) | "kulkul"(쿨쿨). 폴짝으로 사는 것은 쿨쿨 "가격 할인"이 곱해져요
    // 업그레이드 창의 탭. 업그레이드마다 tab으로 어느 탭에 들어갈지 정해요 (화면 순서 = 아래에 적힌 순서)
    // 강화: 수치를 올려요 / 스킬: 켜고 쓰는 능력 / 업그레이드가 없는 탭은 화면에서 숨겨요 (탭이 하나뿐이면 탭 줄도 숨겨요)
    // 설치형이 들어오면 "설치"(도구를 사서 설치, 최대 n개)와 "설치 강화"(설치한 도구 성능) 탭을 여기에 추가해요
    // 한 탭에 6칸(3열 × 2줄)이 보이고, 더 많으면 스크롤해요
    tabs: [{ id: "boost", name: "강화" }, { id: "skill", name: "스킬" }],
    upgrades: {
      speed:  { name: "스피드", tab: "boost", base: "이동 200px/s", baseNum: 200, nums: [230, 260, 290, 320], currency: "hop", step: 0.15, costs: [20, 50, 120, 300],
                effects: ["이동 230px/s", "이동 260px/s", "이동 290px/s", "이동 320px/s"],
                desc: "이동 속도가 빨라져요." },
      carry:  { name: "운반", tab: "boost", base: "한 번에 1마리", baseNum: 1, nums: [2, 3], currency: "hop", costs: [30, 120],
                effects: ["한 번에 2마리", "한 번에 3마리"],
                desc: "한 번에 들 수 있는 양이 늘어요." },
      range:  { name: "던지기 거리", tab: "boost", base: "거리 75px", baseNum: 75, nums: [86, 98, 109], currency: "hop", step: 0.15, costs: [25, 75, 200],
                effects: ["거리 86px", "거리 98px", "거리 109px"],
                desc: "양을 더 멀리 던져요." },
      batch:  { name: "모아 던지기", tab: "boost", base: "계수 0", currency: "hop", costs: [60, 180, 540], values: [0.10, 0.15, 0.20],  // 마리당 폴짝 × (1 + 계수 × (마리 수 − 1))
                effects: ["계수 0.10 (5마리 ×1.4)", "계수 0.15 (5마리 ×1.6)", "계수 0.20 (5마리 ×1.8)"],
                desc: "든 양을 한꺼번에 던지면 마리당 폴짝이 늘어요." },
      autoThrow: { name: "자동 던지기", tab: "skill", base: "없음", currency: "kulkul", costs: [8], effects: ["ON/OFF 스킬 해금"],
                desc: "양을 가득 들면 알아서 울타리 쪽으로 던져요. R 키나 오른쪽 스위치로 ON/OFF를 바꿔요." },   // 엑셀·명세는 폴짝 8이었는데 쿨쿨로 바꿨어요
      hopUp:  { name: "폴짝 증가", tab: "boost", base: "폴짝 ×1", currency: "hop", costs: [30, 100, 300, 900, 2700], values: [1.3, 1.6, 1.9, 2.2, 2.5],
                effects: ["폴짝 ×1.3", "폴짝 ×1.6", "폴짝 ×1.9", "폴짝 ×2.2", "폴짝 ×2.5"],
                desc: "양 1마리를 넘길 때 얻는 폴짝이 늘어요." },
      sleepUp:  { name: "졸음 상승량", tab: "boost", base: "양 1마리 10%", baseNum: 10, nums: [13, 16, 19, 22, 25], currency: "kulkul", costs: [2, 4, 8, 16, 32], values: [13, 16, 19, 22, 25],  // 양 1마리가 채우는 게이지(%)
                  effects: ["양 1마리 13%", "양 1마리 16%", "양 1마리 19%", "양 1마리 22%", "양 1마리 25%"],
                  desc: "양 1마리가 채우는 졸음 게이지가 늘어요." },
      discount: { name: "가격 할인", tab: "boost", base: "가격 ×1", currency: "kulkul", costs: [3, 9, 27], values: [0.85, 0.7, 0.55],
                  effects: ["가격 ×0.85", "가격 ×0.7", "가격 ×0.55"],
                  desc: "폴짝으로 사는 업그레이드가 싸져요. 쿨쿨 가격은 그대로예요." },
    },

    // 하늘의 집 창문: 켜진 창문을 누르면 졸음이 조금 차고, 그 창문은 한동안 꺼져요
    windowTap: { gain: 0.1, offTime: [6, 12], slotTime: 4, litChance: 0.08 },   // gain: 한 번에 차는 졸음(%), offTime: 누른 뒤 꺼져 있는 시간(초) [최소, 최대]
                                                                               // slotTime: 창문이 켜지고 꺼질지 새로 정하는 간격(초), litChance: 그때 켜질 확률 (낮을수록 짧게, 가끔만 켜져요)
    // 왼쪽 아래 쿨타임 스킬 칸. 지속 시간과 쿨타임 숫자가 엑셀에 없어서, 지금은 잠긴 칸만 보여 줘요
    skills: [
      { id: "dash", name: "대시", key: "1" }, { id: "accel", name: "가속", key: "2" },
      { id: "bubble", name: "양 방울", key: "3" }, { id: "faint", name: "기절잠", key: "4" },
    ],
    houseCount: 10, houseWidth: 24, houseGap: 5,   // 하늘에 늘어놓는 집: 구간 진행도를 10칸으로 보여 줘요
    endingDelay: 0.8,          // 마지막 사람이 잠든 뒤 엔딩 시작까지(초)
    endingLockTime: 1.2,       // 엔딩에서 이 시간(초) 동안은 다음 화면 입력을 받지 않아요
    zoneToastTime: 2.6,        // 새 구간 안내가 떠 있는 시간(초)

    // 첫 판에서 한 번만 나오는 튜토리얼: 이동 → 집기 → 던지기 → 폴짝 모으기 → 업그레이드 열기 → 스피드 구매
    tutorial: {
      hopGoal: 5,              // 폴짝을 이만큼 모으면 업그레이드 안내로 넘어가요 (그때까지 일반 양 5마리만 있어요)
      firstUpgrade: "speed",   // 튜토리얼에서 사 보는 업그레이드
      firstPrice: 5,           // 튜토리얼 동안 그 업그레이드의 가격
      doneTime: 2.5,           // 마지막 문구가 떠 있는 시간(초)
      // 시작할 때 고정해 두는 양(hopGoal마리)의 자리: 플레이어 시작 위치 기준 [dx, dy]. 업그레이드를 열기 전까지 안 움직여요
      sheepSpots: [[120, -90], [200, -30], [140, 50], [230, 110], [270, -110]],
      steps: [
        { title: "다가가서 양을 잡아요", kbm: "방향키로 화살표 양한테 이동해요. 가까이 가면 저절로 잡혀요", touch: "조이스틱으로 화살표 양한테 이동해요. 가까이 가면 저절로 잡혀요" },
        { title: "울타리 너머로 던져요", kbm: "울타리 방향으로 마우스를 옮기고 좌클릭해요. 노란 원 쪽으로 던지면 돼요", touch: "오른쪽 조이스틱을 울타리 쪽으로 밀었다 놓으면 던져요" },
        { title: "폴짝을 모아요", all: "양이 울타리를 넘을 때마다 폴짝이 쌓이고 위쪽 졸음 막대가 차요.\n양 {goal}마리를 넘겨 {goal}폴짝을 모아봅시다 ({n} / {goal})" },
        { title: "업그레이드를 열어요", all: "오른쪽 위 업그레이드 버튼을 눌러 봐요" },
        { title: "스피드를 사요", all: "스피드 아이콘을 눌러 고르고, 한 번 더 누르면 사요. 폴짝 {goal}개로 사면 더 빨리 움직여요" },
        { title: "잘했어요!", all: "졸음 막대가 다 차면 사람이 잠들고 쿨쿨이 하나 생겨요. 모두를 재워 보세요" },
      ],
    },

    saveKey: "hop-hop-sheep:save",
    saveVersion: 2,
    autoSaveInterval: 5,       // 자동 저장 간격(초)
  },
};

const C = CONFIG;
const COLORS = {
  ground: "#1a2740", sky: "#18204a",
  wood: "#c9b38a", woodDark: "#9c8865",
  sheep: "#f4f1ea", sheepFace: "#2a2440",
  sheepTimid: "#dcebfa",                             // 겁 많은 양: 거의 흰색에 가까운 연한 하늘색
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
