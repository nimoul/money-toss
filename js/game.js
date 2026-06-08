(() => {
  let platformPlayer = null;
  let sessionStart = Date.now();
  let sessionSubmitted = false;
  const audio = new GameAudio();

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const moneyEl = document.getElementById('money');
  const timerEl = document.getElementById('timer');
  const stacksEl = document.getElementById('stacks');
  const bestEl = document.getElementById('best');
  const powerEl = document.getElementById('power');
  const miniFanEl = document.getElementById('miniFan');
  const fanMoodEl = document.getElementById('fanMood');

  const message = document.getElementById('message');
  const msgTitle = document.getElementById('msgTitle');
  const msgText = document.getElementById('msgText');

  const leftBtn = document.getElementById('leftBtn');
  const rightBtn = document.getElementById('rightBtn');
  const tossBtn = document.getElementById('tossBtn');
  const startOverlay = document.getElementById('startOverlay');
  const startGameBtn = document.getElementById('startGameBtn');
  const startTitle = document.getElementById('startTitle');
  const startSub = document.getElementById('startSub');
  const startBtnLabel = startGameBtn.querySelector('.btnLabel');
  const startHero = document.getElementById('startHero');
  const scoreFlash = document.getElementById('scoreFlash');
  const scoreFlashGain = document.getElementById('scoreFlashGain');
  const scoreFlashTotal = document.getElementById('scoreFlashTotal');
  const scoreFlashBonus = document.getElementById('scoreFlashBonus');

  let W = canvas.width;
  let H = canvas.height;
  let dpr = 1;

  const STACK_VALUE = 10000;
  const START_TIME = 30;

  const keys = { left: false, right: false, toss: false };

  const state = {
    money: 0,
    stacks: 0,
    best: 0,
    timer: START_TIME,
    started: false,
    gameOver: false,

    wind: 0,
    windTarget: 0,
    nextWindChange: 0,
    fanRot: 0,
    fanOsc: 0,
    fanParticles: [],

    aim: -58,
    charge: 0,
    chargeDir: 1,
    charging: false,
    canShoot: true,
    justScored: false,
    stack: null,
    particles: [],
    lastTime: performance.now(),
    respawnTimer: 0,
    bagPop: 0
  };

  const bag = { x: 0.67, floorY: 0.64, w: 0.18, h: 0.18 };

  function money(v) {
    return '$' + Math.round(v).toLocaleString();
  }

  function fitCanvas() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(320, Math.floor(rect.width * dpr));
    canvas.height = Math.max(320, Math.floor(rect.height * dpr));
    W = canvas.width;
    H = canvas.height;
    ctx.setTransform(1,0,0,1,0,0);
  }

  function overlayVisible() {
    return !startOverlay.classList.contains('hidden');
  }

  function isPrimaryAction(e) {
    return e.code === 'Space' || e.code === 'Enter';
  }

  function setStartScreen({ titleHtml, subText, btnText, showHero = true }) {
    if (titleHtml != null) startTitle.innerHTML = titleHtml;
    if (subText != null) startSub.textContent = subText;
    if (btnText != null) startBtnLabel.textContent = btnText;
    startHero.classList.toggle('hidden', !showHero);
  }

  function startFromOverlay() {
    if (!overlayVisible()) return false;
    setStartScreen({
      titleHtml: 'Money <em>Toss</em>',
      subText: 'Land stacks in the bag',
      btnText: 'Start',
      showHero: true,
    });
    resetGame();
    return true;
  }

  function resetGame() {
    audio.init();
    sessionStart = Date.now();
    sessionSubmitted = false;
    canvas.focus();
    state.money = 0;
    state.stacks = 0;
    state.timer = START_TIME;
    state.started = true;
    state.gameOver = false;
    state.aim = -58;
    state.charge = 0;
    state.chargeDir = 1;
    state.charging = false;
    state.canShoot = true;
    state.justScored = false;
    state.respawnTimer = 0;
    state.particles.length = 0;
    state.fanParticles.length = 0;
    state.bagPop = 0;
    scoreFlash.classList.remove('show');
    startOverlay.classList.add('hidden');
    hideMessage();
    updateHud();
    chooseNewWindTarget();
    spawnStack();
    audio.start();
  }

  function spawnStack() {
    state.stack = {
      x: W * 0.50,
      y: H * 0.79,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      r: Math.min(W, H) * 0.033,
      rot: 0,
      spin: 0,
      active: false,
      landed: false,
      flight: 0
    };
    state.canShoot = state.started && !state.gameOver;
    state.justScored = false;
    state.charge = 0;
    state.chargeDir = 1;
    powerEl.textContent = '0%';
  }

  function chooseNewWindTarget() {
    const sign = Math.random() < .5 ? -1 : 1;
    state.windTarget = +(sign * (0.25 + Math.random() * 1.55)).toFixed(2);
    state.nextWindChange = .85 + Math.random() * 1.75;
  }

  function updateWind(dtS) {
    state.nextWindChange -= dtS;
    if (state.nextWindChange <= 0) chooseNewWindTarget();

    state.wind += (state.windTarget - state.wind) * Math.min(1, dtS * 1.45);

    const strength = Math.abs(state.wind);
    const speed = 8 + strength * 18;

    state.fanRot += dtS * speed;
    state.fanOsc += dtS * (0.9 + strength * 0.45);

    miniFanEl.style.setProperty('--mini-rot', `${state.fanRot * 95}deg`);

    fanMoodEl.textContent =
      strength < .35 ? 'soft' :
      strength < .85 ? 'steady' :
      strength < 1.25 ? 'gusty' :
      'wild';

    const spawnChance = Math.min(.95, .18 + strength * .42);
    if (Math.random() < spawnChance) {
      const fx = W * .36;
      const fy = H * .50;
      const dir = Math.sign(state.wind || state.windTarget || 1);
      state.fanParticles.push({
        x: fx + dir * W * .045,
        y: fy - H * .045 + Math.random() * H * .12,
        vx: dir * (W * (.30 + strength * .20)),
        vy: (Math.random() - .5) * H * .055,
        life: .75 + Math.random() * .55,
        maxLife: 1.2,
        curl: Math.random() * Math.PI * 2,
        dir
      });
    }

    for (let i = state.fanParticles.length - 1; i >= 0; i--) {
      const a = state.fanParticles[i];
      a.life -= dtS;
      a.curl += dtS * 6;
      a.x += a.vx * dtS;
      a.y += (a.vy + Math.sin(a.curl) * H * .025) * dtS;
      if (a.life <= 0 || a.x < -W*.08 || a.x > W*1.08) state.fanParticles.splice(i, 1);
    }
  }

  function updateHud() {
    moneyEl.textContent = money(state.money);
    timerEl.textContent = Math.max(0, state.timer).toFixed(1);
    stacksEl.textContent = state.stacks;
    bestEl.textContent = money(state.best);
  }

  function showMessage(title, text, hold=false) {
    msgTitle.textContent = title;
    msgText.textContent = text;
    message.classList.add('show');
    clearTimeout(showMessage.t);
    if (!hold) showMessage.t = setTimeout(() => message.classList.remove('show'), 900);
  }

  function hideMessage() {
    message.classList.remove('show');
  }

  function showScoreCelebration(gain, total, bonusSec) {
    scoreFlashGain.textContent = '+' + money(gain);
    scoreFlashTotal.textContent = money(total);
    scoreFlashBonus.textContent = '+' + bonusSec + 's';
    scoreFlash.classList.remove('show');
    void scoreFlash.offsetWidth;
    scoreFlash.classList.add('show');
    clearTimeout(showScoreCelebration.t);
    showScoreCelebration.t = setTimeout(() => scoreFlash.classList.remove('show'), 1500);
  }

  function drawRoundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function ellipse(x, y, rx, ry, fill, stroke, lw=1) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0,0,0,H);
    grad.addColorStop(0, '#dce6f1');
    grad.addColorStop(.58, '#edf2f7');
    grad.addColorStop(.59, '#c9a77b');
    grad.addColorStop(1, '#9d7448');
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,W,H);

    ctx.fillStyle = '#dbe5ef';
    ctx.fillRect(0,0,W,H*.58);

    const wx = W*.08, wy = H*.12, ww = W*.22, wh = H*.25;
    drawRoundedRect(wx, wy, ww, wh, W*.012);
    ctx.fillStyle = '#bde3ff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,.14)';
    ctx.lineWidth = W*.004;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.32)';
    ctx.fillRect(wx+ww*.48, wy, ww*.04, wh);
    ctx.fillRect(wx, wy+wh*.48, ww, wh*.04);

    ctx.fillStyle = 'rgba(37,99,235,.14)';
    ctx.fillRect(wx+ww*.08, wy+wh*.54, ww*.12, wh*.32);
    ctx.fillRect(wx+ww*.24, wy+wh*.38, ww*.12, wh*.48);
    ctx.fillRect(wx+ww*.70, wy+wh*.44, ww*.16, wh*.42);

    drawRoundedRect(W*.75,H*.12,W*.16,H*.20,W*.01);
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(W*.78,H*.16,W*.10,H*.015);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(W*.78,H*.20,W*.07,H*.015);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(W*.78,H*.24,W*.12,H*.015);

    ctx.strokeStyle = 'rgba(81,49,26,.18)';
    ctx.lineWidth = 1 * dpr;
    const horizon = H*.58;
    for (let i=0;i<9;i++) {
      const x = W * (i/8);
      ctx.beginPath();
      ctx.moveTo(W*.5, horizon);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = horizon + H*.06; y < H; y += H*.075) {
      ctx.beginPath();
      ctx.moveTo(0,y);
      ctx.lineTo(W,y);
      ctx.stroke();
    }

    ctx.fillStyle = '#8b5e34';
    drawRoundedRect(-W*.03,H*.50,W*.30,H*.11,W*.015);
    ctx.fill();
    ctx.fillStyle = '#74491f';
    ctx.fillRect(W*.02,H*.60,W*.035,H*.28);
    ctx.fillRect(W*.20,H*.60,W*.035,H*.25);

    ctx.fillStyle = '#f8fafc';
    drawRoundedRect(W*.04,H*.44,W*.16,H*.05,W*.008);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(W*.055,H*.455,W*.07,H*.006);
    ctx.fillRect(W*.055,H*.472,W*.105,H*.006);

    ctx.fillStyle = '#334155';
    ellipse(W*.87,H*.54,W*.07,H*.035,'#334155');
    drawRoundedRect(W*.81,H*.38,W*.12,H*.14,W*.025);
    ctx.fillStyle = '#475569';
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,.2)';
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.fillRect(W*.865,H*.56,W*.012,H*.13);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = W*.005;
    ctx.beginPath();
    ctx.moveTo(W*.872,H*.68); ctx.lineTo(W*.82,H*.73);
    ctx.moveTo(W*.872,H*.68); ctx.lineTo(W*.93,H*.73);
    ctx.moveTo(W*.872,H*.68); ctx.lineTo(W*.872,H*.75);
    ctx.stroke();
  }

  function getBagGeometry() {
    const cx = W * bag.x;
    const topY = H * bag.floorY;
    const bw = W * bag.w;
    const bh = H * bag.h;
    return {
      cx,
      topY,
      bottomY: topY + bh,
      rimRx: bw * .46,
      rimRy: bh * .12,
      w: bw,
      h: bh
    };
  }

  function drawFan() {
    const fx = W*.36, fy = H*.50, fr = W*.055;
    const strength = Math.abs(state.wind);
    const dir = Math.sign(state.wind || state.windTarget || 1);
    const sway = Math.sin(state.fanOsc) * W * .012 * (0.35 + strength);

    ctx.save();
    for (const a of state.fanParticles) {
      const alpha = Math.max(0, Math.min(.38, a.life / a.maxLife * (.18 + strength * .16)));
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = Math.max(1, W*.0022);
      ctx.lineCap = 'round';
      const tail = a.dir * W * (.04 + strength * .018);
      ctx.beginPath();
      ctx.moveTo(a.x - tail, a.y);
      ctx.quadraticCurveTo(a.x - tail*.35, a.y - H*.012, a.x, a.y + Math.sin(a.curl)*H*.006);
      ctx.stroke();
    }
    ctx.restore();

    ellipse(fx, fy + H*.018, fr*1.25, fr*.30, 'rgba(15,23,42,.17)');
    ctx.fillStyle = '#475569';
    drawRoundedRect(fx-fr*.10, fy-H*.002, fr*.20, H*.17, fr*.05);
    ctx.fill();

    ctx.save();
    ctx.translate(fx + sway, fy - H*.012);
    ctx.rotate(Math.sin(state.fanOsc * .65) * .10);

    ellipse(0, 0, fr*1.12, fr*1.12, '#e2e8f0', '#64748b', W*.004);
    for (let i=0; i<3; i++) {
      ctx.save();
      ctx.rotate(i * Math.PI / 3);
      ctx.strokeStyle = 'rgba(71,85,105,.38)';
      ctx.lineWidth = Math.max(1, W*.0014);
      ctx.beginPath();
      ctx.moveTo(-fr*.94, 0);
      ctx.lineTo(fr*.94, 0);
      ctx.stroke();
      ctx.restore();
    }
    ellipse(0, 0, fr*.80, fr*.80, 'rgba(255,255,255,.20)', '#94a3b8', W*.002);

    const blurCopies = strength > .75 ? 7 : 4;
    for (let b=0; b<blurCopies; b++) {
      ctx.save();
      ctx.rotate(state.fanRot + b * .19);
      ctx.globalAlpha = .18 + strength * .08;
      ctx.fillStyle = '#64748b';
      for(let i=0; i<3; i++) {
        ctx.rotate(Math.PI*2/3);
        ctx.beginPath();
        ctx.moveTo(0,0);
        ctx.quadraticCurveTo(fr*.34,-fr*.21,fr*.86,-fr*.08);
        ctx.quadraticCurveTo(fr*.48,fr*.21,0,0);
        ctx.fill();
      }
      ctx.restore();
    }

    ellipse(0, 0, fr*.18, fr*.18, '#334155');

    if (strength > .9) {
      ctx.globalAlpha = .35;
      ctx.strokeStyle = '#ef7b45';
      ctx.lineWidth = Math.max(1, W*.002);
      for (let i=0; i<2; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, fr*(1.28+i*.17), -0.9, 0.9);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawToteBag() {
    const b = getBagGeometry();
    const pop = state.bagPop;
    const popDur = 0.72;
    let scaleX = 1;
    let scaleY = 1;
    let lift = 0;

    if (pop > 0) {
      const p = 1 - pop / popDur;
      const bounce = Math.sin(p * Math.PI * 2.8) * (1 - p) * 0.16;
      scaleX = 1 + bounce * 1.15;
      scaleY = 1 - bounce * 0.55;
      lift = -bounce * b.h * 0.42;
    }

    ctx.save();

    if (pop > 0) {
      const alpha = Math.min(1, pop / popDur);
      const pulse = 1 + (1 - pop / popDur) * 0.45;
      ctx.globalAlpha = alpha * 0.42;
      ellipse(b.cx, b.topY, b.rimRx * pulse * 1.15, b.rimRy * pulse * 2.4, 'rgba(34,197,94,.55)');
      ctx.globalAlpha = alpha * 0.28;
      ellipse(b.cx, b.topY - b.rimRy * 0.4, b.rimRx * pulse * 0.72, b.rimRy * pulse * 1.1, 'rgba(134,239,172,.65)');
      ctx.globalAlpha = 1;
    }

    const pivotY = b.topY + b.h * 0.48;
    ctx.translate(b.cx, pivotY + lift);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-b.cx, -pivotY);

    ellipse(b.cx, b.bottomY + H*.012, b.rimRx*1.04, b.rimRy*1.15, 'rgba(15,23,42,.18)');

    // Handles behind opening
    ctx.strokeStyle = '#6b4226';
    ctx.lineWidth = W*.010;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.cx - b.rimRx*.54, b.topY + b.rimRy*.12);
    ctx.quadraticCurveTo(b.cx - b.rimRx*.20, b.topY - b.h*.55, b.cx + b.rimRx*.18, b.topY + b.rimRy*.10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(b.cx - b.rimRx*.18, b.topY + b.rimRy*.10);
    ctx.quadraticCurveTo(b.cx + b.rimRx*.20, b.topY - b.h*.55, b.cx + b.rimRx*.54, b.topY + b.rimRy*.12);
    ctx.stroke();

    // Bag body
    ctx.beginPath();
    ctx.moveTo(b.cx - b.rimRx*.93, b.topY);
    ctx.lineTo(b.cx - b.rimRx*.72, b.bottomY);
    ctx.quadraticCurveTo(b.cx, b.bottomY + b.rimRy*.65, b.cx + b.rimRx*.72, b.bottomY);
    ctx.lineTo(b.cx + b.rimRx*.93, b.topY);
    ctx.quadraticCurveTo(b.cx, b.topY + b.rimRy*.65, b.cx - b.rimRx*.93, b.topY);
    ctx.closePath();

    const g = ctx.createLinearGradient(b.cx-b.rimRx,b.topY,b.cx+b.rimRx,b.bottomY);
    g.addColorStop(0, '#f2d8ae');
    g.addColorStop(.48, '#d9ae76');
    g.addColorStop(1, '#a66d3d');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#7c4a24';
    ctx.lineWidth = W*.004;
    ctx.stroke();

    // Cloth seams
    ctx.strokeStyle = 'rgba(92,49,18,.32)';
    ctx.lineWidth = Math.max(1, W*.002);
    ctx.beginPath();
    ctx.moveTo(b.cx - b.rimRx*.55, b.topY + b.rimRy*1.7);
    ctx.lineTo(b.cx - b.rimRx*.42, b.bottomY - b.rimRy*.35);
    ctx.moveTo(b.cx + b.rimRx*.55, b.topY + b.rimRy*1.7);
    ctx.lineTo(b.cx + b.rimRx*.42, b.bottomY - b.rimRy*.35);
    ctx.stroke();

    // Opening
    ellipse(b.cx, b.topY, b.rimRx, b.rimRy, '#5f3b21', '#3d2413', W*.004);
    ellipse(b.cx, b.topY - b.rimRy*.08, b.rimRx*.72, b.rimRy*.50, 'rgba(30,18,10,.78)', null);

    // Front lip
    ctx.beginPath();
    ctx.ellipse(b.cx, b.topY, b.rimRx, b.rimRy, 0, 0, Math.PI);
    ctx.strokeStyle = '#f8e3bd';
    ctx.lineWidth = W*.007;
    ctx.stroke();

    // Subtle cash already in bag
    ctx.save();
    ctx.translate(b.cx, b.topY + b.rimRy*.55);
    ctx.rotate(-0.05);
    ctx.fillStyle = 'rgba(34,197,94,.55)';
    drawRoundedRect(-b.rimRx*.38, -b.rimRy*.28, b.rimRx*.76, b.rimRy*.36, W*.004);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function drawCashStack(s) {
    if (!s) return;
    const screenY = s.y - Math.max(0, s.z);
    const scale = 1 + Math.max(0, s.z) / (H * 1.8);
    const r = s.r * scale;
    const w = r * 2.65;
    const h = r * 1.18;

    const shadowAlpha = Math.max(.05, .24 - Math.max(0, s.z) / (H*2.3));
    ellipse(s.x, s.y + s.r*.95, r*1.35, r*.34, `rgba(15,23,42,${shadowAlpha})`);

    ctx.save();
    ctx.translate(s.x, screenY);
    ctx.rotate(s.rot);

    for (let i=4; i>=0; i--) {
      const ox = -w/2 + i*r*.08;
      const oy = -h/2 + i*r*.045;
      drawRoundedRect(ox, oy, w, h, r*.12);
      ctx.fillStyle = i === 0 ? '#dcfce7' : '#bbf7d0';
      ctx.fill();
      ctx.strokeStyle = 'rgba(22,101,52,.45)';
      ctx.lineWidth = Math.max(1, r*.045);
      ctx.stroke();

      ctx.fillStyle = 'rgba(22,101,52,.14)';
      ellipse(ox+w*.50, oy+h*.50, w*.20, h*.28, 'rgba(22,101,52,.16)');
      ctx.fillStyle = '#166534';
      ctx.font = `900 ${Math.max(8, r*.42)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$100', ox+w*.50, oy+h*.50);

      ctx.font = `800 ${Math.max(6, r*.20)}px system-ui, sans-serif`;
      ctx.fillText('100', ox+w*.14, oy+h*.24);
      ctx.fillText('100', ox+w*.86, oy+h*.76);
    }

    // Money band
    drawRoundedRect(-w*.12, -h*.70, w*.24, h*1.42, r*.06);
    ctx.fillStyle = '#fef3c7';
    ctx.fill();
    ctx.strokeStyle = 'rgba(146,64,14,.35)';
    ctx.lineWidth = Math.max(1, r*.035);
    ctx.stroke();

    ctx.fillStyle = '#92400e';
    ctx.font = `900 ${Math.max(7, r*.23)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('100x', 0, 0);

    ctx.restore();
  }

  function velocityFromAim(power) {
    const angle = state.aim * Math.PI / 180;
    const base = Math.min(W, H);
    const speed = base * (0.54 + power * 0.38);
    return {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.24,
      vz: base * (0.43 + power * 0.42)
    };
  }

  function drawAim() {
    if (!state.stack || !state.canShoot || state.gameOver) return;

    const s = state.stack;
    const ox = s.x;
    const oy = s.y - s.r * 1.1;
    const angle = state.aim * Math.PI / 180;
    const len = Math.min(W, H) * 0.17;
    const ax = ox + Math.cos(angle) * len;
    const ay = oy + Math.sin(angle) * len * 0.38;
    const headAng = Math.atan2(ay - oy, ax - ox);
    const headLen = Math.max(W * 0.016, 10);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.arc(ox, oy, Math.max(4, W * 0.004), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(34,197,94,.55)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ax, ay);
    ctx.strokeStyle = 'rgba(22,101,52,.35)';
    ctx.lineWidth = Math.max(W * 0.007, 6);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ax, ay);
    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = Math.max(W * 0.0038, 3);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(
      ax - headLen * Math.cos(headAng - 0.42),
      ay - headLen * Math.sin(headAng - 0.42)
    );
    ctx.lineTo(
      ax - headLen * Math.cos(headAng + 0.42),
      ay - headLen * Math.sin(headAng + 0.42)
    );
    ctx.closePath();
    ctx.fillStyle = '#22c55e';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = Math.max(1, W * 0.0012);
    ctx.stroke();

    const previewPower = Math.max(0.25, state.charge || 0.25);
    const v = velocityFromAim(previewPower);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    for (let t = 0.04; t <= 0.42; t += 0.04) {
      const px = ox + v.vx * t * 0.00115 * W;
      const py = oy + v.vy * t * 0.00115 * H - (v.vz * t - 520 * t * t) * 0.00007 * H;
      ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(34,197,94,.28)';
    ctx.lineWidth = Math.max(2, W * 0.0022);
    ctx.setLineDash([W * 0.01, W * 0.007]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();

    const mx = W * 0.50 - W * 0.11;
    const my = H * 0.91;
    const mw = W * 0.22;
    const mh = H * 0.018;
    drawRoundedRect(mx, my, mw, mh, mh / 2);
    ctx.fillStyle = 'rgba(15,23,42,.25)';
    ctx.fill();
    drawRoundedRect(mx, my, mw * state.charge, mh, mh / 2);
    ctx.fillStyle = '#22c55e';
    ctx.fill();
  }

  function shoot() {
    if (!state.started) return;
    if (state.gameOver) return;
    if (!state.canShoot || !state.stack) return;

    hideMessage();

    const power = Math.max(.25, state.charge);
    const v = velocityFromAim(power);
    const s = state.stack;

    s.vx = v.vx;
    s.vy = v.vy;
    s.vz = v.vz;
    s.spin = (Math.random()-.5)*5.5 + s.vx*0.008;
    s.active = true;
    s.flight = 0;

    state.canShoot = false;
    state.charging = false;
    state.charge = 0;
    powerEl.textContent = '0%';
    audio.toss(power);
  }

  function cashBurst(x,y) {
    for(let i=0; i<38; i++) {
      state.particles.push({
        x, y,
        vx: (Math.random()-.5)*W*.58,
        vy: (Math.random()-.8)*H*.52,
        life: .55 + Math.random()*.55,
        r: W*(.004+Math.random()*.004),
        rot: Math.random()*Math.PI,
        spin: (Math.random()-.5)*9,
        kind: Math.random() < .72 ? 'bill' : 'spark'
      });
    }
  }

  function drawParticles() {
    for (const q of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, q.life/.35);
      ctx.translate(q.x,q.y);
      ctx.rotate(q.rot);
      if (q.kind === 'bill') {
        drawRoundedRect(-q.r*2.2, -q.r*.8, q.r*4.4, q.r*1.6, q.r*.3);
        ctx.fillStyle = '#bbf7d0';
        ctx.fill();
        ctx.strokeStyle = 'rgba(22,101,52,.45)';
        ctx.lineWidth = Math.max(1, q.r*.2);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-q.r,-q.r,q.r*2,q.r*2);
      }
      ctx.restore();
    }
  }

  async function endGame() {
    state.gameOver = true;
    state.canShoot = false;
    state.charging = false;
    keys.toss = false;
    tossBtn.classList.remove('pressed');

    if (state.money > state.best) {
      state.best = state.money;
    }

    updateHud();
    let endText = money(state.money);
    if (!sessionSubmitted && platformPlayer?.id && PATSMAN_CONFIG.gameId) {
      try {
        const patsmanScore = await submitPlatformSession({
          player: platformPlayer,
          rawScore: state.money,
          sessionStart,
        });
        sessionSubmitted = true;
        if (patsmanScore !== null) {
          endText = `${money(state.money)} · Arcade ${patsmanScore.toLocaleString()}`;
        }
      } catch {
        /* keep money-only summary */
      }
    }

    setStartScreen({
      titleHtml: 'Time\'s <em>Up</em>',
      subText: endText,
      btnText: 'Play Again',
      showHero: false,
    });
    startOverlay.classList.remove('hidden');
    hideMessage();
    audio.gameOver();
  }

  function update(dtS) {
    updateWind(dtS);

    if (state.started && !state.gameOver) {
      state.timer -= dtS;
      if (state.timer <= 0) {
        state.timer = 0;
        endGame();
      }
      updateHud();
    }

    if (state.bagPop > 0) {
      state.bagPop = Math.max(0, state.bagPop - dtS);
    }

    if (state.started && state.canShoot && !state.gameOver) {
      if (keys.left) state.aim -= 92 * dtS;
      if (keys.right) state.aim += 92 * dtS;
      state.aim = Math.max(-156, Math.min(-24, state.aim));

      if (state.charging) {
        state.charge += state.chargeDir * dtS * 1.05;
        if (state.charge >= 1) {
          state.charge = 1;
          state.chargeDir = -1;
          audio.chargePeak();
        }
        if (state.charge <= 0) {
          state.charge = 0;
          state.chargeDir = 1;
          audio.chargePeak();
        }
        powerEl.textContent = Math.round(state.charge * 100) + '%';
      }
    }

    const s = state.stack;
    if (state.started && !state.gameOver && s && s.active && !s.landed) {
      s.flight += dtS;

      // Actual fan force. Positive pushes right, negative pushes left.
      s.vx += state.wind * 130 * dtS;

      s.vy += 50 * dtS;
      s.vz -= 1120 * dtS;

      s.x += s.vx * dtS;
      s.y += s.vy * dtS;
      s.z += s.vz * dtS;
      s.rot += s.spin * dtS;

      const b = getBagGeometry();
      const screenY = s.y - Math.max(0, s.z);
      const rimDist = Math.hypot((s.x-b.cx)/(b.rimRx*.78), (screenY-b.topY)/(b.rimRy*.78));
      const nearRim = Math.abs(screenY - b.topY) < b.rimRy*1.25;
      const centered = rimDist < .90;
      const descending = s.vz < 0;

      if (!state.justScored && descending && nearRim && centered) {
        state.justScored = true;

        s.x = b.cx + (Math.random()-.5)*b.rimRx*.18;
        s.y = b.topY + b.rimRy*.25;
        s.z = 0;
        s.vx = 0;
        s.vy = 0;
        s.vz = 0;
        s.active = false;
        s.landed = true;

        state.money += STACK_VALUE;
        state.stacks += 1;
        state.timer += 5;

        if (state.money > state.best) {
          state.best = state.money;
        }

        updateHud();
        cashBurst(b.cx, b.topY - b.rimRy*2);
        state.bagPop = 0.72;
        showScoreCelebration(STACK_VALUE, state.money, 5);
        audio.score();
        state.respawnTimer = .62;
      }

      const floorHit = s.z < -s.r*.35 && s.flight > .25;
      const out = s.x < -W*.16 || s.x > W*1.16 || s.y > H*1.12 || screenY > H*1.12;

      if (!state.justScored && (floorHit || out)) {
        s.landed = true;
        s.active = false;
        showMessage('Missed', 'No money. No extra time.');
        audio.miss();
        state.respawnTimer = .62;
      }
    }

    if (state.started && !state.gameOver && state.respawnTimer > 0) {
      state.respawnTimer -= dtS;
      if (state.respawnTimer <= 0) spawnStack();
    }

    for (let i=state.particles.length-1; i>=0; i--) {
      const q = state.particles[i];
      q.life -= dtS;
      q.vy += H*.42*dtS;
      q.x += q.vx*dtS;
      q.y += q.vy*dtS;
      q.rot += q.spin*dtS;
      if (q.life <= 0) state.particles.splice(i,1);
    }
  }

  function draw() {
    ctx.clearRect(0,0,W,H);
    drawBackground();

    const b = getBagGeometry();
    const s = state.stack;
    const sy = s ? s.y - Math.max(0, s.z) : 0;

    if (s && sy < b.topY + b.rimRy*.15) drawCashStack(s);
    drawToteBag();
    drawFan();
    if (s && sy >= b.topY + b.rimRy*.15) drawCashStack(s);

    drawAim();
    drawParticles();

    if (state.bagPop > 0.28) {
      ctx.fillStyle = `rgba(34,197,94,${Math.min(0.12, (state.bagPop - 0.28) * 0.14)})`;
      ctx.fillRect(0, 0, W, H);
    }

    const v = ctx.createRadialGradient(W*.5,H*.44,W*.1,W*.5,H*.45,W*.72);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(15,23,42,.14)');
    ctx.fillStyle = v;
    ctx.fillRect(0,0,W,H);

    if (state.gameOver) {
      ctx.fillStyle = 'rgba(15,23,42,.22)';
      ctx.fillRect(0,0,W,H);
    }
  }

  function loop(now) {
    const dtS = Math.min(0.034, (now - state.lastTime) / 1000);
    state.lastTime = now;
    update(dtS);
    draw();
    requestAnimationFrame(loop);
  }

  function startCharge() {
    if (!state.started || state.gameOver) return;
    if (!state.canShoot) return;
    if (!state.charging) audio.chargeStart();
    state.charging = true;
    keys.toss = true;
    tossBtn.classList.add('pressed');
  }

  function releaseCharge() {
    if (!keys.toss && !state.charging) return;
    keys.toss = false;
    tossBtn.classList.remove('pressed');
    if (state.gameOver) return;
    if (state.charging) shoot();
  }

  function bindHoldButton(button, downFn, upFn) {
    button.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { button.setPointerCapture(e.pointerId); } catch {}
      downFn();
      button.classList.add('pressed');
    });

    button.addEventListener('pointerup', e => {
      e.preventDefault();
      upFn();
      button.classList.remove('pressed');
    });

    button.addEventListener('pointerleave', e => {
      if (button === tossBtn) return;
      upFn();
      button.classList.remove('pressed');
    });

    button.addEventListener('pointercancel', e => {
      e.preventDefault();
      upFn();
      button.classList.remove('pressed');
    });

    button.addEventListener('contextmenu', e => e.preventDefault());
  }

  bindHoldButton(leftBtn, () => keys.left = true, () => keys.left = false);
  bindHoldButton(rightBtn, () => keys.right = true, () => keys.right = false);
  bindHoldButton(tossBtn, startCharge, releaseCharge);

  tossBtn.addEventListener('click', e => {
    e.preventDefault();
    if (state.started && !state.gameOver && state.canShoot && !state.charging) shoot();
  });

  startGameBtn.addEventListener('click', e => {
    e.preventDefault();
    audio.init();
    startFromOverlay();
  });

  window.addEventListener('keydown', e => {
    if (e.repeat) return;
    audio.init();

    if (isPrimaryAction(e) && overlayVisible()) {
      e.preventDefault();
      startFromOverlay();
      return;
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      keys.left = true;
      leftBtn.classList.add('pressed');
      e.preventDefault();
    }

    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      keys.right = true;
      rightBtn.classList.add('pressed');
      e.preventDefault();
    }

    if (e.code === 'Space' || e.code === 'Enter') {
      startCharge();
      e.preventDefault();
    }
  });

  window.addEventListener('keyup', e => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      keys.left = false;
      leftBtn.classList.remove('pressed');
      e.preventDefault();
    }

    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      keys.right = false;
      rightBtn.classList.remove('pressed');
      e.preventDefault();
    }

    if (e.code === 'Space' || e.code === 'Enter') {
      releaseCharge();
      e.preventDefault();
    }
  });

  canvas.addEventListener('keydown', e => {
    if (e.repeat) return;
    if (isPrimaryAction(e) && overlayVisible()) {
      e.preventDefault();
      startFromOverlay();
    }
  });
  canvas.addEventListener('click', () => canvas.focus());

  window.addEventListener('blur', () => {
    keys.left = false;
    keys.right = false;
    releaseCharge();
    leftBtn.classList.remove('pressed');
    rightBtn.classList.remove('pressed');
  });

  window.addEventListener('resize', () => {
    fitCanvas();
    spawnStack();
  });

  fitCanvas();
  updateHud();
  chooseNewWindTarget();
  spawnStack();
  requestAnimationFrame(loop);

  resolvePlatformPlayer().then((player) => {
    platformPlayer = player;
    updatePlayerHud(player);
  });
})();
