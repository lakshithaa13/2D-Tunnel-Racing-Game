/**
 * Keyboard and touch/pointer input state manager.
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

  class InputManager {
    constructor() {
      this.keys = new Set();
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

      window.addEventListener("keydown", this._onKeyDown);
      window.addEventListener("keyup", this._onKeyUp);
      window.addEventListener("blur", this._onBlur);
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

      if (!e.repeat) {
        if (e.code === "KeyP" || e.code === "Escape") {
          this.handlers.onPauseToggle?.();
        } else if (e.code === "KeyM") {
          this.handlers.onMuteToggle?.();
        } else if (e.code === "Enter") {
          this.handlers.onStartOrRetry?.();
        }
      }

      this.keys.add(e.code);
    }

    _onKeyUp(e) {
      this.keys.delete(e.code);
    }

    _onBlur() {
      this.keys.clear();
      this.touchState.left = false;
      this.touchState.right = false;
      this.touchState.boost = false;
    }

    isKeyDown(code) {
      return this.keys.has(code);
    }

    destroy() {
      window.removeEventListener("keydown", this._onKeyDown);
      window.removeEventListener("keyup", this._onKeyUp);
      window.removeEventListener("blur", this._onBlur);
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

      return (right ? 1 : 0) - (left ? 1 : 0);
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
