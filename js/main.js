/**
 * IGNITE VOLLEY - Main Game Loop, 2v2 Team Synergy, Virtual Analog Joystick & Broadcast Presentation
 */

import {
  WORLD,
  CHARACTERS,
  CPU_PRESETS,
  getCharacterById,
  getPartnerCharacter,
} from './config.js';
import {
  createPlayer,
  createBall,
  resetPositionsForServe,
  updatePlayer,
  handleServeState,
  resolveNetBlock,
  resolveTeamBallContacts,
  updateBallPhysics,
} from './physics.js';
import {
  createCpuBrain,
  computePartnerInput,
  computeCpuTeamInputs,
} from './ai.js';
import { SoundEngine } from './audio.js';
import { EffectsManager } from './effects.js';
import { ArenaRenderer } from './renderer.js';

// ============================================================================
// Match Configuration & Live Game State
// ============================================================================
const config = {
  teamSize: 2,          // 2 = 2v2 Combo Mode (default!), 1 = 1v1 Classic
  mode: 'cpu',          // 'cpu' | '2p'
  difficulty: 'normal', // 'easy' | 'normal' | 'hard' | 'ace'
  targetPoints: 10,     // 5 | 10 | 15
  deuceEnabled: true,
  char1P: 'allrounder',
  partner1P: 'technical',
  char2P: 'speed',
  partner2P: 'power',
};

const sound = new SoundEngine();
const effects = new EffectsManager();
const canvas = document.getElementById('game-canvas');
const renderer = new ArenaRenderer(canvas);

canvas.addEventListener('pointerdown', () => window.focus());

const gameState = {
  phase: 'DEMO', // 'DEMO' | 'SERVE' | 'RALLY' | 'POINT_PAUSE' | 'PAUSED' | 'MATCH_OVER'
  previousPhaseBeforePause: 'SERVE',
  teamSize: 2,
  mode: 'cpu',
  scores: { left: 0, right: 0 },
  leftTeam: [],
  rightTeam: [],
  ball: createBall(),
  net: { bendX: 0, bendVel: 0 },
  liveAimLabel: '',
  rally: {
    serverSide: 'left',
    serverSlot: 0,
    leftServeRot: 0,
    rightServeRot: 0,
    touchSide: null,
    touchCount: 0,
    rallyHits: 0,
    pointTimer: 0,
    netGrazed: false,
    teamContactLock: 0,
    tossTarget: null,
  },
  stats: {
    maxRally: 0,
    spikeWinners: 0,
    blockWinners: 0,
  },
  leftPartnerBrain: createCpuBrain(CPU_PRESETS.hard),
  rightPartnerBrain: createCpuBrain(CPU_PRESETS.hard),
  rightCpuBrains: [createCpuBrain(CPU_PRESETS.normal), createCpuBrain(CPU_PRESETS.normal)],
  leftDemoBrains: [createCpuBrain(CPU_PRESETS.hard), createCpuBrain(CPU_PRESETS.hard)],
};

function buildTeams(isDemo = false) {
  const size = config.teamSize;
  const p1Main = createPlayer('left', getCharacterById(config.char1P), 0, !isDemo);
  const leftTeam = [p1Main];
  if (size === 2) {
    const p1PartnerChar = getPartnerCharacter(config.char1P, config.partner1P);
    config.partner1P = p1PartnerChar.id;
    leftTeam.push(createPlayer('left', p1PartnerChar, 1, false));
  }

  const p2IsHuman = !isDemo && config.mode === '2p';
  const p2Main = createPlayer('right', getCharacterById(config.char2P), 0, p2IsHuman);
  const rightTeam = [p2Main];
  if (size === 2) {
    const p2PartnerChar = getPartnerCharacter(config.char2P, config.partner2P);
    config.partner2P = p2PartnerChar.id;
    rightTeam.push(createPlayer('right', p2PartnerChar, 1, false));
  }

  gameState.teamSize = size;
  gameState.leftTeam = leftTeam;
  gameState.rightTeam = rightTeam;
}

function initDemoMatch() {
  sound.stopBgm();
  gameState.phase = 'DEMO';
  buildTeams(true);
  gameState.leftDemoBrains = [createCpuBrain(CPU_PRESETS.hard), createCpuBrain(CPU_PRESETS.hard)];
  gameState.rightCpuBrains = [createCpuBrain(CPU_PRESETS.hard), createCpuBrain(CPU_PRESETS.hard)];
  gameState.rally.serverSide = Math.random() < 0.5 ? 'left' : 'right';
  gameState.rally.serverSlot = 0;
  gameState.rally.touchSide = null;
  gameState.rally.touchCount = 0;
  gameState.rally.rallyHits = 0;
  gameState.rally.tossTarget = null;
  resetPositionsForServe(gameState.leftTeam, gameState.rightTeam, gameState.ball, gameState.rally.serverSide, 0);
}

// ============================================================================
// Keyboard + iPhone Virtual Analog Joystick + Ergonomic Twin Arcade Buttons
// ============================================================================
const keysDown = new Set();
const keysJustPressed = new Set();

const touchInput = {
  joyActive: false,
  joyTouchId: null,
  joyX: 0,           // -1..+1 analog horizontal
  joyY: 0,           // -1..+1 analog vertical
  jump: false,
  attack: false,
  jumpJustPressed: false,
  attackJustPressed: false,
};

function resetAllTouchInputs() {
  touchInput.joyActive = false;
  touchInput.joyTouchId = null;
  touchInput.joyX = 0;
  touchInput.joyY = 0;
  touchInput.jump = false;
  touchInput.attack = false;

  const knob = document.getElementById('joystick-knob');
  const base = document.getElementById('joystick-base');
  if (knob) knob.style.transform = 'translate3d(0px, 0px, 0px)';
  if (base) base.classList.remove('is-active');

  ['joy-hint-up', 'joy-hint-down', 'joy-hint-left', 'joy-hint-right'].forEach((id) => {
    document.getElementById(id)?.classList.remove('is-lit');
  });
  document.querySelectorAll('.touch-arc-btn').forEach((btn) => btn.classList.remove('is-pressed'));
}

window.addEventListener('keydown', (e) => {
  const trackedCodes = [
    'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyG', 'KeyJ', 'KeyZ', 'KeyC',
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
    'Space', 'Enter', 'Slash', 'ShiftRight', 'Escape',
  ];
  if (trackedCodes.includes(e.code)) {
    if (e.code === 'Escape') {
      togglePauseMenu();
      return;
    }
    if (isAnyModalOpen()) return;

    e.preventDefault();
    if (!keysDown.has(e.code)) {
      keysJustPressed.add(e.code);
    }
    keysDown.add(e.code);
  }
});

window.addEventListener('keyup', (e) => {
  keysDown.delete(e.code);
});

window.addEventListener('blur', () => {
  keysDown.clear();
  keysJustPressed.clear();
  resetAllTouchInputs();
});

