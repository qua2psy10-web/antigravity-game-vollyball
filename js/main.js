/**
 * IGNITE VOLLEY - Main Game Loop, State Machine, Input Controller & UI Wiring
 */

import { WORLD, CHARACTERS, CPU_PRESETS, getCharacterById } from './config.js';
import {
  createPlayer,
  createBall,
  resetPositionsForServe,
  updatePlayer,
  handleServeState,
  updateBallPhysics,
  resolvePlayerBallContact,
} from './physics.js';
import { createCpuBrain, computeCpuInput } from './ai.js';
import { SoundEngine } from './audio.js';
import { EffectsManager } from './effects.js';
import { ArenaRenderer } from './renderer.js';

// ============================================================================
// Setup & Match State
// ============================================================================
const config = {
  mode: 'cpu',         // 'cpu' | '2p'
  difficulty: 'normal', // 'easy' | 'normal' | 'hard' | 'ace'
  targetPoints: 10,    // 5 | 10 | 15
  deuceEnabled: true,
  char1P: 'allrounder',
  char2P: 'speed',
};

const sound = new SoundEngine();
const effects = new EffectsManager();
const canvas = document.getElementById('game-canvas');
const renderer = new ArenaRenderer(canvas);

const gameState = {
  phase: 'DEMO', // 'DEMO' | 'SERVE' | 'RALLY' | 'POINT_PAUSE' | 'PAUSED' | 'MATCH_OVER'
  previousPhaseBeforePause: 'SERVE',
  mode: 'cpu',
  scores: { left: 0, right: 0 },
  leftPlayer: createPlayer('left', getCharacterById(config.char1P)),
  rightPlayer: createPlayer('right', getCharacterById(config.char2P)),
  ball: createBall(),
  net: { bendX: 0, bendVel: 0 },
  rally: {
    serverSide: 'left',
    touchSide: null,
    touchCount: 0,
    rallyHits: 0,
    pointTimer: 0,
    netGrazed: false,
  },
  stats: {
    maxRally: 0,
    spikeWinners: 0,
  },
  cpuRightBrain: createCpuBrain(CPU_PRESETS.normal),
  cpuLeftDemoBrain: createCpuBrain(CPU_PRESETS.hard),
};

// Initialize attract-mode background demo match
function initDemoMatch() {
  gameState.phase = 'DEMO';
  gameState.leftPlayer = createPlayer('left', getCharacterById(config.char1P));
  gameState.rightPlayer = createPlayer('right', getCharacterById(config.char2P));
  gameState.cpuLeftDemoBrain = createCpuBrain(CPU_PRESETS.hard);
  gameState.cpuRightBrain = createCpuBrain(CPU_PRESETS.hard);
  gameState.rally.serverSide = Math.random() < 0.5 ? 'left' : 'right';
  gameState.rally.touchSide = null;
  gameState.rally.touchCount = 0;
  gameState.rally.rallyHits = 0;
  resetPositionsForServe(gameState.leftPlayer, gameState.rightPlayer, gameState.ball, gameState.rally.serverSide);
}

// ============================================================================
// Keyboard & Multi-Touch Input Handling
// ============================================================================
const keysDown = new Set();
const keysJustPressed = new Set();

const touchState = {
  left: false,
  right: false,
  up: false,
  down: false,
  jump: false,
  attack: false,
  jumpJustPressed: false,
  attackJustPressed: false,
};

