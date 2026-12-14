/* Vox-Apokolips browser client. Mimvox API credentials never enter the browser. */
(() => {
  const BRIDGE = "http://127.0.0.1:8766";
  const key = sessionStorage.getItem("voxBridgeKey") || "";
  const status = document.getElementById("connectionStatus");
  const dot = document.querySelector(".dot");
  const setStatus = (text, ok = false) => {
    if (status) status.textContent = text;
    if (dot) dot.style.background = ok ? "var(--good)" : "#f5b96c";
  };
  const panel = document.createElement("section");
  panel.className = "api-card";
  panel.style.margin = "0 0 18px";
  panel.innerHTML = `
    <h3>Connect your local Mimvox engine</h3>
    <p>Run the Vox-Apokolips bridge on the computer that has Mimvox installed. Paste the temporary bridge key shown in its terminal. Your Mimvox API token stays on that computer.</p>
    <div style="display:flex;gap:9px;flex-wrap:wrap;margin-top:12px">
      <input id="voxBridgeKey" type="password" autocomplete="off" placeholder="Local bridge key" aria-label="Local bridge key" style="flex:1;min-width:180px;background:#090812;border:1px solid #302c45;border-radius:11px;padding:12px;color:#fff">
      <button class="btn" id="voxConnect">Connect engine</button>
    </div>
    <p id="voxBridgeHelp" style="margin-top:9px">Bridge address: 127.0.0.1:8766 · Key is kept for this browser tab only.</p>`;
  const hero = document.querySelector(".hero");
  if (hero) hero.insertAdjacentElement("afterend", panel);
  const keyInput = panel.querySelector("#voxBridgeKey");
  keyInput.value = key;

  async function call(path, options = {}) {
    const secret = keyInput.value.trim();
    if (!secret) throw new Error("Paste the local bridge key first.");
    const response = await fetch(BRIDGE + path, {
      ...options,
      headers: { ...(options.headers || {}), Authorization: "Bearer " + secret }
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Local bridge returned HTTP " + response.status);
    }
    return response;
  }
  async function connect() {
    sessionStorage.setItem("voxBridgeKey", keyInput.value.trim());
    setStatus("CHECKING LOCAL ENGINE…");
    const response = await call("/health");
    const data = await response.json();
    if (!data.connected) throw new Error("Mimvox engine is not ready. Open Mimvox and enable Settings → API.");
    setStatus("MIMVOX CONNECTED", true);
    panel.querySelector("#voxBridgeHelp").textContent = "Connected. Your Mimvox engine is ready on this computer.";
    try {
      const voicesResponse = await call("/voices");
      const voices = await voicesResponse.json();
      const help = panel.querySelector("#voxBridgeHelp");
      const count = Array.isArray(voices) ? voices.length : Array.isArray(voices?.data) ? voices.data.length : null;
      if (count !== null) help.textContent += " " + count + " saved voice(s) detected.";
    } catch (_) {}
  }
  panel.querySelector("#voxConnect").addEventListener("click", async () => {
    try { await connect(); }
    catch (error) { setStatus("ENGINE NOT CONNECTED"); panel.querySelector("#voxBridgeHelp").textContent = error.message; }
  });

  async function generate(text, voice, format, resultId, audioId, messageId) {
    const result = document.getElementById(resultId);
    const audio = document.getElementById(audioId);
    const message = document.getElementById(messageId);
    result.classList.add("show");
    if (!text.trim()) { message.textContent = "Enter some text first."; return; }
    if (!voice.trim()) { message.textContent = "Enter a saved Mimvox voice name or ID."; return; }
    message.textContent = "Generating speech on your local Mimvox engine…";
    const button = resultId === "speechResult" ? document.getElementById("generateSpeech") : document.getElementById("multiGenerate");
    if (button) button.disabled = true;
    try {
      const response = await call("/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: text, voice, response_format: format })
      });
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      if (audio.dataset.objectUrl) URL.revokeObjectURL(audio.dataset.objectUrl);
      audio.dataset.objectUrl = url;
      audio.src = url;
      audio.load();
      if (resultId === "speechResult") {
        const download = document.getElementById("speechDownload");
        download.href = url;
        download.download = "vox-apokolips." + format;
        download.style.display = "inline-block";
      }
      message.textContent = "Done. Audio generated locally — preview or download it.";
      setStatus("MIMVOX CONNECTED", true);
    } catch (error) {
      message.textContent = error.message + " Make sure Mimvox and the local bridge are both running.";
      setStatus("ENGINE NOT CONNECTED");
    } finally { if (button) button.disabled = false; }
  }

  const speakButton = document.getElementById("generateSpeech");
  speakButton?.addEventListener("click", event => {
    event.preventDefault(); event.stopImmediatePropagation();
    generate(document.getElementById("speechText").value, document.getElementById("voiceName").value, document.getElementById("speechFormat").value, "speechResult", "speechAudio", "speechMessage");
  }, true);
  const multiButton = document.getElementById("multiGenerate");
  multiButton?.addEventListener("click", event => {
    event.preventDefault(); event.stopImmediatePropagation();
    generate(document.getElementById("multiText").value, document.getElementById("multiVoice").value, "mp3", "multiResult", "multiAudio", "multiMessage");
  }, true);

  setStatus("LOCAL BRIDGE NOT CONNECTED");
  if (key) connect().catch(error => { setStatus("ENGINE NOT CONNECTED"); panel.querySelector("#voxBridgeHelp").textContent = error.message; });
})();