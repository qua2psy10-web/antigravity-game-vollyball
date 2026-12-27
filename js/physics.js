/**
 * IGNITE VOLLEY - 2v2 & 1v1 Physics, Net Shutout / One-Touch Blocking, Pinpoint Setter Toss & 4-Way Spikes
 */

import { WORLD } from './config.js';

export function createPlayer(side, character, slot = 0, isHuman = false) {
  const isLeft = side === 'left';
  const baseOffset = slot === 0 ? 310 : 185;
  return {
    id: `${side}_${slot}`,
    side,
    slot,               // 0 = Main / Ace, 1 = Partner / Setter
    isHuman,
    char: character,
    x: isLeft ? baseOffset : WORLD.WIDTH - baseOffset,
    feetY: WORLD.FLOOR_Y,
    vx: 0,
    vy: 0,
    facing: isLeft ? 1 : -1,
    onGround: true,

    // Action & timing states
    state: 'idle',      // 'idle' | 'run' | 'jump' | 'spike' | 'block' | 'dive' | 'recover' | 'celebrate'
    diveDir: 0,
    stateTimer: 0,
    swingTimer: 0,
    jumpElapsed: 0,     // Tracks fresh jump window for Just Block / Shutout!
    isBlocking: false,
    attackBuffer: 0,
    bufferedAimX: 0,
    bufferedAimY: 0,
    contactCooldown: 0,
    expression: 'normal', // 'normal' | 'fierce' | 'grit' | 'happy'
    expressionTimer: 0,

    // Animation helpers
    animPhase: slot * 1.7,
    squash: 1,
  };
}

export function createBall() {
  return {
    x: 240,
    y: 480,
    vx: 0,
    vy: 0,
    radius: WORLD.BALL_RADIUS,
    angle: 0,
    angularVel: 0,
    spin: 0,
    powerLevel: 0,      // 0 = normal, 1 = spike, 2 = heavy smash / shutout
    lastShotType: null, // 'straight' | 'sharp' | 'lob' | 'feint' | 'dig' | 'toss' | 'serve' | 'jump_serve' | 'block_kill' | 'one_touch'
    lastHitter: null,   // 'left' | 'right'
    lastHitterId: null, // player.id
    heldBy: 'left',     // 'left' | 'right' | null
    holderId: null,
    serveTossed: false,
    trail: [],
  };
}

export function resetPositionsForServe(leftTeam, rightTeam, ball, serverSide, serverSlot = 0) {
  const setupTeam = (team, side) => {
    const isLeft = side === 'left';
    const isServingTeam = serverSide === side;

    team.forEach((p, idx) => {
      let targetX;
      if (team.length === 1) {
        targetX = isServingTeam ? 225 : 315;
      } else if (isServingTeam) {
        // Server stands in back service zone; partner stands ready near front-mid court!
        const isServer = idx === serverSlot;
        targetX = isServer ? 195 : 435;
      } else {
        // Receiving formation: Main Ace at mid-back (250), Partner at front-mid (425)
        targetX = idx === 0 ? 245 : 420;
      }

      p.x = isLeft ? targetX : WORLD.WIDTH - targetX;
      p.feetY = WORLD.FLOOR_Y;
      p.vx = 0;
      p.vy = 0;
      p.onGround = true;
      p.state = 'idle';
      p.stateTimer = 0;
      p.swingTimer = 0;
      p.jumpElapsed = 0;
      p.isBlocking = false;
      p.attackBuffer = 0;
      p.contactCooldown = 0;
      p.expression = 'normal';
      p.expressionTimer = 0;
      p.facing = isLeft ? 1 : -1;
    });
  };

  setupTeam(leftTeam, 'left');
  setupTeam(rightTeam, 'right');

  const servingTeam = serverSide === 'left' ? leftTeam : rightTeam;
  const server = servingTeam[Math.min(serverSlot, servingTeam.length - 1)];

  ball.heldBy = serverSide;
  ball.holderId = server.id;
  ball.serveTossed = false;
  ball.x = server.x + server.facing * 26;
  ball.y = server.feetY - 68;
  ball.vx = 0;
  ball.vy = 0;
  ball.spin = 0;
  ball.angularVel = 0;
  ball.powerLevel = 0;
  ball.lastShotType = null;
  ball.lastHitter = null;
  ball.lastHitterId = null;
  ball.trail = [];
}

