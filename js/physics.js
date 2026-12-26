/**
 * IGNITE VOLLEY - Core 2D Physics, 4-Way Tactical Shot Mechanics & Net Collision
 */

import { WORLD } from './config.js';

export function createPlayer(side, character) {
  const isLeft = side === 'left';
  return {
    side,
    char: character,
    x: isLeft ? 280 : WORLD.WIDTH - 280,
    feetY: WORLD.FLOOR_Y,
    vx: 0,
    vy: 0,
    facing: isLeft ? 1 : -1,
    onGround: true,

    // Action states
    state: 'idle', // 'idle' | 'run' | 'jump' | 'spike' | 'dive' | 'recover'
    diveDir: 0,
    stateTimer: 0,
    swingTimer: 0,
    attackBuffer: 0,
    bufferedAimX: 0,
    bufferedAimY: 0,
    contactCooldown: 0,

    // Animation helpers
    animPhase: 0,
    armAngle: 0,
    squash: 1,
  };
}

export function createBall() {
  return {
    x: 280,
    y: 480,
    vx: 0,
    vy: 0,
    radius: WORLD.BALL_RADIUS,
    angle: 0,
    angularVel: 0,
    spin: 0,            // Magnus topspin/backspin factor
    powerLevel: 0,      // 0 = normal, 1 = spike, 2 = heavy power spike
    lastShotType: null, // 'straight' | 'sharp' | 'lob' | 'feint' | 'dig' | 'serve'
    lastHitter: null,   // 'left' | 'right'
    heldBy: 'left',     // 'left' | 'right' | null
    serveTossed: false,
    trail: [],
  };
}

export function resetPositionsForServe(leftPlayer, rightPlayer, ball, serverSide) {
  leftPlayer.x = serverSide === 'left' ? 230 : 310;
  leftPlayer.feetY = WORLD.FLOOR_Y;
  leftPlayer.vx = 0;
  leftPlayer.vy = 0;
  leftPlayer.onGround = true;
  leftPlayer.state = 'idle';
  leftPlayer.stateTimer = 0;
  leftPlayer.swingTimer = 0;
  leftPlayer.attackBuffer = 0;
  leftPlayer.contactCooldown = 0;
  leftPlayer.facing = 1;

  rightPlayer.x = serverSide === 'right' ? WORLD.WIDTH - 230 : WORLD.WIDTH - 310;
  rightPlayer.feetY = WORLD.FLOOR_Y;
  rightPlayer.vx = 0;
  rightPlayer.vy = 0;
  rightPlayer.onGround = true;
  rightPlayer.state = 'idle';
  rightPlayer.stateTimer = 0;
  rightPlayer.swingTimer = 0;
  rightPlayer.attackBuffer = 0;
  rightPlayer.contactCooldown = 0;
  rightPlayer.facing = -1;

  const server = serverSide === 'left' ? leftPlayer : rightPlayer;
  ball.heldBy = serverSide;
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
  ball.trail = [];
}

/**
 * Updates a single player's movement, jump, dive, and buffered attack state.
 */
