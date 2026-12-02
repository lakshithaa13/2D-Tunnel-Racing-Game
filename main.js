/**
 * Application entry point for Neon Tunnel 2D.
 * Initializes the game once the DOM and component scripts are ready.
 */
window.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("gameCanvas");
  if (!canvas || !window.TunnelGame || !window.TunnelGame.Game) {
    console.error("Failed to initialize Neon Tunnel: missing canvas or game modules.");
    return;
  }

  const game = new window.TunnelGame.Game(canvas);
  window.TunnelGame.instance = game;
  game.startLoop();
});