/**
 * Updates a single athlete's movement, jump, block posture, dive, and animations.
 */
export function updatePlayer(player, input, dt, isHoldingServe, ball, rallyState, callbacks) {
  const char = player.char;
  const isLeft = player.side === 'left';
  const forward = isLeft ? 1 : -1;

  if (player.contactCooldown > 0) player.contactCooldown = Math.max(0, player.contactCooldown - dt);
  if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
  if (player.attackBuffer > 0) player.attackBuffer = Math.max(0, player.attackBuffer - dt);
  if (player.expressionTimer > 0) {
    player.expressionTimer -= dt;
    if (player.expressionTimer <= 0) player.expression = 'normal';
  }

  player.squash += (1 - player.squash) * Math.min(1, dt * 16);

  // Buffer attack input for responsive aerial spikes
  if (input.attackJustPressed) {
    player.attackBuffer = 0.20;
    player.bufferedAimX = input.moveX !== 0 ? Math.sign(input.moveX) : 0;
    player.bufferedAimY = input.aimY !== 0 ? Math.sign(input.aimY) : 0;
  } else if (player.attackBuffer > 0) {
    if (Math.abs(input.moveX) > 0.25) player.bufferedAimX = Math.sign(input.moveX);
    if (Math.abs(input.aimY) > 0.25) player.bufferedAimY = Math.sign(input.aimY);
  }

  if (player.state === 'celebrate') {
    player.vx *= Math.pow(0.1, dt);
    if (player.onGround && Math.random() < dt * 3.5) {
      player.vy = -420;
      player.onGround = false;
    }
  } else if (player.state === 'dive') {
    player.stateTimer -= dt;
    player.vx *= Math.pow(0.24, dt);
    player.x += player.vx * dt;
    player.expression = 'grit';
    player.expressionTimer = 0.25;
    if (player.stateTimer <= 0) {
      player.state = 'recover';
      player.stateTimer = char.diveRecovery;
      player.vx = 0;
    }
  } else if (player.state === 'recover') {
    player.stateTimer -= dt;
    player.vx = 0;
    if (player.stateTimer <= 0) {
      player.state = 'idle';
    }
  } else {
    // Analog-capable horizontal movement
    const clampedMoveX = Math.max(-1, Math.min(1, input.moveX || 0));
    const targetVx = clampedMoveX * char.moveSpeed * (input.speedScale || 1);
    const accel = player.onGround ? 19 : 11;
    const prevVx = player.vx;
    player.vx += (targetVx - player.vx) * Math.min(1, dt * accel);

    if (player.onGround && Math.abs(prevVx) > 230 && Math.sign(targetVx) !== 0 && Math.sign(targetVx) !== Math.sign(prevVx)) {
      callbacks?.onSkid?.(player.x, WORLD.FLOOR_Y, -Math.sign(targetVx));
    }

    // Jump trigger
    if (input.jumpJustPressed && player.onGround) {
      player.vy = -char.jumpVelocity;
      player.onGround = false;
      player.jumpElapsed = 0;
      player.state = 'jump';
      player.squash = 1.18;
      callbacks?.onJump?.(player);
    }

    // Ground Dive trigger
    if (!isHoldingServe && player.onGround && input.attackJustPressed) {
      const diveDir = Math.abs(clampedMoveX) > 0.2 ? Math.sign(clampedMoveX) : forward;
      player.state = 'dive';
      player.diveDir = diveDir;
      player.facing = diveDir;
      player.stateTimer = char.diveDuration;
      player.vx = diveDir * char.diveSpeed;
      player.attackBuffer = 0;
      player.expression = 'grit';
      player.expressionTimer = 0.45;
      callbacks?.onDive?.(player);
    }

    // Aerial Spike swing visual state
    if (!player.onGround && input.attackJustPressed) {
      player.swingTimer = 0.23;
      player.state = 'spike';
      player.isBlocking = false;
      player.expression = 'fierce';
      player.expressionTimer = 0.4;
    }

    player.x += player.vx * dt;
  }

  // Gravity & vertical physics
  if (!player.onGround) {
    player.jumpElapsed += dt;
    player.vy += WORLD.GRAVITY * dt;
    player.feetY += player.vy * dt;

    // Determine active Block Posture when jumping near the net against opponent possession!
    const nearNet = Math.abs(player.x - WORLD.NET_X) < WORLD.BLOCK_NET_ZONE;
    const opponentHasInitiative =
      !ball.heldBy &&
      rallyState.touchSide !== player.side &&
      player.swingTimer <= 0 &&
      player.attackBuffer <= 0;

    player.isBlocking = nearNet && opponentHasInitiative && player.feetY < WORLD.FLOOR_Y - 32;
    if (player.isBlocking) {
      player.state = 'block';
      player.expression = 'fierce';
      player.expressionTimer = 0.15;
    }

    if (player.feetY >= WORLD.FLOOR_Y) {
      player.feetY = WORLD.FLOOR_Y;
      player.vy = 0;
      player.onGround = true;
      player.isBlocking = false;
      player.squash = 0.84;
      if (player.state === 'jump' || player.state === 'spike' || player.state === 'block') {
        player.state = Math.abs(player.vx) > 35 ? 'run' : 'idle';
      }
      callbacks?.onLand?.(player);
    }
  } else {
    player.isBlocking = false;
    if (player.state !== 'dive' && player.state !== 'recover' && player.state !== 'celebrate') {
      player.state = Math.abs(player.vx) > 35 ? 'run' : 'idle';
    }
  }

  // Clamp court boundaries
  const pad = char.radius;
  let minX = isLeft ? WORLD.WALL_LEFT + pad : WORLD.NET_X + WORLD.NET_HALF_WIDTH + pad + 6;
  let maxX = isLeft ? WORLD.NET_X - WORLD.NET_HALF_WIDTH - pad - 6 : WORLD.WALL_RIGHT - pad;

  if (isHoldingServe) {
    if (isLeft) maxX = WORLD.NET_X - 210;
    else minX = WORLD.NET_X + 210;
  }

  if (player.x < minX) {
    player.x = minX;
    player.vx = 0;
  } else if (player.x > maxX) {
    player.x = maxX;
    player.vx = 0;
  }

  if (player.state !== 'dive') {
    player.facing = Math.abs(player.vx) > 95 && !player.isBlocking ? Math.sign(player.vx) : forward;
  }

  if (player.onGround && Math.abs(player.vx) > 25) {
    player.animPhase += (Math.abs(player.vx) / 115) * dt * 3.3;
  } else {
    player.animPhase += dt * 2.2;
  }
}