export function updatePlayer(player, input, dt, isServingHold, callbacks) {
  const char = player.char;
  const isLeft = player.side === 'left';
  const forward = isLeft ? 1 : -1;

  if (player.contactCooldown > 0) player.contactCooldown = Math.max(0, player.contactCooldown - dt);
  if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
  if (player.attackBuffer > 0) player.attackBuffer = Math.max(0, player.attackBuffer - dt);

  // Decay squash/stretch back to 1.0
  player.squash += (1 - player.squash) * Math.min(1, dt * 16);

  // Buffer attack press for crisp responsive aerial spikes
  if (input.attackJustPressed) {
    player.attackBuffer = 0.17;
    player.bufferedAimX = input.moveX;
    player.bufferedAimY = input.aimY;
  } else if (player.attackBuffer > 0) {
    // Allow updating directional aim right up until contact
    if (input.moveX !== 0) player.bufferedAimX = input.moveX;
    if (input.aimY !== 0) player.bufferedAimY = input.aimY;
  }

  // Handle Dive & Recovery states
  if (player.state === 'dive') {
    player.stateTimer -= dt;
    // Slight friction during hardwood floor slide
    player.vx *= Math.pow(0.25, dt);
    player.x += player.vx * dt;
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
    // Standard movement
    const targetVx = input.moveX * char.moveSpeed * (input.speedScale || 1);
    const accel = player.onGround ? 18 : 10;
    const prevVx = player.vx;
    player.vx += (targetVx - player.vx) * Math.min(1, dt * accel);

    // Sneaker squeak / dust on sharp ground reversal
    if (player.onGround && Math.abs(prevVx) > 220 && Math.sign(targetVx) !== 0 && Math.sign(targetVx) !== Math.sign(prevVx)) {
      callbacks?.onSkid?.(player.x, WORLD.FLOOR_Y, -Math.sign(targetVx));
    }

    // Jump trigger
    if (input.jumpJustPressed && player.onGround) {
      player.vy = -char.jumpVelocity;
      player.onGround = false;
      player.state = 'jump';
      player.squash = 1.18;
      callbacks?.onJump?.(player);
    }

    // Ground Dive trigger (only during live play, not while holding ball for serve)
    if (!isServingHold && player.onGround && input.attackJustPressed) {
      const diveDir = input.moveX !== 0 ? Math.sign(input.moveX) : forward;
      player.state = 'dive';
      player.diveDir = diveDir;
      player.facing = diveDir;
      player.stateTimer = char.diveDuration;
      player.vx = diveDir * char.diveSpeed;
      player.attackBuffer = 0;
      callbacks?.onDive?.(player);
    }

    // Aerial Swing visual state
    if (!player.onGround && input.attackJustPressed) {
      player.swingTimer = 0.22;
      player.state = 'spike';
    }

    player.x += player.vx * dt;
  }

  // Gravity & vertical motion
  if (!player.onGround) {
    player.vy += WORLD.GRAVITY * dt;
    player.feetY += player.vy * dt;
    if (player.feetY >= WORLD.FLOOR_Y) {
      player.feetY = WORLD.FLOOR_Y;
      player.vy = 0;
      player.onGround = true;
      player.squash = 0.84;
      if (player.state === 'jump' || player.state === 'spike') {
        player.state = Math.abs(player.vx) > 35 ? 'run' : 'idle';
      }
      callbacks?.onLand?.(player);
    }
  } else if (player.state !== 'dive' && player.state !== 'recover') {
    player.state = Math.abs(player.vx) > 35 ? 'run' : 'idle';
  }

  // Clamp court boundaries (service zone when holding serve, full half-court otherwise)
  const pad = char.radius;
  let minX = isLeft ? WORLD.WALL_LEFT + pad : WORLD.NET_X + WORLD.NET_HALF_WIDTH + pad + 6;
  let maxX = isLeft ? WORLD.NET_X - WORLD.NET_HALF_WIDTH - pad - 6 : WORLD.WALL_RIGHT - pad;

  if (isServingHold) {
    if (isLeft) {
      maxX = WORLD.NET_X - 190;
    } else {
      minX = WORLD.NET_X + 190;
    }
  }

  if (player.x < minX) {
    player.x = minX;
    player.vx = 0;
  } else if (player.x > maxX) {
    player.x = maxX;
    player.vx = 0;
  }

  // Keep default facing toward net unless diving
  if (player.state !== 'dive') {
    player.facing = Math.abs(player.vx) > 90 ? Math.sign(player.vx) : forward;
  }

  // Advance run cycle animation
  if (player.onGround && Math.abs(player.vx) > 25) {
    player.animPhase += (Math.abs(player.vx) / 120) * dt * 3.2;
  } else {
    player.animPhase += dt * 2.2;
  }
}

/**
 * Handles serve ball attachment, jump-serve toss, or standing serve strike.
 */
export function handleServeState(server, input, ball, callbacks) {
  const forward = server.side === 'left' ? 1 : -1;

  if (ball.heldBy === server.side) {
    // Follow server's hands
    ball.x = server.x + forward * 26;
    ball.y = server.feetY - 68 + Math.sin(server.animPhase * 2) * 2.5;
    ball.vx = 0;
    ball.vy = 0;

    // Jump pressed -> Toss high for a Jump Serve!
    if (!server.onGround || input.jumpJustPressed) {
      ball.heldBy = null;
      ball.serveTossed = true;
      ball.x = server.x + forward * 30;
      ball.y = server.feetY - 92;
      ball.vx = forward * 68;
      ball.vy = -790;
      ball.angularVel = forward * 4;
      server.contactCooldown = 0.16;
      callbacks?.onServeToss?.(server, ball);
      return false; // Still waiting for actual strike/contact to start rally
    }

    // Attack pressed on ground -> Crisp Standing Serve!
    if (input.attackJustPressed) {
      ball.heldBy = null;
      ball.serveTossed = false;
      const pwr = server.char.spikePower;
      const aimY = input.aimY;

      if (aimY < 0) {
        // High deep float serve
        ball.vx = forward * (590 * (0.94 + pwr * 0.08));
        ball.vy = -740;
        ball.spin = 0.25;
      } else if (aimY > 0) {
        // Short tactical serve
        ball.vx = forward * 475;
        ball.vy = -575;
        ball.spin = 0.9 * server.char.controlFactor;
      } else {
        // Standard fast drive serve
        ball.vx = forward * (675 * (0.92 + pwr * 0.1));
        ball.vy = -595;
        ball.spin = 0.55;
      }

      ball.angularVel = forward * 10;
      ball.powerLevel = 1;
      ball.lastShotType = 'serve';
      ball.lastHitter = server.side;
      server.swingTimer = 0.22;
      server.attackBuffer = 0;
      server.contactCooldown = 0.24;
      callbacks?.onServeHit?.(server, ball, false);
      return true; // Rally starts!
    }
  }

  return false;
}

