(() => {
  "use strict";

  // This script is intentionally included only on Apokolips' main-site pages.
  // Project pages under My Projects must never load this background track.
  if (/\/My-project\.html$/i.test(location.pathname)) return;
  if (document.getElementById("apokolips-background-audio")) return;

  const audio = document.createElement("audio");
  audio.id = "apokolips-background-audio";
  audio.preload = "auto";
  audio.loop = true;
  audio.volume = 0.22;
  audio.setAttribute("aria-hidden", "true");
  audio.tabIndex = -1;
  audio.src = "/assets/h6o7uvrvdjllo7yl9njo.mp3";
  audio.style.display = "none";
  document.body.appendChild(audio);

  let resumeAfterOtherAudio = false;\n  document.addEventListener("play", (event) => {\n    if (event.target !== audio && !audio.paused) {\n      resumeAfterOtherAudio = true;\n      audio.pause();\n    }\n  }, true);\n  document.addEventListener("pause", (event) => {\n    if (event.target !== audio && resumeAfterOtherAudio) {\n      resumeAfterOtherAudio = false;\n      attemptPlayback();\n    }\n  }, true);\n\n  const positionKey = "apokolipsAmbientPosition";
  try {
    const savedPosition = Number(sessionStorage.getItem(positionKey));
    if (Number.isFinite(savedPosition) && savedPosition > 0) {
      audio.addEventListener("loadedmetadata", () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = savedPosition % audio.duration;
        }
      }, { once: true });
    }
  } catch (_) {}

  let started = false;
  const attemptPlayback = () => {
    if (started) return;
    const playAttempt = audio.play();
    if (playAttempt && typeof playAttempt.then === "function") {
      playAttempt.then(() => {
        started = true;
        removeGestureListeners();
      }).catch(() => {
        // Audible autoplay is commonly blocked until the visitor interacts.
      });
    } else {
      started = !audio.paused;
      if (started) removeGestureListeners();
    }
  };

  const removeGestureListeners = () => {
    document.removeEventListener("pointerdown", onFirstInteraction, true);
    document.removeEventListener("keydown", onFirstInteraction, true);
    document.removeEventListener("touchstart", onFirstInteraction, true);
  };
  const onFirstInteraction = () => attemptPlayback();

  // Try immediately, then retry after the visitor's first genuine interaction.
  attemptPlayback();
  document.addEventListener("pointerdown", onFirstInteraction, true);
  document.addEventListener("keydown", onFirstInteraction, true);
  document.addEventListener("touchstart", onFirstInteraction, { capture: true, passive: true });

  const savePosition = () => {
    if (!audio.paused && Number.isFinite(audio.currentTime)) {
      try { sessionStorage.setItem(positionKey, String(audio.currentTime)); } catch (_) {}
    }
  };
  window.addEventListener("pagehide", savePosition);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") savePosition();
  });
})();