/**
 * Handles serve ball attachment, jump-serve toss, or standing serve strike.
 */
export function handleServeState(server, input, ball, rallyState, callbacks) {
  const forward = server.side === 'left' ? 1 : -1;

  if (ball.heldBy === server.side && ball.holderId === server.id) {
    ball.x = server.x + forward * 26;
    ball.y = server.feetY - 68 + Math.sin(server.animPhase * 2) * 2.5;
    ball.vx = 0;
    ball.vy = 0;

    // Jump pressed -> Toss high for a Jump Serve!
    if (!server.onGround || input.jumpJustPressed) {
      ball.heldBy = null;
      ball.serveTossed = true;
      ball.x = server.x + forward * 32;
      ball.y = server.feetY - 94;
      ball.vx = forward * 72;
      ball.vy = -790;
      ball.angularVel = forward * 4;
      server.contactCooldown = 0.16;
      callbacks?.onServeToss?.(server, ball);
      return false;
    }

    // Attack pressed on ground -> Standing Serve!
    if (input.attackJustPressed) {
      ball.heldBy = null;
      ball.serveTossed = false;
      const pwr = server.char.spikePower;
      const aimY = input.aimY;

      if (aimY < -0.25) {
        ball.vx = forward * (595 * (0.94 + pwr * 0.08));
        ball.vy = -735;
        ball.spin = 0.25;
      } else if (aimY > 0.25) {
        ball.vx = forward * 480;
        ball.vy = -570;
        ball.spin = 0.92 * server.char.controlFactor;
      } else {
        ball.vx = forward * (680 * (0.92 + pwr * 0.1));
        ball.vy = -590;
        ball.spin = 0.55;
      }

      ball.angularVel = forward * 10;
      ball.powerLevel = 1;
      ball.lastShotType = 'serve';
      ball.lastHitter = server.side;
      ball.lastHitterId = server.id;
      rallyState.tossTarget = null;
      server.swingTimer = 0.22;
      server.attackBuffer = 0;
      server.contactCooldown = 0.24;
      server.expression = 'fierce';
      server.expressionTimer = 0.35;
      callbacks?.onServeHit?.(server, ball, false);
      return true;
    }
  }

  return false;
}