function bindTouchControls() {
  const touchDock = document.getElementById('touch-dock');
  const joyZone = document.getElementById('joystick-zone');
  const joyBase = document.getElementById('joystick-base');
  const joyKnob = document.getElementById('joystick-knob');
  const jumpBtn = document.getElementById('touch-jump');
  const attackBtn = document.getElementById('touch-attack');

  // Block iOS Safari pinch-zoom / double-tap zoom / contextmenu callout
  ['gesturestart', 'gesturechange', 'contextmenu'].forEach((evtName) => {
    touchDock.addEventListener(evtName, (e) => e.preventDefault(), { passive: false });
    canvas.addEventListener(evtName, (e) => e.preventDefault(), { passive: false });
  });

  let joyAnchorX = 0;
  let joyAnchorY = 0;
  const maxRadius = 36;

  const applyJoystickVector = (clientX, clientY) => {
    const dx = clientX - joyAnchorX;
    const dy = clientY - joyAnchorY;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(maxRadius, dist);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;

    const visualX = Math.cos(angle) * clampedDist;
    const visualY = Math.sin(angle) * clampedDist;
    joyKnob.style.transform = `translate3d(${visualX.toFixed(1)}px, ${visualY.toFixed(1)}px, 0px)`;

    const normX = dx / maxRadius;
    const normY = dy / maxRadius;
    const deadzone = 0.16;

    touchInput.joyX = Math.abs(normX) < deadzone ? 0 : Math.max(-1, Math.min(1, normX));
    touchInput.joyY = Math.abs(normY) < deadzone ? 0 : Math.max(-1, Math.min(1, normY));

    document.getElementById('joy-hint-left')?.classList.toggle('is-lit', touchInput.joyX < -0.35);
    document.getElementById('joy-hint-right')?.classList.toggle('is-lit', touchInput.joyX > 0.35);
    document.getElementById('joy-hint-up')?.classList.toggle('is-lit', touchInput.joyY < -0.38);
    document.getElementById('joy-hint-down')?.classList.toggle('is-lit', touchInput.joyY > 0.38);
  };

  const startJoystickAt = (clientX, clientY) => {
    const rect = joyBase.getBoundingClientRect();
    const baseCx = rect.left + rect.width * 0.5;
    const baseCy = rect.top + rect.height * 0.5;
    // Blend anchor slightly toward touch-down so tapping left/right rim responds immediately AND dragging feels centered!
    joyAnchorX = baseCx * 0.7 + clientX * 0.3;
    joyAnchorY = baseCy * 0.7 + clientY * 0.3;
    touchInput.joyActive = true;
    joyBase.classList.add('is-active');
    applyJoystickVector(clientX, clientY);
  };

  const releaseJoystick = () => {
    touchInput.joyActive = false;
    touchInput.joyTouchId = null;
    touchInput.joyX = 0;
    touchInput.joyY = 0;
    joyKnob.style.transform = 'translate3d(0px, 0px, 0px)';
    joyBase.classList.remove('is-active');
    ['joy-hint-up', 'joy-hint-down', 'joy-hint-left', 'joy-hint-right'].forEach((id) => {
      document.getElementById(id)?.classList.remove('is-lit');
    });
  };

  // Evaluate right-side action buttons across all non-joystick touches (with generous circular tolerance!)
  const syncActionButtonsFromTouches = (touchList) => {
    let nextJump = false;
    let nextAttack = false;

    const jRect = jumpBtn.getBoundingClientRect();
    const aRect = attackBtn.getBoundingClientRect();
    const jCx = jRect.left + jRect.width * 0.5;
    const jCy = jRect.top + jRect.height * 0.5;
    const aCx = aRect.left + aRect.width * 0.5;
    const aCy = aRect.top + aRect.height * 0.5;
    const jRad = jRect.width * 0.62;
    const aRad = aRect.width * 0.62;

    for (let i = 0; i < touchList.length; i++) {
      const t = touchList[i];
      if (t.identifier === touchInput.joyTouchId) continue;

      const dJump = Math.hypot(t.clientX - jCx, t.clientY - jCy);
      const dAttack = Math.hypot(t.clientX - aCx, t.clientY - aCy);

      if (dJump <= jRad && dJump <= dAttack) {
        nextJump = true;
      } else if (dAttack <= aRad) {
        nextAttack = true;
      }
    }

    if (!touchInput.jump && nextJump) touchInput.jumpJustPressed = true;
    if (!touchInput.attack && nextAttack) touchInput.attackJustPressed = true;

    touchInput.jump = nextJump;
    touchInput.attack = nextAttack;
    jumpBtn.classList.toggle('is-pressed', nextJump);
    attackBtn.classList.toggle('is-pressed', nextAttack);
  };

  // Multi-touch handler on the entire touch dock
  const handleDockTouches = (e) => {
    if (e.cancelable) e.preventDefault();
    window.focus();
    sound.init();

    // 1) Check if an existing joystick finger is still active or ended
    let foundJoyFinger = null;
    if (touchInput.joyTouchId !== null) {
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i].identifier === touchInput.joyTouchId) {
          foundJoyFinger = e.touches[i];
          break;
        }
      }
      if (!foundJoyFinger) {
        releaseJoystick();
      } else {
        applyJoystickVector(foundJoyFinger.clientX, foundJoyFinger.clientY);
      }
    }

    // 2) Check if a newly started finger landed inside the left joystick zone!
    if (touchInput.joyTouchId === null && e.type === 'touchstart') {
      const zoneRect = joyZone.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (
          t.clientX >= zoneRect.left - 18 &&
          t.clientX <= zoneRect.right + 28 &&
          t.clientY >= zoneRect.top - 24 &&
          t.clientY <= zoneRect.bottom + 18
        ) {
          touchInput.joyTouchId = t.identifier;
          startJoystickAt(t.clientX, t.clientY);
          break;
        }
      }
    }

    // 3) Sync right-thumb circular buttons (supports sliding thumb from JUMP -> SPIKE!)
    syncActionButtonsFromTouches(e.touches);
  };

  touchDock.addEventListener('touchstart', handleDockTouches, { passive: false });
  touchDock.addEventListener('touchmove', handleDockTouches, { passive: false });
  touchDock.addEventListener('touchend', handleDockTouches, { passive: false });
  touchDock.addEventListener('touchcancel', handleDockTouches, { passive: false });

  // Desktop mouse pointer fallback for testing virtual joystick & circular buttons
  let mouseJoyDragging = false;
  joyZone.addEventListener('pointerdown', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    e.preventDefault();
    window.focus();
    sound.init();
    mouseJoyDragging = true;
    joyZone.setPointerCapture?.(e.pointerId);
    startJoystickAt(e.clientX, e.clientY);
  });
  joyZone.addEventListener('pointermove', (e) => {
    if (!mouseJoyDragging || (e.pointerType && e.pointerType !== 'mouse')) return;
    applyJoystickVector(e.clientX, e.clientY);
  });
  const endMouseJoy = (e) => {
    if (!mouseJoyDragging || (e.pointerType && e.pointerType !== 'mouse')) return;
    mouseJoyDragging = false;
    releaseJoystick();
  };
  joyZone.addEventListener('pointerup', endMouseJoy);
  joyZone.addEventListener('pointercancel', endMouseJoy);

  [
    [jumpBtn, 'jump'],
    [attackBtn, 'attack'],
  ].forEach(([btn, key]) => {
    const mDown = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      e.preventDefault();
      window.focus();
      sound.init();
      if (!touchInput[key]) {
        if (key === 'jump') touchInput.jumpJustPressed = true;
        if (key === 'attack') touchInput.attackJustPressed = true;
      }
      touchInput[key] = true;
      btn.classList.add('is-pressed');
    };
    const mUp = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      e.preventDefault();
      touchInput[key] = false;
      btn.classList.remove('is-pressed');
    };
    btn.addEventListener('pointerdown', mDown);
    btn.addEventListener('pointerup', mUp);
    btn.addEventListener('pointerleave', mUp);
    btn.addEventListener('pointercancel', mUp);
  });
}

