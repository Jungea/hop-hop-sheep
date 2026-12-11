"use strict";
// 플레이어, 양, 월드 업데이트

// ============================================================
// Player
// ============================================================
class Player {
  constructor() {
    this.x = 300; this.y = 440;
    this.vx = 0; this.vy = 0;
    this.dir = 1;
    this.carried = [];        // 든 양들 (맨 뒤가 맨 위, 던질 때 맨 위부터 나가요)
    this.mouseDown = false;
    this.needRelease = false; // 집을 때 누른 클릭은 한 번 떼야 충전이 시작돼요
    this.aiming = false;      // 좌클릭을 누르고 조준 중
    this.walkPhase = 0; this.bob = 0; this.tilt = 0; this.squash = 0;
    this.dustTimer = 0; this.spd = 0; this.h = 0;
    this.grabCooldown = 0;
    this.lastTap = -9;        // 터치: 오른쪽 조이스틱을 마지막으로 탭한 시각 (두 번 탭 내려놓기)
  }

  // 던질 방향 벡터. 키마: 커서 쪽 / 터치: 오른쪽 조이스틱을 민 쪽
  aimVector() {
    if (state.inputMode === "touch") return { x: sticks.aim.x, y: sticks.aim.y };
    const m = mouseWorld();
    return { x: m.x - this.x, y: m.y - this.y };
  }

  // 맨 위에 든 양 (없으면 null). 던지기, 내려놓기, 조준은 이 양을 써요
  get carry() { return this.carried.length ? this.carried[this.carried.length - 1] : null; }

  // 현재 조준 정보. 점선과 실제 비행이 같은 식을 쓴다
  // 방향은 마우스 커서 쪽, 거리는 누른 시간(힘)에 비례해요
  aim(vec) {
    const v = vec || this.aimVector();
    let dx = v.x, dy = v.y;
    let d = Math.hypot(dx, dy);
    if (d < 0.001) { dx = 1; dy = 0; d = 1; }
    const dist = C.throwDist * state.stats.throwRange;
    let ex = this.x + dx / d * dist;
    let ey = this.y + dy / d * dist;
    if (ex > C.fenceX) {
      // 울타리 바로 너머까지 그대로 허용해서 포물선이 갑자기 튀지 않게 해요
      ex = clamp(ex, C.fenceX + 6, C.landBounds.right);
      ey = clamp(ey, C.landBounds.top, C.landBounds.bottom);
      // 울타리를 지나는 순간 양이 말뚝보다 낮으면 울타리에 부딪혀요 (뚫고 지나가지 않게)
      const t = (C.fenceX - this.x) / (ex - this.x);
      const hAtFence = 4 * C.throwArcHeight * t * (1 - t) + C.throwStartHeight * (1 - t);
      if (hAtFence < C.fenceClearHeight) {
        ey = lerp(this.y, ey, t);
        ex = C.fenceX - 6;
      }
    } else {
      // 울타리에 못 미치면 울타리 바로 앞까지 허용해요 (들판 경계 600보다 조금 더 앞)
      ex = clamp(ex, C.fieldBounds.left, C.fenceX - 6);
      ey = clamp(ey, C.fieldBounds.top, C.fieldBounds.bottom);
    }
    return {
      sx: this.x, sy: this.y, ex, ey,
      H: C.throwArcHeight,
      dur: C.throwDuration,
      h0: C.throwStartHeight,
      over: ex > C.fenceX,
    };
  }

  // 좌클릭 누름: 빈손이면 가까운 양 집기, 양을 들었으면 힘 모으기 시작
  onMouseDown() {
    if (this.mouseDown) return;
    this.mouseDown = true;
    if (!this.carry) {
      let best = null, bd = C.pickupRadius;
      for (const s of state.sheep) {
        if (!s.pickable()) continue;
        const d = Math.hypot(s.x - this.x, s.y - this.y);
        if (d <= bd) { bd = d; best = s; }
      }
      if (best) this.grab(best);
      return;
    }
    if (!this.needRelease) this.aiming = true;
  }

  // 좌클릭 뗌: 모은 힘만큼 커서 방향으로 던지기
  onMouseUp() {
    this.mouseDown = false;
    if (this.needRelease) { this.needRelease = false; return; }
    if (!this.aiming || !this.carry) { this.aiming = false; return; }
    this.throwCarried();
  }

  // 우클릭: 조준 중이면 조준만 취소(양은 계속 들고 있어요), 아니면 그 자리에 내려놓기
  onRightClick() {
    if (!this.carry) return;
    if (this.aiming) {
      this.aiming = false;
      this.needRelease = this.mouseDown; // 좌클릭을 뗄 때 던지지 않게
      return;
    }
    this.putDown();
  }

