/**
 * Synchronizes HUD readouts, overlay screens, difficulty buttons, and persisted best score.
 */
(function (TG) {
  const { STATES, DIFFICULTIES, STORAGE_KEY_BEST, STORAGE_KEY_PROGRESS, CAMPAIGN_KEYS } =
    TG.CONFIG;

  const PREREQUISITE_LEVEL = {
    level2: "LEVEL 1",
    level3: "LEVEL 2",
    level4: "LEVEL 3",
    level5: "LEVEL 4",
    hyper: "LEVEL 5",
  };

  const RANK_ORDER = { "RANK S": 3, "RANK A": 2, "RANK B": 1 };

  class HUDManager {
    constructor() {
      this.els = {
        hud: document.getElementById("hud"),
        scoreCard: document.getElementById("hudScoreCard"),
        score: document.getElementById("hudScore"),
        combo: document.getElementById("hudCombo"),
        levelCard: document.getElementById("hudLevelCard"),
        level: document.getElementById("hudLevel"),
        distance: document.getElementById("hudDistance"),
        energyCount: document.getElementById("hudEnergyCount"),
        progressBar: document.getElementById("hudProgressBar"),
        speed: document.getElementById("hudSpeed"),
        boostBar: document.getElementById("hudBoostBar"),
        boostText: document.getElementById("hudBoostText"),
        shieldPips: document.getElementById("hudShieldPips"),
        shieldText: document.getElementById("hudShieldText"),
        muteBtn: document.getElementById("muteButton"),
        muteIcon: document.getElementById("muteIcon"),
        pauseBtn: document.getElementById("pauseButton"),

        titleScreen: document.getElementById("titleScreen"),
        pauseScreen: document.getElementById("pauseScreen"),
        pauseLevelLabel: document.getElementById("pauseLevelLabel"),
        gameOverScreen: document.getElementById("gameOverScreen"),
        gameOverLevelLabel: document.getElementById("gameOverLevelLabel"),
        victoryScreen: document.getElementById("victoryScreen"),
        titleBestScore: document.getElementById("titleBestScore"),
        campaignBadge: document.getElementById("campaignProgressBadge"),
        menuStatusMsg: document.getElementById("menuStatusMsg"),
        startBtnText: document.getElementById("startButtonText"),
        resetProgressBtn: document.getElementById("resetProgressButton"),

        finalScore: document.getElementById("finalScore"),
        finalDistance: document.getElementById("finalDistance"),
        finalTopSpeed: document.getElementById("finalTopSpeed"),
        finalBestScore: document.getElementById("finalBestScore"),
        newRecordBadge: document.getElementById("newRecordBadge"),

        victoryScore: document.getElementById("victoryScore"),
        victoryTime: document.getElementById("victoryTime"),
        victoryTopSpeed: document.getElementById("victoryTopSpeed"),
        victoryBestScore: document.getElementById("victoryBestScore"),
        victoryRecordBadge: document.getElementById("victoryRecordBadge"),
        victoryRankBadge: document.getElementById("victoryRankBadge"),
        victoryPanel: document.getElementById("victoryPanel"),
        victoryTag: document.getElementById("victoryTag"),
        victoryTitle: document.getElementById("victoryTitle"),
        victoryFinaleBanner: document.getElementById("victoryFinaleBanner"),
        victoryObjectives: document.getElementById("victoryObjectives"),
        victoryNextBtn: document.getElementById("victoryNextButton"),
        transitionScreen: document.getElementById("transitionScreen"),
        transitionTitle: document.getElementById("transitionTitle"),
        transitionBar: document.getElementById("transitionBar"),

        objectiveBar: document.getElementById("hudObjectiveBar"),
        objectiveProgress: document.getElementById("objectiveProgress"),
        objectiveTip: document.getElementById("objectiveTip"),

        touchControls: document.getElementById("touchControls"),
        diffButtons: Array.from(document.querySelectorAll(".diff-btn")),
      };

      this.bestScore = this._loadBestScore();
      this.progress = this._loadProgress();
      this.updateTitleBestScore();
      this.refreshLevelSelector("level1");
    }

    _loadProgress() {
      const fallback = { unlocked: ["level1"], cleared: {}, levelBest: {} };
      try {
        const raw = localStorage.getItem(STORAGE_KEY_PROGRESS);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        const unlocked = Array.isArray(parsed.unlocked)
          ? Array.from(new Set(["level1", ...parsed.unlocked])).filter((k) => Boolean(DIFFICULTIES[k]))
          : ["level1"];
        const cleared = parsed.cleared && typeof parsed.cleared === "object" ? parsed.cleared : {};
        const levelBest = parsed.levelBest && typeof parsed.levelBest === "object" ? parsed.levelBest : {};
        return { unlocked, cleared, levelBest };
      } catch {
        return fallback;
      }
    }

    saveProgress() {
      try {
        localStorage.setItem(STORAGE_KEY_PROGRESS, JSON.stringify(this.progress));
      } catch {
        // Ignore storage quota errors in restricted modes
      }
    }

    isLevelUnlocked(key) {
      return this.progress.unlocked.includes(key);
    }

    unlockLevel(key) {
      if (!key || !DIFFICULTIES[key]) return false;
      if (!this.progress.unlocked.includes(key)) {
        this.progress.unlocked.push(key);
        this.saveProgress();
        return true;
      }
      return false;
    }

    recordLevelClear(key, score, rankLabel) {
      if (!key || !DIFFICULTIES[key]) return;
      const prevRank = this.progress.cleared[key];
      if (!prevRank || (RANK_ORDER[rankLabel] || 0) >= (RANK_ORDER[prevRank] || 0)) {
        this.progress.cleared[key] = rankLabel || "CLEARED";
      }
      const rounded = Math.floor(score);
      if (rounded > (this.progress.levelBest[key] || 0)) {
        this.progress.levelBest[key] = rounded;
      }
      this.saveProgress();
    }

    resetProgress() {
      this.progress = { unlocked: ["level1"], cleared: {}, levelBest: {} };
      this.saveProgress();
      this.refreshLevelSelector("level1");
      this.setMenuStatus("PROGRESS RESET — COMPLETE LEVEL 1 TO UNLOCK NEXT SECTORS", false);
    }

    setMenuStatus(message, isWarn = false) {
      if (!this.els.menuStatusMsg) return;
      this.els.menuStatusMsg.textContent = message;
      this.els.menuStatusMsg.classList.toggle("warn", Boolean(isWarn));
    }

    notifyLockedLevel(key) {
      const btn = this.els.diffButtons.find((b) => b.dataset.difficulty === key);
      if (btn) {
        btn.classList.remove("locked-shake");
        void btn.offsetWidth;
        btn.classList.add("locked-shake");
      }
      const prereq = PREREQUISITE_LEVEL[key] || "PREVIOUS LEVEL";
      const targetLabel = DIFFICULTIES[key]?.label || key.toUpperCase();
      this.setMenuStatus(`LOCKED — COMPLETE ${prereq} TO UNLOCK ${targetLabel}`, true);
    }

    refreshLevelSelector(activeKey) {
      for (const btn of this.els.diffButtons) {
        const key = btn.dataset.difficulty;
        const unlocked = this.isLevelUnlocked(key);
        const rank = this.progress.cleared[key];
        const statusEl = btn.querySelector(".diff-status");

        btn.classList.toggle("active", unlocked && key === activeKey);
        btn.classList.toggle("locked", !unlocked);
        btn.classList.toggle("cleared", Boolean(rank));
        btn.setAttribute("aria-disabled", String(!unlocked));

        if (statusEl) {
          statusEl.textContent = !unlocked ? "LOCKED" : rank ? `✓ ${rank}` : "OPEN";
        }
      }

      if (this.els.startBtnText && DIFFICULTIES[activeKey]) {
        this.els.startBtnText.textContent = `START ${DIFFICULTIES[activeKey].label}`;
      }

      if (this.els.campaignBadge) {
        const clearedCount = CAMPAIGN_KEYS.filter((k) => Boolean(this.progress.cleared[k])).length;
        const unlockedCount = CAMPAIGN_KEYS.filter((k) => this.isLevelUnlocked(k)).length;
        this.els.campaignBadge.textContent =
          clearedCount >= CAMPAIGN_KEYS.length
            ? "CAMPAIGN: ALL 5 SECTORS CLEARED ✓"
            : `CAMPAIGN: ${clearedCount}/5 CLEARED • ${unlockedCount}/5 OPEN`;
      }

      if (this.els.resetProgressBtn) {
        const hasProgress =
          this.progress.unlocked.length > 1 || Object.keys(this.progress.cleared).length > 0;
        this.els.resetProgressBtn.classList.toggle("hidden", !hasProgress);
      }
    }

    _loadBestScore() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY_BEST);
        const parsed = parseInt(raw, 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      } catch {
        return 0;
      }
    }

    saveBestScore(score) {
      const rounded = Math.floor(score);
      if (rounded > this.bestScore) {
        this.bestScore = rounded;
        try {
          localStorage.setItem(STORAGE_KEY_BEST, String(rounded));
        } catch {
          // Ignore storage quota errors in private browsing modes
        }
        this.updateTitleBestScore();
        return true;
      }
      return false;
    }

    updateTitleBestScore() {
      if (this.els.titleBestScore) {
        this.els.titleBestScore.textContent = String(this.bestScore).padStart(6, "0");
      }
    }

    setDifficultyActive(key) {
      this.refreshLevelSelector(key);
      const diff = DIFFICULTIES[key];
      if (diff) {
        const best = this.progress.levelBest[key];
        const bestNote = best ? ` • SECTOR BEST: ${best}` : "";
        this.setMenuStatus(
          `${diff.label}: ${diff.subtitle || ""} (${diff.targetDistance}m)${bestNote}`,
          false
        );
      }
    }

    updatePauseContext(label, subtitle, distance, targetDistance) {
      if (this.els.pauseLevelLabel) {
        const sub = subtitle ? ` // ${subtitle.toUpperCase()}` : "";
        this.els.pauseLevelLabel.textContent = `${label}${sub} — ${Math.floor(distance)}/${targetDistance} m`;
      }
    }

    setMuted(muted) {
      if (this.els.muteBtn && this.els.muteIcon) {
        this.els.muteBtn.classList.toggle("muted", muted);
        this.els.muteIcon.textContent = muted ? "MUTED" : "SFX ON";
      }
    }

    setState(state) {
      const isMenu = state === STATES.MENU;
      const isPlaying = state === STATES.PLAYING;
      const isPaused = state === STATES.PAUSED;
      const isGameOver = state === STATES.GAME_OVER;
      const isVictory = state === STATES.VICTORY;
      const isFinale = state === STATES.FINALE;
      const isTransition = state === STATES.TRANSITION;

      this.els.hud.classList.toggle("hidden", isMenu || isTransition || isFinale);
      if (this.els.objectiveBar) {
        this.els.objectiveBar.classList.toggle("hidden", !isPlaying);
      }
      this.els.titleScreen.hidden = !isMenu;
      this.els.pauseScreen.hidden = !isPaused;
      this.els.gameOverScreen.hidden = !isGameOver;
      if (this.els.victoryScreen) {
        this.els.victoryScreen.hidden = !isVictory;
      }
      if (this.els.transitionScreen) {
        this.els.transitionScreen.hidden = !isTransition;
      }

      const isTouchDevice =
        "ontouchstart" in window || navigator.maxTouchPoints > 0;
      this.els.touchControls.classList.toggle(
        "hidden",
        !(isPlaying && isTouchDevice)
      );
    }

    updateTelemetry({
      score,
      level,
      distance,
      targetDistance,
      speedKmh,
      boost,
      shields,
      maxShields,
      energyCollected = 0,
      comboMultiplier = 1,
    }) {
      this.els.score.textContent = String(Math.floor(score)).padStart(6, "0");
      if (this.els.combo) {
        this.els.combo.classList.toggle("hidden", comboMultiplier <= 1);
        this.els.combo.textContent = `x${comboMultiplier}`;
      }
      if (this.els.level) {
        this.els.level.textContent = `LVL ${String(level).padStart(2, "0")}`;
      }

      this.els.distance.textContent = `${Math.floor(distance)} / ${targetDistance} m`;
      if (this.els.energyCount) {
        this.els.energyCount.textContent = `⚡ ${energyCollected}`;
      }
      if (this.els.progressBar) {
        const pct = Math.max(0, Math.min(100, (distance / targetDistance) * 100));
        this.els.progressBar.style.width = `${pct.toFixed(1)}%`;
      }

      this.els.speed.textContent = `${Math.round(speedKmh)} km/h`;

      const boostPct = Math.max(0, Math.min(100, Math.round(boost)));
      this.els.boostBar.style.width = `${boostPct}%`;
      this.els.boostText.textContent = `${boostPct}%`;

      this.els.shieldText.textContent = `${shields} / ${maxShields}`;
      if (this.els.shieldPips.children.length !== maxShields) {
        this.els.shieldPips.innerHTML = "";
        for (let i = 0; i < maxShields; i++) {
          const pip = document.createElement("span");
          pip.className = "pip";
          this.els.shieldPips.appendChild(pip);
        }
      }
      Array.from(this.els.shieldPips.children).forEach((pip, index) => {
        pip.classList.toggle("active", index < shields);
      });
    }

    flashReward(target = "score") {
      const card = target === "level" ? this.els.levelCard : this.els.scoreCard;
      if (!card) return;
      card.classList.remove("hud-reward-flash");
      void card.offsetWidth;
      card.classList.add("hud-reward-flash");
    }

    flashDamage() {
      const meter = this.els.shieldPips?.closest(".hud-meter");
      if (!meter) return;
      meter.classList.remove("hud-damage-flash");
      void meter.offsetWidth;
      meter.classList.add("hud-damage-flash");
    }

    showGameOver({ score, distance, topSpeedKmh, isNewRecord, levelContext }) {
      if (this.els.gameOverLevelLabel) {
        this.els.gameOverLevelLabel.textContent = levelContext || "HULL INTEGRITY LOST";
      }
      this.els.finalScore.textContent = String(Math.floor(score));
      this.els.finalDistance.textContent = `${Math.floor(distance)} m`;
      this.els.finalTopSpeed.textContent = `${Math.round(topSpeedKmh)} km/h`;
      this.els.finalBestScore.textContent = String(this.bestScore);
      this.els.newRecordBadge.classList.toggle("hidden", !isNewRecord);
      this.setState(STATES.GAME_OVER);
    }

    updateTransition(progress, label) {
      if (this.els.transitionTitle && label) {
        this.els.transitionTitle.textContent = `ENTERING ${label}`;
      }
      if (this.els.transitionBar) {
        const pct = Math.max(0, Math.min(100, progress * 100));
        this.els.transitionBar.style.width = `${pct.toFixed(1)}%`;
      }
    }

    updateObjective({
      distance,
      targetDistance,
      energyCollected,
      objectiveEnergy,
      parTimeSeconds,
      elapsed,
      nearMisses,
      objectiveNearMisses,
      boostPadsUsed,
      objectivePads,
      tipText,
    }) {
      if (!this.els.objectiveBar) return;
      const energyDone = energyCollected >= objectiveEnergy;
      const energyCheck = energyDone ? "✓" : "";
      let goalText = `GOAL: ${Math.floor(distance)}/${targetDistance} m • ⚡ ${energyCollected}/${objectiveEnergy} ${energyCheck}`;
      if (objectiveNearMisses) {
        const missDone = nearMisses >= objectiveNearMisses;
        goalText += ` • CLOSE CALLS: ${Math.min(nearMisses, objectiveNearMisses)}/${objectiveNearMisses} ${missDone ? "✓" : ""}`;
      }
      if (objectivePads) {
        const padsDone = boostPadsUsed >= objectivePads;
        goalText += ` • PADS: ${Math.min(boostPadsUsed, objectivePads)}/${objectivePads} ${padsDone ? "✓" : ""}`;
      }
      if (parTimeSeconds) {
        const remaining = Math.max(0, parTimeSeconds - elapsed);
        goalText += ` • PAR: ${remaining.toFixed(1)}s`;
      }
      this.els.objectiveProgress.textContent = goalText;
      if (tipText) {
        this.els.objectiveTip.textContent = tipText;
        this.els.objectiveTip.style.display = "inline";
      } else {
        this.els.objectiveTip.style.display = "none";
      }
    }

    showVictory({
      score,
      elapsed,
      topSpeedKmh,
      isNewRecord,
      levelTitle,
      tagText,
      nextLabel,
      objectiveSummary,
      rankLabel,
      isFinalVictory = false,
    }) {
      if (!this.els.victoryScreen) return;
      if (this.els.victoryPanel) {
        this.els.victoryPanel.classList.toggle("final-victory", Boolean(isFinalVictory));
      }
      if (this.els.victoryTag) {
        this.els.victoryTag.textContent = tagText || "CORRIDOR EXIT REACHED";
      }
      if (this.els.victoryTitle) {
        this.els.victoryTitle.textContent = levelTitle || "SECTOR CLEARED";
      }
      if (this.els.victoryRankBadge) {
        this.els.victoryRankBadge.classList.toggle("hidden", !rankLabel);
        if (rankLabel) {
          this.els.victoryRankBadge.textContent = rankLabel;
        }
      }
      if (this.els.victoryFinaleBanner) {
        this.els.victoryFinaleBanner.classList.toggle("hidden", !isFinalVictory);
      }
      if (this.els.victoryObjectives) {
        this.els.victoryObjectives.textContent = objectiveSummary || "";
      }
      if (this.els.victoryNextBtn) {
        const hasNext = Boolean(nextLabel);
        this.els.victoryNextBtn.classList.toggle("hidden", !hasNext);
        if (hasNext) {
          this.els.victoryNextBtn.textContent = nextLabel.startsWith("BONUS")
            ? nextLabel
            : `NEXT: ${nextLabel}`;
        }
      }
      this.els.victoryScore.textContent = String(Math.floor(score));
      this.els.victoryTime.textContent = `${elapsed.toFixed(1)} s`;
      this.els.victoryTopSpeed.textContent = `${Math.round(topSpeedKmh)} km/h`;
      this.els.victoryBestScore.textContent = String(this.bestScore);
      this.els.victoryRecordBadge.classList.toggle("hidden", !isNewRecord);
      this.setState(STATES.VICTORY);
    }
  }

  TG.HUDManager = HUDManager;
})(window.TunnelGame);
