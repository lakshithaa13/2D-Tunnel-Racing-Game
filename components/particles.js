/**
 * Lightweight 2D particle and speed-streak system for Canvas rendering.
 */
(function (TG) {
  class ParticleSystem {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.particles = [];
      this.stars = this._createStars(56);
    }

    _createStars(count) {
      const list = [];
      for (let i = 0; i < count; i++) {
        list.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          len: 8 + Math.random() * 20,
          speedFactor: 0.25 + Math.random() * 0.65,
          alpha: 0.14 + Math.random() * 0.36,
          tint: i % 5 === 0 ? "255, 42, 133" : "0, 240, 255",
        });
      }
      return list;
    }

    clear() {
      this.particles.length = 0;
    }

    emitBurst(x, y, color, count = 14, speedMin = 70, speedMax = 240, size = 3) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        const life = 0.25 + Math.random() * 0.35;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life,
          maxLife: life,
          size: size * (0.7 + Math.random() * 0.6),
          color,
        });
      }
    }

    emitExhaust(x, y, color, speed, boosting) {
      const count = boosting ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const life = boosting ? 0.24 : 0.16;
        this.particles.push({
          x: x + (Math.random() - 0.5) * 6,
          y: y + Math.random() * 4,
          vx: (Math.random() - 0.5) * 38,
          vy: speed * 0.42 + Math.random() * 90,
          life,
          maxLife: life,
          size: boosting ? 3.5 : 2.2,
          color,
        });
      }
    }

    update(dt, scrollSpeed) {
      // Background speed streaks
      for (const star of this.stars) {
        star.y += scrollSpeed * star.speedFactor * dt;
        if (star.y > this.height + 24) {
          star.y = -24;
          star.x = Math.random() * this.width;
        }
      }

      // Active particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }

    renderBackgroundStreaks(ctx, speedRatio = 1) {
      ctx.save();
      ctx.lineCap = "round";
      const streakScale = Math.max(0.7, speedRatio);
      for (const star of this.stars) {
        const boostAlpha = Math.min(0.75, star.alpha * (0.75 + streakScale * 0.3));
        ctx.strokeStyle = `rgba(${star.tint}, ${boostAlpha})`;
        ctx.lineWidth = streakScale > 1.3 ? 1.8 : 1.3;
        ctx.beginPath();
        ctx.moveTo(star.x, star.y);
        ctx.lineTo(star.x, star.y - star.len * streakScale);
        ctx.stroke();
      }
      ctx.restore();
    }

    render(ctx) {
      ctx.save();
      for (const p of this.particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  TG.ParticleSystem = ParticleSystem;
})(window.TunnelGame);
