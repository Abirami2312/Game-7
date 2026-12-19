// G1625: Cryo Aperture
// Single-screen 2D HTML5 Canvas / JS Iris-Focus-Driven Cryogenic Vault Simulation

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const W = canvas.width;
const H = canvas.height;

// --- PROCEDURAL WEB AUDIO (Shutter Iris Clicks, Shutter Capture, Frost Cracks) ---
class CryoAudio {
  constructor() {
    this.ctx = null;
    this.initialized = false;
  }

  init() {
    if (this.initialized) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.initialized = true;
  }

  playTone(freq, type, duration, vol = 0.13, slideTo = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playIrisBlade(exactMatch = false) {
    if (exactMatch) {
      this.playTone(580, 'sine', 0.16, 0.15, 880);
    } else {
      this.playTone(260, 'triangle', 0.1, 0.11, 210);
    }
  }

  playShutterCapture() {
    this.playTone(520, 'sine', 0.22, 0.16, 780);
    setTimeout(() => this.playTone(780, 'triangle', 0.3, 0.16, 1040), 110);
  }

  playFrostHit() {
    this.playTone(135, 'sawtooth', 0.34, 0.22, 48);
  }

  playFail() {
    this.playTone(170, 'sawtooth', 0.65, 0.24, 52);
  }

  playVictory() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 'triangle', 0.36, 0.15), idx * 110);
    });
  }
}

const sfx = new CryoAudio();

// --- GAME CONSTANTS & STATE ---
const STATE = {
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_CLEAR: 'LEVEL_CLEAR',
  GAME_OVER: 'GAME_OVER',
  VICTORY: 'VICTORY'
};

let gameState = STATE.MENU;
let currentLevel = 1;
let loseReason = '';
let globalTime = 0;
let shakeTimer = 0;
let stateBeforePause = STATE.PLAYING;
let bestScore = 0;

const keys = {};

try {
  bestScore = Number(localStorage.getItem('cryo-aperture-best') || 0);
} catch (error) {
  bestScore = 0;
}

// Iris stops (5 discrete f-stop aperture radii in px)
const IRIS_LABELS = ['f/1.4', 'f/2.0', 'f/2.8', 'f/4.0', 'f/5.6'];