function readPlayer1Input(is2PMode) {
  let moveX = touchInput.joyX;
  let aimY = Math.abs(touchInput.joyY) > 0.36 ? Math.sign(touchInput.joyY) : 0;
  let jumpJust = touchInput.jumpJustPressed;
  let attackJust = touchInput.attackJustPressed;

  if (is2PMode) {
    if (keysDown.has('KeyA')) moveX = -1;
    if (keysDown.has('KeyD')) moveX = 1;
    if (keysDown.has('KeyW')) aimY = -1;
    if (keysDown.has('KeyS')) aimY = 1;

    jumpJust = jumpJust || keysJustPressed.has('KeyW');
    attackJust =
      attackJust ||
      keysJustPressed.has('KeyF') ||
      keysJustPressed.has('KeyG') ||
      keysJustPressed.has('KeyC') ||
      keysJustPressed.has('Space');
  } else {
    if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) moveX = -1;
    if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) moveX = 1;
    if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) aimY = -1;
    if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) aimY = 1;

    jumpJust = jumpJust || keysJustPressed.has('KeyW') || keysJustPressed.has('ArrowUp');
    attackJust =
      attackJust ||
      keysJustPressed.has('Space') ||
      keysJustPressed.has('KeyF') ||
      keysJustPressed.has('KeyJ') ||
      keysJustPressed.has('KeyZ') ||
      keysJustPressed.has('Enter');
  }

  // Update live aerial shot-aim preview label for 1P!
  if (moveX < -0.35) gameState.liveAimLabel = '軟打 ↺';
  else if (aimY < 0) gameState.liveAimLabel = 'ハイロブ ↗';
  else if (aimY > 0) gameState.liveAimLabel = '鋭角 ↘';
  else gameState.liveAimLabel = '強打 →';

  return {
    moveX,
    aimY,
    jumpJustPressed: jumpJust,
    attackJustPressed: attackJust,
    speedScale: 1,
  };
}

function readPlayer2Input() {
  let moveX = 0;
  let aimY = 0;
  if (keysDown.has('ArrowLeft')) moveX -= 1;
  if (keysDown.has('ArrowRight')) moveX += 1;
  if (keysDown.has('ArrowUp')) aimY -= 1;
  if (keysDown.has('ArrowDown')) aimY += 1;

  return {
    moveX: Math.sign(moveX),
    aimY: Math.sign(aimY),
    jumpJustPressed: keysJustPressed.has('ArrowUp'),
    attackJustPressed:
      keysJustPressed.has('Enter') ||
      keysJustPressed.has('Slash') ||
      keysJustPressed.has('ShiftRight'),
    speedScale: 1,
  };
}

function clearFrameInputEdges() {
  keysJustPressed.clear();
  touchInput.jumpJustPressed = false;
  touchInput.attackJustPressed = false;
}

/**
 * Updates right-thumb circular button labels dynamically based on 1P's live court context!
 */
function updateDynamicTouchLabels() {
  const p1 = gameState.leftTeam[0];
  if (!p1) return;

  const attackBtn = document.getElementById('touch-attack');
  const attackMain = document.getElementById('touch-attack-main');
  const attackSub = document.getElementById('touch-attack-sub');
  const jumpSub = document.getElementById('touch-jump-sub');
  if (!attackMain || !jumpSub) return;

  const holdingServe = gameState.phase === 'SERVE' && gameState.ball.heldBy === 'left' && gameState.ball.holderId === p1.id;

  if (holdingServe) {
    attackMain.textContent = 'SERVE';
    attackSub.textContent = 'サーブ';
    jumpSub.textContent = 'トス上げ';
    attackBtn.classList.add('is-spike-ready');
  } else if (!p1.onGround) {
    attackMain.textContent = 'SPIKE!';
    attackSub.textContent = 'スマッシュ';
    jumpSub.textContent = Math.abs(p1.x - WORLD.NET_X) < WORLD.BLOCK_NET_ZONE ? 'ブロック中' : '空中';
    attackBtn.classList.add('is-spike-ready');
  } else {
    attackMain.textContent = 'DIVE';
    attackSub.textContent = 'ダイブ拾い';
    const nearNetDefending =
      Math.abs(p1.x - WORLD.NET_X) < 155 && gameState.rally.touchSide !== 'left';
    jumpSub.textContent = nearNetDefending ? 'ブロック!' : 'ジャンプ';
    attackBtn.classList.remove('is-spike-ready');
  }
}

