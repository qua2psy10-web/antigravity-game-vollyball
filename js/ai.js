/**
 * IGNITE VOLLEY - Predictive Trajectory Solver & Tactical CPU AI
 */

import { WORLD } from './config.js';

export function createCpuBrain(preset) {
  return {
    preset,
    reactionTimer: 0,
    predictedX: WORLD.WIDTH - 280,
    predictedTime: 1,
    serveWaitTimer: 0.65,
    wantsJumpServe: false,
    decidedServePlan: false,
    cachedAimX: 0,
    cachedAimY: 0,
    aimNoiseOffset: 0,
  };
}

/**
 * Fast forward-simulation of the ball's parabola to find where & when it reaches targetY on CPU's side.
 */
function predictBallTrajectory(ball, targetY) {
  let x = ball.x;
  let y = ball.y;
  let vx = ball.vx;
  let vy = ball.vy;
  const spinBoost = ball.spin * 270;
  const step = 1 / 60;
  let elapsed = 0;

  for (let i = 0; i < 160; i++) {
    vy += (WORLD.BALL_GRAVITY + spinBoost) * step;
    vx *= 0.999;
    x += vx * step;
    y += vy * step;
    elapsed += step;

    if (x - ball.radius < WORLD.WALL_LEFT) {
      x = WORLD.WALL_LEFT + ball.radius;
      vx = Math.abs(vx) * 0.76;
    } else if (x + ball.radius > WORLD.WALL_RIGHT) {
      x = WORLD.WALL_RIGHT - ball.radius;
      vx = -Math.abs(vx) * 0.76;
    }

    // Simple net plane approximation during flight prediction
    if (y > WORLD.NET_TOP_Y && Math.abs(x - WORLD.NET_X) < ball.radius + WORLD.NET_HALF_WIDTH) {
      vx = -vx * 0.45;
    }

    if (vy > 0 && y >= targetY) {
      return { x, y, time: elapsed, vy };
    }
    if (y + ball.radius >= WORLD.FLOOR_Y) {
      return { x, y: WORLD.FLOOR_Y - ball.radius, time: elapsed, vy };
    }
  }

  return { x, y, time: elapsed, vy };
}

/**
 * Computes CPU virtual gamepad inputs each frame.
 */
