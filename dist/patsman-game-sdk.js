/**
 * PatsMan Arcade Game SDK — drop into your game to read the logged-in player
 * and submit normalized session scores back to the platform.
 */
(function (global) {
  const PATSMAN_SCORE_MAX = 10000;

  function bootstrapFromQuery() {
    try {
      const params = new URLSearchParams(global.location?.search || "");
      const gameId = params.get("patsman_game");
      if (gameId) global.PATSMAN_GAME_ID = gameId;
    } catch {
      /* ignore */
    }
  }

  bootstrapFromQuery();

  // ---- Arcade controller bridge -------------------------------------------
  // The physical cabinet talks to the kiosk (the parent window), NOT to your
  // game. The kiosk forwards every joystick move / button press to your game
  // as a `PATSMAN_INPUT` message. To keep games working with zero extra code,
  // the SDK turns those into the SAME keyboard events a desktop player makes:
  //   joystick → Arrow keys (+ WASD)   red button → Space + Enter   white → Shift
  // You can also subscribe precisely with PatsMan.onInput() / read PatsMan.pressed.
  const KEY_MAP = {
    up: [{ key: "ArrowUp", code: "ArrowUp", keyCode: 38 }, { key: "w", code: "KeyW", keyCode: 87 }],
    down: [{ key: "ArrowDown", code: "ArrowDown", keyCode: 40 }, { key: "s", code: "KeyS", keyCode: 83 }],
    left: [{ key: "ArrowLeft", code: "ArrowLeft", keyCode: 37 }, { key: "a", code: "KeyA", keyCode: 65 }],
    right: [{ key: "ArrowRight", code: "ArrowRight", keyCode: 39 }, { key: "d", code: "KeyD", keyCode: 68 }],
    a: [{ key: " ", code: "Space", keyCode: 32 }, { key: "Enter", code: "Enter", keyCode: 13 }],
    b: [{ key: "Shift", code: "ShiftLeft", keyCode: 16 }],
  };

  const pressed = { up: false, down: false, left: false, right: false, a: false, b: false };
  const inputListeners = new Set();

  function fireKey(map, type) {
    try {
      const event = new KeyboardEvent(type, {
        key: map.key,
        code: map.code,
        keyCode: map.keyCode,
        which: map.keyCode,
        bubbles: true,
        cancelable: true,
      });
      // keyCode/which are read-only on some engines; force them via defineProperty.
      Object.defineProperty(event, "keyCode", { get: () => map.keyCode });
      Object.defineProperty(event, "which", { get: () => map.keyCode });
      (global.document || global).dispatchEvent(event);
      global.dispatchEvent?.(event);
    } catch {
      /* ignore */
    }
  }

  function applyInput(name, isPressed) {
    if (!(name in pressed)) return;
    if (pressed[name] === isPressed) return;
    pressed[name] = isPressed;

    const maps = KEY_MAP[name] || [];
    const type = isPressed ? "keydown" : "keyup";
    maps.forEach((m) => fireKey(m, type));

    inputListeners.forEach((fn) => {
      try {
        fn({ control: name, pressed: isPressed, keys: maps.map((m) => m.key) });
      } catch {
        /* ignore */
      }
    });
  }

  global.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || typeof data !== "object") return;

    if (data.type === "PATSMAN_INIT") {
      if (data.gameId) global.PATSMAN_GAME_ID = data.gameId;
      if (data.player) global.PATSMAN_PLAYER = data.player;
      return;
    }

    if (data.type === "PATSMAN_INPUT") {
      applyInput(data.key, Boolean(data.pressed));
      return;
    }

    // Legacy single-shot signal — treat as a primary button tap.
    if (data.type === "PATSMAN_BUTTON_A") {
      applyInput("a", true);
      setTimeout(() => applyInput("a", false), 60);
    }
  });

  function requestPlayer(timeoutMs = 4000) {
    if (global.PATSMAN_PLAYER) {
      return Promise.resolve(global.PATSMAN_PLAYER);
    }

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        global.removeEventListener("message", onMessage);
        resolve(null);
      }, timeoutMs);

      function onMessage(event) {
        if (event.data?.type === "PATSMAN_PLAYER") {
          clearTimeout(timer);
          global.removeEventListener("message", onMessage);
          resolve(event.data.player || null);
        }
      }

      global.addEventListener("message", onMessage);
      try {
        if (global.parent && global.parent !== global) {
          global.parent.postMessage({ type: "PATSMAN_GET_PLAYER" }, "*");
        }
      } catch {
        resolve(null);
      }
    });
  }

  function normalizeScore(rawScore, theoreticalMax) {
    const raw = Number(rawScore) || 0;
    const max = Number(theoreticalMax) || 0;
    if (max <= 0) return 0;
    return Math.min(PATSMAN_SCORE_MAX, Math.round((raw / max) * PATSMAN_SCORE_MAX));
  }

  async function submitSession({
    supabaseUrl,
    supabaseAnonKey,
    playerId,
    gameId,
    score,
    playSeconds,
  }) {
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error("Missing Supabase URL or anon key");
    }
    if (!playerId || !gameId) {
      throw new Error("playerId and gameId are required");
    }

    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/record_player_play`, {
      method: "POST",
      headers: {
        apikey: supabaseAnonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_player_id: playerId,
        p_game_id: gameId,
        p_score: Math.max(0, Math.min(PATSMAN_SCORE_MAX, Number(score) || 0)),
        p_play_seconds: Math.max(1, Math.round(Number(playSeconds) || 0)),
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.message || "Could not record play session");
    }

    return response.json();
  }

  global.PatsMan = {
    SCORE_MAX: PATSMAN_SCORE_MAX,
    getPlayer: requestPlayer,
    normalizeScore,
    submitSession,
    // Live held state of the cabinet controls.
    pressed,
    // Subscribe to raw control events: cb({ control, pressed, keys }).
    onInput(cb) {
      if (typeof cb !== "function") return () => {};
      inputListeners.add(cb);
      return () => inputListeners.delete(cb);
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