// ============================================================================
// Physics, Commentary & Stadium FX Event Callbacks
// ============================================================================
function buildPhysicsCallbacks(isSilentDemo = false) {
  return {
    onJump(player) {
      effects.spawnDust(player.x, WORLD.FLOOR_Y, 0, 5);
      if (!isSilentDemo) sound.playSneakerSqueak();
    },
    onLand(player) {
      effects.spawnDust(player.x, WORLD.FLOOR_Y, 0, 4);
    },
    onSkid(x, y, dir) {
      effects.spawnDust(x, y, dir, 5);
      if (!isSilentDemo) sound.playSneakerSqueak();
    },
    onDive(player) {
      effects.spawnDust(player.x, WORLD.FLOOR_Y, -player.diveDir, 9);
      if (!isSilentDemo) sound.playDiveSlide();
    },
    onServeToss(server, ball) {
      effects.spawnImpactRing(ball.x, ball.y, '#ffffff', 42, false);
      if (!isSilentDemo) {
        sound.playReceive();
        effects.setCommentary(`${server.char.shortName}、高くトスを上げた！ジャンプサーブだ！`, '#ffb703', 1.8);
      }
    },
    onServeHit(server, ball) {
      const color = server.side === 'left' ? '#e63946' : '#1d8cf8';
      effects.spawnImpactRing(ball.x, ball.y, color, 66, false);
      effects.triggerShake(5, 0.14);
      if (!isSilentDemo) sound.playSpike(false);
    },
    onBlockShutout(defender, ball) {
      const color = defender.side === 'left' ? '#e63946' : '#1d8cf8';
      effects.triggerHitStop(0.095);
      effects.triggerShake(15, 0.28);
      effects.triggerCameraZoom(1.075, WORLD.NET_X, ball.y, 0.28);
      effects.triggerSpeedLines(ball.vx, ball.vy, '#ffb703', 1.0);
      effects.spawnImpactRing(ball.x, ball.y, '#ffb703', 105, false);
      effects.spawnSparks(ball.x, ball.y, ball.vx, ball.vy, '#ffb703', 20);
      effects.spawnCallout(ball.x, ball.y - 28, 'ドシャット!!', 'IRON SHUT OUT!!', '#ffb703');
      if (!isSilentDemo) {
        sound.playBlockShutout();
        effects.flashLedBanner('IRON WALL SHUT OUT!!', color, 2.2);
        effects.setCommentary(
          `鉄壁のドシャット！！${defender.char.shortName}がネット際で完全に叩き落としたーっ！`,
          '#ffb703',
          2.6
        );
      }
      updateHud();
    },
    onBlockOneTouch(defender, ball) {
      effects.triggerHitStop(0.04);
      effects.spawnImpactRing(ball.x, ball.y, '#38bdf8', 66, false);
      effects.spawnCallout(ball.x, ball.y - 28, 'ワンタッチ!', 'ONE TOUCH', '#38bdf8');
      if (!isSilentDemo) {
        sound.playBlockOneTouch();
        sound.playCrowdGasp();
        effects.setCommentary(
          `${defender.char.shortName}がワンタッチで勢いを殺した！ここから切り返せるか！？`,
          '#38bdf8',
          2.2
        );
      }
      updateHud();
    },
    onSpike(player, ball, shotType, isComboSpike) {
      const isLeft = player.side === 'left';
      const teamColor = isLeft ? '#e63946' : '#1d8cf8';
      const heavy = ball.powerLevel >= 2 || shotType === 'jump_serve';

      if (shotType === 'feint') {
        effects.spawnImpactRing(ball.x, ball.y, '#38bdf8', 54, false);
        effects.spawnCallout(ball.x, ball.y - 28, '軟打!', 'FEINT DROP', '#38bdf8');
        if (!isSilentDemo) {
          sound.playFeint();
          effects.setCommentary(`${player.char.shortName}、ブロックの裏へ絶妙なフェイント！`, '#38bdf8', 2.0);
        }
      } else if (shotType === 'lob') {
        effects.spawnImpactRing(ball.x, ball.y, '#ffb703', 64, false);
        effects.spawnCallout(ball.x, ball.y - 28, 'ハイロブ!', 'DEEP LOB', '#ffb703');
        effects.triggerHitStop(0.035);
        if (!isSilentDemo) {
          sound.playSpike(false);
          effects.setCommentary(`ブロックの頭上を越える鮮やかなハイロブ！！`, '#ffb703', 2.0);
        }
      } else if (shotType === 'sharp') {
        effects.triggerHitStop(heavy ? 0.085 : 0.065);
        effects.triggerShake(heavy ? 13 : 9, 0.23);
        effects.triggerCameraZoom(1.055, ball.x, ball.y, 0.22);
        effects.triggerSpeedLines(ball.vx, ball.vy, teamColor, heavy ? 1.0 : 0.8);
        effects.spawnImpactRing(ball.x, ball.y, '#ffb703', 92, false);
        effects.spawnSparks(ball.x, ball.y, ball.vx, ball.vy, '#ffb703', 16);
        effects.spawnCallout(ball.x, ball.y - 32, isComboSpike ? '速攻鋭角!!' : '鋭角!!', 'SHARP CROSS', '#ffb703');
        if (!isSilentDemo) {
          sound.playSpike(true);
          effects.flashLedBanner('SHARP CROSS SPIKE!!', teamColor, 1.8);
          effects.setCommentary(
            isComboSpike
              ? `コンビ炸裂！！${player.char.shortName}がネット際へ鋭角に叩きつけたーっ！`
              : `${player.char.shortName}、角度をつけた鋭角クロススパイク！！`,
            teamColor,
            2.3
          );
        }
      } else if (shotType === 'jump_serve') {
        effects.triggerHitStop(0.075);
        effects.triggerShake(12, 0.22);
        effects.triggerCameraZoom(1.05, ball.x, ball.y, 0.2);
        effects.triggerSpeedLines(ball.vx, ball.vy, '#ffb703', 0.95);
        effects.spawnImpactRing(ball.x, ball.y, teamColor, 92, false);
        effects.spawnSparks(ball.x, ball.y, ball.vx, ball.vy, '#ffb703', 15);
        effects.spawnCallout(ball.x, ball.y - 34, '轟砲サーブ!!', 'JUMP SERVE', '#ffb703');
        if (!isSilentDemo) {
          sound.playSpike(true);
          effects.flashLedBanner('POWER JUMP SERVE!!', '#ffb703', 1.8);
        }
      } else {
        // Straight Power Drive
        effects.triggerHitStop(heavy ? 0.09 : 0.065);
        effects.triggerShake(heavy ? 14 : 9.5, 0.24);
        if (heavy || isComboSpike) {
          effects.triggerCameraZoom(1.06, ball.x, ball.y, 0.24);
        }
        effects.triggerSpeedLines(ball.vx, ball.vy, teamColor, heavy ? 1.0 : 0.82);
        effects.spawnImpactRing(ball.x, ball.y, teamColor, heavy ? 100 : 82, false);
        effects.spawnSparks(ball.x, ball.y, ball.vx, ball.vy, heavy ? '#e63946' : '#ffb703', heavy ? 18 : 13);
        effects.spawnCallout(
          ball.x,
          ball.y - 32,
          isComboSpike ? 'コンビ強打!!' : heavy ? '豪腕強打!!' : '強打!!',
          isComboSpike ? '2v2 COMBO SMASH' : 'STRAIGHT DRIVE',
          heavy ? '#ff5964' : '#ffb703'
        );
        if (!isSilentDemo) {
          sound.playSpike(heavy);
          effects.flashLedBanner(isComboSpike ? '2v2 COMBO SMASH!!' : 'POWER SPIKE!!', teamColor, 1.8);
          effects.setCommentary(
            isComboSpike
              ? `相棒のトスから${player.char.shortName}の渾身ストレート！！コートを貫く！`
              : `${player.char.shortName}の豪快なストレート強打！！`,
            teamColor,
            2.3
          );
        }
      }
      updateHud();
    },
    onDig(player, ball, incomingPower) {
      effects.spawnImpactRing(ball.x, ball.y, '#4ade80', 72, false);
      effects.spawnDust(player.x, WORLD.FLOOR_Y, 0, 9);
      if (incomingPower >= 1) {
        effects.triggerHitStop(0.045);
        effects.spawnCallout(player.x, player.feetY - 98, '死守!!', 'SUPER DIG!', '#4ade80');
        if (!isSilentDemo) {
          sound.playCrowdGasp();
          effects.setCommentary(`拾ったーっ！！${player.char.shortName}、執念のフライングレシーブ！`, '#4ade80', 2.3);
        }
      } else {
        effects.spawnCallout(player.x, player.feetY - 94, 'ナイス拾い!', 'DIG', '#4ade80');
      }
      if (!isSilentDemo) sound.playReceive();
      updateHud();
    },
    onHeavyReceive(player) {
      effects.spawnDust(player.x, WORLD.FLOOR_Y, -player.facing, 10);
      effects.triggerShake(6, 0.14);
    },
    onReceive(player, ball, touchNum, partner) {
      if (touchNum === 2 && ball.lastShotType === 'toss') {
        effects.spawnImpactRing(ball.x, ball.y, '#ffd166', 54, false);
        effects.spawnCallout(ball.x, ball.y - 28, 'ナイストス!', 'PINPOINT SET', '#ffd166');
        if (!isSilentDemo) {
          sound.playSetterToss();
          if (partner) {
            effects.setCommentary(
              `${player.char.shortName}から絶妙なトスが上がった！${partner.char.shortName}、決めるか──！？`,
              '#ffd166',
              2.2
            );
          }
        }
      } else {
        effects.spawnImpactRing(ball.x, ball.y, 'rgba(255,255,255,0.8)', 44, false);
        if (!isSilentDemo) sound.playReceive();
      }
      updateHud();
    },
    onNetHit(ball, isTopTape) {
      if (isTopTape && !gameState.rally.netGrazed) {
        gameState.rally.netGrazed = true;
        effects.spawnCallout(WORLD.NET_X, WORLD.NET_TOP_Y - 36, 'ネットイン!?', 'NET CORD', '#ffb703');
        if (!isSilentDemo) {
          sound.playCrowdGasp();
          effects.setCommentary(`白帯に当たって軌道が変わった！ネットインだーっ！？`, '#ffb703', 2.0);
        }
      }
      if (!isSilentDemo) sound.playNetHit();
    },
    onWallBounce() {
      if (!isSilentDemo) sound.playNetHit();
    },
    onFourTouches(player) {
      const winner = player.side === 'left' ? 'right' : 'left';
      effects.spawnCallout(player.x, player.feetY - 120, '4タッチ反則!', 'OVER TIMES', '#ff5964');
      awardPoint(winner, 'overtimes', isSilentDemo);
    },
  };
}

// ============================================================================
// Match Flow, Rotation & Scoring Rules
// ============================================================================
function startNewMatch() {
  window.focus();
  sound.init();
  sound.setClimaxMode(false);
  sound.startBgm();
  sound.playWhistle(false);

  gameState.mode = config.mode;
  gameState.scores.left = 0;
  gameState.scores.right = 0;
  gameState.stats.maxRally = 0;
  gameState.stats.spikeWinners = 0;
  gameState.stats.blockWinners = 0;
  gameState.rally.leftServeRot = 0;
  gameState.rally.rightServeRot = 0;

  buildTeams(false);

  const preset = CPU_PRESETS[config.difficulty];
  gameState.rightCpuBrains = [createCpuBrain(preset), createCpuBrain(preset)];
  gameState.leftPartnerBrain = createCpuBrain(CPU_PRESETS.hard);
  gameState.rightPartnerBrain = createCpuBrain(CPU_PRESETS.hard);

  effects.reset();
  effects.setCommentary('試合開始！！相棒とのコンビ攻撃とブロックで主導権を握れ！', '#ffb703', 2.8);
  prepareNextServe('left', 0);

  hideAllOverlays();
  document.getElementById('hud-overlay').classList.remove('is-hidden');
  updateHud();
}

