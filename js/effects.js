/**
 * IGNITE VOLLEY - Sports Anime Visual Effects Manager
 * Hit-stop, camera shake, manga speed lines, impact rings, floor dust, and action callouts.
 */

export class EffectsManager {
  constructor() {
    this.hitStopTimer = 0;
    this.shakeTimer = 0;
    this.shakeDuration = 0.2;
    this.shakeIntensity = 0;

    this.speedLineFlash = 0;
    this.speedLineAngle = 0;
    this.speedLineColor = '#ffb703';
    this.speedLines = [];

    this.particles = [];
    this.rings = [];
    this.callouts = [];
    this.crowdCheerTimer = 0;
  }

  reset() {
    this.hitStopTimer = 0;
    this.shakeTimer = 0;
    this.speedLineFlash = 0;
    this.particles = [];
    this.rings = [];
    this.callouts = [];
  }

  triggerHitStop(duration = 0.065) {
    this.hitStopTimer = Math.max(this.hitStopTimer, duration);
  }

  triggerShake(intensity = 9, duration = 0.2) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = duration;
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  triggerSpeedLines(vx, vy, color = '#ffb703', intensity = 1.0) {
    this.speedLineFlash = Math.min(1.0, intensity);
    this.speedLineAngle = Math.atan2(vy, vx);
    this.speedLineColor = color;
    this.speedLines = [];
    const count = Math.round(22 * intensity);
    for (let i = 0; i < count; i++) {
      this.speedLines.push({
        offsetY: (Math.random() - 0.5) * 760,
        offsetX: (Math.random() - 0.5) * 1300,
        length: 180 + Math.random() * 340,
        width: 1.5 + Math.random() * 3.2,
        alpha: 0.25 + Math.random() * 0.5,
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
      const spd = 160 + Math.random() * 340;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2.5 + Math.random() * 3.8,
        color,
        life: 0.22 + Math.random() * 0.16,
        maxLife: 0.38,
        gravity: 400,
      });
    }
  }

  spawnCallout(x, y, jpText, subText, color = '#ffb703') {
    // Clamp inside safe readable screen bounds
    const cx = Math.max(150, Math.min(1130, x));
    const cy = Math.max(130, Math.min(540, y));
    this.callouts.push({
      x: cx,
      y: cy,
      jpText,
      subText,
      color,
      life: 0.72,
      maxLife: 0.72,
    });
  }

  triggerCrowdCheer(duration = 1.4) {
    this.crowdCheerTimer = duration;
  }

  /**
   * Advances visual timers. Returns true if physics should pause for hit-stop this frame.
   */
  update(dt) {
    if (this.crowdCheerTimer > 0) {
      this.crowdCheerTimer = Math.max(0, this.crowdCheerTimer - dt);
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (this.speedLineFlash > 0) {
      this.speedLineFlash = Math.max(0, this.speedLineFlash - dt * 3.4);
    }

    // Rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const progress = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = 10 + (r.maxRadius - 10) * (1 - Math.pow(1 - progress, 3));
      if (r.life <= 0) this.rings.splice(i, 1);
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // Callouts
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

  getCameraOffset() {
    if (this.shakeTimer <= 0) return { x: 0, y: 0 };
    const ratio = this.shakeTimer / Math.max(0.01, this.shakeDuration);
    const mag = this.shakeIntensity * ratio;
    return {
      x: (Math.random() - 0.5) * 2 * mag,
      y: (Math.random() - 0.5) * 2 * mag,
    };
  }
}
