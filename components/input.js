/**
 * Keyboard and touch/pointer input state manager.
 * Handles continuous steering with last-key priority, lane-step triggers,
 * boost/brake controls, and stuck-key prevention on focus loss.
 */
(function (TG) {
  const PREVENT_KEYS = new Set([
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    "Space",
    "Enter",
  ]);

  const LEFT_KEYS = new Set(["ArrowLeft", "KeyA"]);
  const RIGHT_KEYS = new Set(["ArrowRight", "KeyD"]);

  class InputManager {
    constructor() {
      this.keys = new Set();
      this._lastSteer = 0;
      this._pendingLaneStep = 0;

      this.touchState = {
        left: false,
        right: false,
        boost: false,
      };
      this.handlers = {
        onPauseToggle: null,
        onMuteToggle: null,
        onStartOrRetry: null,
      };

      this._onKeyDown = this._onKeyDown.bind(this);
      this._onKeyUp = this._onKeyUp.bind(this);
      this._onBlur = this._onBlur.bind(this);
      this._onVisibilityChange = this._onVisibilityChange.bind(this);

      window.addEventListener("keydown", this._onKeyDown);
      window.addEventListener("keyup", this._onKeyUp);
      window.addEventListener("blur", this._onBlur);
      document.addEventListener("visibilitychange", this._onVisibilityChange);
    }

    setCallbacks(callbacks) {
      Object.assign(this.handlers, callbacks);
    }

    bindTouchButtons({ leftEl, rightEl, boostEl }) {
      const bindHold = (el, prop) => {
        if (!el) return;
        const activate = (e) => {
          e.preventDefault();
          this.touchState[prop] = true;
          if (prop === "left") this._lastSteer = -1;
          else if (prop === "right") this._lastSteer = 1;
        };
        const deactivate = (e) => {
          e.preventDefault();
          this.touchState[prop] = false;
        };

        el.addEventListener("pointerdown", activate);
        el.addEventListener("pointerup", deactivate);
        el.addEventListener("pointercancel", deactivate);
        el.addEventListener("pointerleave", deactivate);
      };

      bindHold(leftEl, "left");
      bindHold(rightEl, "right");
      bindHold(boostEl, "boost");
    }

    _onKeyDown(e) {
      if (PREVENT_KEYS.has(e.code)) {
        e.preventDefault();
      }

      if (LEFT_KEYS.has(e.code)) {
        this._lastSteer = -1;
      } else if (RIGHT_KEYS.has(e.code)) {
        this._lastSteer = 1;
      }

      if (!e.repeat) {
        if (e.code === "KeyP" || e.code === "Escape") {
          this.handlers.onPauseToggle?.();
        } else if (e.code === "KeyM") {
          this.handlers.onMuteToggle?.();
        } else if (e.code === "Enter") {
          this.handlers.onStartOrRetry?.();
        } else if (e.code === "KeyQ") {
          this._pendingLaneStep = -1;
        } else if (e.code === "KeyE") {
          this._pendingLaneStep = 1;
        }
      }

      this.keys.add(e.code);
    }

    _onKeyUp(e) {
      this.keys.delete(e.code);
    }

    _onBlur() {
      this.clearAll();
    }

    _onVisibilityChange() {
      if (document.hidden) {
        this.clearAll();
      }
    }

    clearAll() {
      this.keys.clear();
      this._lastSteer = 0;
      this._pendingLaneStep = 0;
      this.touchState.left = false;
      this.touchState.right = false;
      this.touchState.boost = false;
    }

    consumeLaneStep() {
      const step = this._pendingLaneStep;
      this._pendingLaneStep = 0;
      return step;
    }

    isKeyDown(code) {
      return this.keys.has(code);
    }

    destroy() {
      window.removeEventListener("keydown", this._onKeyDown);
      window.removeEventListener("keyup", this._onKeyUp);
      window.removeEventListener("blur", this._onBlur);
      document.removeEventListener("visibilitychange", this._onVisibilityChange);
    }

    get steerAxis() {
      const left =
        this.keys.has("ArrowLeft") ||
        this.keys.has("KeyA") ||
        this.touchState.left;
      const right =
        this.keys.has("ArrowRight") ||
        this.keys.has("KeyD") ||
        this.touchState.right;

      if (left && right) {
        return this._lastSteer !== 0 ? this._lastSteer : 0;
      }
      if (left) return -1;
      if (right) return 1;
      return 0;
    }

    get isBoosting() {
      return (
        this.keys.has("Space") ||
        this.keys.has("ArrowUp") ||
        this.keys.has("KeyW") ||
        this.touchState.boost
      );
    }

    get isBraking() {
      return this.keys.has("ArrowDown") || this.keys.has("KeyS");
    }
  }

  TG.InputManager = InputManager;
})(window.TunnelGame);