function prepareNextServe(serverSide, serverSlot = 0) {
  gameState.phase = 'SERVE';
  gameState.rally.serverSide = serverSide;
  gameState.rally.serverSlot = serverSlot;
  gameState.rally.touchSide = null;
  gameState.rally.touchCount = 0;
  gameState.rally.rallyHits = 0;
  gameState.rally.netGrazed = false;
  gameState.rally.teamContactLock = 0;
  gameState.rally.tossTarget = null;

  resetPositionsForServe(gameState.leftTeam, gameState.rightTeam, gameState.ball, serverSide, serverSlot);
  updateHud();
}

function checkMatchWinner() {
  const sL = gameState.scores.left;
  const sR = gameState.scores.right;
  const target = config.targetPoints;

  if (config.deuceEnabled) {
    if ((sL >= target || sR >= target) && Math.abs(sL - sR) >= 2) {
      return sL > sR ? 'left' : 'right';
    }
  } else {
    if (sL >= target) return 'left';
    if (sR >= target) return 'right';
  }
  return null;
}

function isMatchPointState() {
  const sL = gameState.scores.left;
  const sR = gameState.scores.right;
  const target = config.targetPoints;

  if (config.deuceEnabled) {
    if (sL >= target - 1 && sR >= target - 1 && sL === sR) return 'DEUCE!';
    if (sL >= target - 1 && sL - sR >= 1) return '1P MATCH POINT!';
    if (sR >= target - 1 && sR - sL >= 1) {
      return gameState.mode === 'cpu' ? 'CPU MATCH POINT!' : '2P MATCH POINT!';
    }
  } else {
    if (sL === target - 1 && sR === target - 1) return 'FINAL POINT!';
    if (sL === target - 1) return '1P MATCH POINT!';
    if (sR === target - 1) return gameState.mode === 'cpu' ? 'CPU MATCH POINT!' : '2P MATCH POINT!';
  }
  return null;
}

function awardPoint(winnerSide, reason = 'in', isSilentDemo = false) {
  if (gameState.phase === 'DEMO') {
    const heavy = gameState.ball.powerLevel >= 1;
    if (gameState.ball.y + gameState.ball.radius >= WORLD.FLOOR_Y - 6) {
      effects.spawnImpactRing(
        gameState.ball.x,
        WORLD.FLOOR_Y,
        winnerSide === 'left' ? '#e63946' : '#1d8cf8',
        heavy ? 92 : 64,
        true
      );
    }
    gameState.rally.serverSide = winnerSide;
    gameState.rally.touchSide = null;
    gameState.rally.touchCount = 0;
    gameState.rally.rallyHits = 0;
    gameState.rally.tossTarget = null;
    resetPositionsForServe(gameState.leftTeam, gameState.rightTeam, gameState.ball, winnerSide, 0);
    return;
  }

  if (gameState.phase !== 'RALLY' && gameState.phase !== 'SERVE') return;

  const prevServerSide = gameState.rally.serverSide;
  const heavy = gameState.ball.powerLevel >= 1;
  const winColor = winnerSide === 'left' ? '#e63946' : '#1d8cf8';
  const isOutCall = reason === 'serve_out' || reason === 'out' || reason === 'block_out';
  const touchedFloor =
    reason !== 'serve_net' &&
    gameState.ball.y + gameState.ball.radius >= WORLD.FLOOR_Y - 6;

  if (touchedFloor) {
    const ringColor = isOutCall ? '#ffb703' : winColor;
    effects.spawnImpactRing(gameState.ball.x, WORLD.FLOOR_Y, ringColor, heavy ? 110 : 72, true);
    effects.spawnDust(gameState.ball.x, WORLD.FLOOR_Y, 0, heavy ? 13 : 7);
    effects.triggerShake(heavy ? 14 : 7, 0.25);
    if (!isSilentDemo) sound.playFloorSlam(heavy);
  }

  gameState.scores[winnerSide] += 1;
  gameState.stats.maxRally = Math.max(gameState.stats.maxRally, gameState.rally.rallyHits);

  // Only credit direct attack/block winners on earned winners (IN, Service Ace, or Block Touch-Out), never on opponent faults!
  const earnedAttackWinner = reason === 'in' || reason === 'service_ace' || reason === 'block_out';
  if (earnedAttackWinner && gameState.ball.lastHitter === winnerSide) {
    if (gameState.ball.lastShotType === 'block_kill') {
      gameState.stats.blockWinners += 1;
    } else if (['straight', 'sharp', 'lob', 'feint', 'jump_serve'].includes(gameState.ball.lastShotType)) {
      gameState.stats.spikeWinners += 1;
    }
  }

  // Winning team celebrates with joyous fist-pumps; faulting team winces!
  const winningTeam = winnerSide === 'left' ? gameState.leftTeam : gameState.rightTeam;
  const losingTeam = winnerSide === 'left' ? gameState.rightTeam : gameState.leftTeam;
  winningTeam.forEach((p) => {
    p.state = 'celebrate';
    p.expression = 'happy';
  });
  if (reason === 'serve_net' || reason === 'serve_out' || reason === 'serve_short' || reason === 'out') {
    losingTeam.forEach((p) => {
      p.expression = 'strained';
      p.expressionTimer = 1.1;
    });
  }

  const isShutoutPoint =
    reason === 'in' &&
    gameState.ball.lastShotType === 'block_kill' &&
    gameState.ball.lastHitter === winnerSide;

  const pointLabel =
    winnerSide === 'left' ? '1P POINT!!' : gameState.mode === 'cpu' ? 'CPU POINT!' : '2P POINT!!';

  let calloutMain = pointLabel;
  let calloutSub = `COURT IN • RALLY ${gameState.rally.rallyHits}`;
  let ledText = pointLabel;
  let commentaryText = heavy
    ? '豪快なスパイクが相手コート内に突き刺さった！！'
    : 'コートの空きスペースへ鮮やかに決めた！';

  switch (reason) {
    case 'service_ace':
      calloutMain = 'サービスエース!!';
      calloutSub = 'SERVICE ACE!!';
      ledText = 'SERVICE ACE!!';
      commentaryText = 'ノータッチで相手コートを射抜いた！サービスエース！！';
      break;
    case 'serve_net':
      calloutMain = 'サーブネット!!';
      calloutSub = 'SERVE FAULT';
      ledText = 'SERVE NET FAULT!';
      commentaryText = 'サーブがネットを越えず！相手チームに得点が入ります！';
      break;
    case 'serve_short':
      calloutMain = 'サーブミス!!';
      calloutSub = 'SERVE FAULT';
      ledText = 'SERVE FAULT!';
      commentaryText = 'サーブが相手コートに入らず！相手チームの得点です！';
      break;
    case 'serve_out':
      calloutMain = 'サーブアウト!!';
      calloutSub = 'SERVE OUT';
      ledText = 'SERVE OUT!';
      commentaryText = 'サーブがエンドラインを割ってアウト！相手の得点です！';
      break;
    case 'block_out':
      calloutMain = 'ワンタッチアウト!!';
      calloutSub = 'TOUCH OUT!!';
      ledText = 'BLOCK TOUCH OUT!!';
      commentaryText = 'ブロックを弾いてコート外へ！ワンタッチアウトで得点！';
      break;
    case 'out':
      calloutMain = 'アウト!!';
      calloutSub = 'OUT OF BOUNDS';
      ledText = 'OUT OF BOUNDS!';
      commentaryText = 'エンドラインを割ってアウト！！相手チームの得点です！';
      break;
    default:
      if (isShutoutPoint) {
        calloutMain = 'ブロック決定!!';
        calloutSub = 'SHUT OUT POINT!!';
        ledText = 'SHUT OUT BLOCK!!';
        commentaryText = '鉄壁のドシャットブロックが相手コートに叩き込まれた！！';
      }
      break;
  }

  effects.spawnCallout(WORLD.NET_X, 240, calloutMain, calloutSub, winColor);
  effects.flashLedBanner(ledText, winColor, 2.2);
  effects.setCommentary(commentaryText, winColor, 2.3);
  effects.triggerCrowdCheer(1.8);
  if (!isSilentDemo) {
    sound.playCrowdCheer();
    setTimeout(() => sound.playWhistle(false), 140);
  }

  // Rotate server slot on side-out in 2v2!
  let nextSlot = 0;
  if (gameState.teamSize === 2) {
    if (winnerSide !== prevServerSide) {
      if (winnerSide === 'left') {
        gameState.rally.leftServeRot = (gameState.rally.leftServeRot + 1) % 2;
        nextSlot = gameState.rally.leftServeRot;
      } else {
        gameState.rally.rightServeRot = (gameState.rally.rightServeRot + 1) % 2;
        nextSlot = gameState.rally.rightServeRot;
      }
    } else {
      nextSlot = winnerSide === 'left' ? gameState.rally.leftServeRot : gameState.rally.rightServeRot;
    }
  }

  const climaxText = isMatchPointState();
  sound.setClimaxMode(Boolean(climaxText));
  updateHud();

  const matchWinner = checkMatchWinner();
  gameState.phase = 'POINT_PAUSE';
  gameState.rally.pointTimer = 1.35;
  gameState.matchWinner = matchWinner;
  gameState.nextServer = winnerSide;
  gameState.nextServerSlot = nextSlot;

  if (!matchWinner && climaxText) {
    effects.setCommentary(`会場のボルテージは最高潮！！${climaxText}`, '#ffb703', 2.5);
    setTimeout(() => {
      if (gameState.phase === 'POINT_PAUSE' || gameState.phase === 'SERVE') {
        effects.spawnCallout(WORLD.NET_X, 180, climaxText, 'CLIMAX!!', '#ffb703');
      }
    }, 420);
  }
}