  // ---------- 터치 모드 ----------
  // 오른쪽 조이스틱을 뗌: 충분히 밀었다면 그 방향으로 던지기. 살짝 탭이면 두 번 탭 내려놓기 확인
  aimStickUp() {
    const mag = Math.hypot(sticks.aim.x, sticks.aim.y);
    if (this.carry && mag >= STICK.min) {
      this.throwCarried();
    } else if (mag < STICK.min) {
      const now = performance.now() / 1000;
      if (now - this.lastTap < TOUCH.doubleTap) { this.lastTap = -9; this.putDown(); }
      else this.lastTap = now;
    }
    this.aiming = false;
  }

  // 취소 (화면이 바뀌거나 포커스를 잃었을 때): 던지지 않고 정리
  touchCancel() {
    this.aiming = false;
    for (const k of ["move", "aim"]) { sticks[k].id = null; sticks[k].x = 0; sticks[k].y = 0; }
  }

  // 맨 위 양을 그 자리에 내려놓기
  putDown() {
    if (!this.carry) return;
    const sheep = this.carry;
    sheep.state = "idle"; sheep.timer = rand(0.6, 1.5);
    sheep.x = this.x + this.dir * 14; sheep.y = this.y + 4;
    sheep.squash = 0.7; sheep.stun = 0.3;
    Particles.dust(sheep.x, sheep.y, 3, 1.2);
    this.release();
  }

  // 맨 위 양을 손에서 놓아요 (던졌거나 내려놓았을 때)
  release() {
    this.carried.pop();
    this.aiming = false;
    this.grabCooldown = C.grabCooldown; // 놓자마자 다시 잡히지 않게
  }

  // 든 양을 전부 한꺼번에 던져요 (모아 던지기). 한꺼번에 던진 마리 수가 많을수록 마리당 폴짝이 늘어요
  throwCarried(vec) {
    const list = this.carried.slice().reverse(), n = list.length;
    if (!n) return;
    const a = this.aim(vec), b0 = a.over ? C.landBounds : C.fieldBounds;
    list.forEach((sh, i) => {
      const off = (i - (n - 1) / 2) * C.batchSpread;                  // 위아래로 조금씩 벌려서 던져요
      sh.throwFrom({ ...a, ey: clamp(a.ey + off, b0.top, b0.bottom) });
      sh.batch = n;
    });
    this.squash = -0.6;
    this.carried = [];
    this.aiming = false;
    this.grabCooldown = C.grabCooldown;
  }

  // 양 집기 (클릭 또는 스치기)
  grab(sheep) {
    const wasEmpty = this.carried.length === 0;
    this.carried.push(sheep);
    sheep.state = "held";
    sheep.squash = 0.8;
    this.squash = 0.5;
    // 빈손에서 클릭으로 집었다면 그 클릭은 한 번 떼야 조준이 시작돼요. 이미 들고 조준 중에 더 집은 건 영향 없어요
    if (wasEmpty) this.needRelease = this.mouseDown;
    Particles.dust(sheep.x, sheep.y, 3, 1.2);
  }

