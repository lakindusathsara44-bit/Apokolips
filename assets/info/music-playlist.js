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
      <div class="ap-music-youtube-player" id="ap-music-youtube-player" hidden></div>
      <div class="ap-music-progress" aria-hidden="true"><div class="ap-music-progress-fill" id="ap-music-progress"></div></div>
      <p class="ap-music-status" id="ap-music-status" role="status" aria-live="polite"></p>
      <audio id="ap-music-audio" preload="none"></audio>`;

    contact.insertAdjacentElement("afterend", section);

    if (!document.getElementById("ap-music-youtube-styles")) {
      const style = document.createElement("style");
      style.id = "ap-music-youtube-styles";
      style.textContent = `
        #ap-music-youtube-player { width:100%; margin:14px 0 4px; overflow:hidden; border-radius:14px; background:#050505; aspect-ratio:16/9; }
        #ap-music-youtube-player[hidden] { display:none; }
        #ap-music-youtube-player iframe { display:block; width:100%; height:100%; min-height:190px; border:0; border-radius:14px; }
        #ap-music-youtube-player:focus-within { outline:2px solid var(--accent,#55cfff); outline-offset:3px; }
      `;
      document.head.appendChild(style);
    }

    const list = section.querySelector("#ap-music-list");
    const count = section.querySelector("#ap-music-count");
    const status = section.querySelector("#ap-music-status");
    const audio = section.querySelector("#ap-music-audio");
    const progress = section.querySelector("#ap-music-progress");
    const youtubePlayer = section.querySelector("#ap-music-youtube-player");
    let tracks = [];
    let currentIndex = -1;
    let youtubeActive = false;

    const setStatus = (message = "") => { status.textContent = message; };
    const closeYoutubePlayer = () => {
      youtubeActive = false;
      youtubePlayer.hidden = true;
      youtubePlayer.replaceChildren();
    };
    const updateRows = () => {
      section.querySelectorAll(".ap-music-track").forEach((row) => {
        const index = Number(row.dataset.index);
        const active = index === currentIndex;
        const track = tracks[index];
        const playing = active && (track?.youtubeId ? youtubeActive : !audio.paused);
        row.classList.toggle("is-active", active);
        row.classList.toggle("is-playing", playing);
        const button = row.querySelector("button");
        if (button) {
          const label = track?.youtubeId
            ? (active && youtubeActive ? "Close YouTube player for " : "Play ") + track.title
            : (playing ? "Pause " : "Play ") + track.title;
          button.setAttribute("aria-label", label);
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
        const format = track.youtubeId ? "YOUTUBE" : track.src.split(".").pop().toUpperCase();
        return `<div class="ap-music-track" data-index="${index}">
          <span class="ap-music-track-number">${String(index + 1).padStart(2, "0")}</span>
          <div class="ap-music-track-copy"><span class="ap-music-track-name">${escapeHTML(track.title)}</span><span class="ap-music-track-artist">${escapeHTML(track.artist || "Apokolips playlist")}</span></div>
          <span class="ap-music-format">${format}</span>
          <button class="ap-music-play" type="button" aria-label="Play ${escapeHTML(track.title)}" aria-pressed="false" data-play="${index}"><span class="ap-music-play-symbol" aria-hidden="true">▶</span><span class="ap-music-bars" aria-hidden="true"><i></i><i></i><i></i></span></button>
        </div>`;
      }).join("");
      updateRows();
    };
    const playTrack = async (index) => {
      const track = tracks[index];
      if (!track) return;

      if (track.youtubeId) {
        if (currentIndex === index && youtubeActive) {
          closeYoutubePlayer();
          setStatus("YOUTUBE PLAYER CLOSED");
          updateRows();
          return;
        }
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
        progress.style.width = "0%";
        currentIndex = index;
        youtubeActive = true;
        const iframe = document.createElement("iframe");
        iframe.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(track.youtubeId) + "?autoplay=1&rel=0&playsinline=1";
        iframe.title = "YouTube player: " + track.title;
        iframe.loading = "lazy";
        iframe.referrerPolicy = "strict-origin-when-cross-origin";
        iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        iframe.allowFullscreen = true;
        youtubePlayer.replaceChildren(iframe);
        youtubePlayer.hidden = false;
        setStatus("YOUTUBE PLAYER · " + track.title.toUpperCase());
        updateRows();
        return;
      }

      closeYoutubePlayer();
      if (currentIndex === index && !audio.paused) {
        audio.pause();
        return;
      }
      if (currentIndex !== index) {
        currentIndex = index;
        audio.src = new URL(track.src, document.baseURI).href;
        audio.load();
      }
      try {
        await audio.play();
        setStatus("NOW PLAYING · " + track.title.toUpperCase());
      } catch {
        setStatus("Unable to play this file. Check the audio file and try again.");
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
      else { currentIndex = -1; progress.style.width = "0%"; updateRows(); setStatus("PLAYLIST FINISHED"); }
    });
    audio.addEventListener("timeupdate", () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) progress.style.width = (audio.currentTime / audio.duration * 100) + "%";
    });
    audio.addEventListener("error", () => setStatus("This audio file could not be loaded. Please check its path."));
    document.addEventListener("visibilitychange", () => { if (document.hidden && !audio.paused) audio.pause(); });

    fetch(MANIFEST_URL, { cache: "no-cache" })
      .then((response) => { if (!response.ok) throw new Error("Playlist manifest unavailable"); return response.json(); })
      .then((data) => {
        const input = Array.isArray(data.tracks) ? data.tracks : [];
        tracks = input.filter((track) => {
          if (!track || typeof track.title !== "string") return false;
          if (typeof track.youtubeId === "string") return /^[A-Za-z0-9_-]{11}$/.test(track.youtubeId);
          if (typeof track.src !== "string" || !/\.(mp3|wav)$/i.test(track.src)) return false;
          try { return new URL(track.src, document.baseURI).origin === location.origin; } catch { return false; }
        }).map((track) => ({
          title: String(track.title || track.src?.split("/").pop() || "Untitled track"),
          artist: String(track.artist || ""),
          src: typeof track.src === "string" ? track.src : "",
          youtubeId: typeof track.youtubeId === "string" ? track.youtubeId : ""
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