/**
 * Checks net-front Block interceptions (Shutout / Just Block vs One-Touch Soft Block).
 */
export function resolveNetBlock(defenders, ball, rallyState, callbacks) {
  if (ball.heldBy || !ball.lastHitter) return false;

  for (const defender of defenders) {
    if (defender.side === ball.lastHitter) continue;
    if (defender.onGround || defender.contactCooldown > 0) continue;
    if (Math.abs(defender.x - WORLD.NET_X) >= WORLD.BLOCK_NET_ZONE) continue;

    const isLeft = defender.side === 'left';
    const forward = isLeft ? 1 : -1; // Direction back into attacker's court!

    // Only block balls heading toward defender's court near the net plane
    const movingTowardDefender = isLeft ? ball.vx < -95 : ball.vx > 95;
    if (!movingTowardDefender) continue;
    if (Math.abs(ball.x - WORLD.NET_X) > 84) continue;

    const scale = (defender.char.bodyScale || 1) * (defender.char.blockReach || 1);
    const handX = defender.x + forward * 20;
    const handTopY = defender.feetY - 126 * scale;
    const handBottomY = defender.feetY - 46;

    // Check horizontal proximity to raised block arms and vertical span
    if (Math.abs(ball.x - handX) > ball.radius + 26) continue;
    if (ball.y + ball.radius < handTopY || ball.y - ball.radius > handBottomY) continue;

    defender.contactCooldown = 0.26;
    defender.isBlocking = true;
    defender.state = 'block';
    defender.expression = 'fierce';
    defender.expressionTimer = 0.45;
    rallyState.tossTarget = null;

    // Determine SHUTOUT (Just Block) vs ONE-TOUCH deflection!
    const isFreshJump = defender.jumpElapsed <= 0.36;
    const solidPalmHit = ball.y >= handTopY + 14;
    const incomingAttack = ball.powerLevel >= 1 || ['straight', 'sharp', 'feint', 'jump_serve'].includes(ball.lastShotType);

    if (isFreshJump && solidPalmHit && incomingAttack) {
      // SHUTOUT / ドシャット!! Slams steeply back into attacker's court!
      ball.x = WORLD.NET_X + forward * (WORLD.NET_HALF_WIDTH + ball.radius + 4);
      ball.vx = forward * (640 + defender.char.spikePower * 165);
      ball.vy = 320 + defender.char.spikePower * 95;
      ball.spin = 1.1;
      ball.powerLevel = 2;
      ball.angularVel = forward * 22;
      ball.lastShotType = 'block_kill';
      ball.lastHitter = defender.side;
      ball.lastHitterId = defender.id;

      rallyState.touchSide = null;
      rallyState.touchCount = 0;
      rallyState.rallyHits += 1;

      callbacks?.onBlockShutout?.(defender, ball);
      return true;
    } else {
      // ONE-TOUCH / ワンタッチ! Absorbs spike momentum and pops high into own court (0 touches used!)
      ball.x = WORLD.NET_X - forward * (WORLD.NET_HALF_WIDTH + ball.radius + 4);
      ball.vx = -forward * (165 + Math.random() * 85);
      ball.vy = -715;
      ball.spin = 0.1;
      ball.powerLevel = 0;
      ball.angularVel = -forward * 6;
      ball.lastShotType = 'one_touch';
      ball.lastHitter = defender.side;
      ball.lastHitterId = defender.id;

      // Official volleyball rule: block one-touch does NOT consume any of the 3 team touches!
      rallyState.touchSide = defender.side;
      rallyState.touchCount = 0;

      callbacks?.onBlockOneTouch?.(defender, ball);
      return true;
    }
  }

  return false;
}

/**
 * Computes peak coordinates of the ball's upward arc so we can render the Golden Strike Ring!
 */