/**
 * Updates ball movement, spin Magnus curve, walls, net tape & post collision.
 */
export function updateBallPhysics(ball, dt, netState, callbacks) {
  if (ball.heldBy) return null;

  // Store afterimage trail
  ball.trail.push({ x: ball.x, y: ball.y, power: ball.powerLevel });
  const maxTrail = ball.powerLevel >= 2 ? 14 : ball.powerLevel === 1 ? 10 : 5;
  while (ball.trail.length > maxTrail) {
    ball.trail.shift();
  }

  // Gravity + Topspin downward curve (Magnus effect)
  const spinGravityBoost = ball.spin * 270;
  ball.vy += (WORLD.BALL_GRAVITY + spinGravityBoost) * dt;

  // Subtle air drag on blisteringly fast shots so rallies stay playable
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 850) {
    const drag = Math.pow(0.68, dt);
    ball.vx *= drag;
  } else {
    ball.vx *= Math.pow(0.96, dt);
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.angle += ball.angularVel * dt;

  // Side Arena Walls (keep ball inside court perimeter)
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

  // Ceiling rafters bounce (very high lobs)
  if (ball.y - ball.radius < 28) {
    ball.y = 28 + ball.radius;
    ball.vy = Math.abs(ball.vy) * 0.65;
  }

  // Net Collision (Top White Tape Circle + Vertical Mesh)
  const tapeRadius = WORLD.NET_HALF_WIDTH + 2;
  const dxTape = ball.x - WORLD.NET_X;
  const dyTape = ball.y - WORLD.NET_TOP_Y;
  const distTape = Math.hypot(dxTape, dyTape);

  if (distTape < ball.radius + tapeRadius && ball.y <= WORLD.NET_TOP_Y + 12) {
    // Top tape collision! Enables realistic dramatic "NET IN (ネットイン)"!
    const nx = distTape > 0.001 ? dxTape / distTape : (ball.vx >= 0 ? -1 : 1);
    const ny = distTape > 0.001 ? dyTape / distTape : -1;
    const overlap = ball.radius + tapeRadius - distTape;
    ball.x += nx * overlap;
    ball.y += ny * overlap;

    const dot = ball.vx * nx + ball.vy * ny;
    if (dot < 0) {
      // Soft tape damping creates authentic net-cord suspense!
      ball.vx = (ball.vx - 1.58 * dot * nx) * 0.68;
      ball.vy = (ball.vy - 1.58 * dot * ny) * 0.68 - 35;
      ball.powerLevel = 0;
      ball.spin *= 0.4;
      netState.bendVel += (dxTape >= 0 ? -1 : 1) * 180;
      callbacks?.onNetHit?.(ball, true);
    }
  } else if (ball.y > WORLD.NET_TOP_Y && Math.abs(ball.x - WORLD.NET_X) < ball.radius + WORLD.NET_HALF_WIDTH) {
    // Vertical net mesh collision — dampened bounce back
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
    const landedSide = ball.x < WORLD.NET_X ? 'left' : 'right';
    return landedSide;
  }

  return null;
}

/**
 * Checks and resolves player-ball contact, including 4-way aerial spike aiming & diving digs.
 */