  update(dt) {
    const k = state.keys;
    let ix = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    let iy = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0);
    // 터치: 왼쪽 조이스틱(밀린 만큼 속도). 키보드 입력이 있으면 키가 우선이에요
    let analog = false;
    if (state.inputMode === "touch" && sticks.move.id !== null && !(ix || iy)) {
      const sm = Math.hypot(sticks.move.x, sticks.move.y);
      if (sm > STICK.dead) { ix = sticks.move.x; iy = sticks.move.y; analog = true; }
    }
    // 오른쪽 조이스틱을 충분히 밀고 있으면 조준 중 (양을 들었을 때만)
    if (state.inputMode === "touch") {
      this.aiming = !!this.carry && sticks.aim.id !== null && Math.hypot(sticks.aim.x, sticks.aim.y) >= STICK.min;
    }
    const len = Math.hypot(ix, iy);
    if (analog) { if (len > 1) { ix /= len; iy /= len; } }
    else if (len > 0) { ix /= len; iy /= len; } // 대각선 정규화
    const maxSpeed = C.playerSpeed * state.stats.moveSpeed * (this.carry ? state.stats.carrySpeedRatio : 1);
    const ease = Math.min(1, dt * 14);
    this.vx += (ix * maxSpeed - this.vx) * ease;
    this.vy += (iy * maxSpeed - this.vy) * ease;
    this.x = clamp(this.x + this.vx * dt, C.fieldBounds.left, C.fieldBounds.right);
    this.y = clamp(this.y + this.vy * dt, C.fieldBounds.top, C.fieldBounds.bottom);
    if (ix !== 0) this.dir = ix > 0 ? 1 : -1;
    // 스치면 자동으로 잡기: 들 수 있는 양 수가 남아 있으면 계속 더 집어요
    this.grabCooldown = Math.max(0, this.grabCooldown - dt);
    if (this.carried.length < state.stats.carryCapacity && this.grabCooldown <= 0) {
      for (const s of state.sheep) {
        if (s.pickable() && Math.hypot(s.x - this.x, s.y - this.y) <= C.touchRadius) { this.grab(s); break; }
      }
    }
    // 자동 던지기: 가득 들었고 울타리를 넘길 거리면 알아서 던져요 (사서 ON일 때만)
    if (state.stats.autoThrow && state.phase === "playing" && state.game && state.game.autoOn &&
        this.carried.length >= state.stats.carryCapacity && this.grabCooldown <= 0 && this.aim({ x: 1, y: 0 }).over) {
      this.throwCarried({ x: 1, y: 0 });
    }
    // 양을 든 동안: 키마는 커서 쪽, 터치는 던질 방향(조준 중일 때만)을 바라봐요
    if (this.carry && this.aiming) this.dir = this.aimVector().x >= 0 ? 1 : -1;
    else if (this.carry && state.inputMode === "kbm") this.dir = mouseWorld().x >= this.x ? 1 : -1;
    updateMotion(this, dt, this.vx, this.vy, C.playerSpeed);
  }

  drawShadow(ctx) {
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath(); ctx.ellipse(this.x, this.y + 1, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  }

  draw(ctx) {
    const sx = 1 + 0.3 * this.squash, sy = 1 - 0.3 * this.squash;
    const sw = Math.sin(this.walkPhase) * (this.spd > 5 ? 1 : 0);
    ctx.save();
    ctx.translate(this.x, this.y - this.bob);
    ctx.rotate(this.tilt);
    ctx.scale(sx, sy);
    ctx.lineCap = "round";
    // 다리
    ctx.strokeStyle = "#4a6aa8"; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-5, -14); ctx.lineTo(-5 + sw * 6, 0);
    ctx.moveTo(5, -14); ctx.lineTo(5 - sw * 6, 0);
    ctx.stroke();
    // 몸통
    ctx.fillStyle = COLORS.body;
    ctx.beginPath(); ctx.roundRect(-10, -36, 20, 24, 7); ctx.fill();
    // 팔
    ctx.strokeStyle = COLORS.skin; ctx.lineWidth = 4;
    ctx.beginPath();
    if (this.carry) {
      ctx.moveTo(-10, -30); ctx.lineTo(-9, -52);
      ctx.moveTo(10, -30); ctx.lineTo(9, -52);
    } else {
      ctx.moveTo(-10, -30); ctx.lineTo(-12, -18 + sw * 5);
      ctx.moveTo(10, -30); ctx.lineTo(12, -18 - sw * 5);
    }
    ctx.stroke();
    // 머리
    ctx.fillStyle = COLORS.skin;
    ctx.beginPath(); ctx.arc(0, -45, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLORS.sheepFace;
    ctx.beginPath(); ctx.arc(this.dir * 3.5, -46, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawAim(ctx) {
    if (!this.carry || !this.aiming) return;
    const a = this.aim();
    const col = a.over ? COLORS.yellow : COLORS.gray;
    ctx.fillStyle = col;
    for (let i = 1; i <= C.aimDots; i++) {
      const t = i / C.aimDots;
      const pt = arcPoint(a, t);
      ctx.beginPath(); ctx.arc(pt.x, pt.y - pt.h, i === C.aimDots ? 0 : 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(a.ex, a.ey, 14, 6, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

// 점선과 실제 비행이 공유하는 포물선 식
function arcPoint(a, t) {
  return {
    x: lerp(a.sx, a.ex, t),
    y: lerp(a.sy, a.ey, t),
    h: 4 * a.H * t * (1 - t) + a.h0 * (1 - t),
  };
}

// ============================================================
// Sheep
// ============================================================
const SHEEP_KINDS = ["normal", "timid", "golden"];   // 검은 양과 알아서 넘어가는 양은 종류가 아니라 양에 붙는 속성이에요

class Sheep {
  constructor(x, y, kind) {
    this.kind = kind;
    this.cfg = C.sheepTypes[kind];
    this.x = x; this.y = y; this.h = 0;
    this.vx = 0; this.vy = 0;
    this.dir = Math.random() < 0.5 ? -1 : 1;
    this.state = "idle";
    this.timer = rand(0.5, 2);
    this.angle = rand(0, Math.PI * 2);
    this.stun = 0;
    this.walkPhase = rand(0, 6); this.bob = 0; this.tilt = 0; this.squash = 0;
    this.dustTimer = 0; this.spd = 0; this.spin = 0; this.alpha = 1;
    this.fl = null;
    this.rest = 0; this.moving = false; this.leaving = false; this.landedAt = 0; this.fade = 0;
    this.breath = rand(0, 6);
    this.black = false;     // 검은 양: 넘겨도 폴짝과 졸음이 0이에요 (아파트 단지 구간부터 나와요). 성격은 그대로예요
    this.auto = false;      // 알아서 넘어가는 양: 도망 안 가고 울타리까지 걸어가 혼자 넘어가요
    this.batch = 1;         // 한꺼번에 던진 마리 수 (모아 던지기)
    this.fear = false;      // 겁 많은 양이 다가오는 사람 때문에 떨고 있는지
    this.frozen = false;    // 튜토리얼 초반: 도망가지도 돌아다니지도 않고 제자리에 서 있어요
  }

  pickable() {
    return (this.state === "idle" || this.state === "wander" || this.state === "flee");
  }

  isField() {
    return this.state === "idle" || this.state === "wander" || this.state === "flee";
  }

  throwFrom(a) {
    this.state = "flying";
    this.fl = { ...a, t: 0, crossed: false };
    this.x = a.sx; this.y = a.sy; this.h = a.h0;
    this.spin = 0; this.squash = -0.5;
  }

  update(dt, player) {
    this.breath += dt * 2;
    let vx = 0, vy = 0;
    const fb = C.fieldBounds;

    if (this.state === "held") {
      this.x = player.x; this.y = player.y + 0.5;
      // 여러 마리를 들면 머리 위로 차곡차곡 쌓여요
      this.h = C.carryHeight + player.carried.indexOf(this) * C.carryStackGap + player.bob * 0.5;
      this.dir = player.dir;
      this.vx = this.vy = 0;
      updateMotion(this, dt, 0, 0, 100);
      return;
    }

    if (this.state === "flying") {
      const f = this.fl;
      f.t = Math.min(1, f.t + dt / f.dur);
      const p = arcPoint(f, f.t);
      this.x = p.x; this.y = p.y; this.h = p.h;
      this.dir = f.ex >= f.sx ? 1 : -1; // 왼쪽으로 날아가면(튕김 포함) 왼쪽을 봐요
      this.spin += dt * 9 * this.dir;
      if (!f.crossed && this.x > C.fenceX) {
        f.crossed = true;
        const gain = onSheepCleared(this);
        if (gain) Particles.popup(C.fenceX, this.y - this.h - 20, gain);
      }
      if (f.t >= 1) this.land();
      return;
    }

    if (this.state === "landed") {
      // 건너편 양: 상한을 넘으면 가장 오래된 양이 서서히 사라지고, 아니면 돌아다녀요
      this.h = 0;
      const lb = C.landBounds;
      if (this.leaving) {
        this.fade += dt;
        this.alpha = Math.max(0, 1 - this.fade / 0.6);
        if (this.fade >= 0.6) this.dead = true;
      } else if (this.rest > 0) {
        this.rest -= dt;
      } else {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.moving = !this.moving;
          this.timer = this.moving ? rand(1.5, 3.5) : rand(1, 3);
          this.angle = rand(0, Math.PI * 2);
        }
        if (this.moving) {
          vx = Math.cos(this.angle) * this.cfg.speed;
          vy = Math.sin(this.angle) * this.cfg.speed;
        }
      }
      this.x += vx * dt; this.y += vy * dt;
      // 울타리 쪽으로 못 돌아와요. 울타리 바로 너머에 떨어진 양은 천천히 밀려 나와요
      let hit = false;
      if (this.x < lb.left) { this.x = Math.min(lb.left, this.x + 120 * dt); if (this.x >= lb.left) hit = true; }
      if (this.x > lb.right) { this.x = lb.right; hit = true; }
      if (hit && this.moving) {
        // 오른쪽 끝에 닿으면 안쪽(건너편 가운데 쪽)으로 방향 전환. 위아래는 끝이 없어요
        const cx = (lb.left + lb.right) / 2;
        this.angle = Math.atan2(rand(-60, 60), cx - this.x) + rand(-0.6, 0.6);
      }
      if (Math.abs(vx) > 1) this.dir = vx > 0 ? 1 : -1;
      updateMotion(this, dt, vx, vy, this.cfg.speed);
      return;
    }

    if (this.state === "autowalk") {
      // 알아서 넘어가는 양: 도망 안 가고 울타리까지 걸어가 혼자 폴짝 넘어가요
      this.h = 0; this.dir = 1;
      this.x += this.cfg.speed * 1.3 * dt;
      if (this.x >= C.fenceX - 60) this.throwFrom({ sx: this.x, sy: this.y, ex: C.fenceX + 50, ey: this.y, H: C.throwArcHeight, dur: 0.6, h0: 0, over: true });
      updateMotion(this, dt, this.cfg.speed * 1.3, 0, this.cfg.speed);
      return;
    }

    // ---- 들판의 양: idle / wander / flee ----
    this.h = 0;
    this.stun = Math.max(0, this.stun - dt);
    const dxp = this.x - player.x, dyp = this.y - player.y;
    const dp = Math.hypot(dxp, dyp);
    this.fear = this.kind === "timid" && !this.frozen && dp < this.cfg.fleeRadius * 1.6;   // 다가오면 부들부들 떨다가 도망가요
    const fleeing = this.stun <= 0 &&
      dp < this.cfg.fleeRadius * (this.state === "flee" ? 1.15 : 1);

    if (this.stun > 0) {
      // 놀라서 잠깐 멈춤
    } else if (this.frozen) {
      this.state = "idle";                                  // 고정된 양: 가까이 가도 도망가지 않아요
    } else if (fleeing) {
      this.state = "flee";
      let ax = dxp / (dp || 1), ay = dyp / (dp || 1);
      if (dp === 0) { ax = -1; ay = 0; }
      // 구석에 몰리면 옆으로 빠져나가기
      const m = 28;
      let blockedX = false;
      if ((this.x < fb.left + m && ax < 0) || (this.x > fb.right - m && ax > 0)) {
        blockedX = true;
        ax = 0;
        ay = ay === 0 ? (this.y < player.y ? -1 : 1) : Math.sign(ay);
      }
      if ((this.y < fb.top + m && ay < 0) || (this.y > fb.bottom - m && ay > 0)) {
        ay = 0;
        if (ax === 0) ax = blockedX ? (this.x < (fb.left + fb.right) / 2 ? 1 : -1) : Math.sign(dxp) || 1;
        else ax = Math.sign(ax);
      }
      const l = Math.hypot(ax, ay) || 1;
      vx = ax / l * this.cfg.fleeSpeed; vy = ay / l * this.cfg.fleeSpeed;
    } else {
      if (this.state === "flee") { this.state = "idle"; this.timer = rand(0.5, 1.5); }
      if (this.state === "idle") {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.state = "wander"; this.timer = rand(1.5, 3.5);
          this.angle = rand(0, Math.PI * 2);
        }
      } else if (this.state === "wander") {
        this.timer -= dt;
        vx = Math.cos(this.angle) * this.cfg.speed;
        vy = Math.sin(this.angle) * this.cfg.speed;
        if (this.timer <= 0) { this.state = "idle"; this.timer = rand(1, 3); }
      }
    }

    this.x += vx * dt; this.y += vy * dt;
    {
      let hit = false;
      if (this.x < fb.left) { this.x = fb.left; hit = true; }
      if (this.x > fb.right) {
        // 울타리 앞에 떨어진 양은 순간이동하지 않고 들판 쪽으로 천천히 밀려나요
        this.x = Math.max(fb.right, this.x - 120 * dt);
        if (this.x <= fb.right) hit = true;
      }
      if (hit && this.state === "wander") {
        // 울타리 쪽 가장자리에 닿으면 들판(왼쪽)으로 방향 전환. 왼쪽·위·아래는 끝이 없어요
        this.angle = Math.atan2(rand(-60, 60), -100) + rand(-0.4, 0.4);
      }
    }
    if (Math.abs(vx) > 1) this.dir = vx > 0 ? 1 : -1;
    this.vx = vx; this.vy = vy;
    updateMotion(this, dt, vx, vy, this.cfg.fleeSpeed);
    if (this.kind === "timid" && this.state === "flee") this.bob *= 2.2;   // 폴짝폴짝 뛰며 도망가요
  }

  land() {
    const f = this.fl;
    this.fl = null;
    this.h = 0; this.spin = 0;
    this.x = f.ex; this.y = f.ey;
    this.squash = 0.9;
    Particles.dust(this.x, this.y, 6, 1.5);
    if (f.over) {
      this.state = "landed";
      this.rest = rand(0.8, 1.5);
      this.timer = 0; this.moving = false;
      this.landedAt = state.time;
      this.leaving = false; this.fade = 0; this.alpha = 1;
    } else if (!f.bounce && f.ex >= C.fenceX - C.bounceZone) {
      // 울타리에 맞음: 튕겨서 들판 쪽으로 되돌아와요
      Particles.dust(this.x, this.y, 4, 1.2);
      this.state = "flying";
      this.fl = {
        sx: f.ex, sy: f.ey,
        ex: f.ex - C.bounceDist,
        ey: clamp(f.ey + rand(-25, 25), C.fieldBounds.top, C.fieldBounds.bottom),
        H: C.bounceHeight, dur: C.bounceDuration, h0: 0,
        over: false, bounce: true, t: 0, crossed: false,
      };
      this.h = 0; this.spin = 0; this.squash = -0.4;
    } else {
      // 울타리에 못 미침: 들판에 떨어져 잠깐 놀란 뒤 다시 돌아다녀요
      this.state = "idle"; this.timer = rand(0.5, 1.2); this.stun = 0.6;
    }
  }

  drawShadow(ctx) {
    if (this.state === "held") return;
    const k = clamp(1 - this.h / 260, 0.35, 1);
    ctx.save();
    ctx.globalAlpha = 0.32 * k * this.alpha;
    ctx.fillStyle = "#000";
    ctx.beginPath(); ctx.ellipse(this.x, this.y + 1, 17 * k, 5.5 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  draw(ctx) {
    const sx = 1 + 0.3 * this.squash, sy = 1 - 0.3 * this.squash;
    const sw = Math.sin(this.walkPhase) * (this.spd > 5 ? 1 : 0);
    const breathe = (this.state === "idle" ? Math.sin(this.breath) * 0.04 : 0);
    const big = this.state === "flying" ? 1 + 0.15 * Math.sin(Math.PI * this.fl.t) : 1;
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(this.x + (this.fear ? Math.sin(state.time * 70 + this.walkPhase) * 1.6 : 0), this.y - this.h - this.bob);
    ctx.rotate(this.tilt);
    ctx.scale(sx * big, (sy + breathe) * big);
    if (this.spin) { ctx.translate(0, -14); ctx.rotate(this.spin); ctx.translate(0, 14); }
    ctx.scale(this.dir, 1);
    // 다리 두 개
    const faceColor = this.black ? COLORS.sheepBlackFace : COLORS.sheepFace;
    ctx.strokeStyle = faceColor; ctx.lineWidth = 3.5; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-6, -9); ctx.lineTo(-6 + sw * 4, 0);
    ctx.moveTo(6, -9); ctx.lineTo(6 - sw * 4, 0);
    ctx.stroke();
    // 구름 모양 몸통: 흰 원 4개 (검은 양은 어두운 색)
    const puffs = [[-9, -17, 10], [9, -17, 10], [-4, -26, 10], [5, -25, 10], [0, -19, 11]];
    if (this.kind === "golden") {                                    // 황금 양: 노란 테두리
      ctx.strokeStyle = COLORS.yellow; ctx.lineWidth = 6;
      for (const [cx, cy, r] of puffs) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
    }
    ctx.fillStyle = this.black ? COLORS.sheepBlack : (this.kind === "timid" ? COLORS.sheepTimid : COLORS.sheep);
    for (const [cx, cy, r] of puffs) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }
    // 얼굴
    ctx.fillStyle = faceColor;
    ctx.beginPath(); ctx.ellipse(15, -17, 6, 7, 0, 0, Math.PI * 2); ctx.fill();
    // 눈: 성격마다 모양이 달라요
    const ex = 16.5, ey = -18.5;
    ctx.fillStyle = COLORS.sheep; ctx.strokeStyle = COLORS.sheep; ctx.lineCap = "round"; // 눈은 늘 흰색이에요
    if (this.kind !== "timid") {
      // 일반 양: 반쯤 감긴 졸린 눈
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ex - 3, ey); ctx.lineTo(ex + 3, ey); ctx.stroke();
    } else if (this.kind === "timid") {
      // 겁 많은 양: 크게 뜬 동그란 눈 (흰 원 + 작은 눈동자)
      ctx.beginPath(); ctx.arc(ex, ey, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = faceColor;
      ctx.beginPath(); ctx.arc(ex + 0.6, ey, 1.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

// ============================================================
// 업데이트
// ============================================================
// 시야(화면에서 땅이 보이는 부분)와 활성 공간 (월드 좌표). 시야 위쪽은 지평선 아래부터예요
function viewRect() {
  return { left: state.cam.x, right: state.cam.x + C.width, top: state.cam.y + C.horizon, bottom: state.cam.y + C.height };
}
function activeRect() {
  const v = viewRect(), m = C.activeMargin;
  return { left: v.left - m, right: v.right + m, top: v.top - m, bottom: v.bottom + m };
}
const inRect = (x, y, r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;

function spawnSheepAt(x, y, kind) {
  kind = kind || (tutLazyOnly() ? "normal" : SHEEP_KINDS[Math.floor(Math.random() * SHEEP_KINDS.length)]);
  const s = new Sheep(x, y, kind);
  s.black = !state.tut && curZone() >= C.game.blackZone && Math.random() < C.game.blackRatio;   // 튜토리얼 동안과 아파트 단지 전에는 검은 양이 안 나와요
  if (!state.tut && Math.random() < C.game.autoSheepChance) { s.auto = true; s.state = "autowalk"; }
  state.sheep.push(s);
}

// 종류별 목표 마릿수: maxSheep × 구성 비율 (합이 maxSheep이 되도록 반올림해요)
function sheepTargets() {
  const total = state.stats.maxSheep;
  if (tutLazyOnly()) return { normal: total, timid: 0, golden: 0 };      // 튜토리얼: 폴짝 5개를 모을 때까지 일반 양만
  // 겁 많은 양 비율은 스피드 단계(0~4)로 정해요. 황금 양은 도시 구간부터이고, 비율은 엑셀에 숫자가 생기면 넣어요
  const timid = C.game.timidRatio[clamp(upLevel("speed"), 0, C.game.timidRatio.length - 1)];
  const golden = curZone() >= C.game.goldenZone ? C.game.goldenRatio : 0;
  const mix = { normal: 1 - timid - golden, timid, golden };
  const raw = SHEEP_KINDS.map(k => mix[k] * total);
  const base = raw.map(Math.floor);
  let rest = total - base.reduce((a, b) => a + b, 0);
  raw.map((r, i) => ({ i, f: r - base[i] })).sort((a, b) => b.f - a.f)
    .forEach(o => { if (rest > 0) { base[o.i]++; rest--; } });
  const t = {}; SHEEP_KINDS.forEach((k, i) => { t[k] = base[i]; });
  return t;
}

// 지금 모자란 종류 중에서(모자란 만큼 가중해서) 하나 골라요. 못 잡는 양만 쌓이는 걸 막으려는 거예요
function pickKindToSpawn(pool) {
  const t = sheepTargets();
  const cands = SHEEP_KINDS.map(k => ({ k, d: t[k] - pool.filter(s => s.kind === k).length })).filter(c => c.d > 0);
  if (!cands.length) return null;
  let r = Math.random() * cands.reduce((a, c) => a + c.d, 0);
  for (const c of cands) { r -= c.d; if (r <= 0) return c.k; }
  return cands[cands.length - 1].k;
}

// 플레이어가 가는 방향 (서 있으면 null)
function playerMoveDir() {
  const p = state.player, sp = Math.hypot(p.vx, p.vy);
  return sp > 30 ? { x: p.vx / sp, y: p.vy / sp } : null;
}

// 활성 공간 안, 시야 밖, 들판(x≤600)인 곳을 골라요.
// 걷고 있으면 대부분(spawnAheadChance) 걷는 방향 앞쪽 띠(시야 바깥 spawnAheadDepth 안)에서 골라서,
// 어느 쪽으로 걸어도 앞에서 양이 계속 나타나게 해요. 서 있으면 활성 공간 전체에서 골고루 골라요
function pickOffscreenSpot() {
  const act = activeRect(), v = viewRect();
  const maxX = Math.min(act.right, C.fieldBounds.right - 10);
  const dir = playerMoveDir();
  if (dir && Math.random() < C.spawnAheadChance) {
    const d = Math.min(C.spawnAheadDepth, C.activeMargin) - 10;
    const wx = Math.abs(dir.x), wy = Math.abs(dir.y);
    for (let tries = 0; tries < 30; tries++) {
      let x, y;
      if (Math.random() * (wx + wy) < wx) {
        // 가로로 걷는 중: 걷는 쪽 시야 바깥 세로 띠
        // (세로는 화면 높이 안에서만 골라요. 위아래로 벗어나면 곧바로 보이지 않아요)
        x = dir.x < 0 ? rand(v.left - d, v.left) : rand(v.right, v.right + d);
        y = rand(v.top, v.bottom);
      } else {
        // 세로로 걷는 중: 걷는 쪽 시야 바깥 가로 띠 (가로는 시야 너비 안에서만)
        y = dir.y < 0 ? rand(v.top - d, v.top) : rand(v.bottom, v.bottom + d);
        x = rand(v.left, Math.min(v.right, maxX));
      }
      if (x <= maxX && inRect(x, y, act) && !inRect(x, y, v)) return { x, y };
    }
  }
  for (let tries = 0; tries < 30; tries++) {
    const x = rand(act.left + 10, maxX), y = rand(act.top + 10, act.bottom - 10);
    if (!inRect(x, y, v)) return { x, y };
  }
  return null;
}

function init() {
  state.player = new Player();
  state.cam.x = camTargetX();
  state.cam.y = state.player.y - (C.horizon + C.height) / 2;
  if (tutLazyOnly()) { placeTutorialSheep(Math.max(1, C.game.tutorial.hopGoal - Math.floor(state.game.jjalpjjak))); return; }   // 튜토리얼: 고정된 양만
  // 처음 양의 80%는 시야 안(들판 영역), 나머지 20%는 시야 밖 활성 공간에 둬요.
  // 시야 안 양은 플레이어 바로 옆(100px 안)에는 두지 않아요
  const v = viewRect();
  const total = state.stats.maxSheep;
  const inView = Math.round(total * C.initInViewRatio);
  const minX = v.left + 30, maxX = Math.min(v.right - 30, C.fieldBounds.right - 40);
  // 종류별 목표 마릿수대로 양 목록을 만들고 섞어서, 시야 안·밖에 골고루 나눠요
  const targets = sheepTargets();
  const kinds = [];
  for (const k of SHEEP_KINDS) for (let n = 0; n < targets[k]; n++) kinds.push(k);
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  for (let i = 0; i < total; i++) {
    const kind = kinds[i];
    if (i >= inView) {
      const spot = pickOffscreenSpot();
      if (spot) spawnSheepAt(spot.x, spot.y, kind);
      continue;
    }
    for (let tries = 0; tries < 20; tries++) {
      const x = rand(minX, maxX), y = rand(v.top + 30, v.bottom - 30);
      if (Math.hypot(x - state.player.x, y - state.player.y) >= 100 || tries === 19) { spawnSheepAt(x, y, kind); break; }
    }
  }
}

// 카메라 가로 목표: 평소에는 플레이어가 화면 가운데, 울타리에 가까워질수록 화면 가로 70% 지점으로 옮겨서
// 울타리 너머(건너편)가 화면의 약 30%만큼 보여요
function camTargetX() {
  const p = state.player.x, W = C.width;
  const near = clamp((p - 300) / 300, 0, 1);                 // 울타리 앞 300px 구간에서 천천히 바뀌어요
  return p - lerp(0.5, 0.7, near) * W;
}

// 점들(월드 좌표)이 화면 [lo, hi] 안에 들어오도록 카메라 위치 base를 조금만 옮겨요.
// 오른쪽/아래(hi)를 먼저 맞추고, 그다음 왼쪽/위(lo)를 맞춰요 (다 안 들어가면 먼 점이 보이는 쪽을 우선해요)
function fitCamAxis(base, pts, lo, hi) {
  let a = Infinity, b = -Infinity;
  for (const p of pts) { a = Math.min(a, p - base); b = Math.max(b, p - base); }
  if (a === Infinity) return base;
  if (b > hi) { const sh = b - hi; base += sh; a -= sh; b = hi; }
  if (a < lo) base -= Math.min(lo - a, hi - b);
  return base;
}

// 카메라: 플레이어를 따라가요 (가로는 camTargetX, 세로는 끝없이 땅 영역 가운데로).
// 조준 중이거나 양이 날아가는 중에는 플레이어와 착지점이 같이 보이게 따라가고,
// 업그레이드 창이 열려 있으면 창에 가리지 않는 쪽에 보이게 해요
function updateCamera(dt) {
  const pl = state.player, m = 70;
  let tx = camTargetX(), ty = pl.y - (C.horizon + C.height) / 2;
  const xs = [pl.x], ys = [pl.y];
  if (pl.carry && pl.aiming) { const a = pl.aim(); xs.push(a.ex); ys.push(a.ey - a.H); ys.push(a.ey); }
  for (const sh of state.sheep) {
    const flying = sh.state === "flying" && sh.fl && sh.fl.over;
    const justLanded = sh.state === "landed" && state.time - sh.landedAt < 0.8;   // 내려앉는 것까지 잠깐 더 보여줘요
    if (flying) { xs.push(sh.x, sh.fl.ex); ys.push(sh.y, sh.fl.ey); }
    else if (justLanded) { xs.push(sh.x); ys.push(sh.y); }
  }
  const right = state.panelOpen && !(PANEL.phone && C.width < C.height) ? PANEL.x - 20 : C.width;
  tx = fitCamAxis(tx, xs, m, right - m);
  ty = fitCamAxis(ty, ys, C.horizon + m, C.height - m);
  const k = Math.min(1, dt * 8);
  state.cam.x += (tx - state.cam.x) * k;
  state.cam.y += (ty - state.cam.y) * k;
}
