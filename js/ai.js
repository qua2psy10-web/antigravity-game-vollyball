/**
 * IGNITE VOLLEY - 2v2 Team Synergy AI (Partner Setter/Defender + Opponent Blocker/Spiker Combo AI)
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
    blockCooldown: 0,
  };
}

/**
 * Forward-simulates ball parabola to predict where & when it reaches targetY.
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

    if (y > WORLD.NET_TOP_Y && Math.abs(x - WORLD.NET_X) < ball.radius + WORLD.NET_HALF_WIDTH) {
      vx = -vx * 0.44;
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

function isOnSide(x, side, margin = 0) {
  return side === 'left' ? x < WORLD.NET_X - margin : x > WORLD.NET_X + margin;
}

function clampToSide(x, side, allowFreeZone = false) {
  const outerL = allowFreeZone ? WORLD.WALL_LEFT + 40 : WORLD.COURT_LEFT - 10;
  const outerR = allowFreeZone ? WORLD.WALL_RIGHT - 40 : WORLD.COURT_RIGHT + 10;
  return side === 'left'
    ? Math.max(outerL, Math.min(WORLD.NET_X - 48, x))
    : Math.max(WORLD.NET_X + 48, Math.min(outerR, x));
}

function isClearlyOutOnSide(floorX, side, margin = 26) {
  return side === 'left'
    ? floorX < WORLD.COURT_LEFT - margin
    : floorX > WORLD.COURT_RIGHT + margin;
}

/**
 * Computes smart AI input for a human player's 2v2 Partner (Setter / Libero / Support Attacker)!
 */