function computeTossPeak(ball) {
  if (ball.vy >= -120) return null;
  const g = WORLD.BALL_GRAVITY + ball.spin * 270;
  const tPeak = Math.abs(ball.vy) / g;
  const peakX = Math.max(WORLD.WALL_LEFT + 60, Math.min(WORLD.WALL_RIGHT - 60, ball.x + ball.vx * tPeak * 0.96));
  const peakY = Math.max(95, ball.y + ball.vy * tPeak + 0.5 * g * tPeak * tPeak);
  return { x: peakX, y: peakY, timer: tPeak + 0.36 };
}

/**
 * Checks and resolves player-ball contact for 2v2 / 1v1, setter tosses, 4-way spikes & diving digs.
 */
export function resolveTeamBallContacts(team, ball, rallyState, callbacks) {
  if (ball.heldBy) return false;
  if (rallyState.teamContactLock > 0) return false;

  // Sort so an airborne spiker or human attacker gets priority when both teammates are close!
  const ordered = [...team].sort((a, b) => {
    const aSpike = !a.onGround && (a.attackBuffer > 0 || a.swingTimer > 0) ? 1 : 0;
    const bSpike = !b.onGround && (b.attackBuffer > 0 || b.swingTimer > 0) ? 1 : 0;
    if (aSpike !== bSpike) return bSpike - aSpike;
    // Prefer the teammate who did NOT make the immediately previous touch!
    const aDifferent = ball.lastHitterId !== a.id ? 1 : 0;
    const bDifferent = ball.lastHitterId !== b.id ? 1 : 0;
    if (aDifferent !== bDifferent) return bDifferent - aDifferent;
    return (b.isHuman ? 1 : 0) - (a.isHuman ? 1 : 0);
  });

  for (const player of ordered) {
    if (resolveSinglePlayerContact(player, team, ball, rallyState, callbacks)) {
      rallyState.teamContactLock = 0.13;
      return true;
    }
  }
  return false;
}