// Level Definitions
const LEVELS = {
  1: {
    name: 'VAULT 01 // CRYO CALIBRATION ANTECHAMBER',
    subtitle: 'Tutorial: Iris-focus shutter blades to match target silhouettes before light fades & brittle frost fractures cycle.',
    lightDuration: 70, // seconds before vault ambient light fades out
    moveBudget: 14,    // strict move budget (exact matches refund +1 step!)
    lanes: [
      { y: 260, label: 'MAIN CRYO CHAMBER' },
      { y: 500, label: 'LOWER SENSOR CATWALK' }
    ],
    // Frost-valve aperture arrays (blades = 5 stops: 0..4)
    apertures: [
      { id: 0, x: 340, y: 260, r: 58, stop: 0, targetStop: 2, coupledTo: null, locked: false, label: 'VALVE ALPHA', specimen: 'CRYO-SEED' },
      { id: 1, x: 680, y: 260, r: 58, stop: 4, targetStop: 1, coupledTo: null, locked: false, label: 'VALVE BETA', specimen: 'SPORE-CORE' },
      { id: 2, x: 1000, y: 500, r: 58, stop: 1, targetStop: 3, coupledTo: null, locked: false, label: 'VALVE GAMMA', specimen: 'FROST-CELL' }
    ],
    // Silhouettes to capture once linked apertures are sharp-focused
    targets: [
      { id: 0, x: 510, y: 150, w: 120, h: 72, requiredApertures: [0, 1], captured: false, label: 'SILHOUETTE A' },
      { id: 1, x: 1000, y: 375, w: 120, h: 72, requiredApertures: [2], captured: false, label: 'SILHOUETTE B' }
    ],
    // Brittle frost fractures (delayed in Level 1 tutorial until 18s elapsed)
    fractures: [
      { x1: 240, x2: 1060, y: 380, w: 110, h: 24, speed: 135, delay: 18 }
    ]
  },
  2: {
    name: 'VAULT 02 // SPLIT-LANE DEEP FREEZE ARRAY',
    subtitle: 'Dual-Target Challenge: Focus split lanes under tighter light decay & strict move budget (exact matches refund steps!).',
    lightDuration: 62,
    moveBudget: 12,
    lanes: [
      { y: 240, label: 'NORTH CRYO LANE' },
      { y: 515, label: 'SOUTH CRYO LANE' }
    ],
    // 4 frost-valve apertures across split North & South lanes
    apertures: [
      { id: 0, x: 260, y: 240, r: 54, stop: 3, targetStop: 1, coupledTo: null, locked: false, label: 'NORTH-1', specimen: 'HELIX-01' },
      { id: 1, x: 560, y: 240, r: 54, stop: 0, targetStop: 4, coupledTo: null, locked: false, label: 'NORTH-2', specimen: 'PRISM-02' },
      { id: 2, x: 720, y: 515, r: 54, stop: 2, targetStop: 0, coupledTo: null, locked: false, label: 'SOUTH-1', specimen: 'VORTEX-03' },
      { id: 3, x: 1020, y: 515, r: 54, stop: 4, targetStop: 2, coupledTo: null, locked: false, label: 'SOUTH-2', specimen: 'CRYSTAL-04' }
    ],
    // Dual-target sharp silhouettes across split lanes
    targets: [
      { id: 0, x: 410, y: 128, w: 136, h: 68, requiredApertures: [0, 1], captured: false, label: 'NORTH SILHOUETTE' },
      { id: 1, x: 870, y: 398, w: 136, h: 68, requiredApertures: [2, 3], captured: false, label: 'SOUTH SILHOUETTE' }
    ],
    // Cycling brittle frost fractures patrolling both lanes immediately
    fractures: [
      { x1: 180, x2: 1100, y: 365, w: 124, h: 24, speed: 235, delay: 0 },
      { x1: 220, x2: 1060, y: 615, w: 118, h: 24, speed: 195, delay: 2 }
    ]
  }
};

let level = null;

// Cryo-Drone operator sprite (navigates lanes, adjusts iris blades & captures silhouettes)
const drone = {
  x: 130,
  y: 260,
  r: 18,
  speed: 350,
  selectedAperture: 0,
  flashTimer: 0,
  hitCooldown: 0,
  integrity: 100
};

// Ambient floating ice crystals
const snowMotes = Array.from({ length: 50 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  r: 1.5 + Math.random() * 2.5,
  vy: 14 + Math.random() * 24,
  vx: (Math.random() - 0.5) * 14,
  alpha: 0.2 + Math.random() * 0.45
}));

const captureFlashes = [];

function spawnFlashRing(x, y, color = '#7ef9ff') {
  captureFlashes.push({ x, y, r: 16, maxR: 135, alpha: 0.95, color });
}

function initLevel(lvlNum) {
  currentLevel = lvlNum;
  const cfg = LEVELS[lvlNum];

  level = {
    cfg,
    lightLeft: cfg.lightDuration,
    movesLeft: cfg.moveBudget,
    apertures: cfg.apertures.map((a) => ({
      ...a,
      visualStop: a.stop,
      exactRefundClaimed: a.stop === a.targetStop
    })),
    targets: cfg.targets.map((t) => ({ ...t })),
    fractures: cfg.fractures.map((f) => ({
      ...f,
      x: f.x1,
      dir: 1,
      elapsed: 0
    }))
  };

  drone.x = 130;
  drone.y = cfg.lanes[0].y;
  drone.selectedAperture = 0;
  drone.flashTimer = 0;
  drone.hitCooldown = 0;
  drone.integrity = 100;
  captureFlashes.length = 0;
}

function triggerGameOver(reason) {
  loseReason = reason;
  gameState = STATE.GAME_OVER;
  sfx.playFail();
}

