/**
 * IGNITE VOLLEY - High-Intensity Indoor Arena & Articulated Anime Athlete Renderer
 */

import { WORLD } from './config.js';

export class ArenaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.spectators = this._generateSpectators();
  }

  _generateSpectators() {
    const list = [];
    const colors = ['#334155', '#475569', '#991b1b', '#1e40af', '#b45309', '#3f4d63'];
    for (let row = 0; row < 3; row++) {
      const y = 395 - row * 32;
      for (let x = 75; x < WORLD.WIDTH - 70; x += 28) {
        // Leave central gap behind scoreboard column
        if (x > 575 && x < 705 && row === 2) continue;
        list.push({
          x: x + (row % 2) * 12,
          y,
          color: colors[(x + row * 7) % colors.length],
          phase: (x * 0.13 + row) % (Math.PI * 2),
        });
      }
    }
    return list;
  }

  render(state, effects) {
    const ctx = this.ctx;
    const cam = effects.getCameraOffset();

    ctx.save();
    ctx.clearRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
    ctx.translate(cam.x, cam.y);

    this._drawArenaBackground(ctx, effects);
    this._drawHardwoodCourt(ctx);
    this._drawFloorShadows(ctx, state);
    this._drawFloorRings(ctx, effects);

    // Draw players
    this._drawAthlete(ctx, state.leftPlayer, '#e63946', '#9e1c28', state.rally);
    this._drawAthlete(ctx, state.rightPlayer, '#1d8cf8', '#13549c', state.rally);

    // Draw volleyball net (with spring physics bend)
    this._drawNet(ctx, state.net);

    // Draw ball trail & rotating volleyball
    this._drawBall(ctx, state.ball, effects);

    // Draw aerial impact rings, particles, speed lines & anime callouts
    this._drawEffectsOverlay(ctx, effects);

    // Draw Serve Prompt or Offscreen Ball Marker
    this._drawCourtPrompts(ctx, state);

    ctx.restore();
  }

  _drawArenaBackground(ctx, effects) {
    // Deep stadium ceiling gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 460);
    skyGrad.addColorStop(0, '#0a0e14');
    skyGrad.addColorStop(0.55, '#131b26');
    skyGrad.addColorStop(1, '#1b2636');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-20, -20, WORLD.WIDTH + 40, 490);

    // Steel roof trusses
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 3;
    for (let x = 80; x < WORLD.WIDTH; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 80, 92);
      ctx.lineTo(x + 160, 0);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, 92);
    ctx.lineTo(WORLD.WIDTH, 92);
    ctx.stroke();

    // Stadium Halogen Spotlights + Volumetric Light Cones
    const lampPositions = [210, 480, 800, 1070];
    for (const lx of lampPositions) {
      const coneGrad = ctx.createLinearGradient(lx, 75, lx, 540);
      coneGrad.addColorStop(0, 'rgba(255, 224, 165, 0.14)');
      coneGrad.addColorStop(1, 'rgba(255, 224, 165, 0)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(lx - 22, 78);
      ctx.lineTo(lx + 22, 78);
      ctx.lineTo(lx + 185, 540);
      ctx.lineTo(lx - 185, 540);
      ctx.closePath();
      ctx.fill();

      // Lamp housing & bright filament
      ctx.fillStyle = '#273244';
      ctx.fillRect(lx - 24, 68, 48, 12);
      ctx.fillStyle = '#fff3d1';
      ctx.fillRect(lx - 18, 78, 36, 5);
    }

    // Tiered Arena Bleachers
    ctx.fillStyle = '#101722';
    ctx.fillRect(0, 310, WORLD.WIDTH, 165);

    for (let r = 0; r < 4; r++) {
      ctx.fillStyle = r % 2 === 0 ? '#161f2e' : '#121a27';
      ctx.fillRect(40, 322 + r * 32, WORLD.WIDTH - 80, 26);
    }

    // Spectators silhouette (bouncing excitedly during crowd cheers!)
    const cheerAmp = effects.crowdCheerTimer > 0 ? 6 : 0.8;
    const now = performance.now() * 0.012;
    for (const sp of this.spectators) {
      const bounce = Math.abs(Math.sin(now + sp.phase)) * cheerAmp;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.roundRect(sp.x - 8, sp.y - bounce, 16, 18, 4);
      ctx.fill();
      ctx.fillStyle = '#0d121a';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y - 6 - bounce, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Courtside Sponsor Perimeter Boards
    const boardY = 446;
    ctx.fillStyle = '#0f1620';
    ctx.fillRect(28, boardY, WORLD.WIDTH - 56, 48);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, boardY, WORLD.WIDTH - 56, 48);

    // Subtle courtside signage accents
    ctx.fillStyle = '#e63946';
    ctx.fillRect(72, boardY + 10, 8, 28);
    ctx.fillStyle = 'rgba(245, 247, 250, 0.55)';
    ctx.font = 'italic 900 15px "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('IGNITE ARENA CHAMPIONSHIP', 90, boardY + 30);

    ctx.fillStyle = '#ffb703';
    ctx.textAlign = 'right';
    ctx.fillText('HIGH SCHOOL', WORLD.NET_X - 26, boardY + 30);
    ctx.textAlign = 'left';
    ctx.fillText('PRO VOLLEY', WORLD.NET_X + 26, boardY + 30);

    ctx.fillStyle = '#1d8cf8';
    ctx.fillRect(WORLD.WIDTH - 80, boardY + 10, 8, 28);
    ctx.fillStyle = 'rgba(245, 247, 250, 0.55)';
    ctx.textAlign = 'right';
    ctx.fillText('ALL JAPAN TOURNAMENT', WORLD.WIDTH - 90, boardY + 30);
  }

  _drawHardwoodCourt(ctx) {
    // Outer Sub-floor Apron (Warm Maple Wood)
    const woodGrad = ctx.createLinearGradient(0, 494, 0, WORLD.HEIGHT + 20);
    woodGrad.addColorStop(0, '#b57435');
    woodGrad.addColorStop(0.35, '#cf8b46');
    woodGrad.addColorStop(1, '#9e6128');
    ctx.fillStyle = woodGrad;
    ctx.fillRect(-20, 494, WORLD.WIDTH + 40, WORLD.HEIGHT - 474);

    // Subtle horizontal hardwood plank lines
    ctx.strokeStyle = 'rgba(85, 44, 12, 0.22)';
    ctx.lineWidth = 1;
    for (let y = 508; y < WORLD.HEIGHT; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD.WIDTH, y);
      ctx.stroke();
    }

    // 3D Perspective Main Inner Volleyball Court Trapezoid (Vermilion-Teracotta Sport Surface)
    const topY = 532;
    const botY = 668;
    const topLeft = 112;
    const topRight = WORLD.WIDTH - 112;
    const botLeft = 36;
    const botRight = WORLD.WIDTH - 36;

    const courtGrad = ctx.createLinearGradient(0, topY, 0, botY);
    courtGrad.addColorStop(0, '#c94926');
    courtGrad.addColorStop(0.5, '#dd552f');
    courtGrad.addColorStop(1, '#b83f1e');
    ctx.fillStyle = courtGrad;

    ctx.beginPath();
    ctx.moveTo(topLeft, topY);
    ctx.lineTo(topRight, topY);
    ctx.lineTo(botRight, botY);
    ctx.lineTo(botLeft, botY);
    ctx.closePath();
    ctx.fill();

    // Specular overhead stadium light sheen on court floor
    const sheenGrad = ctx.createRadialGradient(WORLD.NET_X, 585, 30, WORLD.NET_X, 585, 480);
    sheenGrad.addColorStop(0, 'rgba(255, 240, 200, 0.16)');
    sheenGrad.addColorStop(1, 'rgba(255, 240, 200, 0)');
    ctx.fillStyle = sheenGrad;
    ctx.fill();

    // Crisp White Court Boundary Lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Center Line (under net)
    ctx.beginPath();
    ctx.moveTo(WORLD.NET_X, topY);
    ctx.lineTo(WORLD.NET_X, botY);
    ctx.stroke();

    // 3-Meter Attack Lines (Left & Right)
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(WORLD.NET_X - 175, topY);
    ctx.lineTo(WORLD.NET_X - 205, botY);
    ctx.moveTo(WORLD.NET_X + 175, topY);
    ctx.lineTo(WORLD.NET_X + 205, botY);
    ctx.stroke();
  }

  _drawFloorShadows(ctx, state) {
    // Player shadows
    for (const p of [state.leftPlayer, state.rightPlayer]) {
      const altitude = Math.max(0, WORLD.FLOOR_Y - p.feetY);
      const scale = Math.max(0.42, 1 - altitude / 420);
      const width = (p.state === 'dive' ? 54 : 34) * scale;
      ctx.fillStyle = `rgba(15, 10, 6, ${0.38 * scale})`;
      ctx.beginPath();
      ctx.ellipse(p.x, WORLD.FLOOR_Y + 4, width, 9 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ball landing shadow (essential visual cue for reading trajectory!)
    const ball = state.ball;
    const ballAlt = Math.max(0, WORLD.FLOOR_Y - ball.y);
    const bScale = Math.max(0.28, 1 - ballAlt / 620);
    ctx.fillStyle = `rgba(15, 10, 6, ${0.44 * bScale})`;
    ctx.beginPath();
    ctx.ellipse(ball.x, WORLD.FLOOR_Y + 4, 26 * bScale, 7.5 * bScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawFloorRings(ctx, effects) {
    for (const r of effects.rings) {
      if (!r.isFloor) continue;
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.5 * alpha;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  _drawAthlete(ctx, player, primaryColor, darkColor, rally) {
    const char = player.char;
    const x = player.x;
    const feetY = player.feetY;
    const dir = player.facing;

    ctx.save();
    ctx.translate(x, feetY);

    // Squash & stretch on jump/land
    ctx.scale(1 / Math.sqrt(player.squash), player.squash);

    // Body tilt / rotation for run, spike, or horizontal diving dig!
    let bodyTilt = 0;
    if (player.state === 'dive') {
      ctx.translate(0, -18);
      bodyTilt = player.diveDir * 1.24; // ~71 deg full horizontal lunge!
    } else if (player.state === 'recover') {
      ctx.translate(0, -10);
      bodyTilt = dir * 0.55;
    } else if (!player.onGround) {
      bodyTilt = player.swingTimer > 0 ? dir * 0.26 : -dir * 0.14;
    } else {
      bodyTilt = (player.vx / char.moveSpeed) * 0.18;
    }
    ctx.rotate(bodyTilt);

    // Leg / Stride calculation
    const stride = player.onGround && Math.abs(player.vx) > 30
      ? Math.sin(player.animPhase * 4.5) * 13
      : !player.onGround
        ? -7
        : 0;

    // Back Leg
    this._drawLimbLeg(ctx, -dir * 6 - stride * 0.7, -30, -dir * 8 - stride, 0, darkColor);
    // Front Leg
    this._drawLimbLeg(ctx, dir * 6 + stride * 0.7, -30, dir * 8 + stride, 0, primaryColor);

    // Shorts
    ctx.fillStyle = '#141a24';
    ctx.beginPath();
    ctx.roundRect(-14, -40, 28, 16, 5);
    ctx.fill();

    // Jersey Torso
    const torsoGrad = ctx.createLinearGradient(0, -76, 0, -36);
    torsoGrad.addColorStop(0, primaryColor);
    torsoGrad.addColorStop(1, darkColor);
    ctx.fillStyle = torsoGrad;
    ctx.beginPath();
    ctx.roundRect(-16, -75, 32, 39, 8);
    ctx.fill();

    // Collar & Side Trim
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, -74);
    ctx.lineTo(0, -67);
    ctx.lineTo(7, -74);
    ctx.stroke();

    // Jersey Number
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 15px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(char.number, 0, -50);

    // Neck & Head
    ctx.fillStyle = '#f6c7a1';
    ctx.fillRect(-5, -82, 10, 9);
    ctx.beginPath();
    ctx.arc(0, -93, 15.5, 0, Math.PI * 2);
    ctx.fill();

    // Determined Anime Eyes
    const eyeX = dir * 6.5;
    ctx.fillStyle = '#11161f';
    ctx.beginPath();
    ctx.arc(eyeX, -93, 2.3, 0, Math.PI * 2);
    ctx.fill();
    // Eyebrow
    ctx.strokeStyle = '#11161f';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(eyeX - dir * 4, -98);
    ctx.lineTo(eyeX + dir * 4, -96.5);
    ctx.stroke();

    // Anime Hair Silhouette
    ctx.fillStyle = char.hairColor;
    ctx.beginPath();
    if (char.hairStyle === 'spiky') {
      ctx.moveTo(-16, -95);
      ctx.lineTo(-19, -108);
      ctx.lineTo(-8, -106);
      ctx.lineTo(-3, -116);
      ctx.lineTo(5, -108);
      ctx.lineTo(14, -114);
      ctx.lineTo(17, -96);
      ctx.arc(0, -96, 16, 0, Math.PI, true);
    } else if (char.hairStyle === 'swept') {
      ctx.moveTo(-16, -95);
      ctx.lineTo(-24 * dir, -109);
      ctx.lineTo(-10 * dir, -113);
      ctx.lineTo(15 * dir, -105);
      ctx.arc(0, -96, 16, 0, Math.PI, true);
    } else if (char.hairStyle === 'short') {
      ctx.arc(0, -96, 16.5, Math.PI * 0.95, Math.PI * 2.05);
    } else {
      ctx.moveTo(-16, -94);
      ctx.quadraticCurveTo(0, -117, 17, -94);
      ctx.lineTo(12, -102);
      ctx.lineTo(-12, -102);
    }
    ctx.closePath();
    ctx.fill();

    // Headband + Fluttering Ribbon Tails!
    ctx.strokeStyle = char.headbandColor;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-15.5, -99);
    ctx.lineTo(15.5, -99);
    ctx.stroke();

    const flutter = Math.sin(player.animPhase * 5) * 4 - (player.vx * 0.015);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-dir * 15, -99);
    ctx.quadraticCurveTo(-dir * 24, -102 + flutter, -dir * 30, -95 + flutter);
    ctx.stroke();

    // Dynamic Volleyball Arms (Spike Swing / Dive Reach / Ready Bump)
    ctx.strokeStyle = '#f6c7a1';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (player.state === 'dive') {
      // Outstretched heroic digging arm!
      ctx.moveTo(dir * 6, -68);
      ctx.lineTo(dir * 26, -94);
    } else if (player.swingTimer > 0) {
      // High-speed overhead spike follow-through!
      const prog = 1 - player.swingTimer / 0.22;
      const swingAng = -2.2 + prog * 2.7;
      ctx.moveTo(dir * 4, -68);
      ctx.lineTo(dir * 4 + Math.cos(swingAng) * dir * 32, -68 + Math.sin(swingAng) * 32);
    } else if (!player.onGround) {
      // Cocked back in mid-air ready to smash!
      ctx.moveTo(dir * 4, -68);
      ctx.lineTo(-dir * 10, -96);
      ctx.moveTo(dir * 6, -68);
      ctx.lineTo(dir * 20, -88);
    } else {
      // Ready receive posture
      const armBob = Math.sin(player.animPhase * 4) * 3;
      ctx.moveTo(dir * 4, -66);
      ctx.lineTo(dir * 19, -49 + armBob);
    }
    ctx.stroke();

    ctx.restore();

    // Subtle 3-Touch Counter Pips under active team's feet
    if (rally.touchSide === player.side && rally.touchCount > 0) {
      const pipY = WORLD.FLOOR_Y + 20;
      for (let i = 1; i <= WORLD.MAX_TOUCHES; i++) {
        ctx.fillStyle = i <= rally.touchCount
          ? (rally.touchCount === 3 ? '#ffb703' : primaryColor)
          : 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.arc(x - 14 + (i - 1) * 14, pipY, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _drawLimbLeg(ctx, hipX, hipY, footX, footY, shoeColor) {
    // Calf / Knee Pad
    ctx.strokeStyle = '#f6c7a1';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(footX, footY - 5);
    ctx.stroke();

    // Black Knee Pad
    const midX = (hipX + footX) * 0.5;
    const midY = (hipY + footY - 5) * 0.5;
    ctx.strokeStyle = '#18202c';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(midX - 0.5, midY - 3);
    ctx.lineTo(midX + 0.5, midY + 3);
    ctx.stroke();

    // High-top Volleyball Sneaker
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(footX - 8, footY - 8, 17, 8, 3);
    ctx.fill();
    ctx.fillStyle = shoeColor;
    ctx.fillRect(footX - 6, footY - 5, 13, 3);
  }

  _drawNet(ctx, net) {
    const x = WORLD.NET_X;
    const topY = WORLD.NET_TOP_Y;
    const botY = WORLD.FLOOR_Y + 8;
    const bend = net.bendX;

    // Padded Steel Net Post
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 6, topY - 8, 12, botY - topY + 14);
    ctx.fillStyle = '#e63946';
    ctx.fillRect(x - 7, botY - 95, 14, 95); // Safety pole padding

    // Net Mesh (curved slightly when ball hits net!)
    ctx.save();
    ctx.strokeStyle = 'rgba(235, 242, 250, 0.48)';
    ctx.lineWidth = 1.4;
    const meshBottom = botY - 36;
    const rows = 10;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const y = topY + (meshBottom - topY) * t;
      const offset = Math.sin(t * Math.PI) * bend;
      ctx.beginPath();
      ctx.moveTo(x - 5 + offset, y);
      ctx.lineTo(x + 5 + offset, y);
      ctx.stroke();
    }

    // Main Vertical Net Profile + Top White Canvas Tape
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, topY);
    ctx.quadraticCurveTo(x + bend, (topY + meshBottom) * 0.5, x, meshBottom);
    ctx.stroke();

    // Red-and-White Antenna Rod above Net Tape
    for (let seg = 0; seg < 6; seg++) {
      ctx.fillStyle = seg % 2 === 0 ? '#ffffff' : '#e63946';
      ctx.fillRect(x - 2, topY - 36 + seg * 6, 4, 6);
    }

    // Crisp Top White Net Tape Cap
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(x - 8 + bend * 0.15, topY - 5, 16, 14, 4);
    ctx.fill();
    ctx.restore();
  }

  _drawBall(ctx, ball, effects) {
    // 1) Aerodynamic Afterimage Ribbon Trail
    if (ball.trail.length > 1 && !ball.heldBy) {
      for (let i = 0; i < ball.trail.length; i++) {
        const pt = ball.trail[i];
        const frac = (i + 1) / ball.trail.length;
        const r = ball.radius * (0.38 + frac * 0.56);
        let color = `rgba(255, 255, 255, ${frac * 0.16})`;
        if (ball.powerLevel >= 2) {
          color = `rgba(230, 57, 70, ${frac * 0.42})`;
        } else if (ball.powerLevel === 1) {
          color = `rgba(255, 183, 3, ${frac * 0.34})`;
        }
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Slight vibration during hit-stop freeze frame!
    const vibX = effects.hitStopTimer > 0 ? (Math.random() - 0.5) * 7 : 0;
    const vibY = effects.hitStopTimer > 0 ? (Math.random() - 0.5) * 7 : 0;
    const bx = ball.x + vibX;
    const by = ball.y + vibY;
    const r = ball.radius;

    ctx.save();
    ctx.translate(bx, by);

    // Power Aura Rim on Heavy Spikes
    if (ball.powerLevel >= 1 && !ball.heldBy) {
      ctx.strokeStyle = ball.powerLevel >= 2 ? 'rgba(230, 57, 70, 0.75)' : 'rgba(255, 183, 3, 0.65)';
      ctx.lineWidth = ball.powerLevel >= 2 ? 5 : 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(ball.angle);

    // Clip to Volleyball Sphere
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    // Base Off-White Leather
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-r, -r, r * 2, r * 2);

    // Iconic Swirl Panel 1 (Championship Amber Gold)
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(-r * 0.35, -r * 0.25, r * 0.95, -0.4, 1.35);
    ctx.lineTo(-r, -r);
    ctx.closePath();
    ctx.fill();

    // Iconic Swirl Panel 2 (Deep Pro Cobalt Blue)
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.arc(r * 0.38, r * 0.32, r * 0.92, 1.6, 3.3);
    ctx.lineTo(r, r);
    ctx.closePath();
    ctx.fill();

    // Panel Seam Curves
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-r * 0.4, 0, r * 1.05, -0.9, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.4, 0, r * 1.05, Math.PI - 0.9, Math.PI + 0.9);
    ctx.stroke();

    ctx.restore();

    // 3D Spherical Shading & Rim Highlight (unrotated)
    ctx.save();
    ctx.translate(bx, by);
    const shadeGrad = ctx.createRadialGradient(-r * 0.32, -r * 0.35, r * 0.15, 0, 0, r);
    shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
    shadeGrad.addColorStop(0.6, 'rgba(255, 255, 255, 0)');
    shadeGrad.addColorStop(1, 'rgba(10, 15, 28, 0.38)');
    ctx.fillStyle = shadeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  _drawEffectsOverlay(ctx, effects) {
    // Aerial shockwave rings
    for (const r of effects.rings) {
      if (r.isFloor) continue;
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 4 * alpha;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Dust & spark particles
    for (const p of effects.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Directional Anime Speed Lines Flash on Power Spikes!
    if (effects.speedLineFlash > 0) {
      ctx.save();
      ctx.translate(WORLD.WIDTH * 0.5, WORLD.HEIGHT * 0.5);
      ctx.rotate(effects.speedLineAngle);
      ctx.strokeStyle = effects.speedLineColor;
      for (const line of effects.speedLines) {
        ctx.globalAlpha = effects.speedLineFlash * line.alpha;
        ctx.lineWidth = line.width;
        ctx.beginPath();
        ctx.moveTo(line.offsetX - line.length * 0.5, line.offsetY);
        ctx.lineTo(line.offsetX + line.length * 0.5, line.offsetY);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // Dynamic Sports Anime Katakana / English Callouts
    for (const c of effects.callouts) {
      const progress = 1 - c.life / c.maxLife;
      const popScale = progress < 0.16 ? 0.65 + (progress / 0.16) * 0.48 : 1.13 - progress * 0.15;
      const alpha = c.life < 0.2 ? c.life / 0.2 : 1;

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(-0.07);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = Math.max(0, alpha);

      ctx.font = 'italic 900 30px "Hiragino Kaku Gothic StdN", "Noto Sans JP", "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#0b0f17';
      ctx.strokeText(c.jpText, 0, 0);
      ctx.fillStyle = c.color;
      ctx.fillText(c.jpText, 0, 0);

      if (c.subText) {
        ctx.font = 'italic 900 13px "Arial Black", sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeText(c.subText, 0, 18);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(c.subText, 0, 18);
      }

      ctx.restore();
    }
  }

  _drawCourtPrompts(ctx, state) {
    // High-altitude Off-Screen Ball Indicator
    if (state.ball.y + state.ball.radius < 0) {
      const markerX = Math.max(40, Math.min(WORLD.WIDTH - 40, state.ball.x));
      const heightM = Math.ceil(Math.abs(state.ball.y) / 45);
      ctx.save();
      ctx.translate(markerX, 24);
      ctx.fillStyle = '#ffb703';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(11, 2);
      ctx.lineTo(-11, 2);
      ctx.closePath();
      ctx.fill();
      ctx.font = '900 12px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${heightM}m`, 0, 16);
      ctx.restore();
    }

    // Serve Prompt Banner above Server
    if (state.phase === 'SERVE' && state.ball.heldBy) {
      const isLeft = state.ball.heldBy === 'left';
      const isHumanServer = isLeft || state.mode === '2p';
      if (isHumanServer) {
        const server = isLeft ? state.leftPlayer : state.rightPlayer;
        const promptY = server.feetY - 135 + Math.sin(performance.now() * 0.007) * 4;

        ctx.save();
        ctx.translate(server.x, promptY);
        ctx.fillStyle = 'rgba(13, 18, 26, 0.86)';
        ctx.strokeStyle = isLeft ? '#e63946' : '#1d8cf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-92, -24, 184, 34, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f5f7fa';
        ctx.font = '800 12px "Hiragino Sans", "Noto Sans JP", sans-serif';
        ctx.textAlign = 'center';
        const hint = state.mode === '2p'
          ? (isLeft ? 'サーブ: [F] / [W]→[F]' : 'サーブ: [Enter] / [↑]→[Enter]')
          : 'サーブ: アタック / ジャンプ→強打';
        ctx.fillText(hint, 0, -3);
        ctx.restore();
      }
    }
  }
}