function getTeamDisplayName(team) {
  return team.map((p) => p.char.shortName).join(' ＆ ');
}

function showMatchOverModal(winnerSide) {
  gameState.phase = 'MATCH_OVER';
  sound.stopBgm();
  sound.playWhistle(true);
  sound.playCrowdCheer();

  const teamNames =
    winnerSide === 'left'
      ? getTeamDisplayName(gameState.leftTeam)
      : getTeamDisplayName(gameState.rightTeam);

  const winnerTitle =
    winnerSide === 'left'
      ? `1P (${teamNames}) 勝利!!`
      : gameState.mode === 'cpu'
        ? `CPU (${teamNames}) 勝利!`
        : `2P (${teamNames}) 勝利!!`;

  const bannerEl = document.getElementById('result-winner-text');
  bannerEl.textContent = winnerTitle;
  bannerEl.style.color = winnerSide === 'left' ? 'var(--team-1p)' : 'var(--team-2p)';

  document.getElementById('result-score-text').textContent =
    `${gameState.scores.left} - ${gameState.scores.right}`;
  document.getElementById('result-stat-rally').textContent =
    `最長ラリー: ${gameState.stats.maxRally}回`;
  document.getElementById('result-stat-spikes').textContent =
    `強打決定: ${gameState.stats.spikeWinners}本`;
  document.getElementById('result-stat-blocks').textContent =
    `ブロック決定: ${gameState.stats.blockWinners}本`;

  document.getElementById('result-overlay').classList.remove('is-hidden');
  syncTouchDockModalState();
}

// ============================================================================
// Main Simulation Step
// ============================================================================
function stepSimulation(dt) {
  // Spring net physics
  gameState.net.bendVel += -gameState.net.bendX * 210 * dt;
  gameState.net.bendVel *= Math.pow(0.05, dt);
  gameState.net.bendX += gameState.net.bendVel * dt;

  if (gameState.phase === 'PAUSED' || gameState.phase === 'MATCH_OVER') {
    clearFrameInputEdges();
    return;
  }

  const frozenByHitStop = effects.update(dt);
  if (frozenByHitStop) {
    clearFrameInputEdges();
    return;
  }

  const isDemo = gameState.phase === 'DEMO';
  const callbacks = buildPhysicsCallbacks(isDemo);

  if (gameState.phase === 'POINT_PAUSE') {
    gameState.ball.vy += WORLD.BALL_GRAVITY * dt;
    gameState.ball.x += gameState.ball.vx * 0.4 * dt;
    gameState.ball.y += gameState.ball.vy * dt;
    if (gameState.ball.y + gameState.ball.radius > WORLD.FLOOR_Y) {
      gameState.ball.y = WORLD.FLOOR_Y - gameState.ball.radius;
      gameState.ball.vy = -Math.abs(gameState.ball.vy) * 0.45;
      gameState.ball.vx *= 0.7;
    }

    const neutral = { moveX: 0, aimY: 0, jumpJustPressed: false, attackJustPressed: false };
    gameState.leftTeam.forEach((p) => updatePlayer(p, neutral, dt, false, gameState.ball, gameState.rally, null));
    gameState.rightTeam.forEach((p) => updatePlayer(p, neutral, dt, false, gameState.ball, gameState.rally, null));

    gameState.rally.pointTimer -= dt;
    if (gameState.rally.pointTimer <= 0) {
      if (gameState.matchWinner) {
        showMatchOverModal(gameState.matchWinner);
      } else {
        prepareNextServe(gameState.nextServer, gameState.nextServerSlot);
      }
    }
    clearFrameInputEdges();
    return;
  }

  const simPhase = isDemo
    ? (gameState.ball.heldBy || gameState.ball.serveTossed ? 'SERVE' : 'RALLY')
    : gameState.phase;

  // Compute Inputs for Left & Right Teams
  let leftInputs = [];
  let rightInputs = [];

  if (isDemo) {
    leftInputs = computeCpuTeamInputs(
      gameState.leftTeam,
      gameState.rightTeam,
      gameState.ball,
      gameState.rally,
      simPhase,
      gameState.leftDemoBrains,
      dt
    );
    rightInputs = computeCpuTeamInputs(
      gameState.rightTeam,
      gameState.leftTeam,
      gameState.ball,
      gameState.rally,
      simPhase,
      gameState.rightCpuBrains,
      dt
    );
  } else {
    // Left Team: Slot 0 = 1P Human, Slot 1 (if 2v2) = Smart Partner AI!
    const p1Input = readPlayer1Input(gameState.mode === '2p');
    leftInputs.push(p1Input);
    if (gameState.leftTeam.length > 1) {
      leftInputs.push(
        computePartnerInput(
          gameState.leftTeam[1],
          gameState.leftTeam[0],
          gameState.rightTeam,
          gameState.ball,
          gameState.rally,
          simPhase,
          gameState.leftPartnerBrain,
          dt
        )
      );
    }

    // Right Team: CPU Team OR 2P Human + Partner AI
    if (gameState.mode === '2p') {
      const p2Input = readPlayer2Input();
      rightInputs.push(p2Input);
      if (gameState.rightTeam.length > 1) {
        rightInputs.push(
          computePartnerInput(
            gameState.rightTeam[1],
            gameState.rightTeam[0],
            gameState.leftTeam,
            gameState.ball,
            gameState.rally,
            simPhase,
            gameState.rightPartnerBrain,
            dt
          )
        );
      }
    } else {
      rightInputs = computeCpuTeamInputs(
        gameState.rightTeam,
        gameState.leftTeam,
        gameState.ball,
        gameState.rally,
        simPhase,
        gameState.rightCpuBrains,
        dt
      );
    }
  }

  // Update all athletes
  gameState.leftTeam.forEach((p, idx) => {
    const holding = gameState.ball.heldBy === 'left' && gameState.ball.holderId === p.id;
    updatePlayer(p, leftInputs[idx], dt, holding, gameState.ball, gameState.rally, callbacks);
  });

  gameState.rightTeam.forEach((p, idx) => {
    const holding = gameState.ball.heldBy === 'right' && gameState.ball.holderId === p.id;
    updatePlayer(p, rightInputs[idx], dt, holding, gameState.ball, gameState.rally, callbacks);
  });

  // Handle Serve Hold & Launch
  if (simPhase === 'SERVE' && gameState.ball.heldBy) {
    const servingTeam = gameState.ball.heldBy === 'left' ? gameState.leftTeam : gameState.rightTeam;
    const servingInputs = gameState.ball.heldBy === 'left' ? leftInputs : rightInputs;
    servingTeam.forEach((p, idx) => {
      if (gameState.ball.holderId === p.id) {
        const started = handleServeState(p, servingInputs[idx], gameState.ball, gameState.rally, callbacks);
        if (started && !isDemo) gameState.phase = 'RALLY';
      }
    });
  }

  // Ball Flight, Net Block Wall & Team Contacts
  if (!gameState.ball.heldBy) {
    const prevServeTossed = gameState.ball.serveTossed;

    // 1) Check Net Block Wall first!
    const allPlayers = [...gameState.leftTeam, ...gameState.rightTeam];
    resolveNetBlock(allPlayers, gameState.ball, gameState.rally, callbacks);

    // 2) Check Team Contacts (Receive / Pinpoint Setter Toss / 4-Way Spike / Dive)
    const hitLeft = resolveTeamBallContacts(gameState.leftTeam, gameState.ball, gameState.rally, callbacks);
    const hitRight = resolveTeamBallContacts(gameState.rightTeam, gameState.ball, gameState.rally, callbacks);

    if (prevServeTossed && (hitLeft || hitRight) && !isDemo && gameState.phase === 'SERVE') {
      gameState.phase = 'RALLY';
    }

    const outcome = updateBallPhysics(gameState.ball, dt, gameState.net, gameState.rally, callbacks);
    if (outcome) {
      awardPoint(outcome.winnerSide, outcome.reason, isDemo);
    }
  }

  updateDynamicTouchLabels();
  clearFrameInputEdges();
}