// Adjust an aperture's shutter blades by delta (+1 or -1)
function adjustApertureStop(apIndex, delta) {
  if (!level || gameState !== STATE.PLAYING) return;
  const ap = level.apertures[apIndex];
  if (!ap || ap.locked) return;

  if (level.movesLeft <= 0) {
    triggerGameOver('MOVE BUDGET DEPLETED: Zero iris steps remaining to focus the cryo vault!');
    return;
  }

  const nextStop = (ap.stop + delta + 5) % 5;
  if (nextStop === ap.stop) return;

  ap.stop = nextStop;
  level.movesLeft -= 1;

  // Exact match refunds the step so sharp focus preserves budget!
  if (ap.stop === ap.targetStop) {
    level.movesLeft += 1;
    sfx.playIrisBlade(true);
    spawnFlashRing(ap.x, ap.y, '#5ef2c8');
  } else {
    sfx.playIrisBlade(false);
  }

  // Check if moves ran out without completing remaining targets
  if (level.movesLeft <= 0 && !level.targets.every((t) => t.captured)) {
    triggerGameOver('MOVE BUDGET EXHAUSTED: No steps left! Exact focus matches refund your move.');
  }
}

// Attempt to capture sharp silhouette for any aligned target near the drone or clicked directly
function tryCaptureTarget(targetIdx = null) {
  if (!level || gameState !== STATE.PLAYING) return false;

  let capturedAny = false;
  level.targets.forEach((t, idx) => {
    if (t.captured) return;
    if (targetIdx !== null && targetIdx !== idx) return;

    const txCenter = t.x + t.w / 2;
    const tyCenter = t.y + t.h / 2;
    const dist = Math.hypot(drone.x - txCenter, drone.y - tyCenter);
    const allSharp = t.requiredApertures.every((aIdx) => {
      const ap = level.apertures[aIdx];
      return ap && ap.stop === ap.targetStop;
    });

    if (allSharp && (targetIdx !== null || dist <= 220)) {
      t.captured = true;
      t.requiredApertures.forEach((aIdx) => {
        if (level.apertures[aIdx]) level.apertures[aIdx].locked = true;
      });
      drone.flashTimer = 0.25;
      spawnFlashRing(txCenter, tyCenter, '#5ef2c8');
      sfx.playShutterCapture();
      capturedAny = true;
    }
  });

  if (capturedAny && level.targets.every((t) => t.captured)) {
    sfx.playVictory();
    if (currentLevel < 2) {
      gameState = STATE.LEVEL_CLEAR;
    } else {
      const score = Math.round(level.lightLeft * 10 + level.movesLeft * 25 + drone.integrity);
      if (score > bestScore) {
        bestScore = score;
        try {
          localStorage.setItem('cryo-aperture-best', String(bestScore));
        } catch (error) {
          // Storage can be unavailable in privacy-restricted browsers.
        }
      }
      gameState = STATE.VICTORY;
    }
  }
  return capturedAny;
}

