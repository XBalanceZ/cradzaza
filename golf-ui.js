(() => {
  const BEST_KEY = 'cradzaza.golf.best';
  const SURFACE_TH = {
    tee: 'ทีออฟ',
    fairway: 'แฟร์เวย์',
    green: 'กรีน',
    rough: 'รัฟ',
    bunker: 'หลุมทราย',
    mud: 'โคลนหนืด',
    bridge: 'สะพาน',
    water: 'น้ำ',
    cup: 'ลงหลุม',
    ob: 'ออกนอกสนาม'
  };

  // Clean thin-stroke minimal SVG icons (zero cluttered emojis)
  const ICONS = {
    back: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 4.5L7 10l5.5 5.5"/></svg>',
    courses: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16.5V3.5"/><path d="M6 4.2l8.5 2.8L6 9.8" fill="currentColor" fill-opacity=".22"/><ellipse cx="6" cy="16.8" rx="3.4" ry="1.1"/></svg>',
    rules: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 4.2h4.2a2.3 2.3 0 0 1 2.3 2.3v9.8a1.8 1.8 0 0 0-1.8-1.8H4.5z"/><path d="M15.5 4.2h-4.2A2.3 2.3 0 0 0 9 6.5v9.8a1.8 1.8 0 0 1 1.8-1.8h4.7z"/></svg>',
    soundOn: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8h2.8l3.7-3.2v10.4L6.3 12H3.5z" fill="currentColor" fill-opacity=".2"/><path d="M13.2 7.2a4 4 0 0 1 0 5.6"/><path d="M15.6 4.8a7.4 7.4 0 0 1 0 10.4"/></svg>',
    soundOff: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8h2.8l3.7-3.2v10.4L6.3 12H3.5z"/><path d="M13.2 7.5l4.2 5"/><path d="M17.4 7.5l-4.2 5"/></svg>',
    score: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="4" width="13" height="12" rx="2.2"/><path d="M3.5 8.2h13"/><path d="M8.5 8.2V16"/></svg>',
    target: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="10" r="5.6"/><circle cx="10" cy="10" r="1.5" fill="currentColor"/><path d="M10 2.5v2.2M10 15.3v2.2M2.5 10h2.2M15.3 10h2.2"/></svg>',
    loft: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3.5 15.5c3.2-9 9-10 13-3.5"/><circle cx="16.5" cy="13.5" r="1.8" fill="currentColor"/></svg>',
    putt: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3.5 13.5h10"/><circle cx="4.5" cy="13.5" r="1.6" fill="currentColor"/><ellipse cx="15.5" cy="13.8" rx="2.4" ry="1.1"/></svg>',
    camOverview: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 10s3-4.8 7.5-4.8 7.5 4.8 7.5 4.8-3 4.8-7.5 4.8S2.5 10 2.5 10z"/><circle cx="10" cy="10" r="2.2"/></svg>',
    camFollow: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15.5V5"/><path d="M6.5 8.5L10 5l3.5 3.5"/><circle cx="10" cy="16" r="1.5" fill="currentColor"/></svg>',
    orb: `<svg class="golfOrbSvg" viewBox="0 0 88 88" aria-hidden="true">
      <circle class="golfOrbTrack" cx="44" cy="44" r="40" fill="none" stroke-width="3.5"/>
      <circle class="golfOrbProgress" cx="44" cy="44" r="40" fill="none" stroke-width="4" stroke-linecap="round" transform="rotate(-90 44 44)" stroke-dasharray="251.33" stroke-dashoffset="251.33"/>
      <defs>
        <radialGradient id="golfOrbGrad" cx="34%" cy="28%" r="68%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="68%" stop-color="#eef3f0"/>
          <stop offset="100%" stop-color="#cddad3"/>
        </radialGradient>
      </defs>
      <circle class="golfOrbBall" cx="44" cy="44" r="31" fill="url(#golfOrbGrad)"/>
      <g class="golfOrbDimples" fill="#9eb4a9" opacity=".42">
        <circle cx="34" cy="31" r="2.1"/><circle cx="44" cy="28" r="2.1"/><circle cx="54" cy="32" r="2.1"/>
        <circle cx="29" cy="40" r="2.1"/><circle cx="39" cy="38" r="2.2"/><circle cx="49" cy="39" r="2.2"/><circle cx="59" cy="42" r="2.1"/>
        <circle cx="33" cy="50" r="2.1"/><circle cx="44" cy="49" r="2.2"/><circle cx="54" cy="51" r="2.1"/>
        <circle cx="39" cy="59" r="2.0"/><circle cx="49" cy="59" r="2.0"/>
      </g>
      <path class="golfOrbCancel" d="M35 35l18 18M53 35L35 53" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round"/>
    </svg>`
  };

  // --- Minimal Web Audio SFX (synced cleanly with global mute state) ---
  const sfx = (() => {
    let ctx;
    let muted = false;
    function getCtx() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx ??= new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    function isEnabled() {
      if (muted) return false;
      return typeof ambience === 'undefined' || ambience.enabled;
    }
    function setMuted(next) {
      muted = !!next;
      if (typeof ambience !== 'undefined') ambience.setEnabled(!muted);
    }
    function syncFromAmbience() {
      if (typeof ambience !== 'undefined') muted = !ambience.enabled;
      return muted;
    }
    function strike(power, isPutt) {
      if (!isEnabled()) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = isPutt ? 'sine' : 'triangle';
      const base = isPutt ? 210 : 280 + power * 180;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + (isPutt ? 0.06 : 0.11));
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(isPutt ? 0.18 : 0.28, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (isPutt ? 0.09 : 0.14));
      osc.connect(gain).connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    }
    function splash() {
      if (!isEnabled()) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const len = Math.floor(c.sampleRate * 0.32);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
      const src = c.createBufferSource();
      src.buffer = buf;
      const flt = c.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(680, now);
      flt.frequency.exponentialRampToValueAtTime(220, now + 0.3);
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      src.connect(flt).connect(gain).connect(c.destination);
      src.start(now);
    }
    function cupDrop(isGood) {
      if (!isEnabled()) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      [520, 740, 620].forEach((freq, idx) => {
        const t = now + idx * 0.055;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.14, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        osc.connect(g).connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.1);
      });
      if (isGood) {
        [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((freq, idx) => {
          const t = now + 0.18 + idx * 0.075;
          const osc = c.createOscillator();
          const g = c.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.11, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
          osc.connect(g).connect(c.destination);
          osc.start(t);
          osc.stop(t + 0.46);
        });
      }
    }
    function bumper() {
      if (!isEnabled()) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(590, now + 0.045);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.14);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      osc.connect(g).connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    }
    function boost() {
      if (!isEnabled()) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(250, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.18);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(g).connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    }
    function portal() {
      if (!isEnabled()) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      [620, 930].forEach((freq, i) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'sine';
        const t = now + i * 0.04;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.25, t + 0.22);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
        osc.connect(g).connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.27);
      });
    }
    function mud() {
      if (!isEnabled()) return;
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.11);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.20, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      osc.connect(g).connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }
    function unlock() {
      if (isEnabled()) getCtx();
    }
    return {strike, splash, cupDrop, bumper, boost, portal, mud, isEnabled, setMuted, syncFromAmbience, unlock};
  })();

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setIconBtn(btn, iconKey, label) {
    btn.innerHTML = `<span class="golfSvgIcon" aria-hidden="true">${ICONS[iconKey]}</span>` + (label ? `<span>${label}</span>` : '');
  }

  function loadBest() {
    try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; }
    catch { return {}; }
  }
  function saveBest(courseKey, score) {
    try {
      const map = loadBest();
      if (map[courseKey] == null || score < map[courseKey]) {
        map[courseKey] = score;
        localStorage.setItem(BEST_KEY, JSON.stringify(map));
      }
    } catch {}
  }

  function formatWindDir(rad) {
    return ((rad * 180 / Math.PI) % 360 + 360) % 360;
  }

  // --- Shared 3D Golf Viewport & Drag-to-Aim + Tactile Orb Controller ---
  class GolfStage {
    constructor(hostEl, {isLocal = false, onExit, onShoot, onNextHole, onRestart, onOpenRules} = {}) {
      this.host = hostEl;
      this.golf = window.games.golf;
      this.isLocal = isLocal;
      this.onExit = onExit;
      this.onShoot = onShoot;
      this.onNextHole = onNextHole;
      this.onRestart = onRestart;
      this.onOpenRules = onOpenRules;

      this.active = false;
      this.rafId = 0;
      this.lastTime = 0;
      this.elapsed = 0;
      this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.hole = this.golf.holes[0];
      this.wind = {speed: 0, angle: 0};
      this.balls = [];
      this.focusBall = null;
      this.canShoot = false;
      this.overviewOnly = false;
      this.aimAngle = 0;
      this.shotType = 'loft';
      this.aimKeyDir = 0;
      this.aimKeyTime = 0;
      this.hasDraggedAim = false;

      // Hold-to-charge power bar state
      this.charging = false;
      this.chargeCancelled = false;
      this.chargePtrId = null;
      this.chargeOrigin = {x: 0, y: 0};
      this.chargePhase = 0;
      this.chargePower = 0.5;

      this.anim = null;
      this.bannerTimer = 0;

      this.buildDom();
      this.renderer = window.createGolfRenderer(this.canvas, this.golf, {
        onDrag: (dx, dy) => {
          if (!this.canShoot || this.anim || this.charging) return false;
          this.aimAngle += dx * 0.0044;
          this.renderer.nudgePitch(dy * 0.0022);
          if (!this.hasDraggedAim && Math.abs(dx) > 2) {
            this.hasDraggedAim = true;
            this.dragHint.hidden = true;
          }
          return true;
        }
      });
      this.renderer.setHole(this.hole);
      this.bindControls();
    }

    buildDom() {
      this.host.replaceChildren();
      this.host.classList.add('golfStageRoot');

      this.canvas = el('canvas', 'golfCanvas');
      this.canvas.setAttribute('aria-label', 'สนามกอล์ฟ 3 มิติ ลากซ้ายขวาเพื่อเล็งทิศทาง');
      this.host.append(this.canvas);

      // Top HUD overlay (ultra-clean: Score, Rules, Sound live inside the ☰ menu!)
      this.topHud = el('header', 'golfTopHud');
      const leftRow = el('div', 'golfHudRow');
      if (this.isLocal) {
        this.btnBack = el('button', 'golfPillBtn');
        this.btnBack.type = 'button';
        setIconBtn(this.btnBack, 'back', 'เกม');
        this.btnCourses = el('button', 'golfPillBtn golfAccentBtn');
        this.btnCourses.type = 'button';
        setIconBtn(this.btnCourses, 'courses', 'ด่าน');
        leftRow.append(this.btnBack, this.btnCourses);
      }

      this.holePill = el('div', 'golfHolePill');
      this.holeTitleEl = el('strong', '', '');
      this.holeSubEl = el('small', '', '');
      this.holePill.append(this.holeTitleEl, this.holeSubEl);
      leftRow.append(this.holePill);

      const metaRow = el('div', 'golfMetaRow');
      this.chipStroke = el('span', 'golfChip', 'สโตรก 0');
      this.chipDist = el('span', 'golfChip', '0 หลา');
      this.chipLie = el('span', 'golfChip', 'ทีออฟ');
      this.chipWind = el('span', 'golfChip golfWindChip');
      this.windArrow = el('span', 'golfWindArrow', '↑');
      this.windLabel = el('span', '', 'ลมสงบ');
      this.chipWind.append(this.windArrow, this.windLabel);
      metaRow.append(this.chipStroke, this.chipDist, this.chipLie, this.chipWind);

      this.topHud.append(leftRow, metaRow);
      this.host.append(this.topHud);

      // Shared-screen compact leaderboard
      this.leaderBox = el('aside', 'golfLeader');
      this.leaderBox.hidden = true;
      this.host.append(this.leaderBox);

      // Center floating callout banner
      this.banner = el('div', 'golfBanner');
      this.banner.setAttribute('role', 'status');
      this.banner.hidden = true;
      this.host.append(this.banner);

      // SIDE POWER BAR (pops up beside mobile controls while holding the Golf Orb!)
      this.powerWrap = el('div', 'golfPowerWrap');
      this.powerWrap.setAttribute('aria-hidden', 'true');
      this.powerPct = el('strong', 'golfPowerPct', '50%');
      this.powerTrack = el('div', 'golfPowerTrack');
      this.powerFill = el('div', 'golfPowerFill');
      this.powerTarget = el('div', 'golfPowerTarget');
      this.powerTarget.title = 'ระยะแนะนำถึงธง';
      this.powerTrack.append(this.powerFill, this.powerTarget);
      this.powerHint = el('small', 'golfPowerHint', 'ปล่อยเพื่อตี');
      this.powerWrap.append(this.powerPct, this.powerTrack, this.powerHint);
      this.host.append(this.powerWrap);

      // Minimal Bottom Control Cluster: Subtle Drag Cue + Utility Icons + Tactile Icon-Only Golf Orb!
      this.controls = el('div', 'golfControls');
      this.dragHint = el('small', 'golfDragHint', 'ลากบนสนามเพื่อเล็ง');

      const utilRow = el('div', 'golfUtilRow');
      this.btnSnapFlag = el('button', 'golfMiniBtn');
      this.btnSnapFlag.type = 'button';
      setIconBtn(this.btnSnapFlag, 'target', 'เล็งธง');
      this.btnShotType = el('button', 'golfMiniBtn');
      this.btnShotType.type = 'button';
      this.btnCamera = el('button', 'golfMiniBtn');
      this.btnCamera.type = 'button';
      utilRow.append(this.btnSnapFlag, this.btnShotType, this.btnCamera);

      const orbRow = el('div', 'golfOrbRow');
      this.btnShoot = el('button', 'golfShootOrb');
      this.btnShoot.type = 'button';
      this.btnShoot.setAttribute('aria-label', 'กดค้างเพื่อชาร์จพลังและปล่อยเพื่อตี');
      this.btnShoot.innerHTML = ICONS.orb;
      this.orbProgress = this.btnShoot.querySelector('.golfOrbProgress');
      orbRow.append(this.btnShoot);

      this.controls.append(this.dragHint, utilRow, orbRow);
      this.host.append(this.controls);

      // Spectator / Waiting bar
      this.waitBar = el('div', 'golfWaitBar');
      this.waitBar.hidden = true;
      this.waitLabel = el('span', 'golfWaitText', '');
      this.btnWaitCam = el('button', 'golfMiniBtn');
      this.btnWaitCam.type = 'button';
      this.btnWaitNext = el('button', 'golfPillBtn golfAccentBtn', 'ไปหลุมถัดไป →');
      this.btnWaitNext.type = 'button';
      this.btnWaitNext.hidden = true;
      this.waitBar.append(this.waitLabel, this.btnWaitCam, this.btnWaitNext);
      this.host.append(this.waitBar);

      // Modal Overlay
      this.overlay = el('div', 'golfOverlay');
      this.overlay.hidden = true;
      this.overlayCard = el('div', 'golfOverlayCard');
      this.overlay.append(this.overlayCard);
      this.host.append(this.overlay);
    }

    bindControls() {
      if (this.btnBack) this.btnBack.onclick = () => this.onExit?.();
      if (this.btnCourses) this.btnCourses.onclick = () => this.openCoursePicker();

      this.btnSnapFlag.onclick = () => {
        if (!this.focusBall) return;
        this.aimAngle = this.golf.angleToCup(this.hole, this.focusBall);
        this.renderer.resetOrbit();
      };

      this.btnShotType.onclick = () => {
        if (!this.canShoot || this.anim) return;
        this.shotType = this.shotType === 'putt' ? 'loft' : 'putt';
        this.syncShotTypeButton();
      };

      const toggleCam = () => {
        const next = this.renderer.getCameraMode() === 'overview' ? 'follow' : 'overview';
        this.renderer.setCameraMode(next);
        this.syncCamButtons();
      };
      this.btnCamera.onclick = toggleCam;
      this.btnWaitCam.onclick = toggleCam;
      this.btnWaitNext.onclick = () => this.onNextHole?.();

      // Press-and-Hold Icon-Only Golf Orb -> Side Power Bar pops up & orb halo sweeps!
      const startCharge = (e) => {
        if (!this.canShoot || this.anim || this.charging) return;
        e.preventDefault();
        sfx.unlock();
        this.btnShoot.setPointerCapture?.(e.pointerId);
        this.charging = true;
        this.chargeCancelled = false;
        this.chargePtrId = e.pointerId;
        this.chargeOrigin = {x: e.clientX, y: e.clientY};
        this.chargePhase = 0;
        this.chargePower = 0.08;
        this.btnShoot.classList.add('charging');
        this.btnShoot.classList.remove('cancelled');
        this.powerWrap.classList.add('visible');
        this.powerWrap.classList.remove('cancelled');
        this.powerHint.textContent = 'ปล่อยเพื่อตี';
        this.updateTargetMarker();
      };

      const moveCharge = (e) => {
        if (!this.charging || e.pointerId !== this.chargePtrId) return;
        const dist = Math.hypot(e.clientX - this.chargeOrigin.x, e.clientY - this.chargeOrigin.y);
        const cancel = dist > 76;
        if (cancel !== this.chargeCancelled) {
          this.chargeCancelled = cancel;
          this.btnShoot.classList.toggle('cancelled', cancel);
          this.powerWrap.classList.toggle('cancelled', cancel);
          this.powerHint.textContent = cancel ? 'ยกเลิกช็อต' : 'ปล่อยเพื่อตี';
        }
      };

      const finishCharge = (e, abort = false) => {
        if (!this.charging || (e && e.pointerId !== this.chargePtrId)) return;
        const power = Math.max(0.06, Math.min(1, this.chargePower));
        const shouldFire = !abort && !this.chargeCancelled;
        this.cancelCharge();
        if (shouldFire) {
          this.triggerShot(this.aimAngle, power, this.shotType);
        }
      };

      this.btnShoot.addEventListener('pointerdown', startCharge);
      this.btnShoot.addEventListener('pointermove', moveCharge);
      this.btnShoot.addEventListener('pointerup', e => finishCharge(e, false));
      this.btnShoot.addEventListener('pointercancel', e => finishCharge(e, true));
      this.btnShoot.addEventListener('contextmenu', e => e.preventDefault());

      // Desktop keyboard support (ArrowLeft / ArrowRight / Space hold / C / F / M)
      this._onKeyDown = (e) => {
        if (!this.active || !this.overlay.hidden) return;
        if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
        if (e.key === 'ArrowLeft') { e.preventDefault(); this.aimKeyDir = -1; this.aimAngle -= 0.025; }
        else if (e.key === 'ArrowRight') { e.preventDefault(); this.aimKeyDir = 1; this.aimAngle += 0.025; }
        else if (e.key === ' ' && !e.repeat && this.canShoot && !this.anim && !this.charging) {
          e.preventDefault();
          this.charging = true;
          this.chargeCancelled = false;
          this.chargePtrId = 'kbd';
          this.chargePhase = 0;
          this.chargePower = 0.08;
          this.btnShoot.classList.add('charging');
          this.btnShoot.classList.remove('cancelled');
          this.powerWrap.classList.add('visible');
          this.powerWrap.classList.remove('cancelled');
          this.updateTargetMarker();
        } else if (e.key.toLowerCase() === 'c') {
          toggleCam();
        } else if (e.key.toLowerCase() === 'f') {
          this.btnSnapFlag.click();
        } else if (e.key.toLowerCase() === 'm') {
          sfx.setMuted(!sfx.syncFromAmbience());
        }
      };
      this._onKeyUp = (e) => {
        if (!this.active) return;
        if (e.key === 'ArrowLeft' && this.aimKeyDir === -1) this.aimKeyDir = 0;
        if (e.key === 'ArrowRight' && this.aimKeyDir === 1) this.aimKeyDir = 0;
        if (e.key === ' ' && this.charging && this.chargePtrId === 'kbd') {
          e.preventDefault();
          const p = Math.max(0.06, Math.min(1, this.chargePower));
          this.cancelCharge();
          this.triggerShot(this.aimAngle, p, this.shotType);
        }
      };
      window.addEventListener('keydown', this._onKeyDown);
      window.addEventListener('keyup', this._onKeyUp);

      this.overlay.addEventListener('click', (e) => {
        if (e.target === this.overlay && this.overlayDismissible) {
          this.overlay.hidden = true;
        }
      });
    }

    cancelCharge() {
      this.charging = false;
      this.chargeCancelled = false;
      this.chargePtrId = null;
      this.btnShoot.classList.remove('charging', 'cancelled');
      this.btnShoot.removeAttribute('data-zone');
      if (this.orbProgress) this.orbProgress.style.strokeDashoffset = '251.33';
      this.powerWrap.classList.remove('visible', 'cancelled');
    }

    updateTargetMarker() {
      if (!this.focusBall) return;
      const est = this.golf.estimatePower(this.hole, this.focusBall, this.shotType);
      this.powerTarget.style.bottom = Math.round(est * 100) + '%';
    }

    syncShotTypeButton() {
      const isPutt = this.shotType === 'putt';
      setIconBtn(this.btnShotType, isPutt ? 'putt' : 'loft', isPutt ? 'พัตต์' : 'ตีลอย');
      this.btnShotType.classList.toggle('isPutt', isPutt);
      this.updateTargetMarker();
    }

    syncCamButtons() {
      const isOver = this.renderer.getCameraMode() === 'overview';
      const icon = isOver ? 'camFollow' : 'camOverview';
      const text = isOver ? 'มุมตี' : 'มุมสูง';
      setIconBtn(this.btnCamera, icon, text);
      setIconBtn(this.btnWaitCam, icon, text);
    }

    showBanner(text, tone = 'info', duration = 2200) {
      clearTimeout(this.bannerTimer);
      this.banner.textContent = text;
      this.banner.dataset.tone = tone;
      this.banner.hidden = false;
      this.bannerTimer = setTimeout(() => { this.banner.hidden = true; }, duration);
    }

    triggerShot(angle, power, shotType) {
      if (!this.canShoot || this.anim) return;
      const shotTime = Math.round((this.elapsed % 3600) * 1000) / 1000;
      this.onShoot?.({angle, power, shotType, shotTime});
    }

    playShotAnimation(shotInfo, onComplete) {
      const hole = this.golf.holeMap[shotInfo.holeId] || this.hole;
      const shotTime = Number.isFinite(shotInfo.shotTime) ? shotInfo.shotTime : this.elapsed;
      const sim = shotInfo.frames
        ? shotInfo
        : this.golf.simulateShot(hole, shotInfo.startPos, shotInfo.angle, shotInfo.power, shotInfo.wind, shotInfo.shotType, shotTime);

      sfx.strike(shotInfo.power ?? 0.5, sim.shotType === 'putt');

      if (this.reducedMotion) {
        if (sim.outcome === 'water') sfx.splash();
        else if (sim.outcome === 'holed') sfx.cupDrop((shotInfo.strokes ?? 3) <= hole.par);
        onComplete?.(sim);
        return;
      }

      this.anim = {
        actorId: shotInfo.actorId,
        angle: shotInfo.angle ?? 0,
        shotType: sim.shotType,
        shotTime,
        frames: sim.frames,
        events: sim.events || [],
        nextEv: 0,
        sim,
        shotInfo,
        index: 0,
        speed: 1.15,
        trail: [],
        onComplete
      };
    }

    setActive(flag) {
      if (this.active === flag) return;
      this.active = flag;
      if (!flag) {
        cancelAnimationFrame(this.rafId);
        this.cancelCharge();
        this.aimKeyDir = 0;
        return;
      }
      this.lastTime = performance.now();
      const loop = (now) => {
        if (!this.active) return;
        const dt = Math.min((now - this.lastTime) / 1000, 0.05);
        this.lastTime = now;
        this.elapsed += dt;
        this.tick(dt);
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }

    tick(dt) {
      if (this.aimKeyDir !== 0 && this.canShoot && !this.anim && !this.charging) {
        this.aimKeyTime += dt;
        const rate = this.aimKeyTime > 0.32 ? 1.25 : 0.55;
        this.aimAngle += this.aimKeyDir * rate * dt;
      }

      if (this.charging) {
        this.chargePhase += dt * 1.38;
        const tri = 1 - Math.abs((this.chargePhase % 2) - 1);
        const eased = 0.06 + tri * 0.94;
        this.chargePower = eased;
        const pct = Math.round(eased * 100);
        const zone = eased < 0.62 ? 'low' : eased < 0.86 ? 'mid' : 'high';
        this.powerPct.textContent = pct + '%';
        this.powerFill.style.height = pct + '%';
        this.powerFill.dataset.zone = zone;
        this.btnShoot.dataset.zone = zone;
        if (this.orbProgress) {
          this.orbProgress.style.strokeDashoffset = (251.33 * (1 - eased)).toFixed(2);
        }
      }

      let animBall = null;
      let animAngle = 0;
      let trail = null;
      let renderTime = this.elapsed;
      if (this.anim) {
        const a = this.anim;
        a.index += dt * 36 * a.speed;
        const idx = Math.min(a.frames.length - 1, Math.floor(a.index));
        const nextIdx = Math.min(a.frames.length - 1, idx + 1);
        const frac = Math.min(1, a.index - idx);
        const f0 = a.frames[idx], f1 = a.frames[nextIdx];
        const jumpDist = Math.hypot(f1.x - f0.x, f1.z - f0.z);
        const bx = jumpDist > 8 ? f1.x : f0.x + (f1.x - f0.x) * frac;
        const by = jumpDist > 8 ? f1.y : f0.y + (f1.y - f0.y) * frac;
        const bz = jumpDist > 8 ? f1.z : f0.z + (f1.z - f0.z) * frac;
        animBall = {x: bx, y: by, z: bz};
        animAngle = a.angle;
        renderTime = a.shotTime + a.index * (2 / 60);
        if (a.trail.length && Math.hypot(bx - a.trail[a.trail.length - 1].x, bz - a.trail[a.trail.length - 1].z) > 8) {
          a.trail = [];
        }
        a.trail.push({x: bx, y: by, z: bz});
        if (a.trail.length > 48) a.trail.shift();
        trail = a.trail;

        while (a.nextEv < a.events.length && idx >= a.events[a.nextEv].frame) {
          const ev = a.events[a.nextEv++];
          if (ev.type === 'bumper') {
            sfx.bumper();
            if (ev.kind === 'mushroom' || ev.bumperIdx !== undefined) {
              this.renderer.spawnBumperHit?.(ev.x, ev.z, ev.bumperIdx);
            } else {
              this.renderer.spawnWoodPuff?.(ev.x, ev.z);
            }
          } else if (ev.type === 'boost') {
            sfx.boost();
            this.renderer.spawnBoostBurst?.(ev.x, ev.z, ev.dirAngle ?? a.angle);
          } else if (ev.type === 'portal') {
            sfx.portal();
            this.renderer.spawnPortalVfx?.(ev.fromX, ev.fromZ, ev.toX ?? ev.x, ev.toZ ?? ev.z, ev.color);
          } else if (ev.type === 'mud') {
            sfx.mud();
            this.renderer.spawnMudSplash?.(ev.x, ev.z);
          }
        }

        if (a.index >= a.frames.length - 1) {
          const done = a;
          this.anim = null;
          if (done.sim.outcome === 'water') {
            this.renderer.spawnSplash(done.sim.impactPos.x, done.sim.impactPos.z);
            sfx.splash();
          } else if (done.sim.outcome === 'holed') {
            const cupY = this.golf.elevationAt(this.hole, this.hole.cup.x, this.hole.cup.z);
            const isGood = (done.shotInfo.strokes ?? 3) <= this.hole.par;
            if (isGood) this.renderer.spawnCelebrate(this.hole.cup.x, cupY, this.hole.cup.z);
            sfx.cupDrop(isGood);
          }
          done.onComplete?.(done.sim);
        }
      }

      const renderBalls = this.balls.map(b => {
        if (this.anim && b.id === this.anim.actorId && animBall) {
          return {...b, x: animBall.x, y: animBall.y, z: animBall.z, hidden: false};
        }
        return b;
      });

      this.renderer.render({
        balls: renderBalls,
        focusBall: this.focusBall,
        animBall,
        animAngle,
        animShotType: this.anim?.shotType,
        trail,
        wind: this.wind,
        aimAngle: this.aimAngle,
        shotType: this.shotType,
        charging: this.charging && !this.chargeCancelled,
        chargePower: this.chargePower,
        showAim: this.canShoot && !this.anim && !!this.focusBall,
        overviewOnly: this.overviewOnly
      }, renderTime, dt);
    }

    updateHud({hole, holeIndex, totalHoles, strokes, ball, wind, turnPlayer, canShoot, waitText, showNextBtn, players}) {
      if (hole && hole.id !== this.hole?.id) {
        this.hole = hole;
        this.renderer.setHole(hole);
      }
      this.wind = wind || {speed: 0, angle: 0};
      this.canShoot = !!canShoot;

      this.holeTitleEl.textContent = `หลุม ${holeIndex + 1}/${totalHoles} · พาร์ ${hole.par} · ${hole.name}`;
      this.holeSubEl.textContent = `${hole.inspiration} (ย่อระยะ ${hole.gameYards} หลา)`;

      this.chipStroke.textContent = `สโตรก ${strokes}/${hole.maxStrokes}`;
      const refBall = ball || hole.tee;
      const dist = Math.round(this.golf.distanceToCup(hole, refBall));
      this.chipDist.textContent = `ธง ${dist} หลา`;
      const surf = this.golf.surfaceAt(hole, refBall.x, refBall.z);
      this.chipLie.textContent = SURFACE_TH[surf] || surf;
      this.chipLie.dataset.surface = surf;

      if (this.wind.speed > 0.15) {
        this.windArrow.hidden = false;
        this.windArrow.style.transform = `rotate(${formatWindDir(this.wind.angle)}deg)`;
        this.windLabel.textContent = `ลม ${this.wind.speed.toFixed(1)}`;
      } else {
        this.windArrow.hidden = true;
        this.windLabel.textContent = 'ลมสงบ';
      }

      this.controls.hidden = !this.canShoot;
      this.dragHint.hidden = !this.canShoot || this.hasDraggedAim;
      this.waitBar.hidden = this.canShoot || (!waitText && !showNextBtn);
      this.waitLabel.textContent = waitText || '';
      this.btnWaitNext.hidden = !showNextBtn;

      if (players && players.length > 0 && this.overviewOnly) {
        this.leaderBox.hidden = false;
        this.leaderBox.replaceChildren();
        this.leaderBox.append(el('small', 'golfLeaderTitle', 'ตารางคะแนน'));
        const sorted = [...players].filter(p => p.active).sort((a, b) => (a.total + a.strokes) - (b.total + b.strokes));
        for (const p of sorted.slice(0, 6)) {
          const row = el('div', 'golfLeaderRow' + (p.isTurn ? ' isTurn' : ''));
          const dot = el('span', 'golfColorDot');
          dot.style.background = p.color;
          row.append(dot, el('span', 'golfLeaderName', p.name), el('b', '', `${p.total + p.strokes}`));
          this.leaderBox.append(row);
        }
      } else {
        this.leaderBox.hidden = true;
      }

      this.syncShotTypeButton();
      this.syncCamButtons();
    }

    prepareAimForBall(ball, keepAngle = false) {
      this.focusBall = ball ? {x: ball.x, z: ball.z} : null;
      if (!ball) return;
      if (!keepAngle) {
        this.aimAngle = this.golf.angleToCup(this.hole, ball);
      }
      this.shotType = this.golf.defaultShotType(this.hole, ball);
      this.syncShotTypeButton();
    }

    openOverlay(renderFn, dismissible = true) {
      this.overlayDismissible = dismissible;
      this.overlayCard.replaceChildren();
      renderFn(this.overlayCard);
      this.overlay.hidden = false;
    }

    closeOverlay() { this.overlay.hidden = true; }

    toggleScorecard() {
      if (!this.overlay.hidden && this.overlayDismissible) {
        this.overlay.hidden = true;
        return;
      }
      this.showScorecardFn?.();
    }

    openCoursePicker() { this.openCoursePickerFn?.(); }

    destroy() {
      this.setActive(false);
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      this.renderer?.destroy?.();
    }
  }

  // --- Shared Scorecard Table Builder (safe DOM, textContent only) ---
  function buildScorecardTable(golf, holeIds, rows) {
    const wrap = el('div', 'golfTableWrap');
    const table = el('table', 'golfScoreTable');
    const thead = el('thead');
    const hRow = el('tr');
    hRow.append(el('th', '', 'ผู้เล่น'));
    for (const hid of holeIds) {
      const h = golf.holeMap[hid];
      const th = el('th', '', `#${h.number}`);
      th.title = `${h.name} (พาร์ ${h.par})`;
      hRow.append(th);
    }
    hRow.append(el('th', '', 'รวม'), el('th', '', 'พาร์'));
    thead.append(hRow);

    const parRow = el('tr', 'golfParRow');
    parRow.append(el('td', '', 'พาร์'));
    let sumPar = 0;
    for (const hid of holeIds) {
      const p = golf.holeMap[hid].par;
      sumPar += p;
      parRow.append(el('td', '', String(p)));
    }
    parRow.append(el('td', '', String(sumPar)), el('td', '', 'E'));
    thead.append(parRow);
    table.append(thead);

    const tbody = el('tbody');
    const sorted = [...rows].sort((a, b) => a.total - b.total);
    for (const r of sorted) {
      const tr = el('tr');
      const nameTd = el('td', 'golfPlayerCell');
      if (r.color) {
        const dot = el('span', 'golfColorDot');
        dot.style.background = r.color;
        nameTd.append(dot);
      }
      nameTd.append(document.createTextNode(r.name));
      tr.append(nameTd);
      let playedPar = 0;
      for (const hid of holeIds) {
        const entry = r.scores.find(s => s.holeId === hid);
        if (entry) {
          playedPar += entry.par;
          tr.append(el('td', entry.diff < 0 ? 'underPar' : entry.diff > 0 ? 'overPar' : 'evenPar', String(entry.strokes)));
        } else {
          tr.append(el('td', 'mutedCell', '–'));
        }
      }
      const rel = playedPar ? golf.formatRelative(r.total - playedPar) : '–';
      tr.append(el('td', 'totalCell', String(r.total)), el('td', 'relCell', rel));
      tbody.append(tr);
    }
    table.append(tbody);
    wrap.append(table);
    return wrap;
  }

  // --- LOCAL SOLO GOLF CONTROLLER ---
  const localController = (() => {
    let stage = null;
    let courseId = 'beginner';
    let singleHoleId = 'h1';
    let windMode = 'auto';
    let pickerTab = 'beginner';
    let holeIds = [];
    let holeIndex = 0;
    let ball = {x: 0, z: 0};
    let strokes = 0;
    let scores = [];
    let total = 0;

    function getHole() {
      return window.games.golf.holeMap[holeIds[holeIndex]];
    }

    function startCourse(nextCourseId = courseId, nextSingleId = singleHoleId, nextWind = windMode) {
      const golf = window.games.golf;
      courseId = nextCourseId;
      singleHoleId = nextSingleId;
      windMode = nextWind;
      if (courseId !== 'single') pickerTab = courseId;
      else pickerTab = golf.holeMap[singleHoleId]?.course || 'beginner';
      holeIds = golf.getCourseHoles(courseId, singleHoleId);
      holeIndex = 0;
      scores = [];
      total = 0;
      loadHole(0);
    }

    function loadHole(idx) {
      const golf = window.games.golf;
      holeIndex = idx;
      const hole = getHole();
      ball = {x: hole.tee.x, z: hole.tee.z};
      strokes = 0;
      stage.closeOverlay();
      stage.balls = [{id: 'solo', x: ball.x, z: ball.z, color: '#ffffff'}];
      stage.updateHud({
        hole,
        holeIndex,
        totalHoles: holeIds.length,
        strokes,
        ball,
        wind: golf.resolveWind(hole, windMode),
        canShoot: true
      });
      stage.prepareAimForBall(ball, false);
    }

    function handleLocalShot({angle, power, shotType, shotTime}) {
      const golf = window.games.golf;
      const hole = getHole();
      const wind = golf.resolveWind(hole, windMode);
      const sim = golf.simulateShot(hole, ball, angle, power, wind, shotType, shotTime);
      const nextStrokes = strokes + 1 + sim.penalty;
      const maxed = sim.outcome !== 'holed' && nextStrokes >= hole.maxStrokes;
      const finalStrokes = maxed ? hole.maxStrokes : nextStrokes;

      stage.updateHud({
        hole, holeIndex, totalHoles: holeIds.length,
        strokes: finalStrokes, ball, wind, canShoot: false
      });

      stage.playShotAnimation({
        actorId: 'solo', holeId: hole.id, angle, power, shotType: sim.shotType, shotTime, wind,
        startPos: sim.startPos, frames: sim.frames, events: sim.events, outcome: sim.outcome,
        impactPos: sim.impactPos, strokes: finalStrokes
      }, () => {
        strokes = finalStrokes;
        ball = {...sim.endPos};
        stage.balls = [{id: 'solo', x: ball.x, z: ball.z, color: '#ffffff', hidden: sim.outcome === 'holed'}];

        if (sim.outcome === 'water') {
          stage.showBanner('ตกน้ำ · ปรับ +1 สโตรก', 'warn', 2100);
        } else if (sim.outcome === 'ob') {
          stage.showBanner('ออกนอกสนาม · ปรับ +1 สโตรก', 'warn', 2100);
        }

        if (sim.outcome === 'holed' || maxed) {
          const label = golf.scoreName(strokes, hole.par);
          scores.push({holeId: hole.id, par: hole.par, strokes, diff: strokes - hole.par, maxed});
          total += strokes;
          stage.showBanner(maxed ? `ครบเพดาน ${hole.maxStrokes} สโตรก` : `${label.en} · ${label.th}`, maxed ? 'warn' : label.tone, 2600);
          setTimeout(() => showHoleResult(label, maxed), 750);
        } else {
          stage.updateHud({
            hole, holeIndex, totalHoles: holeIds.length,
            strokes, ball, wind, canShoot: true
          });
          stage.prepareAimForBall(ball, false);
        }
      });
    }

    function showHoleResult(label, maxed) {
      const golf = window.games.golf;
      const hole = getHole();
      const isLast = holeIndex + 1 >= holeIds.length;
      if (isLast) {
        const key = courseId === 'single' ? 'single:' + singleHoleId : courseId;
        saveBest(key, total);
      }
      stage.openOverlay(card => {
        card.append(
          el('small', 'golfTag', isLast ? 'จบคอร์สแล้ว' : `จบหลุม ${holeIndex + 1}/${holeIds.length}`),
          el('h2', '', maxed ? `เพดานสโตรก (${strokes})` : `${label.en} · ${label.th}`),
          el('p', 'golfSub', `${hole.name} · พาร์ ${hole.par} · ใช้ไป ${strokes} สโตรก`),
          buildScorecardTable(golf, holeIds, [{name: 'คุณ', color: '#ffffff', scores, total}])
        );
        const actions = el('div', 'golfOverlayActions');
        if (!isLast) {
          const nextBtn = el('button', 'main', 'หลุมถัดไป →');
          nextBtn.onclick = () => loadHole(holeIndex + 1);
          actions.append(nextBtn);
        } else {
          const againBtn = el('button', 'main', 'เล่นคอร์สนี้ใหม่');
          againBtn.onclick = () => startCourse(courseId, singleHoleId, windMode);
          actions.append(againBtn);
        }
        const pickBtn = el('button', '', 'เลือกด่านอื่น');
        pickBtn.onclick = () => openPicker();
        actions.append(pickBtn);
        card.append(actions);
      }, false);
    }

    function showScorecard() {
      const golf = window.games.golf;
      stage.openOverlay(card => {
        const head = el('div', 'golfCardHead');
        head.append(el('h2', '', 'ตารางคะแนน'));
        const close = el('button', '', 'ปิด');
        close.onclick = () => stage.closeOverlay();
        head.append(close);
        card.append(head, buildScorecardTable(golf, holeIds, [{name: 'คุณ', color: '#ffffff', scores, total}]));
        const acts = el('div', 'golfOverlayActions');
        const retryHole = el('button', '', 'เริ่มหลุมนี้ใหม่');
        retryHole.onclick = () => loadHole(holeIndex);
        const pickBtn = el('button', '', 'เลือกด่าน');
        pickBtn.onclick = () => openPicker();
        acts.append(retryHole, pickBtn);
        card.append(acts);
      }, true);
    }

    // Clean Categorized Course Picker (5 category tabs — never sprawls all 12 holes at once!)
    const CATEGORY_META = [
      {id: 'beginner', label: 'มือใหม่', mood: 'Morning Meadow', tone: 'meadow'},
      {id: 'classic', label: 'คลาสสิก', mood: 'Golden Afternoon', tone: 'golden'},
      {id: 'pro', label: 'โปร', mood: 'Twilight Coast', tone: 'twilight'},
      {id: 'master', label: 'มาสเตอร์', mood: 'Sakura Mist', tone: 'sakura'},
      {id: 'full12', label: 'ครบ 12', mood: 'Full Championship', tone: 'full'}
    ];

    function openPicker(tab = pickerTab) {
      const golf = window.games.golf;
      const best = loadBest();
      pickerTab = CATEGORY_META.some(c => c.id === tab) ? tab : 'beginner';

      stage.openOverlay(card => {
        const head = el('div', 'golfCardHead');
        head.append(el('h2', '', 'เลือกสนาม'));
        const close = el('button', '', 'ปิด');
        close.onclick = () => stage.closeOverlay();
        head.append(close);
        card.append(head);

        // Category Tabs
        const tabs = el('div', 'golfCatTabs');
        tabs.setAttribute('role', 'tablist');
        for (const cat of CATEGORY_META) {
          const btn = el('button', 'golfCatTab' + (pickerTab === cat.id ? ' active' : ''), cat.label);
          btn.type = 'button';
          btn.setAttribute('role', 'tab');
          btn.setAttribute('aria-selected', String(pickerTab === cat.id));
          btn.onclick = () => openPicker(cat.id);
          tabs.append(btn);
        }
        card.append(tabs);

        const activeCat = CATEGORY_META.find(c => c.id === pickerTab);
        const courseObj = golf.courses.find(c => c.id === pickerTab);

        // Themed Category Hero Card
        const hero = el('div', 'golfCourseHero');
        hero.dataset.tone = activeCat.tone;
        const heroInfo = el('div', 'golfHeroInfo');
        const bScore = best[courseObj.id] != null ? ` · สถิติดีสุด ${best[courseObj.id]}` : '';
        heroInfo.append(
          el('small', 'golfHeroMood', activeCat.mood),
          el('strong', '', courseObj.name),
          el('p', '', courseObj.subtitle + bScore)
        );
        const playBtn = el('button', 'golfHeroPlay', pickerTab === 'full12' ? 'ออกรอบครบ 12 หลุม' : 'ออกรอบ 3 หลุม');
        playBtn.type = 'button';
        playBtn.onclick = () => startCourse(courseObj.id, courseObj.holeIds[0], windMode);
        hero.append(heroInfo, playBtn);
        card.append(hero);

        // Compact wind selector row
        const windRow = el('div', 'golfPickRow');
        windRow.append(el('small', '', 'ลม'));
        for (const w of golf.windModes) {
          const b = el('button', 'golfChipBtn' + (windMode === w.id ? ' active' : ''), w.name);
          b.type = 'button';
          b.onclick = () => { windMode = w.id; openPicker(pickerTab); };
          windRow.append(b);
        }
        card.append(windRow);

        // Holes inside this category only (3 clean rows, or 4 stage summaries for full12)
        if (pickerTab === 'full12') {
          const summary = el('div', 'golfFullList');
          for (const tier of CATEGORY_META.slice(0, 4)) {
            const c = golf.courses.find(x => x.id === tier.id);
            const row = el('div', 'golfStageRow');
            row.append(
              el('span', 'golfStageBadge', tier.label),
              el('span', 'golfStageNames', c.holeIds.map(id => golf.holeMap[id].name).join(' · ')),
              el('small', '', `พาร์ ${c.holeIds.reduce((s, id) => s + golf.holeMap[id].par, 0)}`)
            );
            summary.append(row);
          }
          card.append(summary);
        } else {
          card.append(el('small', 'golfPickHeading', 'หรือแตะเพื่อซ้อมหลุมเดี่ยวในหมวดนี้'));
          const list = el('div', 'golfHoleList');
          for (const hid of courseObj.holeIds) {
            const h = golf.holeMap[hid];
            const isActive = courseId === 'single' && singleHoleId === h.id;
            const row = el('button', 'golfHoleRow' + (isActive ? ' active' : ''));
            row.type = 'button';
            const num = el('span', 'golfHoleNum', String(h.number));
            const info = el('span', 'golfHoleMeta');
            info.append(el('strong', '', h.name), el('small', '', `${h.inspiration} · ${h.gameYards} หลา`));
            const par = el('span', 'golfHolePar', `พาร์ ${h.par}`);
            row.append(num, info, par);
            row.onclick = () => startCourse('single', h.id, windMode);
            list.append(row);
          }
          card.append(list);
        }
      }, true);
    }

    function open() {
      const container = document.getElementById('golfLocal');
      if (!stage) {
        stage = new GolfStage(container, {
          isLocal: true,
          onExit: () => {
            close();
            if (typeof leaveGame === 'function') leaveGame();
          },
          onShoot: handleLocalShot,
          onOpenRules: () => {
            if (typeof showRules === 'function') showRules(window.games.golf);
          }
        });
        stage.showScorecardFn = showScorecard;
        stage.openCoursePickerFn = () => openPicker(pickerTab);
      }
      container.hidden = false;
      stage.setActive(true);
      startCourse(courseId, singleHoleId, windMode);
    }

    function close() {
      const container = document.getElementById('golfLocal');
      if (stage) stage.setActive(false);
      if (container) container.hidden = true;
    }

    return {
      open,
      close,
      isOpen: () => !document.getElementById('golfLocal')?.hidden,
      openScorecard: () => stage && showScorecard(),
      openPicker: () => stage && openPicker(pickerTab),
      resetHole: () => stage && loadHole(holeIndex)
    };
  })();

  // --- ONLINE SHARED SCREEN & PHONE CONTROLLER ---
  const onlineController = (() => {
    let stage = null;
    let latestState = null;
    let sendFn = null;
    let lastShotSeq = 0;
    let lastTurnKey = '';
    let lastHoleKey = '';
    let pendingShoot = false;
    let optimistic = null;

    function ensureStage() {
      const host = document.getElementById('golfBoard');
      if (!stage) {
        stage = new GolfStage(host, {
          isLocal: false,
          onShoot: ({angle, power, shotType, shotTime}) => {
            if (!latestState || pendingShoot) return;
            pendingShoot = true;
            const s = latestState;
            const me = s.players.find(p => p.id === s.you);
            const hole = window.games.golf.holeMap[s.holeId];
            // Optimistic 0ms instant launch using deterministic physics — eliminates wait-freeze before ball moves!
            if (me?.ball && hole) {
              const sim = window.games.golf.simulateShot(hole, me.ball, angle, power, s.wind, shotType, shotTime);
              const nextStrokes = (me.strokes || 0) + 1 + sim.penalty;
              const maxed = sim.outcome !== 'holed' && nextStrokes >= hole.maxStrokes;
              const finalStrokes = maxed ? hole.maxStrokes : nextStrokes;
              const expectedSeq = (s.lastShot?.seq || 0) + 1;
              optimistic = {seq: expectedSeq, actorId: s.you, holeId: hole.id, roundId: s.roundId, done: false};
              stage.canShoot = false;
              stage.controls.hidden = true;
              stage.dragHint.hidden = true;
              stage.playShotAnimation({
                actorId: s.you,
                actorName: me.name,
                holeId: hole.id,
                angle, power, shotType: sim.shotType, shotTime, wind: s.wind,
                startPos: sim.startPos, frames: sim.frames, events: sim.events, outcome: sim.outcome,
                impactPos: sim.impactPos, strokes: finalStrokes
              }, () => {
                if (optimistic) optimistic.done = true;
                if (sim.outcome === 'water') stage.showBanner('ตกน้ำ · ปรับ +1 สโตรก', 'warn', 2100);
                else if (sim.outcome === 'ob') stage.showBanner('ออกนอกสนาม · ปรับ +1 สโตรก', 'warn', 2100);
                else if (maxed) stage.showBanner(`ครบเพดาน ${hole.maxStrokes} สโตรก`, 'warn', 2200);
                else if (sim.outcome === 'holed') {
                  const lbl = window.games.golf.scoreName(finalStrokes, hole.par);
                  stage.showBanner(`${lbl.en} · ${lbl.th}`, lbl.tone, 2400);
                }
                if (latestState && !pendingShoot) {
                  optimistic = null;
                  applyStateToStage(latestState);
                } else {
                  stage.balls = stage.balls.map(b => b.id === s.you
                    ? {...b, x: sim.endPos.x, z: sim.endPos.z, hidden: sim.outcome === 'holed'}
                    : b);
                  stage.focusBall = {x: sim.endPos.x, z: sim.endPos.z};
                  stage.aimAngle = window.games.golf.angleToCup(hole, sim.endPos);
                }
              });
            }
            sendFn?.('golfShoot', false, {angle, power, shotType, shotTime});
          },
          onNextHole: () => {
            sendFn?.('golfNextHole');
          }
        });
        stage.showScorecardFn = () => renderOnlineScorecard(true);
      }
      return stage;
    }

    function renderOnlineScorecard(dismissible) {
      if (!latestState || !stage) return;
      const golf = window.games.golf;
      const s = latestState;
      const activePlayers = s.players.filter(p => p.active);
      const isFinished = s.stage === 'finished';
      const isHoleEnd = s.stage === 'holeEnd';
      const canAdvance = s.you === -1 || s.isController;
      const hole = golf.holeMap[s.holeId];

      stage.openOverlay(card => {
        const head = el('div', 'golfCardHead');
        head.append(el('h2', '', isFinished ? 'สรุปผลการแข่งขัน' : isHoleEnd ? `จบหลุม ${s.holeIndex + 1}/${s.holeIds.length} · ${hole.name}` : 'ตารางคะแนน'));
        if (dismissible) {
          const close = el('button', '', 'ปิด');
          close.onclick = () => stage.closeOverlay();
          head.append(close);
        }
        card.append(head);

        if (isFinished && activePlayers.length) {
          const sorted = [...activePlayers].sort((a, b) => a.total - b.total);
          const bestScore = sorted[0].total;
          const winners = sorted.filter(p => p.total === bestScore).map(p => p.name).join(', ');
          card.append(el('p', 'golfWinnerText', `แชมป์: ${winners} (${bestScore} สโตรก · ${golf.formatRelative(bestScore - s.totalPar)})`));
        }

        card.append(buildScorecardTable(golf, s.holeIds, activePlayers));

        const actions = el('div', 'golfOverlayActions');
        if (isHoleEnd && canAdvance) {
          const next = el('button', 'main', 'ไปหลุมถัดไป →');
          next.onclick = () => sendFn?.('golfNextHole');
          actions.append(next);
        } else if (isHoleEnd) {
          actions.append(el('small', 'golfWaitHint', 'รอจอกลางหรือผู้คุมกดไปหลุมถัดไป…'));
        }
        if (isFinished && canAdvance) {
          const again = el('button', 'main', 'เล่นอีกรอบ');
          again.onclick = () => sendFn?.('start');
          const resetBtn = el('button', '', 'กลับห้องรอ');
          resetBtn.onclick = () => sendFn?.('reset');
          actions.append(again, resetBtn);
        }
        if (actions.childElementCount) card.append(actions);
      }, dismissible);
    }

    function applyStateToStage(s) {
      const golf = window.games.golf;
      const st = ensureStage();
      const hole = golf.holeMap[s.holeId];
      const screen = s.you === -1;
      const me = screen ? null : s.players.find(p => p.id === s.you);
      const turnPlayer = s.players.find(p => p.id === s.turnId);
      const isMyTurn = !screen && s.stage === 'aiming' && s.turnId === s.you && !pendingShoot;

      st.overviewOnly = screen;
      st.balls = s.players.filter(p => p.active && p.ball).map(p => ({
        id: p.id, x: p.ball.x, z: p.ball.z, color: p.color, hidden: p.holed
      }));

      const focusP = isMyTurn ? me : (turnPlayer || me || s.players.find(p => p.active));
      const focusBall = focusP?.ball || hole.tee;
      const holeKey = `${s.roundId}:${s.holeIndex}`;
      const turnKey = `${holeKey}:${s.turnId}:${turnPlayer?.strokes ?? 0}`;

      if (holeKey !== lastHoleKey) {
        lastHoleKey = holeKey;
        st.closeOverlay();
      }

      st.updateHud({
        hole,
        holeIndex: s.holeIndex,
        totalHoles: s.holeIds.length,
        strokes: (isMyTurn ? me?.strokes : turnPlayer?.strokes) ?? 0,
        ball: focusBall,
        wind: s.wind,
        turnPlayer: turnPlayer ? {
          color: turnPlayer.color,
          label: isMyTurn ? 'ตาของคุณ!' : `ตาของ ${turnPlayer.name}`
        } : null,
        canShoot: isMyTurn,
        waitText: s.stage === 'aiming'
          ? (screen ? (turnPlayer ? `รอ ${turnPlayer.name} ตีจากมือถือ` : '')
            : (!me?.active ? 'เข้ากลางรอบ · รอรอบถัดไป' : turnPlayer ? `กำลังรอ ${turnPlayer.name} ตี…` : ''))
          : s.stage === 'holeEnd' ? 'จบหลุมแล้ว' : 'จบคอร์สแล้ว',
        showNextBtn: s.stage === 'holeEnd' && (screen || s.isController),
        players: s.players.map(p => ({...p, isTurn: p.id === s.turnId}))
      });

      if (turnKey !== lastTurnKey) {
        lastTurnKey = turnKey;
        if (isMyTurn) {
          if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(35);
          st.prepareAimForBall(me.ball, false);
        } else {
          st.prepareAimForBall(focusBall, false);
        }
      }

      if (s.stage === 'holeEnd' || s.stage === 'finished') {
        renderOnlineScorecard(false);
      } else if (!st.overlayDismissible) {
        st.closeOverlay();
      }
    }

    function sync(s, send) {
      sendFn = send;
      latestState = s;
      const host = document.getElementById('golfBoard');
      const activePlay = s.mode === 'golf' && s.phase !== 'waiting';
      host.hidden = !activePlay;

      if (!activePlay) {
        if (stage) stage.setActive(false);
        pendingShoot = false;
        lastShotSeq = 0;
        lastTurnKey = '';
        lastHoleKey = '';
        return;
      }

      const st = ensureStage();
      st.setActive(true);

      // Protect optimistic shot from being clobbered by an in-flight stale state poll
      if (optimistic && s.roundId === optimistic.roundId && s.holeId === optimistic.holeId && (s.lastShot?.seq || 0) < optimistic.seq) {
        return;
      }

      pendingShoot = false;

      if (s.lastShot && s.lastShot.seq !== lastShotSeq) {
        const shot = s.lastShot;
        lastShotSeq = shot.seq;
        // Skip duplicate replay if we already launched this shot optimistically on the shooter's phone!
        if (optimistic && shot.actorId === s.you && shot.holeId === optimistic.holeId) {
          if (optimistic.done) {
            optimistic = null;
            applyStateToStage(s);
          }
          return;
        }
        optimistic = null;
        const hole = window.games.golf.holeMap[shot.holeId];
        if (hole && hole.id !== st.hole?.id) {
          st.hole = hole;
          st.renderer.setHole(hole);
        }
        st.balls = s.players.filter(p => p.active && p.ball).map(p => {
          if (p.id === shot.actorId) return {id: p.id, x: shot.startPos.x, z: shot.startPos.z, color: p.color, hidden: false};
          return {id: p.id, x: p.ball.x, z: p.ball.z, color: p.color, hidden: p.holed};
        });
        st.canShoot = false;
        st.controls.hidden = true;
        st.playShotAnimation(shot, () => {
          if (shot.outcome === 'water') st.showBanner(`${shot.actorName} ตกน้ำ · +1`, 'warn', 2100);
          else if (shot.outcome === 'ob') st.showBanner(`${shot.actorName} ออกนอกสนาม · +1`, 'warn', 2100);
          else if (shot.maxed) st.showBanner(`${shot.actorName} ครบเพดานสโตรก`, 'warn', 2200);
          else if (shot.label) st.showBanner(`${shot.actorName} · ${shot.label.en}!`, shot.label.tone, 2400);
          if (latestState) applyStateToStage(latestState);
        });
        return;
      }

      if (!st.anim) {
        optimistic = null;
        applyStateToStage(s);
      }
    }

    function abortShot() {
      pendingShoot = false;
      optimistic = null;
      if (stage) stage.anim = null;
      if (latestState) applyStateToStage(latestState);
    }

    function clear() {
      const host = document.getElementById('golfBoard');
      if (stage) {
        stage.setActive(false);
        stage.closeOverlay();
      }
      if (host) host.hidden = true;
      latestState = null;
      pendingShoot = false;
      optimistic = null;
      lastShotSeq = 0;
      lastTurnKey = '';
      lastHoleKey = '';
    }

    return {
      sync,
      clear,
      abortShot,
      openScorecard: () => latestState && stage && renderOnlineScorecard(true)
    };
  })();

  window.GolfApp = {
    openLocal: localController.open,
    closeLocal: localController.close,
    isLocalOpen: localController.isOpen,
    openLocalPicker: localController.openPicker,
    resetLocalHole: localController.resetHole,
    openScorecard: () => localController.isOpen() ? localController.openScorecard() : onlineController.openScorecard(),
    isSoundEnabled: () => !sfx.syncFromAmbience(),
    toggleSound: () => {
      const nextMuted = !sfx.syncFromAmbience();
      sfx.setMuted(nextMuted);
      return !nextMuted;
    },
    syncOnline: onlineController.sync,
    clearOnline: onlineController.clear,
    abortOnlineShot: onlineController.abortShot
  };
})();