// ============================================================================
// UI & DOM Wiring
// ============================================================================
function isAnyModalOpen() {
  return (
    !document.getElementById('setup-overlay').classList.contains('is-hidden') ||
    !document.getElementById('guide-overlay').classList.contains('is-hidden') ||
    !document.getElementById('pause-overlay').classList.contains('is-hidden') ||
    !document.getElementById('result-overlay').classList.contains('is-hidden')
  );
}

function syncTouchDockModalState() {
  const modalOpen = isAnyModalOpen();
  const touchDock = document.getElementById('touch-dock');
  touchDock.classList.toggle('is-suppressed', modalOpen);
  if (modalOpen) {
    resetAllTouchInputs();
  }
}

function hideAllOverlays() {
  document.getElementById('setup-overlay').classList.add('is-hidden');
  document.getElementById('guide-overlay').classList.add('is-hidden');
  document.getElementById('pause-overlay').classList.add('is-hidden');
  document.getElementById('result-overlay').classList.add('is-hidden');
  syncTouchDockModalState();
}

function syncPartnerButtons() {
  const btn1P = document.getElementById('btn-partner-1p');
  const btn2P = document.getElementById('btn-partner-2p');
  const is2v2 = config.teamSize === 2;

  btn1P.classList.toggle('is-hidden', !is2v2);
  btn2P.classList.toggle('is-hidden', !is2v2);

  if (is2v2) {
    const p1Partner = getPartnerCharacter(config.char1P, config.partner1P);
    config.partner1P = p1Partner.id;
    btn1P.textContent = `相棒: ${p1Partner.shortName} ↻`;

    const p2Partner = getPartnerCharacter(config.char2P, config.partner2P);
    config.partner2P = p2Partner.id;
    btn2P.textContent = `相棒: ${p2Partner.shortName} ↻`;
  }
}

function cyclePartner(side) {
  const mainId = side === '1p' ? config.char1P : config.char2P;
  const currentPartnerId = side === '1p' ? config.partner1P : config.partner2P;
  const candidates = CHARACTERS.filter((c) => c.id !== mainId);
  const idx = candidates.findIndex((c) => c.id === currentPartnerId);
  const next = candidates[(idx + 1) % candidates.length];
  if (side === '1p') config.partner1P = next.id;
  else config.partner2P = next.id;
  syncPartnerButtons();
  if (gameState.phase === 'DEMO') buildTeams(true);
}

function renderCharacterCards() {
  const container1P = document.getElementById('roster-1p');
  const container2P = document.getElementById('roster-2p');
  container1P.innerHTML = '';
  container2P.innerHTML = '';

  const statLabels = [
    ['speed', '速'],
    ['jump', '跳'],
    ['power', '力'],
    ['control', '技'],
  ];

  CHARACTERS.forEach((char) => {
    const makeCard = (side) => {
      const is1P = side === '1p';
      const selectedId = is1P ? config.char1P : config.char2P;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `char-${side}-${char.id}`;
      btn.className = `char-btn ${selectedId === char.id ? (is1P ? 'is-selected-1p' : 'is-selected-2p') : ''}`;

      const statsHtml = statLabels
        .map(
          ([key, lbl]) => `
          <div class="stat-pill">
            <span class="stat-pill-label">${lbl}</span>
            <div class="stat-bar-track">
              <div class="stat-bar-fill" style="width: ${(char.statsDisplay[key] / 5) * 100}%"></div>
            </div>
          </div>`
        )
        .join('');

      btn.innerHTML = `
        <div class="char-top-line">
          <span class="char-name">${char.name}</span>
          <span class="char-number">#${char.number}</span>
        </div>
        <span class="char-role">${char.role}</span>
        <div class="char-stats-mini">${statsHtml}</div>
      `;

      btn.addEventListener('click', () => {
        sound.playUiClick();
        if (is1P) {
          config.char1P = char.id;
          if (config.partner1P === char.id) config.partner1P = char.defaultPartnerId;
        } else {
          config.char2P = char.id;
          if (config.partner2P === char.id) config.partner2P = char.defaultPartnerId;
        }
        syncPartnerButtons();
        renderCharacterCards();
        if (gameState.phase === 'DEMO') buildTeams(true);
      });

      return btn;
    };

    container1P.appendChild(makeCard('1p'));
    container2P.appendChild(makeCard('2p'));
  });

  document.getElementById('summary-1p').textContent = getCharacterById(config.char1P).summary;
  document.getElementById('summary-2p').textContent = getCharacterById(config.char2P).summary;
  syncPartnerButtons();
}

function updateHud() {
  document.getElementById('hud-1p-badge').textContent = gameState.teamSize === 2 ? '1P TEAM' : '1P';
  document.getElementById('hud-1p-name').textContent = getTeamDisplayName(gameState.leftTeam);
  document.getElementById('hud-2p-name').textContent = getTeamDisplayName(gameState.rightTeam);
  document.getElementById('hud-2p-badge').textContent =
    gameState.mode === 'cpu' ? `CPU (${CPU_PRESETS[config.difficulty].label})` : (gameState.teamSize === 2 ? '2P TEAM' : '2P');

  document.getElementById('hud-1p-score').textContent = String(gameState.scores.left);
  document.getElementById('hud-2p-score').textContent = String(gameState.scores.right);

  document.getElementById('hud-1p-serve').classList.toggle('has-serve', gameState.rally.serverSide === 'left');
  document.getElementById('hud-2p-serve').classList.toggle('has-serve', gameState.rally.serverSide === 'right');

  const climax = isMatchPointState();
  document.getElementById('hud-match-rule').textContent = climax || `${config.targetPoints} PTS`;
  document.getElementById('hud-rally-text').textContent = `RALLY ${gameState.rally.rallyHits}`;
}