window.addEventListener('keydown', (e) => {
  const trackedCodes = [
    'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyG', 'KeyJ', 'KeyZ', 'KeyC',
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
    'Space', 'Enter', 'Slash', 'ShiftRight', 'Escape',
  ];
  if (trackedCodes.includes(e.code)) {
    // Allow Escape to toggle pause during active match
    if (e.code === 'Escape') {
      togglePauseMenu();
      return;
    }
    // Don't hijack Space/Enter when setup or modal screen buttons are focused & visible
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
  for (const k of Object.keys(touchState)) {
    touchState[k] = false;
  }
});

function resetAllTouchInputs() {
  ['left', 'right', 'up', 'down', 'jump', 'attack'].forEach((k) => {
    touchState[k] = false;
  });
  document.querySelectorAll('[data-touch]').forEach((btn) => btn.classList.remove('is-pressed'));
}

function bindTouchControls() {
  const touchDock = document.getElementById('touch-dock');
  const buttons = document.querySelectorAll('[data-touch]');

  // Prevent iOS Safari pinch-zoom / double-tap zoom / context menu during rapid thumb play
  ['gesturestart', 'gesturechange', 'contextmenu'].forEach((evtName) => {
    touchDock.addEventListener(evtName, (e) => e.preventDefault(), { passive: false });
    canvas.addEventListener(evtName, (e) => e.preventDefault(), { passive: false });
  });

  // Recompute active buttons from all live touches (enables smooth thumb-sliding across D-pad & Jump->Attack!)
  const syncActiveTouches = (touchList) => {
    const activeActions = new Set();
    for (let i = 0; i < touchList.length; i++) {
      const t = touchList[i];
      const targetBtn = document.elementFromPoint(t.clientX, t.clientY)?.closest?.('[data-touch]');
      if (targetBtn) {
        activeActions.add(targetBtn.getAttribute('data-touch'));
      }
    }

    ['left', 'right', 'up', 'down', 'jump', 'attack'].forEach((action) => {
      const wasActive = touchState[action];
      const isActive = activeActions.has(action);
      if (!wasActive && isActive) {
        if (action === 'jump') touchState.jumpJustPressed = true;
        if (action === 'attack') touchState.attackJustPressed = true;
      }
      touchState[action] = isActive;
    });

    buttons.forEach((btn) => {
      const act = btn.getAttribute('data-touch');
      btn.classList.toggle('is-pressed', activeActions.has(act));
    });
  };

  const handleTouchEvent = (e) => {
    if (e.cancelable) e.preventDefault();
    window.focus();
    sound.init();
    syncActiveTouches(e.touches);
  };

  touchDock.addEventListener('touchstart', handleTouchEvent, { passive: false });
  touchDock.addEventListener('touchmove', handleTouchEvent, { passive: false });
  touchDock.addEventListener('touchend', handleTouchEvent, { passive: false });
  touchDock.addEventListener('touchcancel', handleTouchEvent, { passive: false });

  // Desktop mouse pointer fallback (for 2-in-1 / desktop testing)
  buttons.forEach((btn) => {
    const action = btn.getAttribute('data-touch');

    const mousePress = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      e.preventDefault();
      window.focus();
      sound.init();
      if (!touchState[action]) {
        if (action === 'jump') touchState.jumpJustPressed = true;
        if (action === 'attack') touchState.attackJustPressed = true;
      }
      touchState[action] = true;
      btn.classList.add('is-pressed');
    };

    const mouseRelease = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      e.preventDefault();
      touchState[action] = false;
      btn.classList.remove('is-pressed');
    };

    btn.addEventListener('pointerdown', mousePress);
    btn.addEventListener('pointerup', mouseRelease);
    btn.addEventListener('pointercancel', mouseRelease);
    btn.addEventListener('pointerleave', mouseRelease);
  });
}