function resolveSinglePlayerContact(player, team, ball, rallyState, callbacks) {
  if (player.contactCooldown > 0) return false;
  // If this player is strictly in passive block posture while opponent ball crosses, let resolveNetBlock handle it
  if (player.isBlocking && rallyState.touchSide !== player.side) return false;

  const char = player.char;
  const isLeft = player.side === 'left';
  const forward = isLeft ? 1 : -1;

  const isDiving = player.state === 'dive';
  const isAirborne = !player.onGround;
  const wantsSpike = isAirborne && (player.attackBuffer > 0 || player.swingTimer > 0);

  let contactX = player.x;
  let contactY = player.feetY - 58;
  let reach = char.radius + 14;

  if (isDiving) {
    contactX = player.x + player.diveDir * 26;
    contactY = player.feetY - 26;
    reach = char.radius + 25;
  } else if (wantsSpike) {
    contactX = player.x + forward * 14;
    contactY = player.feetY - 70;
    reach = char.radius + 26; // Generous sweet-spot reach for satisfying aerial smashes!
  }

  const dx = ball.x - contactX;
  const dy = ball.y - contactY;
  const dist = Math.hypot(dx, dy);
  const minDist = reach + ball.radius;

  if (dist > minDist) return false;

  if (dist > 0.001) {
    ball.x = contactX + (dx / dist) * (minDist + 2);
    ball.y = contactY + (dy / dist) * (minDist + 2);
  }

  // Slightly longer cooldown on self if 2v2 so partner cleanly takes the next touch
  player.contactCooldown = team.length > 1 ? 0.28 : 0.20;

  const wasServeToss = ball.serveTossed && ball.lastHitter === null;
  if (wasServeToss) {
    ball.serveTossed = false;
    rallyState.touchSide = player.side;
    rallyState.touchCount = 1;
  } else if (rallyState.touchSide === player.side) {
    rallyState.touchCount += 1;
  } else {
    rallyState.touchSide = player.side;
    rallyState.touchCount = 1;
    rallyState.rallyHits += 1;
  }

  if (!wasServeToss && rallyState.touchCount > WORLD.MAX_TOUCHES) {
    ball.vx *= 0.3;
    ball.vy = -220;
    rallyState.tossTarget = null;
    callbacks?.onFourTouches?.(player, ball);
    return true;
  }

  const incomingPower = ball.powerLevel;
  const partner = team.find((p) => p.id !== player.id) || null;

  // 1) AERIAL SPIKE / JUMP SERVE (4-Way Tactical Aiming!)
  if (wantsSpike) {
    const aimX = player.bufferedAimX;
    const aimY = player.bufferedAimY;
    const pwr = char.spikePower;
    const ctrl = char.controlFactor;
    const distToNet = Math.abs(WORLD.NET_X - ball.x);
    const heightAboveNet = WORLD.NET_TOP_Y - ball.y;
    const isComboSpike = !wasServeToss && rallyState.touchCount >= 2 && ball.lastShotType === 'toss';
    const comboBoost = isComboSpike ? 1.07 : 1.0;

    let shotType = 'straight';

    if (wasServeToss) {
      shotType = 'jump_serve';
      ball.vx = forward * (915 * pwr);
      ball.vy = aimY > 0 ? -185 : aimY < 0 ? -420 : -280;
      ball.spin = 1.15 * ctrl;
      ball.powerLevel = 2;
      ball.angularVel = forward * 20;
    } else if (aimX === -forward) {
      // BACKWARD -> FEINT / DROP SHOT (軟打フェイント — beats net blockers!)
      shotType = 'feint';
      const targetClearanceX = distToNet + 125 + (1.3 - ctrl) * 42;
      const flightTime = Math.max(0.46, Math.min(0.78, targetClearanceX / 435));
      ball.vx = forward * (targetClearanceX / flightTime);
      const minVyForNet = heightAboveNet > 28 ? -225 : -400 - Math.max(0, -heightAboveNet) * 1.4;
      ball.vy = Math.min(-215, minVyForNet);
      ball.spin = 1.38 * ctrl;
      ball.powerLevel = 0;
      ball.angularVel = forward * 14;
    } else if (aimY < 0) {
      // UPWARD -> HIGH DEEP LOB (ハイロブ — sails over blockers into deep corner!)
      shotType = 'lob';
      const targetX = isLeft ? WORLD.WALL_RIGHT - 90 : WORLD.WALL_LEFT + 90;
      const spanX = Math.abs(targetX - ball.x);
      ball.vx = forward * Math.min(745, Math.max(470, spanX * 0.88));
      ball.vy = -805 - (ctrl - 1) * 45;
      ball.spin = 0.68 * ctrl;
      ball.powerLevel = 1;
      ball.angularVel = forward * 12;
    } else if (aimY > 0) {
      // DOWNWARD -> SHARP CROSS SLAM (鋭角スパイク)
      shotType = 'sharp';
      const baseSpeed = 900 * pwr * comboBoost;
      if (heightAboveNet > 22 && distToNet < 330) {
        const steepness = Math.min(550, 215 + heightAboveNet * 2.15 * ctrl);
        ball.vx = forward * (baseSpeed * 0.93);
        ball.vy = steepness;
      } else if (heightAboveNet > 5) {
        ball.vx = forward * (baseSpeed * 0.96);
        ball.vy = 115 + heightAboveNet * 0.82;
      } else {
        ball.vx = forward * (baseSpeed * 0.88);
        ball.vy = -270 - Math.max(0, -heightAboveNet) * 1.3;
      }
      ball.spin = 1.28 * ctrl;
      ball.powerLevel = pwr * comboBoost >= 1.1 ? 2 : 1;
      ball.angularVel = forward * 22;
    } else {
      // NEUTRAL OR FORWARD -> STRAIGHT POWER DRIVE (ストレート強打)
      shotType = 'straight';
      const driveSpeed = 990 * pwr * comboBoost;
      ball.vx = forward * driveSpeed;
      if (heightAboveNet > 30) {
        ball.vy = Math.min(235, 58 + heightAboveNet * 0.86);
      } else {
        ball.vy = -195 - Math.max(0, -heightAboveNet) * 1.55;
      }
      ball.spin = 0.88 * ctrl;
      ball.powerLevel = pwr * comboBoost >= 1.1 ? 2 : 1;
      ball.angularVel = forward * 19;
    }

    ball.lastShotType = shotType;
    ball.lastHitter = player.side;
    ball.lastHitterId = player.id;
    rallyState.tossTarget = null;
    player.attackBuffer = 0;
    player.swingTimer = 0.20;
    player.state = 'spike';
    player.expression = 'fierce';
    player.expressionTimer = 0.48;
    rallyState.rallyHits += wasServeToss ? 1 : 0;

    callbacks?.onSpike?.(player, ball, shotType, isComboSpike);
    return true;
  }

  // 2) DIVING DIG (ダイビングレシーブ)
  if (isDiving) {
    const isLastTouch = rallyState.touchCount >= WORLD.MAX_TOUCHES;
    if (isLastTouch) {
      ball.vx = forward * 475;
      ball.vy = -855;
      rallyState.tossTarget = null;
    } else {
      // Pop high toward partner setter or center-front court!
      const setterX = partner
        ? (isLeft ? Math.max(260, Math.min(WORLD.NET_X - 135, partner.x + 35)) : Math.min(WORLD.WIDTH - 260, Math.max(WORLD.NET_X + 135, partner.x - 35)))
        : (isLeft ? WORLD.NET_X - 185 : WORLD.NET_X + 185);
      ball.vx = Math.max(-360, Math.min(360, (setterX - ball.x) * 1.12));
      ball.vy = -875;
      if (rallyState.touchCount === 2) {
        rallyState.tossTarget = { ...computeTossPeak(ball), side: player.side };
      } else {
        rallyState.tossTarget = null;
      }
    }
    ball.spin = 0.12;
    ball.powerLevel = 0;
    ball.angularVel = forward * 6;
    ball.lastShotType = 'dig';
    ball.lastHitter = player.side;
    ball.lastHitterId = player.id;

    callbacks?.onDig?.(player, ball, incomingPower);
    return true;
  }

  // 3) STANDARD RECEIVE (1st Touch) / PINPOINT SETTER TOSS (2nd Touch) / 3RD-TOUCH CLEAR
  if (incomingPower >= 2 && rallyState.touchCount === 1) {
    player.vx -= forward * 250;
    player.expression = 'grit';
    player.expressionTimer = 0.35;
    callbacks?.onHeavyReceive?.(player, ball);
  }

  const isThirdTouch = rallyState.touchCount >= WORLD.MAX_TOUCHES || wasServeToss;
  if (isThirdTouch) {
    ball.vx = forward * (455 + char.spikePower * 70);
    ball.vy = -780;
    ball.lastShotType = 'clear';
    rallyState.tossTarget = null;
  } else if (rallyState.touchCount === 2) {
    // 2ND TOUCH: PINPOINT SETTER TOSS toward the net attack zone for the spiker!
    const idealAttackX = isLeft ? WORLD.NET_X - 135 : WORLD.NET_X + 135;
    let targetX = idealAttackX;
    if (partner) {
      // Blend toward partner's forward approach so the spiker can run & leap naturally into it!
      const partnerApproachX = isLeft
        ? Math.max(250, Math.min(WORLD.NET_X - 95, partner.x + 85))
        : Math.min(WORLD.WIDTH - 250, Math.max(WORLD.NET_X + 95, partner.x - 85));
      targetX = idealAttackX * 0.62 + partnerApproachX * 0.38;
    }
    ball.vx = Math.max(-380, Math.min(380, (targetX - ball.x) * 1.24));
    ball.vy = -835; // High, inviting arc with plenty of time to jump & smash!
    ball.lastShotType = 'toss';
    const peak = computeTossPeak(ball);
    rallyState.tossTarget = peak ? { ...peak, side: player.side } : null;
  } else {
    // 1ST TOUCH: High Receive toward the setter zone (front-center of own court)
    const setterZoneX = isLeft ? WORLD.NET_X - 210 : WORLD.NET_X + 210;
    ball.vx = Math.max(-360, Math.min(360, (setterZoneX - ball.x) * 1.15));
    ball.vy = -805;
    ball.lastShotType = 'receive';
    rallyState.tossTarget = null;
  }

  ball.spin = 0.08;
  ball.powerLevel = 0;
  ball.angularVel = forward * 5;
  ball.lastHitter = player.side;
  ball.lastHitterId = player.id;

  callbacks?.onReceive?.(player, ball, rallyState.touchCount, partner);
  return true;
}

