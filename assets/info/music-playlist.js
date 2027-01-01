(() => {
  "use strict";
  const SLOT_ID = "ap-favourite-music";
  const MANIFEST_URL = new URL("../music/playlist.json", import.meta.url);
  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  function mountPlaylist() {
    const contact = document.querySelector("#contact.info-contact-card");
    if (!contact || document.getElementById(SLOT_ID)) return false;

    const section = document.createElement("section");
    section.id = SLOT_ID;
    section.className = "panel ap-music-playlist info-reveal is-visible";
    section.setAttribute("aria-labelledby", "ap-music-heading");
    section.innerHTML = `
      <div class="ap-music-head">
        <div>
          <div class="ap-music-kicker"><span class="ap-music-dot" aria-hidden="true"></span> PERSONAL COLLECTION / AUDIO</div>
          <h2 class="ap-music-title" id="ap-music-heading">Favourite music<span class="accent">.</span></h2>
          <p class="ap-music-subtitle">A few tracks I enjoy listening to. Pick a song to play.</p>
        </div>
        <span class="ap-music-count" id="ap-music-count">0 TRACKS</span>
      </div>
      <div class="ap-music-list" id="ap-music-list" aria-label="Favourite music playlist">
        <div class="ap-music-empty"><span class="ap-music-empty-icon" aria-hidden="true">♫</span><div><strong>Playlist is being prepared</strong><span>Favourite tracks will appear here soon.</span></div></div>
      </div>
      <div class="ap-music-progress" aria-hidden="true"><div class="ap-music-progress-fill" id="ap-music-progress"></div></div>
      <p class="ap-music-status" id="ap-music-status" role="status" aria-live="polite"></p>
      <audio id="ap-music-audio" preload="none"></audio>`;

    contact.insertAdjacentElement("afterend", section);

    const list = section.querySelector("#ap-music-list");
    const count = section.querySelector("#ap-music-count");
    const status = section.querySelector("#ap-music-status");
    const audio = section.querySelector("#ap-music-audio");
    const progress = section.querySelector("#ap-music-progress");
    let tracks = [];
    let currentIndex = -1;

    const setStatus = (message = "") => { status.textContent = message; };
    const updateRows = () => {
      section.querySelectorAll(".ap-music-track").forEach((row) => {
        const index = Number(row.dataset.index);
        const active = index === currentIndex;
        const playing = active && !audio.paused;
        row.classList.toggle("is-active", active);
        row.classList.toggle("is-playing", playing);
        const button = row.querySelector("button");
        if (button) {
          button.setAttribute("aria-label", (playing ? "Pause " : "Play ") + tracks[index].title);
          button.setAttribute("aria-pressed", String(playing));
        }
      });
    };

    const render = () => {
      count.textContent = tracks.length + (tracks.length === 1 ? " TRACK" : " TRACKS");
      if (!tracks.length) {
        list.innerHTML = '<div class="ap-music-empty"><span class="ap-music-empty-icon" aria-hidden="true">♫</span><div><strong>Playlist is being prepared</strong><span>Favourite tracks will appear here soon.</span></div></div>';
        return;
      }
      list.innerHTML = tracks.map((track, index) => {
        const format = track.src.split(".").pop().toUpperCase();
        return `<div class="ap-music-track" data-index="${index}">
          <span class="ap-music-track-number">${String(index + 1).padStart(2, "0")}</span>
          <div class="ap-music-track-copy"><span class="ap-music-track-name">${escapeHTML(track.title)}</span><span class="ap-music-track-artist">${escapeHTML(track.artist || "Apokolips playlist")}</span></div>
          <span class="ap-music-format">${escapeHTML(format)}</span>
          <button class="ap-music-play" type="button" aria-label="Play ${escapeHTML(track.title)}" aria-pressed="false" data-play="${index}"><span class="ap-music-play-symbol" aria-hidden="true">▶</span><span class="ap-music-bars" aria-hidden="true"><i></i><i></i><i></i></span></button>
        </div>`;
      }).join("");
      updateRows();
    };

    const playTrack = async (index) => {
      const track = tracks[index];
      if (!track) return;

      if (currentIndex === index && !audio.paused) {
        audio.pause();
        return;
      }

      if (currentIndex !== index) {
        currentIndex = index;
        audio.src = new URL("/" + track.src.replace(/^\/+/, ""), location.origin).href;
        audio.load();
        progress.style.width = "0%";
      }

      try {
        await audio.play();
        setStatus("NOW PLAYING · " + track.title.toUpperCase());
      } catch (error) {
        const mediaCode = audio.error?.code;
        const mediaReason = mediaCode === 2 ? "network error (MEDIA_ERR_NETWORK)"
          : mediaCode === 3 ? "audio decoding error (MEDIA_ERR_DECODE)"
          : mediaCode === 4 ? "unsupported audio or missing file (MEDIA_ERR_SRC_NOT_SUPPORTED)"
          : "";
        const detail = mediaReason || [error?.name, error?.message].filter(Boolean).join(": ") || "unknown playback error";
        setStatus("Playback failed: " + detail + ". Source: " + audio.currentSrc);
      }
      updateRows();
    };

    list.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-play]");
      if (button) playTrack(Number(button.dataset.play));
    });
    audio.addEventListener("play", updateRows);
    audio.addEventListener("pause", updateRows);
    audio.addEventListener("ended", () => {
      if (currentIndex < tracks.length - 1) playTrack(currentIndex + 1);
      else {
        currentIndex = -1;
        progress.style.width = "0%";
        updateRows();
        setStatus("PLAYLIST FINISHED");
      }
    });
    audio.addEventListener("timeupdate", () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        progress.style.width = (audio.currentTime / audio.duration * 100) + "%";
      }
    });
    audio.addEventListener("error", () => {
      const code = audio.error?.code;
      const reason = code === 2 ? "Network error" : code === 3 ? "Audio decoding failed" : code === 4 ? "Unsupported format or missing file" : "Audio could not be loaded";
      setStatus(reason + ". Please try another track or reload the page.");
      updateRows();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && !audio.paused) audio.pause();
    });

    fetch(MANIFEST_URL, { cache: "no-cache" })
      .then((response) => {
        if (!response.ok) throw new Error("Playlist manifest unavailable");
        return response.json();
      })
      .then((data) => {
        const input = Array.isArray(data.tracks) ? data.tracks : [];
        tracks = input.filter((track) => {
          if (!track || typeof track.title !== "string" || typeof track.src !== "string") return false;
          if (!/\.(mp3|wav)$/i.test(track.src)) return false;
          try { return new URL(track.src, document.baseURI).origin === location.origin; }
          catch { return false; }
        }).map((track) => ({
          title: String(track.title || track.src.split("/").pop() || "Untitled track"),
          artist: String(track.artist || ""),
          src: track.src
        }));
        render();
      })
      .catch(() => { setStatus("Playlist data is not available yet."); });
    return true;
  }

  if (!mountPlaylist()) {
    const observer = new MutationObserver(() => {
      if (mountPlaylist()) observer.disconnect();
    });
    observer.observe(document.getElementById("info-root") || document.body, { childList: true, subtree: true });
    window.setTimeout(() => observer.disconnect(), 15000);
  }
})();