// --- UPDATE LOOP ---
function update(dt) {
  globalTime += dt;
  if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
  if (drone.flashTimer > 0) drone.flashTimer = Math.max(0, drone.flashTimer - dt);
  if (drone.hitCooldown > 0) drone.hitCooldown = Math.max(0, drone.hitCooldown - dt);

  // Ambient frost motes
  for (const m of snowMotes) {
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    if (m.y > H) {
      m.y = 58;
      m.x = Math.random() * W;
    }
    if (m.x < 0) m.x = W;
    if (m.x > W) m.x = 0;
  }

  // Capture flash rings
  for (let i = captureFlashes.length - 1; i >= 0; i--) {
    const cf = captureFlashes[i];
    cf.r += 280 * dt;
    cf.alpha -= 1.8 * dt;
    if (cf.alpha <= 0 || cf.r >= cf.maxR) captureFlashes.splice(i, 1);
  }

  if (gameState !== STATE.PLAYING || !level) return;

  // 1. Ambient Vault Light Decay
  level.lightLeft -= dt;
  if (level.lightLeft <= 0) {
    level.lightLeft = 0;
    triggerGameOver('LIGHT FADED: Cryo vault illumination dropped to zero before silhouettes were captured!');
    return;
  }

  // Smoothly animate iris blade radius
  for (const ap of level.apertures) {
    ap.visualStop += (ap.stop - ap.visualStop) * Math.min(1, dt * 14);
  }

  // 2. Drone Movement (WASD / Arrow Keys)
  let dx = 0;
  let dy = 0;
  if (keys['ArrowLeft'] || keys['KeyA']) dx -= 1;
  if (keys['ArrowRight'] || keys['KeyD']) dx += 1;
  if (keys['ArrowUp'] || keys['KeyW']) dy -= 1;
  if (keys['ArrowDown'] || keys['KeyS']) dy += 1;

  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    drone.x += (dx / len) * drone.speed * dt;
    drone.y += (dy / len) * drone.speed * dt;
    drone.x = Math.max(60, Math.min(W - 60, drone.x));
    drone.y = Math.max(85, Math.min(H - 35, drone.y));
  }

  // Highlight nearest aperture to drone
  let nearestIdx = 0;
  let nearestDist = Infinity;
  level.apertures.forEach((ap, idx) => {
    const d = Math.hypot(drone.x - ap.x, drone.y - ap.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearestIdx = idx;
    }
  });
  drone.selectedAperture = nearestIdx;

  // 3. Brittle Frost Fractures Patrol & Sprite Collisions
  for (const fr of level.fractures) {
    fr.elapsed += dt;
    if (fr.elapsed < fr.delay) continue;

    fr.x += fr.dir * fr.speed * dt;
    if (fr.x >= fr.x2) {
      fr.x = fr.x2;
      fr.dir = -1;
    } else if (fr.x <= fr.x1) {
      fr.x = fr.x1;
      fr.dir = 1;
    }

    // Circle-vs-AABB sprite collision with drone
    const closestX = Math.max(fr.x, Math.min(drone.x, fr.x + fr.w));
    const closestY = Math.max(fr.y, Math.min(drone.y, fr.y + fr.h));
    const dist = Math.hypot(drone.x - closestX, drone.y - closestY);

    if (dist < drone.r && drone.hitCooldown <= 0) {
      shakeTimer = 0.35;
      drone.hitCooldown = 1.25;
      sfx.playFrostHit();
      drone.integrity = Math.max(0, drone.integrity - 50);
      // Knock drone clear of the fracture beam
      drone.y += drone.y < fr.y ? -46 : 46;
      drone.y = Math.max(85, Math.min(H - 35, drone.y));
      if (drone.integrity <= 0) {
        triggerGameOver('SHATTERED BY FROST FRACTURE: Brittle cryo fracture severed your optical drone!');
        return;
      }
    }
  }
}

