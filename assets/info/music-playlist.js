const PLAYLIST_URL = new URL("../music/playlist.json", import.meta.url);

function makeSvg() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", "M9 18V5l12-2v13 M9 9l12-2 M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm12-2a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z");
  svg.append(path);
  return svg;
}

function initMusicPlaylist() {
  const contact = document.querySelector(".info-content-grid");
  if (!contact || document.getElementById("favourite-music")) return false;

  const section = document.createElement("section");
  section.id = "favourite-music";
  section.className = "panel music-playlist-section info-reveal";
  section.setAttribute("aria-labelledby", "music-playlist-title");

  const head = document.createElement("div");
  head.className = "music-playlist-head";
  const cover = document.createElement("div");
  cover.className = "music-playlist-cover";
  cover.setAttribute("aria-hidden", "true");
  cover.append(makeSvg());
  const heading = document.createElement("div");
  heading.className = "music-playlist-heading";
  const kicker = document.createElement("div");
  kicker.className = "music-playlist-kicker";
  kicker.textContent = "A LITTLE SOUNDTRACK";
  const title = document.createElement("h2");
  title.id = "music-playlist-title";
  title.textContent = "My Favourite Music";
  const subtitle = document.createElement("p");
  subtitle.className = "music-playlist-subtitle";
  subtitle.textContent = "A few tracks I keep coming back to.";
  heading.append(kicker, title, subtitle);
  const count = document.createElement("span");
  count.className = "music-playlist-count";
  count.textContent = "0 TRACKS";
  head.append(cover, heading, count);

  const list = document.createElement("div");
  list.className = "music-playlist-list";
  list.setAttribute("role", "list");
  const status = document.createElement("p");
  status.className = "music-playlist-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.textContent = "SELECT A TRACK TO LISTEN";
  const footer = document.createElement("div");
  footer.className = "music-playlist-footer";
  footer.textContent = "PERSONAL COLLECTION · MP3 / WAV";
  const audio = document.createElement("audio");
  audio.preload = "none";
  audio.setAttribute("aria-label", "Favourite music playback");
  audio.hidden = true;
  section.append(head, list, status, footer, audio);
  contact.insertAdjacentElement("afterend", section);

  let tracks = [];
  let currentIndex = -1;
  let isPlaying = false;

  function render() {
    list.replaceChildren();
    count.textContent = tracks.length + (tracks.length === 1 ? " TRACK" : " TRACKS");
    if (!tracks.length) {
      const empty = document.createElement("div");
      empty.className = "music-playlist-empty";
      const strong = document.createElement("strong");
      strong.textContent = "The playlist is taking shape.";
      const note = document.createElement("span");
      note.textContent = "Favourite tracks will appear here soon.";
      empty.append(strong, note);
      list.append(empty);
      return;
    }
    tracks.forEach((track, index) => {
      const row = document.createElement("div");
      row.className = "music-track" + (index === currentIndex ? " is-current" : "");
      row.setAttribute("role", "listitem");
      const number = document.createElement("span");
      number.className = "music-track-index";
      number.textContent = String(index + 1).padStart(2, "0");
      if (index === currentIndex && isPlaying) {
        number.replaceChildren();
        const bars = document.createElement("span");
        bars.className = "music-playing-bars";
        bars.setAttribute("aria-label", "Playing");
        for (let i = 0; i < 4; i++) bars.append(document.createElement("i"));
        number.append(bars);
      }
      const info = document.createElement("span");
      info.className = "music-track-info";
      const name = document.createElement("span");
      name.className = "music-track-title";
      name.textContent = track.title || track.file || "Untitled track";
      const artist = document.createElement("span");
      artist.className = "music-track-artist";
      artist.textContent = track.artist || "Favourite collection";
      info.append(name, artist);
      const format = document.createElement("span");
      format.className = "music-track-format";
      format.textContent = (track.format || (track.src.split(".").pop() || "AUDIO")).toUpperCase();
      const button = document.createElement("button");
      button.className = "music-track-play";
      button.type = "button";
      button.setAttribute("aria-label", (index === currentIndex && isPlaying ? "Pause " : "Play ") + (track.title || "track"));
      button.textContent = index === currentIndex && isPlaying ? "Ⅱ" : "▶";
      button.addEventListener("click", () => toggleTrack(index));
      row.classList.toggle("is-playing", index === currentIndex && isPlaying);
      row.append(number, info, format, button);
      list.append(row);
    });
  }

  function toggleTrack(index) {
    if (index === currentIndex && isPlaying) {
      audio.pause();
      return;
    }
    if (index !== currentIndex) {
      currentIndex = index;
      audio.src = new URL(tracks[index].src, document.baseURI).href;
    }
    const promise = audio.play();
    if (promise && typeof promise.catch === "function") {
      promise.catch(() => {
        isPlaying = false;
        status.textContent = "THIS TRACK COULD NOT BE PLAYED";
        render();
      });
    }
    status.textContent = "NOW PLAYING · " + (tracks[index].title || tracks[index].file || "TRACK").toUpperCase();
    render();
  }

  audio.addEventListener("play", () => { isPlaying = true; render(); });
  audio.addEventListener("pause", () => { isPlaying = false; render(); });
  audio.addEventListener("ended", () => {
    if (currentIndex < tracks.length - 1) toggleTrack(currentIndex + 1);
    else { isPlaying = false; status.textContent = "PLAYLIST COMPLETE"; render(); }
  });
  audio.addEventListener("error", () => {
    isPlaying = false;
    status.textContent = "AUDIO FILE UNAVAILABLE — CHECK THE TRACK PATH";
    render();
  });

  fetch(PLAYLIST_URL)
    .then(response => {
      if (!response.ok) throw new Error("Playlist manifest unavailable");
      return response.json();
    })
    .then(data => {
      tracks = Array.isArray(data.tracks) ? data.tracks.filter(track =>
        track && typeof track.src === "string" && /\.(mp3|wav|ogg|m4a|aac)$/i.test(track.src)
      ) : [];
      render();
      if (tracks.length) status.textContent = "SELECT A TRACK TO LISTEN";
    })
    .catch(() => {
      render();
      status.textContent = "PLAYLIST DETAILS WILL BE AVAILABLE SOON";
    });

  return true;
}

function bootPlaylist() {
  if (initMusicPlaylist()) return;
  const observer = new MutationObserver(() => {
    if (initMusicPlaylist()) observer.disconnect();
  });
  observer.observe(document.getElementById("info-root") || document.body, { childList: true, subtree: true });
  window.setTimeout(() => observer.disconnect(), 12000);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootPlaylist, { once: true });
} else {
  bootPlaylist();
}