function readPlayer1Input(is2PMode) {
  let moveX = 0;
  let aimY = 0;
  let jumpJust = false;
  let attackJust = false;

  if (is2PMode) {
    // 1P Dedicated Left-Hand Keys + Touch Pad
    if (keysDown.has('KeyA') || touchState.left) moveX -= 1;
    if (keysDown.has('KeyD') || touchState.right) moveX += 1;
    if (keysDown.has('KeyW') || touchState.up) aimY -= 1;
    if (keysDown.has('KeyS') || touchState.down) aimY += 1;

    jumpJust = keysJustPressed.has('KeyW') || touchState.jumpJustPressed;
    attackJust =
      keysJustPressed.has('KeyF') ||
      keysJustPressed.has('KeyG') ||
      keysJustPressed.has('KeyC') ||
      keysJustPressed.has('Space') ||
      touchState.attackJustPressed;
  } else {
    // 1P vs CPU: Both WASD and Arrow Keys work seamlessly!
    if (keysDown.has('KeyA') || keysDown.has('ArrowLeft') || touchState.left) moveX -= 1;
    if (keysDown.has('KeyD') || keysDown.has('ArrowRight') || touchState.right) moveX += 1;
    if (keysDown.has('KeyW') || keysDown.has('ArrowUp') || touchState.up) aimY -= 1;
    if (keysDown.has('KeyS') || keysDown.has('ArrowDown') || touchState.down) aimY += 1;

    jumpJust =
      keysJustPressed.has('KeyW') ||
      keysJustPressed.has('ArrowUp') ||
      touchState.jumpJustPressed;

    attackJust =
      keysJustPressed.has('Space') ||
      keysJustPressed.has('KeyF') ||
      keysJustPressed.has('KeyJ') ||
      keysJustPressed.has('KeyZ') ||
      keysJustPressed.has('Enter') ||
      touchState.attackJustPressed;
  }

  return {
    moveX: Math.sign(moveX),
    aimY: Math.sign(aimY),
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
  touchState.jumpJustPressed = false;
  touchState.attackJustPressed = false;
}

// ============================================================================
// Physics & Effects Event Callbacks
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
      if (!isSilentDemo) sound.playReceive();
    },
    onServeHit(server, ball) {
      const color = server.side === 'left' ? '#e63946' : '#1d8cf8';
      effects.spawnImpactRing(ball.x, ball.y, color, 66, false);
      effects.triggerShake(5, 0.14);
      if (!isSilentDemo) sound.playSpike(false);
    },
    onSpike(player, ball, shotType) {
      const isLeft = player.side === 'left';
      const teamColor = isLeft ? '#e63946' : '#1d8cf8';
      const heavy = ball.powerLevel >= 2 || shotType === 'jump_serve';

      if (shotType === 'feint') {
        effects.spawnImpactRing(ball.x, ball.y, '#38bdf8', 52, false);
        effects.spawnCallout(ball.x, ball.y - 28, '軟打!', 'FEINT DROP', '#38bdf8');
        if (!isSilentDemo) sound.playFeint();
      } else if (shotType === 'lob') {
        effects.spawnImpactRing(ball.x, ball.y, '#ffb703', 64, false);
        effects.spawnCallout(ball.x, ball.y - 28, 'ハイロブ!', 'DEEP LOB', '#ffb703');
        effects.triggerHitStop(0.035);
        if (!isSilentDemo) sound.playSpike(false);
      } else if (shotType === 'sharp') {
        effects.triggerHitStop(heavy ? 0.08 : 0.06);
        effects.triggerShake(heavy ? 12 : 9, 0.22);
        effects.triggerSpeedLines(ball.vx, ball.vy, teamColor, heavy ? 1.0 : 0.78);
        effects.spawnImpactRing(ball.x, ball.y, '#ffb703', 88, false);
        effects.spawnSparks(ball.x, ball.y, ball.vx, ball.vy, '#ffb703', 14);
        effects.spawnCallout(ball.x, ball.y - 32, '鋭角!!', 'SHARP SPIKE', '#ffb703');
        if (!isSilentDemo) sound.playSpike(true);
      } else if (shotType === 'jump_serve') {
        effects.triggerHitStop(0.075);
        effects.triggerShake(11, 0.22);
        effects.triggerSpeedLines(ball.vx, ball.vy, '#ffb703', 0.95);
        effects.spawnImpactRing(ball.x, ball.y, teamColor, 92, false);
        effects.spawnSparks(ball.x, ball.y, ball.vx, ball.vy, '#ffb703', 15);
        effects.spawnCallout(ball.x, ball.y - 34, '轟砲サーブ!!', 'JUMP SERVE', '#ffb703');
        if (!isSilentDemo) sound.playSpike(true);
      } else {
        // Straight Power Drive
        effects.triggerHitStop(heavy ? 0.085 : 0.06);
        effects.triggerShake(heavy ? 13 : 9, 0.22);
        effects.triggerSpeedLines(ball.vx, ball.vy, teamColor, heavy ? 1.0 : 0.8);
        effects.spawnImpactRing(ball.x, ball.y, teamColor, heavy ? 98 : 80, false);
        effects.spawnSparks(ball.x, ball.y, ball.vx, ball.vy, heavy ? '#e63946' : '#ffb703', heavy ? 18 : 12);
        effects.spawnCallout(
          ball.x,
          ball.y - 32,
          heavy ? '豪腕強打!!' : '強打!!',
          heavy ? 'HEAVY SMASH' : 'STRAIGHT DRIVE',
          heavy ? '#ff5964' : '#ffb703'
        );
        if (!isSilentDemo) sound.playSpike(heavy);
      }
      updateHud();
    },
    onDig(player, ball, incomingPower) {
      effects.spawnImpactRing(ball.x, ball.y, '#4ade80', 70, false);
      effects.spawnDust(player.x, WORLD.FLOOR_Y, 0, 8);
      if (incomingPower >= 1) {
        effects.triggerHitStop(0.045);
        effects.spawnCallout(player.x, player.feetY - 95, '死守!!', 'NICE DIG!', '#4ade80');
      } else {
        effects.spawnCallout(player.x, player.feetY - 92, 'ナイスレシーブ!', 'DIG', '#4ade80');
      }
      if (!isSilentDemo) sound.playReceive();
      updateHud();
    },
    onHeavyReceive(player) {
      effects.spawnDust(player.x, WORLD.FLOOR_Y, -player.facing, 10);
      effects.triggerShake(6, 0.14);
    },
    onReceive(player, ball, touchNum) {
      effects.spawnImpactRing(ball.x, ball.y, 'rgba(255,255,255,0.8)', 44, false);
      if (touchNum === 2) {
        effects.spawnCallout(ball.x, ball.y - 26, 'トス!', 'SET', '#f5f7fa');
      }
      if (!isSilentDemo) sound.playReceive();
      updateHud();
    },
    onNetHit(ball, isTopTape) {
      if (isTopTape && !gameState.rally.netGrazed) {
        gameState.rally.netGrazed = true;
        effects.spawnCallout(WORLD.NET_X, WORLD.NET_TOP_Y - 36, 'ネットイン!?', 'NET CORD', '#ffb703');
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
// Match Flow & Scoring Rules
// ============================================================================
function startNewMatch() {
  window.focus();
  sound.init();
  sound.playWhistle(false);

  gameState.mode = config.mode;
  gameState.scores.left = 0;
  gameState.scores.right = 0;
  gameState.stats.maxRally = 0;
  gameState.stats.spikeWinners = 0;

  gameState.leftPlayer = createPlayer('left', getCharacterById(config.char1P));
  gameState.rightPlayer = createPlayer('right', getCharacterById(config.char2P));
  gameState.cpuRightBrain = createCpuBrain(CPU_PRESETS[config.difficulty]);

  effects.reset();
  prepareNextServe('left');

  hideAllOverlays();
  document.getElementById('hud-overlay').classList.remove('is-hidden');
  updateHud();
}

function prepareNextServe(serverSide) {
  gameState.phase = 'SERVE';
  gameState.rally.serverSide = serverSide;
  gameState.rally.touchSide = null;
  gameState.rally.touchCount = 0;
  gameState.rally.rallyHits = 0;
  gameState.rally.netGrazed = false;

  resetPositionsForServe(gameState.leftPlayer, gameState.rightPlayer, gameState.ball, serverSide);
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

function awardPoint(winnerSide, reason = 'floor', isSilentDemo = false) {
  if (gameState.phase === 'DEMO') {
    // In background demo, immediately reset for continuous rally action
    const heavy = gameState.ball.powerLevel >= 1;
    effects.spawnImpactRing(
      gameState.ball.x,
      WORLD.FLOOR_Y,
      winnerSide === 'left' ? '#e63946' : '#1d8cf8',
      heavy ? 90 : 62,
      true
    );
    gameState.rally.serverSide = winnerSide;
    gameState.rally.touchSide = null;
    gameState.rally.touchCount = 0;
    gameState.rally.rallyHits = 0;
    resetPositionsForServe(gameState.leftPlayer, gameState.rightPlayer, gameState.ball, winnerSide);
    return;
  }

  if (gameState.phase !== 'RALLY' && gameState.phase !== 'SERVE') return;

  const heavy = gameState.ball.powerLevel >= 1;
  const winColor = winnerSide === 'left' ? '#e63946' : '#1d8cf8';

  if (reason === 'floor') {
    effects.spawnImpactRing(gameState.ball.x, WORLD.FLOOR_Y, winColor, heavy ? 105 : 70, true);
    effects.spawnDust(gameState.ball.x, WORLD.FLOOR_Y, 0, heavy ? 12 : 7);
    effects.triggerShake(heavy ? 14 : 7, 0.25);
    if (!isSilentDemo) sound.playFloorSlam(heavy);
  }

  gameState.scores[winnerSide] += 1;
  gameState.stats.maxRally = Math.max(gameState.stats.maxRally, gameState.rally.rallyHits);

  if (
    gameState.ball.lastHitter === winnerSide &&
    ['straight', 'sharp', 'lob', 'feint', 'jump_serve'].includes(gameState.ball.lastShotType)
  ) {
    gameState.stats.spikeWinners += 1;
  }

  // Service Ace detection!
  const isAce =
    reason === 'floor' &&
    gameState.rally.serverSide === winnerSide &&
    gameState.rally.touchSide === null;

  const pointLabel = winnerSide === 'left' ? '1P POINT!!' : (gameState.mode === 'cpu' ? 'CPU POINT!' : '2P POINT!!');
  effects.spawnCallout(
    WORLD.NET_X,
    245,
    isAce ? 'サービスエース!!' : pointLabel,
    isAce ? 'SERVICE ACE!!' : `RALLY ${gameState.rally.rallyHits}`,
    winColor
  );

  effects.triggerCrowdCheer(1.6);
  if (!isSilentDemo) {
    sound.playCrowdCheer();
    setTimeout(() => sound.playWhistle(false), 140);
  }

  updateHud();

  const matchWinner = checkMatchWinner();
  if (matchWinner) {
    gameState.phase = 'POINT_PAUSE';
    gameState.rally.pointTimer = 1.35;
    gameState.matchWinner = matchWinner;
  } else {
    gameState.phase = 'POINT_PAUSE';
    gameState.rally.pointTimer = 1.25;
    gameState.matchWinner = null;
    gameState.nextServer = winnerSide;

    // Show dramatic DEUCE or MATCH POINT callout!
    const alertText = isMatchPointState();
    if (alertText) {
      setTimeout(() => {
        if (gameState.phase === 'POINT_PAUSE' || gameState.phase === 'SERVE') {
          effects.spawnCallout(WORLD.NET_X, 185, alertText, 'CLIMAX', '#ffb703');
        }
      }, 420);
    }
  }
}

function showMatchOverModal(winnerSide) {
  gameState.phase = 'MATCH_OVER';
  sound.playWhistle(true);

  const winnerName =
    winnerSide === 'left'
      ? `1P (${gameState.leftPlayer.char.name}) 勝利!!`
      : gameState.mode === 'cpu'
        ? `CPU (${gameState.rightPlayer.char.name}) 勝利!`
        : `2P (${gameState.rightPlayer.char.name}) 勝利!!`;

  const bannerEl = document.getElementById('result-winner-text');
  bannerEl.textContent = winnerName;
  bannerEl.style.color = winnerSide === 'left' ? 'var(--team-1p)' : 'var(--team-2p)';

  document.getElementById('result-score-text').textContent =
    `${gameState.scores.left} - ${gameState.scores.right}`;
  document.getElementById('result-stat-rally').textContent =
    `最長ラリー: ${gameState.stats.maxRally}回`;
  document.getElementById('result-stat-spikes').textContent =
    `強打・技あり決定: ${gameState.stats.spikeWinners}本`;

  document.getElementById('result-overlay').classList.remove('is-hidden');
  syncTouchDockModalState();
}

// ============================================================================
// Main Simulation Step
// ============================================================================
function stepSimulation(dt) {
  // Update spring net oscillation
  gameState.net.bendVel += -gameState.net.bendX * 210 * dt;
  gameState.net.bendVel *= Math.pow(0.05, dt);
  gameState.net.bendX += gameState.net.bendVel * dt;

  if (gameState.phase === 'PAUSED' || gameState.phase === 'MATCH_OVER') {
    clearFrameInputEdges();
    return;
  }

  // Hit-stop pauses physics for crisp anime impact frames!
  const frozenByHitStop = effects.update(dt);
  if (frozenByHitStop) {
    clearFrameInputEdges();
    return;
  }

  const isDemo = gameState.phase === 'DEMO';
  const callbacks = buildPhysicsCallbacks(isDemo);

  if (gameState.phase === 'POINT_PAUSE') {
    // Let ball bounce gently & players settle during point celebration
    gameState.ball.vy += WORLD.BALL_GRAVITY * dt;
    gameState.ball.x += gameState.ball.vx * 0.4 * dt;
    gameState.ball.y += gameState.ball.vy * dt;
    if (gameState.ball.y + gameState.ball.radius > WORLD.FLOOR_Y) {
      gameState.ball.y = WORLD.FLOOR_Y - gameState.ball.radius;
      gameState.ball.vy = -Math.abs(gameState.ball.vy) * 0.45;
      gameState.ball.vx *= 0.7;
    }

    const neutralInput = { moveX: 0, aimY: 0, jumpJustPressed: false, attackJustPressed: false };
    updatePlayer(gameState.leftPlayer, neutralInput, dt, false, null);
    updatePlayer(gameState.rightPlayer, neutralInput, dt, false, null);

    gameState.rally.pointTimer -= dt;
    if (gameState.rally.pointTimer <= 0) {
      if (gameState.matchWinner) {
        showMatchOverModal(gameState.matchWinner);
      } else {
        prepareNextServe(gameState.nextServer);
      }
    }
    clearFrameInputEdges();
    return;
  }

  // Determine effective phase for AI ('SERVE' or 'RALLY')
  const simPhase = isDemo
    ? (gameState.ball.heldBy || gameState.ball.serveTossed ? 'SERVE' : 'RALLY')
    : gameState.phase;

  // Gather Left & Right Player Inputs
  let leftInput;
  let rightInput;

  if (isDemo) {
    // Mirror coordinates temporarily for Left Demo CPU brain or run symmetric logic
    leftInput = computeDemoLeftCpuInput(gameState.leftPlayer, gameState.rightPlayer, gameState.ball, gameState.rally, simPhase, dt);
    rightInput = computeCpuInput(
      gameState.rightPlayer,
      gameState.leftPlayer,
      gameState.ball,
      gameState.rally,
      simPhase,
      gameState.cpuRightBrain,
      dt
    );
  } else {
    leftInput = readPlayer1Input(gameState.mode === '2p');
    rightInput =
      gameState.mode === '2p'
        ? readPlayer2Input()
        : computeCpuInput(
            gameState.rightPlayer,
            gameState.leftPlayer,
            gameState.ball,
            gameState.rally,
            simPhase,
            gameState.cpuRightBrain,
            dt
          );
  }

  const leftHoldingServe = gameState.ball.heldBy === 'left';
  const rightHoldingServe = gameState.ball.heldBy === 'right';

  updatePlayer(gameState.leftPlayer, leftInput, dt, leftHoldingServe, callbacks);
  updatePlayer(gameState.rightPlayer, rightInput, dt, rightHoldingServe, callbacks);

  // Serve Holding & Launch Check
  if (simPhase === 'SERVE') {
    if (leftHoldingServe) {
      const started = handleServeState(gameState.leftPlayer, leftInput, gameState.ball, callbacks);
      if (started && !isDemo) gameState.phase = 'RALLY';
    } else if (rightHoldingServe) {
      const started = handleServeState(gameState.rightPlayer, rightInput, gameState.ball, callbacks);
      if (started && !isDemo) gameState.phase = 'RALLY';
    }
  }

  // Ball flight & Player-Ball collisions
  if (!gameState.ball.heldBy) {
    const prevServeTossed = gameState.ball.serveTossed;
    const hitLeft = resolvePlayerBallContact(gameState.leftPlayer, gameState.ball, gameState.rally, callbacks);
    const hitRight = resolvePlayerBallContact(gameState.rightPlayer, gameState.ball, gameState.rally, callbacks);

    if (prevServeTossed && (hitLeft || hitRight) && !isDemo && gameState.phase === 'SERVE') {
      gameState.phase = 'RALLY';
    }

    const landedSide = updateBallPhysics(gameState.ball, dt, gameState.net, callbacks);
    if (landedSide) {
      const winner = landedSide === 'left' ? 'right' : 'left';
      awardPoint(winner, 'floor', isDemo);
    }
  }

  clearFrameInputEdges();
}

/**
 * Lightweight mirrored AI for Left player during Title Screen Attract Demo
 */
function computeDemoLeftCpuInput(leftP, rightP, ball, rally, simPhase, dt) {
  const input = { moveX: 0, aimY: 0, jumpJustPressed: false, attackJustPressed: false, speedScale: 0.95 };
  if (simPhase === 'SERVE') {
    if (ball.heldBy === 'left') {
      leftP._demoTimer = (leftP._demoTimer ?? 0.6) - dt;
      if (leftP._demoTimer <= 0) {
        leftP._demoTimer = 0.7;
        input.attackJustPressed = true;
      }
    }
    return input;
  }

  const targetX = ball.x < WORLD.NET_X + 40 ? Math.max(90, Math.min(WORLD.NET_X - 55, ball.x - 16)) : 285;
  if (Math.abs(targetX - leftP.x) > 16) input.moveX = Math.sign(targetX - leftP.x);

  const touchesLeft = rally.touchSide === 'left' ? rally.touchCount : 0;
  if (leftP.onGround && touchesLeft >= 1 && ball.x < WORLD.NET_X - 30 && Math.abs(ball.x - leftP.x) < 85 && ball.y < 470 && ball.vy > -140) {
    input.jumpJustPressed = true;
  }
  if (!leftP.onGround && Math.hypot(ball.x - leftP.x, ball.y - (leftP.feetY - 68)) < 84) {
    input.moveX = 1;
    input.aimY = rightP.x > WORLD.NET_X + 350 ? 1 : 0;
    input.attackJustPressed = true;
  }
  return input;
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
        } else {
          config.char2P = char.id;
        }
        renderCharacterCards();
        if (gameState.phase === 'DEMO') {
          gameState.leftPlayer.char = getCharacterById(config.char1P);
          gameState.rightPlayer.char = getCharacterById(config.char2P);
        }
      });

      return btn;
    };

    container1P.appendChild(makeCard('1p'));
    container2P.appendChild(makeCard('2p'));
  });

  document.getElementById('summary-1p').textContent = getCharacterById(config.char1P).summary;
  document.getElementById('summary-2p').textContent = getCharacterById(config.char2P).summary;
}