export function resolvePlayerBallContact(player, ball, rallyState, callbacks) {
  if (ball.heldBy || player.contactCooldown > 0) return false;

  const char = player.char;
  const isLeft = player.side === 'left';
  const forward = isLeft ? 1 : -1;

  // Determine contact center & effective reach based on player posture
  const isDiving = player.state === 'dive';
  const isAirborne = !player.onGround;
  const wantsSpike = isAirborne && (player.attackBuffer > 0 || player.swingTimer > 0);

  let contactX = player.x;
  let contactY = player.feetY - 58;
  let reach = char.radius + 13;

  if (isDiving) {
    contactX = player.x + player.diveDir * 24;
    contactY = player.feetY - 26;
    reach = char.radius + 23;
  } else if (wantsSpike) {
    contactX = player.x + forward * 12;
    contactY = player.feetY - 68;
    reach = char.radius + 20;
  }

  const dx = ball.x - contactX;
  const dy = ball.y - contactY;
  const dist = Math.hypot(dx, dy);
  const minDist = reach + ball.radius;

  if (dist > minDist) return false;

  // Separate ball cleanly outside contact sphere
  if (dist > 0.001) {
    ball.x = contactX + (dx / dist) * (minDist + 2);
    ball.y = contactY + (dy / dist) * (minDist + 2);
  }

  player.contactCooldown = 0.20;

  // Update side touch count
  const wasServeToss = ball.serveTossed && ball.lastHitter === null;
  if (wasServeToss) {
    ball.serveTossed = false;
    rallyState.touchSide = player.side;
    rallyState.touchCount = 1; // Jump serve counts as outgoing strike
  } else if (rallyState.touchSide === player.side) {
    rallyState.touchCount += 1;
  } else {
    rallyState.touchSide = player.side;
    rallyState.touchCount = 1;
    rallyState.rallyHits += 1;
  }

  // Check 4-touch violation (more than MAX_TOUCHES on one side, except on initial jump serve strike)
  if (!wasServeToss && rallyState.touchCount > WORLD.MAX_TOUCHES) {
    ball.vx *= 0.3;
    ball.vy = -220;
    callbacks?.onFourTouches?.(player, ball);
    return true;
  }

  const incomingPower = ball.powerLevel;

  // 1) AERIAL SPIKE / JUMP SERVE (4-Way Tactical Aiming!)
  if (wantsSpike) {
    const aimX = player.bufferedAimX;
    const aimY = player.bufferedAimY;
    const pwr = char.spikePower;
    const ctrl = char.controlFactor;
    const distToNet = Math.abs(WORLD.NET_X - ball.x);
    const heightAboveNet = WORLD.NET_TOP_Y - ball.y; // positive = ball is above net tape

    let shotType = 'straight';

    if (wasServeToss) {
      // Jump Serve!
      shotType = 'jump_serve';
      ball.vx = forward * (910 * pwr);
      ball.vy = aimY > 0 ? -190 : aimY < 0 ? -420 : -285;
      ball.spin = 1.15 * ctrl;
      ball.powerLevel = pwr >= 1.15 ? 2 : 2;
      ball.angularVel = forward * 20;
    } else if (aimX === -forward) {
      // BACKWARD INPUT -> FEINT / DROP SHOT (軟打フェイント)
      shotType = 'feint';
      // Aim softly to clear net tape and drop right behind net
      const targetClearanceX = distToNet + 115 + (1.3 - ctrl) * 45;
      const flightTime = Math.max(0.46, Math.min(0.78, targetClearanceX / 430));
      ball.vx = forward * (targetClearanceX / flightTime);
      // Ensure arc clears the net top cleanly
      const minVyForNet = heightAboveNet > 25 ? -210 : -390 - Math.max(0, -heightAboveNet) * 1.4;
      ball.vy = Math.min(-200, minVyForNet);
      ball.spin = 1.35 * ctrl;
      ball.powerLevel = 0;
      ball.angularVel = forward * 14;
    } else if (aimY < 0) {
      // UPWARD INPUT -> HIGH DEEP LOB (ハイロブ)
      shotType = 'lob';
      const targetX = isLeft ? WORLD.WALL_RIGHT - 95 : WORLD.WALL_LEFT + 95;
      const spanX = Math.abs(targetX - ball.x);
      ball.vx = forward * Math.min(730, Math.max(460, spanX * 0.86));
      ball.vy = -790 - (ctrl - 1) * 45;
      ball.spin = 0.65 * ctrl;
      ball.powerLevel = 1;
      ball.angularVel = forward * 12;
    } else if (aimY > 0) {
      // DOWNWARD INPUT -> SHARP CROSS / SLAM (鋭角スパイク)
      shotType = 'sharp';
      const baseSpeed = 890 * pwr;
      if (heightAboveNet > 24 && distToNet < 310) {
        // High above net & close: devastating steep slam!
        const steepness = Math.min(540, 210 + heightAboveNet * 2.1 * ctrl);
        ball.vx = forward * (baseSpeed * 0.92);
        ball.vy = steepness;
      } else if (heightAboveNet > 5) {
        // Medium distance sharp drive skimming the tape
        ball.vx = forward * (baseSpeed * 0.96);
        ball.vy = 115 + heightAboveNet * 0.8;
      } else {
        // Below net tape: whip topspin drive aimed tightly over net cord
        ball.vx = forward * (baseSpeed * 0.88);
        ball.vy = -270 - Math.max(0, -heightAboveNet) * 1.3;
      }
      ball.spin = 1.25 * ctrl;
      ball.powerLevel = pwr >= 1.12 ? 2 : 1;
      ball.angularVel = forward * 22;
    } else {
      // NEUTRAL OR FORWARD INPUT -> STRAIGHT POWER DRIVE (ストレート強打)
      shotType = 'straight';
      const driveSpeed = 985 * pwr;
      ball.vx = forward * driveSpeed;
      if (heightAboveNet > 32) {
        ball.vy = Math.min(230, 55 + heightAboveNet * 0.85);
      } else {
        // Give enough lift from backcourt to clear the net cleanly
        ball.vy = -195 - Math.max(0, -heightAboveNet) * 1.55;
      }
      ball.spin = 0.85 * ctrl;
      ball.powerLevel = pwr >= 1.12 ? 2 : 1;
      ball.angularVel = forward * 19;
    }

    ball.lastShotType = shotType;
    ball.lastHitter = player.side;
    player.attackBuffer = 0;
    player.swingTimer = 0.18;
    player.state = 'spike';
    rallyState.rallyHits += wasServeToss ? 1 : 0;

    callbacks?.onSpike?.(player, ball, shotType, wasServeToss);
    return true;
  }

  // 2) DIVING DIG (ダイビングレシーブ / 死守)
  if (isDiving) {
    const isLastTouch = rallyState.touchCount >= WORLD.MAX_TOUCHES;
    if (isLastTouch) {
      // Heroic 3rd-touch diving clear over the net!
      ball.vx = forward * 470;
      ball.vy = -850;
    } else {
      // Pop high toward own attack line so player can get up and smash!
      const idealSetX = isLeft ? WORLD.NET_X - 185 : WORLD.NET_X + 185;
      ball.vx = Math.max(-340, Math.min(340, (idealSetX - ball.x) * 1.15));
      ball.vy = -860;
    }
    ball.spin = 0.15;
    ball.powerLevel = 0;
    ball.angularVel = forward * 6;
    ball.lastShotType = 'dig';
    ball.lastHitter = player.side;

    callbacks?.onDig?.(player, ball, incomingPower);
    return true;
  }

  // 3) STANDARD RECEIVE / SELF-TOSS / 3RD-TOUCH CLEAR
  // Heavy power spike knockback on standing receive!
  if (incomingPower >= 2 && rallyState.touchCount === 1) {
    player.vx -= forward * 260;
    callbacks?.onHeavyReceive?.(player, ball);
  }

  const isThirdTouch = rallyState.touchCount >= WORLD.MAX_TOUCHES || wasServeToss;
  if (isThirdTouch) {
    // Clean high return over the net
    ball.vx = forward * (450 + char.spikePower * 70);
    ball.vy = -775;
    ball.lastShotType = 'clear';
  } else {
    // 1st or 2nd touch: Responsive set/toss toward own attack zone (steerable with left/right movement!)
    const baseTargetX = isLeft ? WORLD.NET_X - 150 : WORLD.NET_X + 150;
    const steerOffset = (player.vx / char.moveSpeed) * 115;
    const targetX = Math.max(
      isLeft ? WORLD.WALL_LEFT + 90 : WORLD.NET_X + 80,
      Math.min(isLeft ? WORLD.NET_X - 80 : WORLD.WALL_RIGHT - 90, baseTargetX + steerOffset)
    );
    ball.vx = (targetX - ball.x) * 1.25;
    ball.vy = rallyState.touchCount === 2 ? -805 : -775;
    ball.lastShotType = rallyState.touchCount === 2 ? 'toss' : 'receive';
  }

  ball.spin = 0.1;
  ball.powerLevel = 0;
  ball.angularVel = forward * 5;
  ball.lastHitter = player.side;

  callbacks?.onReceive?.(player, ball, rallyState.touchCount);
  return true;
}
