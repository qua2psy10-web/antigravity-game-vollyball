/**
 * IGNITE VOLLEY - High-Detail Indoor Championship Arena & Articulated Anime Athlete Renderer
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
    const colors = ['#334155', '#475569', '#991b1b', '#1e40af', '#b45309', '#3f4d63', '#e2e8f0'];
    for (let row = 0; row < 3; row++) {
      const y = 398 - row * 30;
      for (let x = 70; x < WORLD.WIDTH - 65; x += 26) {
        if (x > 570 && x < 710 && row === 2) continue;
        list.push({
          x: x + (row % 2) * 11,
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
    const cam = effects.getCameraTransform();

    ctx.save();
    ctx.clearRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    // Apply clamped Dynamic Camera Zoom + Screen Shake
    if (cam.zoom > 1.001) {
      const z = cam.zoom;
      const rawTx = WORLD.WIDTH * 0.5 - cam.focusX * z;
      const rawTy = WORLD.HEIGHT * 0.5 - cam.focusY * z;
      const minTx = WORLD.WIDTH * (1 - z);
      const minTy = WORLD.HEIGHT * (1 - z);
      const tx = Math.max(minTx, Math.min(0, rawTx));
      const ty = Math.max(minTy, Math.min(0, rawTy));
      ctx.translate(tx + cam.shakeX, ty + cam.shakeY);
      ctx.scale(z, z);
    } else {
      ctx.translate(cam.shakeX, cam.shakeY);
    }

    this._drawArenaBackground(ctx, effects);
    this._drawHardwoodCourt(ctx);
    this._drawFloorShadowsAndMarkers(ctx, state);
    this._drawFloorRings(ctx, effects);

    // Draw Toss Sweet-Spot Ring behind players/ball when a 2nd-touch set is up!
    this._drawTossTargetRing(ctx, state.rally);

    // Draw Left & Right Teams (draw back/partner slot first, then human main player on top!)
    const drawTeamSorted = (team, primary, secondary, accent) => {
      const ordered = [...team].sort((a, b) => (a.isHuman ? 1 : 0) - (b.isHuman ? 1 : 0));
      for (const p of ordered) {
        this._drawAthlete(ctx, p, primary, secondary, accent, state);
      }
    };

    drawTeamSorted(state.leftTeam, '#e63946', '#9e1c28', '#ffd166');
    drawTeamSorted(state.rightTeam, '#1d8cf8', '#13549c', '#7dd3fc');

    // Draw Team 3-Touch Pips cleanly near court apron
    this._drawTeamTouchPips(ctx, state.rally);

    // Draw Net with spring mesh diamonds
    this._drawNet(ctx, state.net);

    // Draw Ball trail & rotating 3-panel volleyball
    this._drawBall(ctx, state.ball, effects);

    // Draw aerial rings, sparks, speed lines & anime katakana callouts
    this._drawEffectsOverlay(ctx, effects);

    // Draw Serve Prompts & Offscreen Ball Altitude Marker
    this._drawCourtPrompts(ctx, state);

    ctx.restore();

    // Unzoomed HUD-layer Live Broadcast Commentary Ticker at bottom-center of court
    this._drawCommentaryTicker(ctx, effects);
  }

  _drawArenaBackground(ctx, effects) {
    // Deep stadium ceiling gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 465);
    skyGrad.addColorStop(0, '#080c12');
    skyGrad.addColorStop(0.5, '#121a26');
    skyGrad.addColorStop(1, '#1a2536');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-30, -30, WORLD.WIDTH + 60, 500);

    // Steel roof trusses & catwalk
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.lineWidth = 3;
    for (let x = 60; x < WORLD.WIDTH; x += 150) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 75, 86);
      ctx.lineTo(x + 150, 0);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, 86);
    ctx.lineTo(WORLD.WIDTH, 86);
    ctx.stroke();

    // Stadium Halogen Spotlights + Volumetric Light Cones
    const lampPositions = [195, 470, 810, 1085];
    for (const lx of lampPositions) {
      const coneGrad = ctx.createLinearGradient(lx, 72, lx, 545);
      coneGrad.addColorStop(0, 'rgba(255, 228, 172, 0.15)');
      coneGrad.addColorStop(1, 'rgba(255, 228, 172, 0)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(lx - 22, 74);
      ctx.lineTo(lx + 22, 74);
      ctx.lineTo(lx + 195, 545);
      ctx.lineTo(lx - 195, 545);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#273244';
      ctx.fillRect(lx - 25, 64, 50, 12);
      ctx.fillStyle = '#fff5d6';
      ctx.fillRect(lx - 19, 74, 38, 5);
    }

    // Upper Balcony Railing & Championship School Cheer Banners (横断幕!)
    ctx.fillStyle = '#0f1621';
    ctx.fillRect(0, 266, WORLD.WIDTH, 208);

    // Left Team Cheer Banner ("一球入魂 / 飛翔")
    this._drawSchoolBanner(ctx, 130, 274, 210, 30, '#881320', '#ffb703', '一球入魂・飛翔');
    // Center Championship Banner
    this._drawSchoolBanner(ctx, 515, 272, 250, 32, '#162030', '#f8fafc', '全国アリーナ選手権');
    // Right Team Cheer Banner ("常勝無敗 / 疾風迅雷")
    this._drawSchoolBanner(ctx, 940, 274, 210, 30, '#0f3878', '#7dd3fc', '常勝・疾風迅雷');

    // Tiered Bleacher Rows
    for (let r = 0; r < 4; r++) {
      ctx.fillStyle = r % 2 === 0 ? '#161f2e' : '#121a27';
      ctx.fillRect(36, 320 + r * 30, WORLD.WIDTH - 72, 25);
    }

    // Spectators (cheering wave on big plays!)
    const cheerAmp = effects.crowdCheerTimer > 0 ? 7 : 0.9;
    const now = performance.now() * 0.013;
    for (const sp of this.spectators) {
      const bounce = Math.abs(Math.sin(now + sp.phase)) * cheerAmp;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.roundRect(sp.x - 7.5, sp.y - bounce, 15, 17, 4);
      ctx.fill();
      ctx.fillStyle = '#0c1118';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y - 5.5 - bounce, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Animated Digital LED Courtside Perimeter Boards!
    const boardY = 446;
    ctx.fillStyle = '#0b1018';
    ctx.fillRect(28, boardY, WORLD.WIDTH - 56, 48);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, boardY, WORLD.WIDTH - 56, 48);

    const isFlashingLed = effects.ledBannerTimer > 0;
    const pulse = isFlashingLed ? 0.78 + Math.sin(performance.now() * 0.025) * 0.22 : 0.65;

    ctx.fillStyle = '#e63946';
    ctx.fillRect(68, boardY + 10, 8, 28);
    ctx.fillStyle = isFlashingLed ? effects.ledBannerColor : 'rgba(245, 247, 250, 0.62)';
    ctx.globalAlpha = pulse;
    ctx.font = 'italic 900 15px "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(effects.ledBannerText, 88, boardY + 30, 260);

    ctx.fillStyle = '#ffb703';
    ctx.textAlign = 'right';
    ctx.fillText('2v2 COMBO', WORLD.NET_X - 28, boardY + 30);
    ctx.textAlign = 'left';
    ctx.fillText('IRON BLOCK', WORLD.NET_X + 28, boardY + 30);

    ctx.fillStyle = isFlashingLed ? effects.ledBannerColor : 'rgba(245, 247, 250, 0.62)';
    ctx.textAlign = 'right';
    ctx.fillText(isFlashingLed ? effects.ledBannerText : 'ALL JAPAN VOLLEYBALL', WORLD.WIDTH - 88, boardY + 30, 260);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#1d8cf8';
    ctx.fillRect(WORLD.WIDTH - 76, boardY + 10, 8, 28);
  }

  _drawSchoolBanner(ctx, x, y, w, h, bgColor, textColor, label) {
    ctx.fillStyle = bgColor;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.font = '900 13px "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w * 0.5, y + h * 0.68);
  }

  _drawHardwoodCourt(ctx) {
    // Warm Polished Maple Hardwood Apron
    const woodGrad = ctx.createLinearGradient(0, 494, 0, WORLD.HEIGHT + 20);
    woodGrad.addColorStop(0, '#b57435');
    woodGrad.addColorStop(0.35, '#d28f4a');
    woodGrad.addColorStop(1, '#9b5e25');
    ctx.fillStyle = woodGrad;
    ctx.fillRect(-30, 494, WORLD.WIDTH + 60, WORLD.HEIGHT - 470);

    // Hardwood plank seams
    ctx.strokeStyle = 'rgba(82, 42, 10, 0.22)';
    ctx.lineWidth = 1;
    for (let y = 508; y < WORLD.HEIGHT; y += 15) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD.WIDTH, y);
      ctx.stroke();
    }

    // Main Inner Court Trapezoid (Aligned so at FLOOR_Y=632, baselines sit at COURT_LEFT=104 and COURT_RIGHT=1176!)
    const topY = 530;
    const botY = 670;
    const topLeft = 148;
    const topRight = WORLD.WIDTH - 148;
    const botLeft = 88;
    const botRight = WORLD.WIDTH - 88;

    const courtGrad = ctx.createLinearGradient(0, topY, 0, botY);
    courtGrad.addColorStop(0, '#c84825');
    courtGrad.addColorStop(0.5, '#df5730');
    courtGrad.addColorStop(1, '#b63e1d');
    ctx.fillStyle = courtGrad;

    ctx.beginPath();
    ctx.moveTo(topLeft, topY);
    ctx.lineTo(topRight, topY);
    ctx.lineTo(botRight, botY);
    ctx.lineTo(botLeft, botY);
    ctx.closePath();
    ctx.fill();

    // Slightly brighter Front-Zone (3m Attack Zone) highlight
    ctx.fillStyle = 'rgba(255, 215, 165, 0.08)';
    ctx.beginPath();
    ctx.moveTo(WORLD.NET_X - 175, topY);
    ctx.lineTo(WORLD.NET_X + 175, topY);
    ctx.lineTo(WORLD.NET_X + 205, botY);
    ctx.lineTo(WORLD.NET_X - 205, botY);
    ctx.closePath();
    ctx.fill();

    // Overhead spotlight floor reflection
    const sheenGrad = ctx.createRadialGradient(WORLD.NET_X, 585, 30, WORLD.NET_X, 585, 500);
    sheenGrad.addColorStop(0, 'rgba(255, 242, 205, 0.16)');
    sheenGrad.addColorStop(1, 'rgba(255, 242, 205, 0)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(30, topY, WORLD.WIDTH - 60, botY - topY);

    // Crisp White Boundary Lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(topLeft, topY);
    ctx.lineTo(topRight, topY);
    ctx.lineTo(botRight, botY);
    ctx.lineTo(botLeft, botY);
    ctx.closePath();
    ctx.stroke();

    // Center Line & 3m Attack Lines
    ctx.beginPath();
    ctx.moveTo(WORLD.NET_X, topY);
    ctx.lineTo(WORLD.NET_X, botY);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(WORLD.NET_X - 175, topY);
    ctx.lineTo(WORLD.NET_X - 205, botY);
    ctx.moveTo(WORLD.NET_X + 175, topY);
    ctx.lineTo(WORLD.NET_X + 205, botY);
    ctx.stroke();
  }

  _drawFloorShadowsAndMarkers(ctx, state) {
    const allPlayers = [...state.leftTeam, ...state.rightTeam];
    for (const p of allPlayers) {
      const altitude = Math.max(0, WORLD.FLOOR_Y - p.feetY);
      const scale = Math.max(0.4, 1 - altitude / 430);
      const width = (p.state === 'dive' ? 56 : 35) * scale * (p.char.bodyScale || 1);

      // Human Controlled Athlete Floor Ring (so you ALWAYS spot yourself immediately in 2v2!)
      if (p.isHuman && state.phase !== 'DEMO') {
        const ringColor = p.side === 'left' ? '#ffb703' : '#38bdf8';
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(p.x, WORLD.FLOOR_Y + 4, 34, 10.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = `rgba(15, 10, 6, ${0.4 * scale})`;
      ctx.beginPath();
      ctx.ellipse(p.x, WORLD.FLOOR_Y + 4, width, 9 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ball shadow
    const ball = state.ball;
    const ballAlt = Math.max(0, WORLD.FLOOR_Y - ball.y);
    const bScale = Math.max(0.26, 1 - ballAlt / 620);
    ctx.fillStyle = `rgba(12, 8, 4, ${0.46 * bScale})`;
    ctx.beginPath();
    ctx.ellipse(ball.x, WORLD.FLOOR_Y + 4, 27 * bScale, 8 * bScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawTossTargetRing(ctx, rally) {
    const target = rally.tossTarget;
    if (!target || target.timer <= 0) return;

    const pulse = 1 + Math.sin(performance.now() * 0.015) * 0.1;
    const r = 34 * pulse;
    const color = target.side === 'left' ? '#ffb703' : '#38bdf8';

    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = color;
    ctx.globalAlpha = 0.13;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.85;
    ctx.font = 'italic 900 11px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText('SPIKE!', 0, -r - 6);
    ctx.restore();
  }

  _drawFloorRings(ctx, effects) {
    for (const r of effects.rings) {
      if (!r.isFloor) continue;
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.8 * alpha;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  _drawTeamTouchPips(ctx, rally) {
    if (!rally.touchSide || rally.touchCount <= 0) return;
    const isLeft = rally.touchSide === 'left';
    const baseX = isLeft ? WORLD.NET_X - 95 : WORLD.NET_X + 95;
    const pipY = WORLD.FLOOR_Y + 24;
    const activeColor = rally.touchCount === 3 ? '#ffb703' : isLeft ? '#e63946' : '#1d8cf8';

    for (let i = 1; i <= WORLD.MAX_TOUCHES; i++) {
      ctx.fillStyle = i <= rally.touchCount ? activeColor : 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(baseX - 15 + (i - 1) * 15, pipY, 4.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawAthlete(ctx, player, primaryColor, darkColor, trimColor, state) {
    const char = player.char;
    const bScale = char.bodyScale || 1;
    const x = player.x;
    const feetY = player.feetY;
    const dir = player.facing;
    const isPartner = !player.isHuman && state.phase !== 'DEMO' && state.teamSize === 2 && player.side === 'left';

    ctx.save();
    ctx.translate(x, feetY);
    ctx.scale(bScale / Math.sqrt(player.squash), bScale * player.squash);

    let bodyTilt = 0;
    if (player.state === 'dive') {
      ctx.translate(0, -18);
      bodyTilt = player.diveDir * 1.24;
    } else if (player.state === 'recover') {
      ctx.translate(0, -10);
      bodyTilt = dir * 0.52;
    } else if (player.isBlocking) {
      bodyTilt = dir * 0.06; // Tall vertical iron-wall posture!
    } else if (!player.onGround) {
      bodyTilt = player.swingTimer > 0 ? dir * 0.28 : -dir * 0.14;
    } else {
      bodyTilt = (player.vx / char.moveSpeed) * 0.19;
    }
    ctx.rotate(bodyTilt);

    const skin = char.skinColor || '#f6c7a1';
    const stride = player.onGround && Math.abs(player.vx) > 28
      ? Math.sin(player.animPhase * 4.6) * 14
      : !player.onGround
        ? (player.isBlocking ? -2 : -8)
        : 0;

    // Articulated Back & Front Legs
    this._drawArticulatedLeg(ctx, -dir * 6, -34, -dir * 8 - stride, 0, darkColor, skin, dir);
    this._drawArticulatedLeg(ctx, dir * 6, -34, dir * 8 + stride, 0, primaryColor, skin, dir);

    // Athletic Shorts with side trim
    ctx.fillStyle = '#121822';
    ctx.beginPath();
    ctx.roundRect(-15, -42, 30, 17, 5);
    ctx.fill();
    ctx.fillStyle = trimColor;
    ctx.fillRect(dir * 9, -41, 3, 14);

    // Back Arm (drawn behind torso)
    this._drawBackArm(ctx, player, dir, skin);

    // Jersey Torso (Partner wears complementary libero/setter vest accent so roles read clearly!)
    const jerseyTop = isPartner ? '#f8fafc' : primaryColor;
    const jerseyBot = isPartner ? '#cbd5e1' : darkColor;
    const numberColor = isPartner ? '#b91c1c' : '#ffffff';

    const torsoGrad = ctx.createLinearGradient(0, -78, 0, -36);
    torsoGrad.addColorStop(0, jerseyTop);
    torsoGrad.addColorStop(1, jerseyBot);
    ctx.fillStyle = torsoGrad;
    ctx.beginPath();
    ctx.roundRect(-16.5, -77, 33, 41, 8);
    ctx.fill();

    // Diagonal Sport Chest Stripe
    ctx.fillStyle = isPartner ? primaryColor : trimColor;
    ctx.beginPath();
    ctx.moveTo(-16, -63);
    ctx.lineTo(16, -70);
    ctx.lineTo(16, -65);
    ctx.lineTo(-16, -58);
    ctx.closePath();
    ctx.fill();

    // V-Neck Collar
    ctx.strokeStyle = isPartner ? primaryColor : '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-7.5, -76);
    ctx.lineTo(0, -68);
    ctx.lineTo(7.5, -76);
    ctx.stroke();

    // Jersey Number
    ctx.fillStyle = numberColor;
    ctx.font = '900 15px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(char.number, 0, -49);

    // Neck & Expressive Anime Head
    ctx.fillStyle = skin;
    ctx.fillRect(-5, -84, 10, 9);
    ctx.beginPath();
    ctx.arc(0, -95, 16, 0, Math.PI * 2);
    ctx.fill();

    // Dynamic Anime Facial Expressions!
    this._drawFaceExpression(ctx, player, dir);

    // Character-Specific Hair Silhouette
    ctx.fillStyle = char.hairColor;
    ctx.beginPath();
    if (char.hairStyle === 'spiky') {
      ctx.moveTo(-16, -97);
      ctx.lineTo(-20, -111);
      ctx.lineTo(-9, -108);
      ctx.lineTo(-3, -119);
      ctx.lineTo(5, -110);
      ctx.lineTo(15, -117);
      ctx.lineTo(17, -98);
      ctx.arc(0, -98, 16.5, 0, Math.PI, true);
    } else if (char.hairStyle === 'swept') {
      ctx.moveTo(-16, -97);
      ctx.lineTo(-26 * dir, -111);
      ctx.lineTo(-11 * dir, -115);
      ctx.lineTo(16 * dir, -107);
      ctx.arc(0, -98, 16.5, 0, Math.PI, true);
    } else if (char.hairStyle === 'short') {
      ctx.arc(0, -98, 17, Math.PI * 0.94, Math.PI * 2.06);
    } else {
      ctx.moveTo(-16.5, -96);
      ctx.quadraticCurveTo(0, -120, 17.5, -96);
      ctx.lineTo(12, -104);
      ctx.lineTo(-12, -104);
    }
    ctx.closePath();
    ctx.fill();

    // Headband + Fluttering Tails
    ctx.strokeStyle = char.headbandColor;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-16, -101);
    ctx.lineTo(16, -101);
    ctx.stroke();

    const flutter = Math.sin(player.animPhase * 5.2) * 4.5 - player.vx * 0.016;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-dir * 15.5, -101);
    ctx.quadraticCurveTo(-dir * 25, -104 + flutter, -dir * 32, -97 + flutter);
    ctx.stroke();

    // Foreground Action Arm + Block Shield Visual
    this._drawFrontArmAndBlockWall(ctx, player, dir, skin, trimColor);

    ctx.restore();

    // Floating Player Role Badge (`▼ 1P` / `▼ 2P` + Live Aim Indicator!)
    if (state.phase !== 'DEMO') {
      if (player.isHuman) {
        const badgeY = feetY - 134 * bScale;
        const badgeColor = player.side === 'left' ? '#ffb703' : '#38bdf8';
        ctx.save();
        ctx.translate(x, badgeY);

        ctx.fillStyle = 'rgba(12, 16, 24, 0.85)';
        ctx.strokeStyle = badgeColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-20, -18, 40, 17, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = badgeColor;
        ctx.font = '900 11px "Arial Black", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(player.side === 'left' ? '1P' : '2P', 0, -5);

        // Downward pointer triangle
        ctx.beginPath();
        ctx.moveTo(-5, 1);
        ctx.lineTo(5, 1);
        ctx.lineTo(0, 7);
        ctx.closePath();
        ctx.fill();

        // Live Aerial Shot-Aim Preview Tag when jumping on offense!
        if (!player.onGround && !player.isBlocking && player.side === 'left' && state.liveAimLabel) {
          ctx.fillStyle = 'rgba(12, 16, 24, 0.88)';
          ctx.beginPath();
          ctx.roundRect(-34, -38, 68, 17, 4);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 10px "Hiragino Sans", "Noto Sans JP", sans-serif';
          ctx.fillText(state.liveAimLabel, 0, -26);
        }

        ctx.restore();
      } else if (isPartner) {
        const badgeY = feetY - 128 * bScale;
        ctx.save();
        ctx.translate(x, badgeY);
        ctx.fillStyle = 'rgba(12, 16, 24, 0.72)';
        ctx.beginPath();
        ctx.roundRect(-18, -14, 36, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '800 10px "Hiragino Sans", "Noto Sans JP", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('相棒', 0, -3);
        ctx.restore();
      }
    }
  }

  _drawArticulatedLeg(ctx, hipX, hipY, footX, footY, shoeColor, skinColor, dir) {
    const kneeX = (hipX + footX) * 0.5 + dir * 2.5;
    const kneeY = (hipY + footY - 6) * 0.5;

    ctx.strokeStyle = skinColor;
    ctx.lineWidth = 6.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, footY - 5);
    ctx.stroke();

    // Volleyball Knee Pad
    ctx.fillStyle = '#18202c';
    ctx.beginPath();
    ctx.roundRect(kneeX - 4.2, kneeY - 4.2, 8.4, 8.4, 2.5);
    ctx.fill();

    // Detailed High-Top Court Shoe
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(footX - 8.5, footY - 9, 18, 9, 3);
    ctx.fill();
    // Accent stripe & rubber gum sole
    ctx.fillStyle = shoeColor;
    ctx.fillRect(footX - 6.5, footY - 6, 13.5, 3);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(footX - 8, footY - 2, 17, 2);
  }

  _drawFaceExpression(ctx, player, dir) {
    const eyeX = dir * 6.5;
    const expr = player.state === 'celebrate' ? 'happy' : player.expression;

    if (expr === 'happy') {
      // Joyous curved ^ ^ victory eyes & big smile!
      ctx.strokeStyle = '#11161f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(eyeX, -95, 3.2, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();

      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.arc(dir * 5.5, -88.5, 3.5, 0, Math.PI);
      ctx.fill();
    } else if (expr === 'fierce') {
      // Fierce battle-shout eyes & open mouth ("ハァッ!!")
      ctx.fillStyle = '#11161f';
      ctx.beginPath();
      ctx.arc(eyeX, -95, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#11161f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(eyeX - dir * 4.5, -101);
      ctx.lineTo(eyeX + dir * 4.5, -98);
      ctx.stroke();

      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(dir * 6, -88, 3.2, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (expr === 'grit') {
      // Clenched grit teeth + flying sweat drop on dive!
      ctx.strokeStyle = '#11161f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(eyeX - 3, -96);
      ctx.lineTo(eyeX + 3, -94.5);
      ctx.lineTo(eyeX - 3, -93);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(dir * 3, -89.5, 6, 3);
      ctx.strokeRect(dir * 3, -89.5, 6, 3);

      // Sweat droplet
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-dir * 8, -98, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Determined standard anime eyes
      ctx.fillStyle = '#11161f';
      ctx.beginPath();
      ctx.arc(eyeX, -95, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#11161f';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(eyeX - dir * 4, -100);
      ctx.lineTo(eyeX + dir * 4, -98.5);
      ctx.stroke();
    }
  }

  _drawBackArm(ctx, player, dir, skinColor) {
    ctx.strokeStyle = skinColor;
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (player.isBlocking) {
      // Second raised block arm!
      ctx.moveTo(-dir * 5, -72);
      ctx.lineTo(dir * 6, -124);
    } else if (player.state === 'celebrate') {
      ctx.moveTo(-dir * 6, -72);
      ctx.lineTo(-dir * 16, -108);
    } else if (!player.onGround) {
      ctx.moveTo(-dir * 4, -70);
      ctx.lineTo(dir * 18, -90);
    } else {
      const swing = Math.sin(player.animPhase * 4.2) * 5;
      ctx.moveTo(-dir * 4, -68);
      ctx.lineTo(dir * 12, -52 - swing);
    }
    ctx.stroke();
  }

  _drawFrontArmAndBlockWall(ctx, player, dir, skinColor, trimColor) {
    ctx.strokeStyle = skinColor;
    ctx.lineWidth = 6.8;
    ctx.lineCap = 'round';
    ctx.beginPath();

    if (player.isBlocking) {
      // Tall overhead Iron-Wall Block arms!
      ctx.moveTo(dir * 6, -72);
      ctx.lineTo(dir * 16, -126);
      ctx.stroke();

      // Open Block Palms
      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.ellipse(dir * 16, -128, 5, 7, dir * 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Subtle Translucent Block Barrier Arc so players clearly read block height!
      ctx.strokeStyle = trimColor;
      ctx.globalAlpha = 0.58;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(dir * 22, -134);
      ctx.quadraticCurveTo(dir * 28, -95, dir * 21, -56);
      ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }

    if (player.state === 'celebrate') {
      ctx.moveTo(dir * 6, -72);
      ctx.lineTo(dir * 16, -112);
      ctx.stroke();
      return;
    }

    if (player.state === 'dive') {
      ctx.moveTo(dir * 6, -70);
      ctx.lineTo(dir * 28, -98);
      ctx.stroke();
      return;
    }

    if (player.swingTimer > 0) {
      const prog = 1 - player.swingTimer / 0.23;
      const swingAng = -2.25 + prog * 2.75;
      const handX = dir * 5 + Math.cos(swingAng) * dir * 34;
      const handY = -70 + Math.sin(swingAng) * 34;
      ctx.moveTo(dir * 5, -70);
      ctx.lineTo(handX, handY);
      ctx.stroke();

      // Whipping spike motion arc!
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(dir * 5, -70, 32, -1.9, -0.2);
      ctx.stroke();
      return;
    }

    if (!player.onGround) {
      // Cocked back bow-and-arrow spike windup!
      ctx.moveTo(dir * 4, -70);
      ctx.lineTo(-dir * 12, -92);
      ctx.lineTo(-dir * 16, -106);
      ctx.stroke();
      return;
    }

    const armBob = Math.sin(player.animPhase * 4.2) * 3.5;
    ctx.moveTo(dir * 5, -67);
    ctx.lineTo(dir * 20, -50 + armBob);
    ctx.stroke();
  }

  _drawNet(ctx, net) {
    const x = WORLD.NET_X;
    const topY = WORLD.NET_TOP_Y;
    const botY = WORLD.FLOOR_Y + 8;
    const bend = net.bendX;

    // Steel Post & Red Safety Padding
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 6, topY - 8, 12, botY - topY + 14);
    ctx.fillStyle = '#e63946';
    ctx.fillRect(x - 7.5, botY - 98, 15, 98);

    ctx.save();
    ctx.strokeStyle = 'rgba(235, 242, 250, 0.52)';
    ctx.lineWidth = 1.4;
    const meshBottom = botY - 36;
    const rows = 11;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const y = topY + (meshBottom - topY) * t;
      const offset = Math.sin(t * Math.PI) * bend;
      ctx.beginPath();
      ctx.moveTo(x - 5.5 + offset, y);
      ctx.lineTo(x + 5.5 + offset, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, topY);
    ctx.quadraticCurveTo(x + bend, (topY + meshBottom) * 0.5, x, meshBottom);
    ctx.stroke();

    // Red & White Net Antenna
    for (let seg = 0; seg < 6; seg++) {
      ctx.fillStyle = seg % 2 === 0 ? '#ffffff' : '#e63946';
      ctx.fillRect(x - 2, topY - 36 + seg * 6, 4, 6);
    }

    // Crisp White Top Canvas Band
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(x - 8.5 + bend * 0.15, topY - 5, 17, 14, 4);
    ctx.fill();
    ctx.restore();
  }

  _drawBall(ctx, ball, effects) {
    if (ball.trail.length > 1 && !ball.heldBy) {
      for (let i = 0; i < ball.trail.length; i++) {
        const pt = ball.trail[i];
        const frac = (i + 1) / ball.trail.length;
        const r = ball.radius * (0.38 + frac * 0.58);
        let color = `rgba(255, 255, 255, ${frac * 0.16})`;
        if (ball.powerLevel >= 2) {
          color = `rgba(230, 57, 70, ${frac * 0.45})`;
        } else if (ball.powerLevel === 1) {
          color = `rgba(255, 183, 3, ${frac * 0.36})`;
        }
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const vibX = effects.hitStopTimer > 0 ? (Math.random() - 0.5) * 8 : 0;
    const vibY = effects.hitStopTimer > 0 ? (Math.random() - 0.5) * 8 : 0;
    const bx = ball.x + vibX;
    const by = ball.y + vibY;
    const r = ball.radius;

    ctx.save();
    ctx.translate(bx, by);

    if (ball.powerLevel >= 1 && !ball.heldBy) {
      ctx.strokeStyle = ball.powerLevel >= 2 ? 'rgba(230, 57, 70, 0.8)' : 'rgba(255, 183, 3, 0.68)';
      ctx.lineWidth = ball.powerLevel >= 2 ? 5.5 : 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(ball.angle);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-r, -r, r * 2, r * 2);

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(-r * 0.35, -r * 0.25, r * 0.95, -0.4, 1.35);
    ctx.lineTo(-r, -r);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.arc(r * 0.38, r * 0.32, r * 0.92, 1.6, 3.3);
    ctx.lineTo(r, r);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-r * 0.4, 0, r * 1.05, -0.9, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.4, 0, r * 1.05, Math.PI - 0.9, Math.PI + 0.9);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(bx, by);
    const shadeGrad = ctx.createRadialGradient(-r * 0.32, -r * 0.35, r * 0.15, 0, 0, r);
    shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.46)');
    shadeGrad.addColorStop(0.6, 'rgba(255, 255, 255, 0)');
    shadeGrad.addColorStop(1, 'rgba(10, 15, 28, 0.4)');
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
    for (const r of effects.rings) {
      if (r.isFloor) continue;
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 4.2 * alpha;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    for (const p of effects.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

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

    for (const c of effects.callouts) {
      const progress = 1 - c.life / c.maxLife;
      const popScale = progress < 0.16 ? 0.65 + (progress / 0.16) * 0.5 : 1.15 - progress * 0.16;
      const alpha = c.life < 0.2 ? c.life / 0.2 : 1;

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(-0.07);
      ctx.scale(popScale, popScale);
      ctx.globalAlpha = Math.max(0, alpha);

      ctx.font = 'italic 900 31px "Hiragino Kaku Gothic StdN", "Noto Sans JP", "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 6.5;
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

    if (state.phase === 'SERVE' && state.ball.heldBy) {
      const all = [...state.leftTeam, ...state.rightTeam];
      const server = all.find((p) => p.id === state.ball.holderId);
      if (server && server.isHuman) {
        const isLeft = server.side === 'left';
        const promptY = server.feetY - 154 + Math.sin(performance.now() * 0.007) * 4;
        ctx.save();
        ctx.translate(server.x, promptY);
        ctx.fillStyle = 'rgba(13, 18, 26, 0.88)';
        ctx.strokeStyle = isLeft ? '#e63946' : '#1d8cf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-98, -24, 196, 34, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f5f7fa';
        ctx.font = '800 12px "Hiragino Sans", "Noto Sans JP", sans-serif';
        ctx.textAlign = 'center';
        const hint = state.mode === '2p'
          ? (isLeft ? 'サーブ: [F] / [W]→[F]' : 'サーブ: [Enter] / [↑]→[Enter]')
          : 'サーブ: 右ボタン / JUMP→SPIKE';
        ctx.fillText(hint, 0, -3);
        ctx.restore();
      }
    }
  }

  _drawCommentaryTicker(ctx, effects) {
    if (effects.commentaryTimer <= 0 || !effects.commentaryText) return;
    const alpha = Math.min(1, effects.commentaryTimer / 0.25);

    ctx.save();
    ctx.globalAlpha = alpha;
    const boxW = 460;
    const boxH = 32;
    const bx = (WORLD.WIDTH - boxW) * 0.5;
    const by = WORLD.HEIGHT - 42;

    ctx.fillStyle = 'rgba(10, 14, 22, 0.86)';
    ctx.strokeStyle = effects.commentaryColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

    // "LIVE 実況" tag
    ctx.fillStyle = effects.commentaryColor;
    ctx.beginPath();
    ctx.roundRect(bx + 6, by + 5, 44, 22, 3);
    ctx.fill();
    ctx.fillStyle = '#0c1017';
    ctx.font = '900 11px "Hiragino Sans", "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('実況', bx + 28, by + 20);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 13px "Hiragino Sans", "Noto Sans JP", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(effects.commentaryText, bx + 58, by + 21);
    ctx.restore();
  }
}