export function computePartnerInput(partner, humanTeammate, opponents, ball, rallyState, phaseName, brain, dt) {
  const side = partner.side;
  const isLeft = side === 'left';
  const forward = isLeft ? 1 : -1;
  const input = { moveX: 0, aimY: 0, jumpJustPressed: false, attackJustPressed: false, speedScale: 0.98 };

  if (brain.blockCooldown > 0) brain.blockCooldown = Math.max(0, brain.blockCooldown - dt);

  // 1) Serve Phase
  if (phaseName === 'SERVE') {
    if (ball.heldBy === side && ball.holderId === partner.id) {
      brain.serveWaitTimer -= dt;
      if (brain.serveWaitTimer <= 0) {
        brain.serveWaitTimer = 0.65;
        input.attackJustPressed = true;
      }
      return input;
    }

    const readyX = isLeft ? WORLD.NET_X - 205 : WORLD.NET_X + 205;
    if (Math.abs(partner.x - readyX) > 16) input.moveX = Math.sign(readyX - partner.x);
    return input;
  }

  if (phaseName !== 'RALLY') return input;

  // Never chase our own team's outgoing serve!
  if (ball.isServe && rallyState.serverSide === side) {
    const readyX = isLeft ? WORLD.NET_X - 205 : WORLD.NET_X + 205;
    if (Math.abs(partner.x - readyX) > 18) input.moveX = Math.sign(readyX - partner.x);
    return input;
  }

  const pred = predictBallTrajectory(ball, WORLD.FLOOR_Y - 76);
  const floorPred = predictBallTrajectory(ball, WORLD.FLOOR_Y - WORLD.BALL_RADIUS);
  const ballHeadingOurSide = isOnSide(pred.x, side, -15) || isOnSide(ball.x, side, 15);
  const ourTouches = rallyState.touchSide === side ? rallyState.touchCount : 0;

  if (!ballHeadingOurSide) {
    const humanNearNet = Math.abs(humanTeammate.x - WORLD.NET_X) < 210;
    const complementaryX = humanNearNet
      ? (isLeft ? 235 : WORLD.WIDTH - 235)
      : (isLeft ? WORLD.NET_X - 165 : WORLD.NET_X + 165);

    if (Math.abs(partner.x - complementaryX) > 18) {
      input.moveX = Math.sign(complementaryX - partner.x);
    }

    if (!humanNearNet && !ball.isServe && partner.onGround && brain.blockCooldown <= 0) {
      const oppSpikerNearNet = opponents.some(
        (opp) => !opp.onGround && Math.abs(opp.x - WORLD.NET_X) < 220 && Math.hypot(ball.x - opp.x, ball.y - (opp.feetY - 65)) < 120
      );
      if (oppSpikerNearNet && Math.abs(partner.x - WORLD.NET_X) < 120) {
        input.jumpJustPressed = true;
        brain.blockCooldown = 0.7;
      }
    }
    return input;
  }

  // Case A: 1st Touch (Incoming opponent shot / serve)
  if (ourTouches === 0) {
    // Smart leave! If opponent's untouched serve/spike is clearly sailing OUT past baseline, don't touch it!
    if (ball.lastHitter !== side && isClearlyOutOnSide(floorPred.x, side, 28)) {
      const safeInsideX = isLeft ? WORLD.COURT_LEFT + 70 : WORLD.COURT_RIGHT - 70;
      if (Math.abs(partner.x - safeInsideX) > 20) input.moveX = Math.sign(safeInsideX - partner.x);
      return input;
    }

    const landingX = clampToSide(pred.x, side, false);
    const distPartner = Math.abs(landingX - partner.x);
    const distHuman = Math.abs(landingX - humanTeammate.x);
    const humanBusyAtNet = !humanTeammate.onGround || humanTeammate.state === 'dive' || humanTeammate.state === 'recover';

    if (distPartner <= distHuman + 45 || humanBusyAtNet) {
      if (Math.abs(landingX - partner.x) > 12) {
        input.moveX = Math.sign(landingX - partner.x);
      }

      const walkReach = partner.char.moveSpeed * floorPred.time + 34;
      if (
        partner.onGround &&
        partner.state !== 'dive' &&
        partner.state !== 'recover' &&
        isOnSide(floorPred.x, side, 8) &&
        !isClearlyOutOnSide(floorPred.x, side, 10) &&
        ball.vy > 140 &&
        floorPred.time < 0.36 &&
        Math.abs(floorPred.x - partner.x) > walkReach * 0.82 &&
        Math.abs(floorPred.x - partner.x) < 250
      ) {
        input.moveX = Math.sign(floorPred.x - partner.x) || forward;
        input.attackJustPressed = true;
      }
    } else {
      const setterSpotX = isLeft ? WORLD.NET_X - 165 : WORLD.NET_X + 165;
      if (Math.abs(setterSpotX - partner.x) > 16) {
        input.moveX = Math.sign(setterSpotX - partner.x);
      }
    }
    return input;
  }

  // Our team already touched it — chase even into the free zone!
  const landingX = clampToSide(pred.x, side, true);

  // Case B: 2nd Touch -> PINPOINT SETTER DUTY!
  if (ourTouches === 1) {
    if (ball.lastHitterId !== partner.id) {
      // Human received 1st ball -> Partner sprints under ball to deliver the 2nd-touch Setter Toss!
      if (Math.abs(landingX - partner.x) > 10) {
        input.moveX = Math.sign(landingX - partner.x);
      }
      // Emergency dive set if ball is dropping fast far away!
      const floorPred = predictBallTrajectory(ball, WORLD.FLOOR_Y - WORLD.BALL_RADIUS - 8);
      if (
        partner.onGround &&
        ball.vy > 180 &&
        floorPred.time < 0.30 &&
        Math.abs(floorPred.x - partner.x) > partner.char.moveSpeed * floorPred.time + 28 &&
        Math.abs(floorPred.x - partner.x) < 235
      ) {
        input.moveX = Math.sign(floorPred.x - partner.x) || forward;
        input.attackJustPressed = true;
      }
    } else {
      // Partner received 1st ball -> Move toward attack position in case human sets back to Partner!
      const wingAttackX = isLeft ? WORLD.NET_X - 150 : WORLD.NET_X + 150;
      if (Math.abs(wingAttackX - partner.x) > 18) {
        input.moveX = Math.sign(wingAttackX - partner.x);
      }
    }
    return input;
  }

  // Case C: 3rd Touch -> Let Human smash the toss! Only intervene as backup if human clearly can't reach it!
  if (ourTouches === 2) {
    const humanDistToBall = Math.abs(landingX - humanTeammate.x);
    const humanJumpingForIt = !humanTeammate.onGround && Math.abs(ball.x - humanTeammate.x) < 175;

    if (!humanJumpingForIt && (ball.lastHitterId === humanTeammate.id || humanDistToBall > 220)) {
      // Human set the 2nd touch to Partner, OR human is way out of position -> Partner jumps & spikes!
      const highPred = predictBallTrajectory(ball, WORLD.FLOOR_Y - 195);
      const strikeStandX = clampToSide(highPred.x - forward * 18, side);
      if (Math.abs(strikeStandX - partner.x) > 12) {
        input.moveX = Math.sign(strikeStandX - partner.x);
      }
      if (
        partner.onGround &&
        isOnSide(highPred.x, side, 35) &&
        Math.abs(highPred.x - partner.x) < 88 &&
        highPred.time > 0.14 &&
        highPred.time < 0.44
      ) {
        input.jumpJustPressed = true;
      }
      if (!partner.onGround && Math.hypot(ball.x - partner.x, ball.y - (partner.feetY - 70)) < 88) {
        // Check if opponent is blocking at net -> lob or straight!
        const oppBlocking = opponents.some((o) => !o.onGround && Math.abs(o.x - WORLD.NET_X) < 130);
        input.moveX = forward;
        input.aimY = oppBlocking ? -1 : 0;
        input.attackJustPressed = true;
      }
    } else {
      // Clear out slightly so human has full runway to smash!
      const coverX = isLeft ? 245 : WORLD.WIDTH - 245;
      if (Math.abs(coverX - partner.x) > 22) {
        input.moveX = Math.sign(coverX - partner.x);
      }
    }
  }

  return input;
}