function togglePauseMenu() {
  const setupOpen = !document.getElementById('setup-overlay').classList.contains('is-hidden');
  if (setupOpen) return;

  const guideEl = document.getElementById('guide-overlay');
  if (!guideEl.classList.contains('is-hidden')) {
    guideEl.classList.add('is-hidden');
    syncTouchDockModalState();
    return;
  }

  if (gameState.phase === 'MATCH_OVER' || gameState.phase === 'DEMO') {
    openSetupOverlay();
    return;
  }

  const pauseEl = document.getElementById('pause-overlay');
  if (gameState.phase === 'PAUSED') {
    pauseEl.classList.add('is-hidden');
    gameState.phase = gameState.previousPhaseBeforePause;
    sound.startBgm();
  } else {
    gameState.previousPhaseBeforePause = gameState.phase;
    gameState.phase = 'PAUSED';
    pauseEl.classList.remove('is-hidden');
    sound.stopBgm();
  }
  syncTouchDockModalState();
}

function openSetupOverlay() {
  hideAllOverlays();
  document.getElementById('hud-overlay').classList.add('is-hidden');
  document.getElementById('setup-overlay').classList.remove('is-hidden');
  syncTouchDockModalState();
  initDemoMatch();
}

function wireUiEvents() {
  // Team Size Toggle (2v2 Combo / 1v1 Single)
  document.querySelectorAll('[data-teamsize]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      config.teamSize = Number(btn.getAttribute('data-teamsize'));
      document.querySelectorAll('[data-teamsize]').forEach((b) => b.classList.toggle('is-selected', b === btn));
      syncPartnerButtons();
      if (gameState.phase === 'DEMO') initDemoMatch();
    });
  });

  // Partner Cyclers
  document.getElementById('btn-partner-1p').addEventListener('click', () => {
    sound.playUiClick();
    cyclePartner('1p');
  });
  document.getElementById('btn-partner-2p').addEventListener('click', () => {
    sound.playUiClick();
    cyclePartner('2p');
  });

  // Mode Toggle (vs CPU / vs 2P)
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      config.mode = btn.getAttribute('data-mode');
      document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('is-selected', b === btn));

      const isCpu = config.mode === 'cpu';
      document.getElementById('cpu-diff-block').style.opacity = isCpu ? '1' : '0.38';
      document.getElementById('cpu-diff-block').style.pointerEvents = isCpu ? 'auto' : 'none';
      document.getElementById('roster-2p-label').textContent = isCpu ? 'CPU エース (右コート)' : '2P 操作エース (右コート)';
    });
  });

  // CPU Difficulty
  document.querySelectorAll('[data-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      config.difficulty = btn.getAttribute('data-diff');
      document.querySelectorAll('[data-diff]').forEach((b) => b.classList.toggle('is-selected', b === btn));
    });
  });

  // Target Match Points
  document.querySelectorAll('[data-pts]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      config.targetPoints = Number(btn.getAttribute('data-pts'));
      document.querySelectorAll('[data-pts]').forEach((b) => b.classList.toggle('is-selected', b === btn));
    });
  });

  // Deuce Toggle
  const deuceBtn = document.getElementById('btn-deuce-toggle');
  deuceBtn.addEventListener('click', () => {
    sound.playUiClick();
    config.deuceEnabled = !config.deuceEnabled;
    deuceBtn.classList.toggle('is-selected', config.deuceEnabled);
    deuceBtn.textContent = config.deuceEnabled ? 'デュースON' : 'デュースOFF';
  });

  // Start / Rematch / Navigation
  document.getElementById('btn-start-match').addEventListener('click', startNewMatch);
  document.getElementById('btn-rematch').addEventListener('click', startNewMatch);
  document.getElementById('btn-restart-quick').addEventListener('click', startNewMatch);

  document.getElementById('btn-result-setup').addEventListener('click', () => {
    sound.playUiClick();
    openSetupOverlay();
  });
  document.getElementById('btn-back-setup').addEventListener('click', () => {
    sound.playUiClick();
    openSetupOverlay();
  });

  document.getElementById('btn-pause-menu').addEventListener('click', () => {
    sound.playUiClick();
    togglePauseMenu();
  });
  document.getElementById('btn-resume').addEventListener('click', () => {
    sound.playUiClick();
    togglePauseMenu();
  });

  // Guide Modal
  document.getElementById('btn-guide').addEventListener('click', () => {
    sound.playUiClick();
    if (gameState.phase === 'SERVE' || gameState.phase === 'RALLY') {
      gameState.previousPhaseBeforePause = gameState.phase;
      gameState.phase = 'PAUSED';
    }
    document.getElementById('guide-overlay').classList.remove('is-hidden');
    syncTouchDockModalState();
  });

  document.getElementById('btn-close-guide').addEventListener('click', () => {
    sound.playUiClick();
    document.getElementById('guide-overlay').classList.add('is-hidden');
    if (
      gameState.phase === 'PAUSED' &&
      document.getElementById('pause-overlay').classList.contains('is-hidden')
    ) {
      gameState.phase = gameState.previousPhaseBeforePause;
    }
    syncTouchDockModalState();
  });

  // BGM Toggle
  const bgmBtn = document.getElementById('btn-bgm-toggle');
  bgmBtn.addEventListener('click', () => {
    const enabled = sound.toggleBgm();
    bgmBtn.textContent = enabled ? 'BGM ON' : 'BGM OFF';
    bgmBtn.classList.toggle('is-active', enabled);
    sound.playUiClick();
  });

  // Master SFX / Sound Toggle
  const soundBtn = document.getElementById('btn-sound-toggle');
  soundBtn.addEventListener('click', () => {
    const muted = sound.toggleMute();
    soundBtn.textContent = muted ? '効果音 OFF' : '効果音 ON';
    soundBtn.classList.toggle('is-active', !muted);
    if (!muted) sound.playUiClick();
  });

  // Touch Controller Dock Toggle
  const touchDock = document.getElementById('touch-dock');
  const touchToggleBtn = document.getElementById('btn-touch-toggle');
  const isTouchDevice =
    window.matchMedia('(pointer: coarse)').matches ||
    navigator.maxTouchPoints > 0 ||
    'ontouchstart' in window;
  let touchVisible = isTouchDevice;
  if (touchVisible) {
    touchDock.classList.add('is-visible');
    touchToggleBtn.classList.add('is-active');
  }

  touchToggleBtn.addEventListener('click', () => {
    sound.playUiClick();
    touchVisible = !touchVisible;
    touchDock.classList.toggle('is-visible', touchVisible);
    touchDock.classList.toggle('force-hidden', !touchVisible);
    touchToggleBtn.classList.toggle('is-active', touchVisible);
  });

  syncTouchDockModalState();
}

// ============================================================================
// Bootstrapping & Fixed-Substep 120Hz Physics Loop
// ============================================================================
renderCharacterCards();
wireUiEvents();
bindTouchControls();
initDemoMatch();

let lastTime = performance.now();

function gameLoop(now) {
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  const subSteps = 2;
  const subDt = rawDt / subSteps;
  for (let i = 0; i < subSteps; i++) {
    stepSimulation(subDt);
  }

  renderer.render(gameState, effects);
  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