function updateHud() {
  document.getElementById('hud-1p-name').textContent = gameState.leftPlayer.char.name;
  document.getElementById('hud-2p-name').textContent = gameState.rightPlayer.char.name;
  document.getElementById('hud-2p-badge').textContent =
    gameState.mode === 'cpu' ? `CPU (${CPU_PRESETS[config.difficulty].label})` : '2P';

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
  } else {
    gameState.previousPhaseBeforePause = gameState.phase;
    gameState.phase = 'PAUSED';
    pauseEl.classList.remove('is-hidden');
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
  // Mode Toggle (1P vs CPU / 1P vs 2P)
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playUiClick();
      config.mode = btn.getAttribute('data-mode');
      document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('is-selected', b === btn));

      const isCpu = config.mode === 'cpu';
      document.getElementById('cpu-diff-block').style.opacity = isCpu ? '1' : '0.38';
      document.getElementById('cpu-diff-block').style.pointerEvents = isCpu ? 'auto' : 'none';
      document.getElementById('roster-2p-label').textContent = isCpu ? 'CPU (右コート)' : '2P (右コート)';

      const hintEl = document.getElementById('setup-controls-hint');
      if (isCpu) {
        hintEl.innerHTML = `
          <span><kbd class="kbd-chip">A/D</kbd><kbd class="kbd-chip">←/→</kbd>移動</span>
          <span><kbd class="kbd-chip">W</kbd><kbd class="kbd-chip">↑</kbd>ジャンプ</span>
          <span><kbd class="kbd-chip">Space</kbd><kbd class="kbd-chip">F</kbd><kbd class="kbd-chip">Enter</kbd>空中で強打＋方向打ち分け / 地上でダイブ</span>
        `;
      } else {
        hintEl.innerHTML = `
          <span><strong>1P:</strong> <kbd class="kbd-chip">A/D</kbd>移動 <kbd class="kbd-chip">W</kbd>跳 <kbd class="kbd-chip">S</kbd>鋭角 <kbd class="kbd-chip">F/Space</kbd>強打</span>
          <span><strong>2P:</strong> <kbd class="kbd-chip">←/→</kbd>移動 <kbd class="kbd-chip">↑</kbd>跳 <kbd class="kbd-chip">↓</kbd>鋭角 <kbd class="kbd-chip">Enter</kbd>強打</span>
        `;
      }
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

  // Start / Rematch / Navigation Buttons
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

  // Sound Mute Toggle
  const soundBtn = document.getElementById('btn-sound-toggle');
  soundBtn.addEventListener('click', () => {
    const muted = sound.toggleMute();
    soundBtn.textContent = muted ? '音 OFF' : '音 ON';
    soundBtn.classList.toggle('is-active', !muted);
    if (!muted) sound.playUiClick();
  });

  // Touch Controller Dock Toggle (auto-enabled on iPhone / iPad / Android touch devices)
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
// Bootstrapping & Fixed-Substep Animation Loop
// ============================================================================
renderCharacterCards();
wireUiEvents();
bindTouchControls();
initDemoMatch();

let lastTime = performance.now();

function gameLoop(now) {
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  // Sub-step physics at <= 1/120s for rock-solid high-speed spike & net tape collision!
  const subSteps = 2;
  const subDt = rawDt / subSteps;
  for (let i = 0; i < subSteps; i++) {
    stepSimulation(subDt);
  }

  renderer.render(gameState, effects);
  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