export function computeCpuInput(cpuPlayer, opponent, ball, rallyState, gameState, brain, dt) {
  const preset = brain.preset;
  const input = {
    moveX: 0,
    aimY: 0,
    jumpJustPressed: false,
    attackJustPressed: false,
    speedScale: preset.speedMult,
  };

  // 1) CPU Serving Logic (Right Side)
  if (gameState === 'SERVE') {
    if (ball.heldBy === 'right') {
      if (!brain.decidedServePlan) {
        brain.decidedServePlan = true;
        brain.serveWaitTimer = 0.55 + Math.random() * 0.45;
        brain.wantsJumpServe = Math.random() < preset.tacticalSmartness * 0.78;
      }

      brain.serveWaitTimer -= dt;
      // Slight positioning step
      const desiredServeX = brain.wantsJumpServe ? WORLD.WIDTH - 240 : WORLD.WIDTH - 210;
      if (Math.abs(cpuPlayer.x - desiredServeX) > 16) {
        input.moveX = Math.sign(desiredServeX - cpuPlayer.x);
      }

      if (brain.serveWaitTimer <= 0) {
        if (brain.wantsJumpServe) {
          input.jumpJustPressed = true;
        } else {
          input.attackJustPressed = true;
          // Aim short or deep based on opponent's standing position
          input.aimY = opponent.x < 240 ? 1 : opponent.x > 390 ? -1 : 0;
        }
        brain.decidedServePlan = false;
      }
      return input;
    }

    // CPU tossed ball for a Jump Serve!
    if (ball.serveTossed && rallyState.serverSide === 'right') {
      const dx = ball.x - cpuPlayer.x;
      if (Math.abs(dx) > 14) input.moveX = Math.sign(dx);
      if (cpuPlayer.onGround && ball.vy > -260) {
        input.jumpJustPressed = true;
      }
      if (!cpuPlayer.onGround && Math.hypot(ball.x - cpuPlayer.x, ball.y - (cpuPlayer.feetY - 68)) < 82) {
        input.attackJustPressed = true;
        input.aimY = opponent.x > 380 ? 0 : 1;
      }
      return input;
    }

    // Opponent is serving: stand alert in middle-back defense position
    const readyX = WORLD.NET_X + 315;
    if (Math.abs(cpuPlayer.x - readyX) > 18) {
      input.moveX = Math.sign(readyX - cpuPlayer.x);
    }
    return input;
  }

  if (gameState !== 'RALLY') return input;

  // Periodic trajectory refresh gated by difficulty reactionDelay
  brain.reactionTimer -= dt;
  if (brain.reactionTimer <= 0) {
    brain.reactionTimer = preset.reactionDelay;
    brain.aimNoiseOffset = (Math.random() - 0.5) * 2 * preset.aimError;
    const pred = predictBallTrajectory(ball, WORLD.FLOOR_Y - 78);
    brain.predictedX = pred.x + brain.aimNoiseOffset;
    brain.predictedTime = pred.time;
  }

  const ballComingToRight = ball.x > WORLD.NET_X - 35 || ball.vx > 80;

  // When ball is securely on 1P's side, reset to smart defensive home stance
  if (!ballComingToRight && ball.x < WORLD.NET_X - 80) {
    // Watch opponent: if opponent is very close to net in air, shift slightly closer to cover feints
    const opponentNearNet = opponent.x > WORLD.NET_X - 180 && !opponent.onGround;
    const homeX = opponentNearNet && preset.tacticalSmartness > 0.5
      ? WORLD.NET_X + 235
      : WORLD.NET_X + 310;
    if (Math.abs(cpuPlayer.x - homeX) > 20) {
      input.moveX = Math.sign(homeX - cpuPlayer.x);
    }
    return input;
  }

  // Decide whether CPU wants to set up & spike (on 2nd/3rd touch or high incoming chance ball)
  const touchesOnRight = rallyState.touchSide === 'right' ? rallyState.touchCount : 0;
  const highAerialPred = predictBallTrajectory(ball, WORLD.FLOOR_Y - 195);
  const canInterceptHigh =
    highAerialPred.x > WORLD.NET_X + 42 &&
    highAerialPred.x < WORLD.WALL_RIGHT - 45 &&
    highAerialPred.y < WORLD.NET_TOP_Y + 45;

  const shouldAttemptSpike =
    canInterceptHigh &&
    (touchesOnRight >= 1 || (ball.powerLevel === 0 && ball.x > WORLD.NET_X + 35 && ball.x < WORLD.NET_X + 310)) &&
    (touchesOnRight >= 2 || Math.random() < 0.98) &&
    preset.spikeChance > 0.35;

  let targetX = Math.max(WORLD.NET_X + 55, Math.min(WORLD.WALL_RIGHT - 48, brain.predictedX));

  if (shouldAttemptSpike && touchesOnRight >= 1) {
    // Stand slightly behind the ball (`+22px` right) to jump forward into the spike
    targetX = Math.max(WORLD.NET_X + 58, Math.min(WORLD.WALL_RIGHT - 48, highAerialPred.x + 18));
  }

  const dxTarget = targetX - cpuPlayer.x;
  if (Math.abs(dxTarget) > 14) {
    input.moveX = Math.sign(dxTarget);
  }

  // Emergency Diving Dig check!
  const floorPred = predictBallTrajectory(ball, WORLD.FLOOR_Y - WORLD.BALL_RADIUS - 8);
  const ballOnOurSide = floorPred.x > WORLD.NET_X + 12;
  const distToLanding = Math.abs(floorPred.x - cpuPlayer.x);
  const walkReachInTime = cpuPlayer.char.moveSpeed * preset.speedMult * floorPred.time + 36;

  if (
    cpuPlayer.onGround &&
    cpuPlayer.state !== 'dive' &&
    cpuPlayer.state !== 'recover' &&
    ballOnOurSide &&
    ball.vy > 130 &&
    floorPred.time < 0.36 &&
    distToLanding > walkReachInTime * 0.82 &&
    distToLanding < 255
  ) {
    if (Math.random() < preset.diveChance) {
      input.moveX = Math.sign(floorPred.x - cpuPlayer.x) || -1;
      input.attackJustPressed = true;
      return input;
    }
  }

  // Jump timing for Aerial Spike!
  if (
    cpuPlayer.onGround &&
    shouldAttemptSpike &&
    (touchesOnRight >= 1 || preset.spikeChance > 0.78) &&
    Math.abs(highAerialPred.x - cpuPlayer.x) < 88 &&
    highAerialPred.time > 0.16 &&
    highAerialPred.time < 0.44
  ) {
    input.jumpJustPressed = true;

    // Choose tactical 4-way shot based on 1P's court position!
    const smart = Math.random() < preset.tacticalSmartness;
    if (smart) {
      const oppDistFromNet = WORLD.NET_X - opponent.x; // small = 1P near net, large = 1P deep back
      const cpuNearNet = cpuPlayer.x - WORLD.NET_X < 250;

      if (oppDistFromNet > 350 && cpuNearNet) {
        // 1P is camping deep in backcourt -> Drop a wicked Feint (`moveX = +1`, away from net for right player) or Sharp cross!
        if (Math.random() < 0.55) {
          brain.cachedAimX = 1; // backward for right player = FEINT!
          brain.cachedAimY = 0;
        } else {
          brain.cachedAimX = -1;
          brain.cachedAimY = 1; // SHARP!
        }
      } else if (oppDistFromNet < 195) {
        // 1P is crowding the net -> Lob over their head or blast Straight deep!
        if (Math.random() < 0.52) {
          brain.cachedAimX = 0;
          brain.cachedAimY = -1; // LOB!
        } else {
          brain.cachedAimX = -1;
          brain.cachedAimY = 0;  // STRAIGHT!
        }
      } else {
        // Mix between Sharp downward cross and Straight power drive
        brain.cachedAimX = -1;
        brain.cachedAimY = cpuNearNet && Math.random() < 0.55 ? 1 : 0;
      }
    } else {
      brain.cachedAimX = -1;
      brain.cachedAimY = 0;
    }
  }

  // Trigger Spike while airborne near ball
  if (!cpuPlayer.onGround) {
    const distBall = Math.hypot(ball.x - (cpuPlayer.x - 12), ball.y - (cpuPlayer.feetY - 68));
    if (distBall < 86 && ball.x > WORLD.NET_X + 10) {
      input.moveX = brain.cachedAimX;
      input.aimY = brain.cachedAimY;
      input.attackJustPressed = true;
    }
  }

  return input;
}