// --- RENDERING ---
function drawVaultBackground() {
  const lightRatio = level ? Math.max(0.12, level.lightLeft / level.cfg.lightDuration) : 1;

  // Deep cryo storage vault gradient (dims as light fades!)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#06111c');
  bg.addColorStop(0.5, '#0b2236');
  bg.addColorStop(1, '#040b12');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Cryo bulkhead ribs
  ctx.strokeStyle = `rgba(56, 128, 168, ${(0.18 * lightRatio).toFixed(2)})`;
  ctx.lineWidth = 8;
  for (let x = 120; x < W; x += 220) {
    ctx.beginPath();
    ctx.moveTo(x, 58);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Lane guide rails
  if (level) {
    for (const lane of level.cfg.lanes) {
      ctx.strokeStyle = 'rgba(94, 210, 245, 0.2)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(60, lane.y);
      ctx.lineTo(W - 60, lane.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(138, 206, 235, 0.5)';
      ctx.font = 'bold 11px Courier New';
      ctx.fillText(lane.label, 68, lane.y - 12);
    }
  }

  // Floating frost motes
  ctx.fillStyle = '#bceeff';
  for (const m of snowMotes) {
    ctx.globalAlpha = m.alpha * lightRatio;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawOpticalBeamsAndTargets() {
  const { apertures, targets } = level;

  // Draw optical focus conduits from apertures to silhouette targets
  for (const t of targets) {
    const tx = t.x + t.w / 2;
    const ty = t.y + t.h / 2;

    for (const aIdx of t.requiredApertures) {
      const ap = apertures[aIdx];
      if (!ap) continue;
      const sharp = ap.stop === ap.targetStop;

      ctx.strokeStyle = t.captured
        ? 'rgba(78, 245, 155, 0.7)'
        : sharp
        ? 'rgba(94, 242, 200, 0.65)'
        : 'rgba(120, 175, 210, 0.25)';
      ctx.lineWidth = sharp ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(ap.x, ap.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }

    // Silhouette target frame
    const allSharp = t.requiredApertures.every(
      (aIdx) => apertures[aIdx] && apertures[aIdx].stop === apertures[aIdx].targetStop
    );

    ctx.fillStyle = t.captured ? 'rgba(24, 68, 52, 0.85)' : 'rgba(12, 30, 46, 0.9)';
    ctx.fillRect(t.x, t.y, t.w, t.h);
    ctx.strokeStyle = t.captured ? '#4ef59b' : allSharp ? '#5ef2c8' : '#4a7c9b';
    ctx.lineWidth = 3;
    ctx.strokeRect(t.x, t.y, t.w, t.h);

    // Specimen silhouette inside frame (sharp when all linked apertures match target f-stop, blurred otherwise)
    ctx.save();
    ctx.translate(tx, ty);
    const blurOffset = t.captured || allSharp ? 0 : 7;
    ctx.fillStyle = t.captured ? '#4ef59b' : allSharp ? '#7ef9ff' : 'rgba(126, 249, 255, 0.35)';

    for (let pass = -1; pass <= 1; pass++) {
      if (blurOffset === 0 && pass !== 0) continue;
      ctx.beginPath();
      ctx.arc(pass * blurOffset, 0, 14, 0, Math.PI * 2);
      ctx.moveTo(pass * blurOffset - 22, 0);
      ctx.lineTo(pass * blurOffset + 22, 0);
      ctx.moveTo(pass * blurOffset, -20);
      ctx.lineTo(pass * blurOffset, 20);
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();

    // Target status header
    ctx.textAlign = 'center';
    ctx.font = 'bold 12px Courier New';
    ctx.fillStyle = t.captured ? '#4ef59b' : allSharp ? '#5ef2c8' : '#ffd166';
    const status = t.captured
      ? `${t.label}: CAPTURED`
      : allSharp
      ? `${t.label}: SHARP! [SPACE / CLICK]`
      : `${t.label}: FOCUS APERTURES`;
    ctx.fillText(status, tx, t.y - 10);
    ctx.textAlign = 'left';
  }
}

function drawFrostValveApertures() {
  const { apertures } = level;

  apertures.forEach((ap, idx) => {
    const sharp = ap.stop === ap.targetStop;
    const isSelected = idx === drone.selectedAperture;

    ctx.save();
    ctx.translate(ap.x, ap.y);

    // Outer frost-valve housing ring
    ctx.beginPath();
    ctx.arc(0, 0, ap.r, 0, Math.PI * 2);
    ctx.fillStyle = '#0a1c2b';
    ctx.fill();
    ctx.strokeStyle = sharp ? '#5ef2c8' : isSelected ? '#ffd166' : '#4a85a8';
    ctx.lineWidth = isSelected ? 4 : 3;
    ctx.stroke();

    // Target f-stop reference ring (dashed cyan/green ring)
    const targetInnerR = ap.r * (0.22 + (4 - ap.targetStop) * 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, targetInnerR, 0, Math.PI * 2);
    ctx.strokeStyle = '#5ef2c8';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);

    // 8 Iris shutter blades closing to current visualStop
    const currentInnerR = ap.r * (0.22 + (4 - ap.visualStop) * 0.14);
    const bladeCount = 8;
    ctx.strokeStyle = sharp ? 'rgba(94, 242, 200, 0.85)' : 'rgba(158, 214, 240, 0.75)';
    ctx.lineWidth = 2;
    for (let b = 0; b < bladeCount; b++) {
      const a1 = (b / bladeCount) * Math.PI * 2;
      const a2 = a1 + 0.68;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a1) * ap.r, Math.sin(a1) * ap.r);
      ctx.lineTo(Math.cos(a2) * currentInnerR, Math.sin(a2) * currentInnerR);
      ctx.stroke();
    }

    // Current aperture opening circle
    ctx.beginPath();
    ctx.arc(0, 0, currentInnerR, 0, Math.PI * 2);
    ctx.strokeStyle = sharp ? '#5ef2c8' : '#ffd166';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.restore();

    // Aperture label & f-stop readout
    ctx.textAlign = 'center';
    ctx.font = 'bold 12px Courier New';
    ctx.fillStyle = sharp ? '#5ef2c8' : '#ffd166';
    ctx.fillText(
      `${ap.label} [${IRIS_LABELS[ap.stop]} -> ${IRIS_LABELS[ap.targetStop]}]`,
      ap.x,
      ap.y + ap.r + 18
    );
    ctx.textAlign = 'left';
  });
}

function drawFracturesAndDrone() {
  const { fractures } = level;

  // Brittle Frost Fractures (crystalline jagged hazard beams)
  for (const fr of fractures) {
    if (fr.elapsed < fr.delay) continue;

    ctx.fillStyle = 'rgba(185, 242, 255, 0.24)';
    ctx.fillRect(fr.x, fr.y, fr.w, fr.h);
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 2;
    ctx.strokeRect(fr.x, fr.y, fr.w, fr.h);

    // Jagged ice spikes along the fracture
    ctx.beginPath();
    const teeth = 6;
    const step = fr.w / teeth;
    for (let i = 0; i <= teeth; i++) {
      const sx = fr.x + i * step;
      const sy = i % 2 === 0 ? fr.y - 5 : fr.y + fr.h + 5;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = '#a8f0ff';
    ctx.stroke();

    ctx.fillStyle = '#ff8787';
    ctx.font = 'bold 10px Courier New';
    ctx.fillText('FROST FRACTURE', fr.x + 14, fr.y + 15);
  }

  // Capture flash rings
  for (const cf of captureFlashes) {
    ctx.globalAlpha = Math.max(0, cf.alpha);
    ctx.strokeStyle = cf.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cf.x, cf.y, cf.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Optical Cryo-Drone Sprite
  ctx.save();
  ctx.translate(drone.x, drone.y);

  // Outer stabilizer ring
  ctx.beginPath();
  ctx.arc(0, 0, drone.r, 0, Math.PI * 2);
  ctx.fillStyle = '#184e77';
  ctx.fill();
  ctx.strokeStyle = '#7ef9ff';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Camera lens core
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fillStyle = drone.flashTimer > 0 ? '#ffffff' : '#5ef2c8';
  ctx.fill();

  ctx.restore();
}

function drawLightVignette() {
  if (!level) return;
  const ratio = Math.max(0, level.lightLeft / level.cfg.lightDuration);
  if (ratio < 0.75) {
    const darkness = (0.75 - ratio) * 0.82;
    const grad = ctx.createRadialGradient(drone.x, drone.y, 90, drone.x, drone.y, 620);
    grad.addColorStop(0, 'rgba(3, 8, 14, 0)');
    grad.addColorStop(1, `rgba(3, 8, 14, ${darkness.toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 58, W, H - 58);
  }
}

function drawHUD() {
  ctx.fillStyle = 'rgba(5, 14, 24, 0.94)';
  ctx.fillRect(0, 0, W, 58);
  ctx.strokeStyle = '#2b6787';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 58);
  ctx.lineTo(W, 58);
  ctx.stroke();

  ctx.fillStyle = '#5ef2c8';
  ctx.font = 'bold 17px Courier New';
  const title = level ? level.cfg.name : 'G1625: CRYO APERTURE';
  ctx.fillText(title, 22, 24);

  ctx.fillStyle = '#9fd3eb';
  ctx.font = '12px Courier New';
  ctx.fillText(
    '[WASD/Arrows]: Move | [Q/E or Click Aperture]: Iris Focus (+1 Step Refund on Exact Match!) | [Space]: Capture | [R]: Restart',
    22,
    45
  );

  if (level) {
    // Move budget, ambient light timer & hull integrity
    ctx.fillStyle = level.movesLeft <= 3 ? '#ff5947' : '#ffd166';
    ctx.font = 'bold 15px Courier New';
    ctx.fillText(`MOVES: ${level.movesLeft}`, 905, 25);

    ctx.fillStyle = level.lightLeft < 15 ? '#ff5947' : '#7ef9ff';
    ctx.fillText(`LIGHT: ${Math.ceil(level.lightLeft)}s`, 1030, 25);

    ctx.fillStyle = drone.integrity > 50 ? '#4ef59b' : '#ff5947';
    ctx.fillText(`HULL: ${drone.integrity}%`, 1155, 25);

    const captured = level.targets.filter((t) => t.captured).length;
    ctx.fillStyle = '#5ef2c8';
    ctx.fillText(`SILHOUETTES: ${captured}/${level.targets.length}`, 905, 47);

    ctx.fillStyle = '#9fd3eb';
    ctx.fillText(`BEST: ${bestScore}`, 1120, 47);
  }
}

function drawModal(title, lines, prompt, accent = '#5ef2c8') {
  ctx.fillStyle = 'rgba(3, 9, 16, 0.86)';
  ctx.fillRect(0, 0, W, H);

  const bw = 800;
  const bh = 355;
  const bx = (W - bw) / 2;
  const by = (H - bh) / 2;

  ctx.fillStyle = '#091b2b';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(bx, by, bw, bh);

  ctx.fillStyle = accent;
  ctx.font = 'bold 28px Courier New';
  ctx.textAlign = 'center';
  ctx.fillText(title, W / 2, by + 56);

  ctx.fillStyle = '#e0f4ff';
  ctx.font = '15px Courier New';
  lines.forEach((line, i) => {
    ctx.fillText(line, W / 2, by + 112 + i * 28);
  });

  const pulse = 0.55 + 0.45 * Math.sin(globalTime * 5);
  ctx.fillStyle = `rgba(255, 209, 102, ${pulse.toFixed(2)})`;
  ctx.font = 'bold 18px Courier New';
  ctx.fillText(prompt, W / 2, by + bh - 38);
  ctx.textAlign = 'left';
}

function render() {
  ctx.save();
  if (shakeTimer > 0) {
    ctx.translate((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
  }

  drawVaultBackground();
  drawOpticalBeamsAndTargets();
  drawFrostValveApertures();
  drawFracturesAndDrone();
  drawLightVignette();
  drawHUD();

  if (gameState === STATE.MENU) {
    drawModal(
      'G1625: CRYO APERTURE',
      [
        'Iris-Focus-Driven Cryogenic Storage Vault Simulation',
        'Adjust shutter blades on frost-valve apertures to match target f-stop rings.',
        'Exact f-stop matches refund your move step! Press [SPACE] or click sharp frames to capture.',
        'Avoid brittle frost fractures before the cryogenic vault light fades.'
      ],
      '[ CLICK OR PRESS SPACE TO ENTER VAULT 01 ]',
      '#5ef2c8'
    );
  } else if (gameState === STATE.PAUSED) {
    drawModal(
      'VAULT OPERATION PAUSED',
      [
        'Cryo vault systems are on standby.',
        'Ambient light and frost fractures are frozen while this tab is inactive.'
      ],
      '[ PRESS SPACE, ENTER, OR ESCAPE TO RESUME ]',
      '#7ef9ff'
    );
  } else if (gameState === STATE.LEVEL_CLEAR) {
    drawModal(
      'VAULT 01 SILHOUETTES CAPTURED',
      [
        'Calibration silhouettes captured before ambient vault light faded!',
        'Vault 02 opens split North & South cryo lanes with 4 apertures,',
        'a stricter 12-move budget, and immediate frost fracture patrols.'
      ],
      '[ CLICK OR PRESS SPACE FOR VAULT 02 FINALE ]',
      '#4ef59b'
    );
  } else if (gameState === STATE.GAME_OVER) {
    drawModal(
      'CRYO SIMULATION FAILED',
      [
        loseReason,
        'Tip: Match each aperture f-stop ring cleanly to refund moves and capture silhouettes fast!'
      ],
      '[ CLICK OR PRESS R / SPACE FOR INSTANT RESTART ]',
      '#ff5947'
    );
  } else if (gameState === STATE.VICTORY) {
    drawModal(
      'ALL CRYO SILHOUETTES CAPTURED',
      [
        'Both cryogenic storage vaults stabilized and all sharp silhouettes archived!',
        'Frost-valve aperture mastery complete.'
      ],
      '[ CLICK OR PRESS R / SPACE TO PLAY AGAIN ]',
      '#4ef59b'
    );
  }

  ctx.restore();
}

// --- MAIN LOOP ---
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  render();
  requestAnimationFrame(loop);
}

// --- INPUT HANDLERS ---
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  keys[e.code] = true;
  sfx.init();

  if (e.code === 'KeyR') {
    initLevel(currentLevel);
    gameState = STATE.PLAYING;
    return;
  }

  if (e.code === 'Escape') {
    if (gameState === STATE.PLAYING) {
      stateBeforePause = gameState;
      gameState = STATE.PAUSED;
    } else if (gameState === STATE.PAUSED) {
      gameState = stateBeforePause;
    }
    return;
  }

  if (gameState === STATE.PAUSED && (e.code === 'Space' || e.code === 'Enter')) {
    gameState = stateBeforePause;
    return;
  }

  if (gameState !== STATE.PLAYING && (e.code === 'Space' || e.code === 'Enter')) {
    if (gameState === STATE.MENU) initLevel(1);
    else if (gameState === STATE.LEVEL_CLEAR) initLevel(2);
    else if (gameState === STATE.GAME_OVER) initLevel(currentLevel);
    else if (gameState === STATE.VICTORY) initLevel(1);
    gameState = STATE.PLAYING;
    return;
  }

  if (gameState === STATE.PLAYING && level) {
    // [Q] or [E] adjusts the nearest aperture's iris f-stop
    if (e.code === 'KeyE') {
      adjustApertureStop(drone.selectedAperture, 1);
    } else if (e.code === 'KeyQ') {
      adjustApertureStop(drone.selectedAperture, -1);
    } else if (e.code === 'Space' || e.code === 'Enter') {
      tryCaptureTarget(null);
    }
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && gameState === STATE.PLAYING) {
    stateBeforePause = gameState;
    gameState = STATE.PAUSED;
  }
});

canvas.addEventListener('mousedown', (e) => {
  sfx.init();

  if (gameState === STATE.PAUSED) {
    gameState = stateBeforePause;
    return;
  }

  if (gameState !== STATE.PLAYING) {
    if (gameState === STATE.MENU) initLevel(1);
    else if (gameState === STATE.LEVEL_CLEAR) initLevel(2);
    else if (gameState === STATE.GAME_OVER) initLevel(currentLevel);
    else if (gameState === STATE.VICTORY) initLevel(1);
    gameState = STATE.PLAYING;
    return;
  }

  if (!level) return;
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (W / rect.width);
  const my = (e.clientY - rect.top) * (H / rect.height);

  // 1. Check click on any frost-valve aperture to cycle iris f-stop
  for (let i = 0; i < level.apertures.length; i++) {
    const ap = level.apertures[i];
    if (Math.hypot(mx - ap.x, my - ap.y) <= ap.r + 12) {
      drone.selectedAperture = i;
      adjustApertureStop(i, e.button === 2 ? -1 : 1);
      return;
    }
  }

  // 2. Check click on a sharp-focused silhouette target frame to capture it
  for (let i = 0; i < level.targets.length; i++) {
    const t = level.targets[i];
    if (mx >= t.x && mx <= t.x + t.w && my >= t.y && my <= t.y + t.h) {
      tryCaptureTarget(i);
      return;
    }
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Boot Level 1 preview
initLevel(1);
requestAnimationFrame(loop);
