const PATSMAN_CONFIG = {
  supabaseUrl: "https://ujlnmzliiwfkcqfigyfy.supabase.co",
  supabaseAnonKey: window.PATSMAN_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVqbG5temxpaXdma2NxZmlneWZ5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMzNjkxMzMsImV4cCI6MjA4ODk0NTEzM30.xVdW_Ak_rejt7KudIGgil2jOgzLKIYDpcvkrUVg9ueA",
  get gameId() {
    return window.PATSMAN_GAME_ID || "";
  },
};

// $500,000 = 50 perfect stacks at $10k each → maps to 10,000 on the PatsMan scale.
const THEORETICAL_MAX_SCORE = 500000;

async function resolvePlatformPlayer() {
  if (window.PATSMAN_PLAYER) return window.PATSMAN_PLAYER;
  if (typeof PatsMan !== "undefined") return PatsMan.getPlayer();
  return null;
}

function updatePlayerHud(player) {
  const nameEl = document.getElementById("hud-name");
  const avatarEl = document.getElementById("hud-avatar");
  if (!nameEl || !avatarEl) return;
  if (player) {
    nameEl.textContent = player.display_name;
    avatarEl.textContent = player.avatar_emoji;
  } else {
    nameEl.textContent = "—";
    avatarEl.textContent = "🔒";
  }
}

async function submitPlatformSession({ player, rawScore, sessionStart }) {
  if (!player?.id || !PATSMAN_CONFIG.gameId) return null;

  const patsmanScore = PatsMan.normalizeScore(rawScore, THEORETICAL_MAX_SCORE);
  const playSeconds = Math.max(1, Math.round((Date.now() - sessionStart) / 1000));

  await PatsMan.submitSession({
    supabaseUrl: PATSMAN_CONFIG.supabaseUrl,
    supabaseAnonKey: PATSMAN_CONFIG.supabaseAnonKey,
    playerId: player.id,
    gameId: PATSMAN_CONFIG.gameId,
    score: patsmanScore,
    playSeconds,
  });

  if (window.parent && window.parent !== window) {
    window.parent.postMessage(
      { type: "PATSMAN_SESSION_END", score: patsmanScore, playSeconds },
      "*"
    );
  }

  return patsmanScore;
}