/**
 * Updates ball movement, spin Magnus curve, walls, net tape & post collision.
 */
export function updateBallPhysics(ball, dt, netState, rallyState, callbacks) {
  if (rallyState.teamContactLock > 0) {
    rallyState.teamContactLock = Math.max(0, rallyState.teamContactLock - dt);
  }
  if (rallyState.tossTarget) {
    rallyState.tossTarget.timer -= dt;
    if (rallyState.tossTarget.timer <= 0 || ball.heldBy) {
      rallyState.tossTarget = null;
    }
  }

  if (ball.heldBy) return null;

  ball.trail.push({ x: ball.x, y: ball.y, power: ball.powerLevel });
  const maxTrail = ball.powerLevel >= 2 ? 15 : ball.powerLevel === 1 ? 10 : 5;
  while (ball.trail.length > maxTrail) {
    ball.trail.shift();
  }

  const spinGravityBoost = ball.spin * 270;
  ball.vy += (WORLD.BALL_GRAVITY + spinGravityBoost) * dt;

  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 860) {
    ball.vx *= Math.pow(0.68, dt);
  } else {
    ball.vx *= Math.pow(0.96, dt);
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.angle += ball.angularVel * dt;

  // Side Arena Walls
  if (ball.x - ball.radius < WORLD.WALL_LEFT) {
    ball.x = WORLD.WALL_LEFT + ball.radius;
    ball.vx = Math.abs(ball.vx) * 0.76;
    ball.angularVel = -ball.angularVel * 0.7;
    callbacks?.onWallBounce?.(ball);
  } else if (ball.x + ball.radius > WORLD.WALL_RIGHT) {
    ball.x = WORLD.WALL_RIGHT - ball.radius;
    ball.vx = -Math.abs(ball.vx) * 0.76;
    ball.angularVel = -ball.angularVel * 0.7;
    callbacks?.onWallBounce?.(ball);
  }

  // Ceiling rafters
  if (ball.y - ball.radius < 26) {
    ball.y = 26 + ball.radius;
    ball.vy = Math.abs(ball.vy) * 0.65;
  }

  // Net Collision (Top White Tape Circle + Vertical Mesh)
  const tapeRadius = WORLD.NET_HALF_WIDTH + 2;
  const dxTape = ball.x - WORLD.NET_X;
  const dyTape = ball.y - WORLD.NET_TOP_Y;
  const distTape = Math.hypot(dxTape, dyTape);

  if (distTape < ball.radius + tapeRadius && ball.y <= WORLD.NET_TOP_Y + 12) {
    const nx = distTape > 0.001 ? dxTape / distTape : (ball.vx >= 0 ? -1 : 1);
    const ny = distTape > 0.001 ? dyTape / distTape : -1;
    const overlap = ball.radius + tapeRadius - distTape;
    ball.x += nx * overlap;
    ball.y += ny * overlap;

    const dot = ball.vx * nx + ball.vy * ny;
    if (dot < 0) {
      ball.vx = (ball.vx - 1.58 * dot * nx) * 0.68;
      ball.vy = (ball.vy - 1.58 * dot * ny) * 0.68 - 35;
      ball.powerLevel = 0;
      ball.spin *= 0.4;
      netState.bendVel += (dxTape >= 0 ? -1 : 1) * 185;
      callbacks?.onNetHit?.(ball, true);
    }
  } else if (ball.y > WORLD.NET_TOP_Y && Math.abs(ball.x - WORLD.NET_X) < ball.radius + WORLD.NET_HALF_WIDTH) {
    const fromLeft = ball.x < WORLD.NET_X;
    ball.x = fromLeft
      ? WORLD.NET_X - WORLD.NET_HALF_WIDTH - ball.radius
      : WORLD.NET_X + WORLD.NET_HALF_WIDTH + ball.radius;
    const impactVx = ball.vx;
    ball.vx = (fromLeft ? -Math.abs(ball.vx) : Math.abs(ball.vx)) * 0.46;
    ball.vy *= 0.78;
    ball.powerLevel = 0;
    ball.spin = 0;
    netState.bendVel += impactVx * 0.48;
    callbacks?.onNetHit?.(ball, false);
  }

  // Hardwood Floor Touchdown -> Point Scored!
  if (ball.y + ball.radius >= WORLD.FLOOR_Y) {
    ball.y = WORLD.FLOOR_Y - ball.radius;
    rallyState.tossTarget = null;
    return ball.x < WORLD.NET_X ? 'left' : 'right';
  }

  return null;
}