/**
 * Computes coordinated 2v2 (or 1v1) CPU Opponent Team inputs (Right or Demo Left side).
 */
export function computeCpuTeamInputs(cpuTeam, opponentTeam, ball, rallyState, phaseName, brains, dt) {
  return cpuTeam.map((cpuPlayer, idx) =>
    computeSingleCpuMemberInput(cpuPlayer, idx, cpuTeam, opponentTeam, ball, rallyState, phaseName, brains[idx], dt)
  );
}

function computeSingleCpuMemberInput(cpuPlayer, idx, myTeam, opponentTeam, ball, rallyState, phaseName, brain, dt) {
  const preset = brain.preset;
  const side = cpuPlayer.side;
  const isLeft = side === 'left';
  const forward = isLeft ? 1 : -1;
  const teammate = myTeam.find((p) => p.id !== cpuPlayer.id) || null;

  const input = {
    moveX: 0,
    aimY: 0,
    jumpJustPressed: false,
    attackJustPressed: false,
    speedScale: preset.speedMult,
  };

  if (brain.blockCooldown > 0) brain.blockCooldown = Math.max(0, brain.blockCooldown - dt);

  // 1) Serving Logic
  if (phaseName === 'SERVE') {
    if (ball.heldBy === side && ball.holderId === cpuPlayer.id) {
      if (!brain.decidedServePlan) {
        brain.decidedServePlan = true;
        brain.serveWaitTimer = 0.55 + Math.random() * 0.45;
        brain.wantsJumpServe = Math.random() < preset.tacticalSmartness * 0.76;
      }

      brain.serveWaitTimer -= dt;
      const desiredServeX = isLeft
        ? (brain.wantsJumpServe ? 220 : 200)
        : (brain.wantsJumpServe ? WORLD.WIDTH - 220 : WORLD.WIDTH - 200);
      if (Math.abs(cpuPlayer.x - desiredServeX) > 16) {
        input.moveX = Math.sign(desiredServeX - cpuPlayer.x);
      }

      if (brain.serveWaitTimer <= 0) {
        if (brain.wantsJumpServe) {
          input.jumpJustPressed = true;
        } else {
          input.attackJustPressed = true;
          input.aimY = Math.random() < 0.35 ? -1 : 0;
        }
        brain.decidedServePlan = false;
      }
      return input;
    }

    if (ball.serveTossed && rallyState.serverSide === side && ball.holderId === cpuPlayer.id) {
      const dx = ball.x - (cpuPlayer.x + forward * 14);
      if (Math.abs(dx) > 12) input.moveX = Math.sign(dx);
      if (cpuPlayer.onGround && ball.vy > -260) input.jumpJustPressed = true;
      if (
        !cpuPlayer.onGround &&
        ball.vy > -420 &&
        Math.hypot(ball.x - (cpuPlayer.x + forward * 14), ball.y - (cpuPlayer.feetY - 70)) < 72
      ) {
        input.attackJustPressed = true;
        input.aimY = 0;
      }
      return input;
    }

    // Non-server stance
    const readyX = myTeam.length === 1
      ? (isLeft ? 290 : WORLD.WIDTH - 290)
      : idx === 0
        ? (isLeft ? 245 : WORLD.WIDTH - 245)
        : (isLeft ? 430 : WORLD.WIDTH - 430);
    if (Math.abs(cpuPlayer.x - readyX) > 18) {
      input.moveX = Math.sign(readyX - cpuPlayer.x);
    }
    return input;
  }

  if (phaseName !== 'RALLY') return input;

  // Never chase our own team's outgoing serve!
  if (ball.isServe && rallyState.serverSide === side) {
    const isFront = myTeam.length > 1 && idx === 1;
    const readyX = isFront
      ? (isLeft ? WORLD.NET_X - 88 : WORLD.NET_X + 88)
      : (isLeft ? 245 : WORLD.WIDTH - 245);
    if (Math.abs(cpuPlayer.x - readyX) > 18) {
      input.moveX = Math.sign(readyX - cpuPlayer.x);
    }
    return input;
  }

  // Periodic trajectory refresh
  brain.reactionTimer -= dt;
  if (brain.reactionTimer <= 0) {
    brain.reactionTimer = preset.reactionDelay;
    brain.aimNoiseOffset = (Math.random() - 0.5) * 2 * preset.aimError;
    const pred = predictBallTrajectory(ball, WORLD.FLOOR_Y - 76);
    brain.predictedX = pred.x + brain.aimNoiseOffset;
    brain.predictedTime = pred.time;
  }

  const ballComingOurWay = isOnSide(ball.x, side, -35) || (isLeft ? ball.vx < -80 : ball.vx > 80);

  // 2) Defense & Net Block Formation when opponent has the ball!
  if (!ballComingOurWay && !isOnSide(ball.x, side, 60)) {
    const isFrontBlocker = myTeam.length > 1 ? idx === 1 : false;

    if (isFrontBlocker) {
      // Front player stalks near the net ready to JUMP BLOCK opponent spikes or cover short feints!
      const blockStandX = isLeft ? WORLD.NET_X - 82 : WORLD.NET_X + 82;
      if (Math.abs(cpuPlayer.x - blockStandX) > 14) {
        input.moveX = Math.sign(blockStandX - cpuPlayer.x);
      }

      // Detect opponent spiker jumping near net! (Official rule: cannot block an opponent's serve)
      const imminentNetSpike =
        !ball.isServe &&
        opponentTeam.some(
          (opp) =>
            !opp.onGround &&
            Math.abs(opp.x - WORLD.NET_X) < 250 &&
            Math.hypot(ball.x - opp.x, ball.y - (opp.feetY - 68)) < 135
        );

      if (
        imminentNetSpike &&
        cpuPlayer.onGround &&
        brain.blockCooldown <= 0 &&
        Math.abs(cpuPlayer.x - WORLD.NET_X) < 118
      ) {
        brain.blockCooldown = 0.65;
        if (Math.random() < (preset.blockChance ?? 0.55)) {
          input.jumpJustPressed = true;
        }
      }
    } else {
      // Backcourt defender covers deep straight & sharp cross angles!
      const oppNearNet = opponentTeam.some((opp) => !opp.onGround && Math.abs(opp.x - WORLD.NET_X) < 180);
      const backHomeX = myTeam.length > 1
        ? (isLeft ? 235 : WORLD.WIDTH - 235)
        : oppNearNet && preset.tacticalSmartness > 0.5
          ? (isLeft ? WORLD.NET_X - 240 : WORLD.NET_X + 240)
          : (isLeft ? WORLD.NET_X - 310 : WORLD.NET_X + 310);

      if (Math.abs(cpuPlayer.x - backHomeX) > 20) {
        input.moveX = Math.sign(backHomeX - cpuPlayer.x);
      }
    }
    return input;
  }

  // 3) Ball IS on our side — Coordinate 2v2 Receive -> Setter Toss -> Wing Spike!
  const ourTouches = rallyState.touchSide === side ? rallyState.touchCount : 0;
  const floorPred = predictBallTrajectory(ball, WORLD.FLOOR_Y - WORLD.BALL_RADIUS - 8);

  // Smart OUT leave! If opponent's untouched serve or spike is clearly sailing past our baseline, let it go OUT!
  const leaveMargin = 26 + (1 - preset.tacticalSmartness) * 26;
  if (ourTouches === 0 && ball.lastHitter !== side && isClearlyOutOnSide(floorPred.x, side, leaveMargin)) {
    const safeInsideX = isLeft ? WORLD.COURT_LEFT + 75 : WORLD.COURT_RIGHT - 75;
    if (Math.abs(cpuPlayer.x - safeInsideX) > 20) {
      input.moveX = Math.sign(safeInsideX - cpuPlayer.x);
    }
    return input;
  }

  const landingX = clampToSide(brain.predictedX, side, ourTouches > 0);

  // Decide who owns this ball in 2v2!
  let iOwnThisBall = true;
  if (teammate) {
    if (ourTouches === 0) {
      const myDist = Math.abs(landingX - cpuPlayer.x) + (!cpuPlayer.onGround ? 90 : 0);
      const mateDist = Math.abs(landingX - teammate.x) + (!teammate.onGround ? 90 : 0);
      iOwnThisBall = myDist <= mateDist;
    } else if (ourTouches === 1) {
      // Whoever did NOT touch 1st ball becomes the 2nd-touch Setter!
      iOwnThisBall = ball.lastHitterId !== cpuPlayer.id;
    } else {
      // 3rd touch: Whoever did NOT set the 2nd ball becomes the Spiker!
      iOwnThisBall = ball.lastHitterId !== cpuPlayer.id;
    }
  }

  if (!iOwnThisBall) {
    // Move to ideal complementary offensive position!
    const offBallX = ourTouches === 0
      ? (isLeft ? WORLD.NET_X - 165 : WORLD.NET_X + 165) // Get ready to set!
      : ourTouches === 1
        ? (isLeft ? WORLD.NET_X - 145 : WORLD.NET_X + 145) // Get ready to jump & spike the toss!
        : (isLeft ? 250 : WORLD.WIDTH - 250);
    if (Math.abs(offBallX - cpuPlayer.x) > 18) {
      input.moveX = Math.sign(offBallX - cpuPlayer.x);
    }
    return input;
  }

  // I own the active touch!
  const highAerialPred = predictBallTrajectory(ball, WORLD.FLOOR_Y - 195);
  const canInterceptHigh =
    isOnSide(highAerialPred.x, side, 38) &&
    highAerialPred.y < WORLD.NET_TOP_Y + 48;

  const shouldAttemptSpike =
    canInterceptHigh &&
    (ourTouches >= 2 || (myTeam.length === 1 && ourTouches >= 1) || (ourTouches === 1 && ball.x && Math.abs(ball.x - WORLD.NET_X) < 160 && Math.random() < 0.28)) &&
    preset.spikeChance > 0.35;

  let targetX = landingX;
  if (shouldAttemptSpike) {
    targetX = clampToSide(highAerialPred.x - forward * 18, side, ourTouches > 0);
  }

  if (Math.abs(targetX - cpuPlayer.x) > 13) {
    input.moveX = Math.sign(targetX - cpuPlayer.x);
  }

  // Emergency Diving Dig!
  const distToLanding = Math.abs(floorPred.x - cpuPlayer.x);
  const walkReachInTime = cpuPlayer.char.moveSpeed * preset.speedMult * floorPred.time + 36;

  if (
    cpuPlayer.onGround &&
    cpuPlayer.state !== 'dive' &&
    cpuPlayer.state !== 'recover' &&
    isOnSide(floorPred.x, side, 10) &&
    !(ourTouches === 0 && isClearlyOutOnSide(floorPred.x, side, 10)) &&
    ball.vy > 135 &&
    floorPred.time < 0.36 &&
    distToLanding > walkReachInTime * 0.82 &&
    distToLanding < 255
  ) {
    if (Math.random() < preset.diveChance) {
      input.moveX = Math.sign(floorPred.x - cpuPlayer.x) || forward;
      input.attackJustPressed = true;
      return input;
    }
  }

  // Jump & Tactical 4-Way Shot Selection (reads opponent blockers & backcourt gaps!)
  if (
    cpuPlayer.onGround &&
    shouldAttemptSpike &&
    Math.abs(highAerialPred.x - cpuPlayer.x) < 90 &&
    highAerialPred.time > 0.15 &&
    highAerialPred.time < 0.44
  ) {
    input.jumpJustPressed = true;

    if (Math.random() < preset.tacticalSmartness) {
      const oppBlockerAtNet = opponentTeam.some((o) => Math.abs(o.x - WORLD.NET_X) < 135 && (!o.onGround || preset.tacticalSmartness > 0.8));
      const oppBackCovered = opponentTeam.some((o) => Math.abs(o.x - WORLD.NET_X) > 310);
      const nearNet = Math.abs(cpuPlayer.x - WORLD.NET_X) < 250;

      if (oppBlockerAtNet && !oppBackCovered) {
        // Opponent has blocker up & backcourt open -> High Lob over the block!
        brain.cachedAimX = 0;
        brain.cachedAimY = -1;
      } else if (!oppBlockerAtNet && oppBackCovered && nearNet) {
        // Everyone camping deep -> Feint drop or steep Sharp spike!
        if (Math.random() < 0.5) {
          brain.cachedAimX = -forward; // Feint!
          brain.cachedAimY = 0;
        } else {
          brain.cachedAimX = forward;
          brain.cachedAimY = 1; // Sharp!
        }
      } else {
        brain.cachedAimX = forward;
        brain.cachedAimY = nearNet && !oppBlockerAtNet && Math.random() < 0.55 ? 1 : 0;
      }
    } else {
      brain.cachedAimX = forward;
      brain.cachedAimY = 0;
    }
  }

  if (!cpuPlayer.onGround && shouldAttemptSpike) {
    const distBall = Math.hypot(ball.x - (cpuPlayer.x + forward * 14), ball.y - (cpuPlayer.feetY - 70));
    if (distBall < 90 && isOnSide(ball.x, side, 8)) {
      input.moveX = brain.cachedAimX;
      input.aimY = brain.cachedAimY;
      input.attackJustPressed = true;
    }
  }

  return input;
}
