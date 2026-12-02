/**
 * Lightweight 2D particle and speed-streak system for Canvas rendering.
 */
(function (TG) {
  class ParticleSystem {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.particles = [];
      this.maxParticles = 280;
      this.theme = "level1";
      this.stars = this._createStars(56);
    }

    setTheme(theme = "level1") {
      this.theme = theme;
      const palette =
        theme === "level4"
          ? ["255, 77, 109", "255, 158, 0"]
          : theme === "level5"
            ? ["56, 189, 248", "244, 114, 182", "110, 231, 183"]
            : theme === "level3"
              ? ["0, 255, 170", "0, 240, 255"]
              : ["255, 42, 133", "0, 240, 255"];
      for (let i = 0; i < this.stars.length; i++) {
        this.stars[i].tint = palette[i % palette.length];
      }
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
        if (this.particles.length >= this.maxParticles) {
          this.particles.shift();
        }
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

    emitFirework(x, y, colors = ["#38bdf8", "#f472b6", "#6ee7b7", "#ffb800"]) {
      const count = 26;
      for (let i = 0; i < count; i++) {
        if (this.particles.length >= this.maxParticles) {
          this.particles.shift();
        }
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
        const speed = 90 + Math.random() * 190;
        const life = 0.55 + Math.random() * 0.45;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life,
          maxLife: life,
          size: 2.2 + Math.random() * 2.4,
          color: colors[i % colors.length],
        });
      }
    }

    emitExhaust(x, y, color, speed, boosting) {
      const count = boosting ? 2 : 1;
      for (let i = 0; i < count; i++) {
        if (this.particles.length >= this.maxParticles) {
          this.particles.shift();
        }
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
        ctx.fillStyle = p.color;
        // Soft outer halo + crisp core (avoids expensive per-particle shadowBlur)
        ctx.globalAlpha = alpha * 0.28;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  TG.ParticleSystem = ParticleSystem;
})(window.TunnelGame);
