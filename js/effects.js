/**
 * IGNITE VOLLEY - Sports Anime Visual Effects, Dynamic Camera Zoom & Live Broadcast Announcer
 */

export class EffectsManager {
  constructor() {
    this.crowdCheerTimer = 0;
    this.reset();
  }

  reset() {
    this.hitStopTimer = 0;
    this.shakeTimer = 0;
    this.shakeDuration = 0.2;
    this.shakeIntensity = 0;

    // Dynamic Camera Zoom punch on big plays
    this.cameraZoom = 1.0;
    this.targetZoom = 1.0;
    this.zoomHoldTimer = 0;
    this.zoomFocusX = 640;
    this.zoomFocusY = 380;

    this.speedLineFlash = 0;
    this.speedLineAngle = 0;
    this.speedLineColor = '#ffb703';
    this.speedLines = [];

    this.particles = [];
    this.rings = [];
    this.callouts = [];

    // Live Play-by-Play Announcer & Courtside LED Ribbon
    this.commentaryText = '';
    this.commentaryColor = '#ffb703';
    this.commentaryTimer = 0;

    this.ledBannerText = 'IGNITE ARENA CHAMPIONSHIP';
    this.ledBannerColor = '#ffb703';
    this.ledBannerTimer = 0;
  }

  triggerHitStop(duration = 0.065) {
    this.hitStopTimer = Math.max(this.hitStopTimer, duration);
  }

  triggerShake(intensity = 9, duration = 0.2) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = duration;
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  triggerCameraZoom(zoom = 1.06, focusX = 640, focusY = 360, hold = 0.24) {
    this.targetZoom = Math.max(this.targetZoom, zoom);
    this.zoomFocusX = focusX;
    this.zoomFocusY = focusY;
    this.zoomHoldTimer = Math.max(this.zoomHoldTimer, hold);
  }

  setCommentary(text, color = '#ffb703', duration = 2.4) {
    this.commentaryText = text;
    this.commentaryColor = color;
    this.commentaryTimer = duration;
  }

  flashLedBanner(text, color = '#ffb703', duration = 1.8) {
    this.ledBannerText = text;
    this.ledBannerColor = color;
    this.ledBannerTimer = duration;
  }

  triggerSpeedLines(vx, vy, color = '#ffb703', intensity = 1.0) {
    this.speedLineFlash = Math.min(1.0, intensity);
    this.speedLineAngle = Math.atan2(vy, vx);
    this.speedLineColor = color;
    this.speedLines = [];
    const count = Math.round(24 * intensity);
    for (let i = 0; i < count; i++) {
      this.speedLines.push({
        offsetY: (Math.random() - 0.5) * 760,
        offsetX: (Math.random() - 0.5) * 1300,
        length: 190 + Math.random() * 350,
        width: 1.5 + Math.random() * 3.4,
        alpha: 0.26 + Math.random() * 0.52,
      });
    }
  }

  spawnImpactRing(x, y, color = '#ffffff', maxRadius = 72, isFloor = false) {
    this.rings.push({
      x,
      y,
      radius: 10,
      maxRadius,
      color,
      isFloor,
      life: 0.28,
      maxLife: 0.28,
    });
  }

  spawnDust(x, y, dirX = 0, count = 7, color = 'rgba(245, 232, 210, 0.72)') {
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 160;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y - Math.random() * 8,
        vx: dirX * (90 + Math.random() * 140) + spread,
        vy: -30 - Math.random() * 110,
        size: 4 + Math.random() * 6,
        color,
        life: 0.28 + Math.random() * 0.18,
        maxLife: 0.44,
        gravity: 220,
      });
    }
  }

  spawnSparks(x, y, vx, vy, color = '#ffb703', count = 12) {
    const baseAngle = Math.atan2(vy, vx);
    for (let i = 0; i < count; i++) {
      const angle = baseAngle + (Math.random() - 0.5) * 1.3;
      const spd = 160 + Math.random() * 350;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2.5 + Math.random() * 4.0,
        color,
        life: 0.22 + Math.random() * 0.16,
        maxLife: 0.38,
        gravity: 400,
      });
    }
  }

  spawnCallout(x, y, jpText, subText, color = '#ffb703') {
    const cx = Math.max(150, Math.min(1130, x));
    const cy = Math.max(130, Math.min(540, y));
    this.callouts.push({
      x: cx,
      y: cy,
      jpText,
      subText,
      color,
      life: 0.76,
      maxLife: 0.76,
    });
  }

  triggerCrowdCheer(duration = 1.6) {
    this.crowdCheerTimer = duration;
  }

  update(dt) {
    if (this.crowdCheerTimer > 0) this.crowdCheerTimer = Math.max(0, this.crowdCheerTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.speedLineFlash > 0) this.speedLineFlash = Math.max(0, this.speedLineFlash - dt * 3.3);
    if (this.commentaryTimer > 0) this.commentaryTimer = Math.max(0, this.commentaryTimer - dt);

    if (this.ledBannerTimer > 0) {
      this.ledBannerTimer -= dt;
      if (this.ledBannerTimer <= 0) {
        this.ledBannerText = 'IGNITE ARENA CHAMPIONSHIP';
        this.ledBannerColor = '#ffb703';
      }
    }

    // Smooth camera zoom punch & ease-out
    if (this.zoomHoldTimer > 0) {
      this.zoomHoldTimer -= dt;
      this.cameraZoom += (this.targetZoom - this.cameraZoom) * Math.min(1, dt * 18);
    } else {
      this.targetZoom = 1.0;
      this.cameraZoom += (1.0 - this.cameraZoom) * Math.min(1, dt * 8);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const progress = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = 10 + (r.maxRadius - 10) * (1 - Math.pow(1 - progress, 3));
      if (r.life <= 0) this.rings.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y -= 26 * dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return true;
    }

    return false;
  }

  getCameraTransform() {
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      const ratio = this.shakeTimer / Math.max(0.01, this.shakeDuration);
      const mag = this.shakeIntensity * ratio;
      shakeX = (Math.random() - 0.5) * 2 * mag;
      shakeY = (Math.random() - 0.5) * 2 * mag;
    }
    return {
      shakeX,
      shakeY,
      zoom: this.cameraZoom,
      focusX: this.zoomFocusX,
      focusY: this.zoomFocusY,
    };
  }
}
