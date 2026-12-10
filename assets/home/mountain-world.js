/* Apokolips — real-world 3D mountain fly-through.
 * Terrain + satellite imagery: three-map-terrain (MIT); data credits are shown in-scene.
 */
(() => {
  "use strict";
  if (window.__APOKOLIPS_REAL_MOUNTAIN__) return;
  window.__APOKOLIPS_REAL_MOUNTAIN__ = true;

  const shell = document.querySelector(".app-shell");
  if (!shell) {
    const observer = new MutationObserver(() => {
      const ready = document.querySelector(".app-shell");
      if (ready) { observer.disconnect(); start(ready); }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    return;
  }
  start(shell);

  async function start(root) {
    const mobile = matchMedia("(max-width:700px)").matches;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canvas = document.createElement("canvas");
    canvas.className = "apokolips-mountain-canvas";
    canvas.setAttribute("aria-label", "Interactive real-world 3D mountain landscape. Fly using the keyboard or touch controls.");
    canvas.setAttribute("role", "img");
    root.insertBefore(canvas, root.firstChild);

    const ui = document.createElement("section");
    ui.className = "apokolips-flight-ui";
    ui.innerHTML =
      '<div class="ap-flight-brand"><span>APOKOLIPS · MOUNTAIN WORLD</span><strong>Explore beyond the horizon.</strong><small>Real elevation · satellite imagery · free flight</small></div>' +
      '<div class="ap-flight-nav" aria-label="Explore Apokolips">' +
        '<a href="./info.html">About Me</a><a href="./My-project.html">My Projects</a><a href="./project.gallery.html">Community Gallery</a><a href="./blog.html">Blog</a>' +
      '</div>' +
      '<button class="ap-flight-enter" type="button">Enter flight mode</button>' +
      '<div class="ap-flight-hud"><span class="ap-flight-status">LOADING TERRAIN DATA…</span><span class="ap-flight-position">ALT —</span></div>' +
      '<div class="ap-flight-help">CLICK THE WORLD · WASD MOVE · MOUSE LOOK · SPACE / CTRL UP & DOWN · SHIFT BOOST · ESC RELEASE</div>' +
      '<div class="ap-flight-credits" aria-live="polite">Terrain and imagery credits will appear here.</div>' +
      '<div class="ap-flight-touch" aria-label="Touch flight controls">' +
        '<div class="ap-flight-pad"><button data-key="KeyW" aria-label="Forward">▲</button><div><button data-key="KeyA" aria-label="Left">◀</button><button data-key="KeyS" aria-label="Backward">▼</button><button data-key="KeyD" aria-label="Right">▶</button></div></div>' +
        '<div class="ap-flight-vertical"><button data-key="Space">UP</button><button data-key="ControlLeft">DOWN</button></div>' +
      '</div>' +
      '<div class="ap-flight-loading"><i></i><strong>Preparing the mountain world</strong><small>Loading elevation and satellite tiles…</small></div>';
    root.appendChild(ui);

    const status = ui.querySelector(".ap-flight-status");
    const position = ui.querySelector(".ap-flight-position");
    const credits = ui.querySelector(".ap-flight-credits");
    const loading = ui.querySelector(".ap-flight-loading");
    const enter = ui.querySelector(".ap-flight-enter");
    const keys = new Set();
    let renderer, map, camera, scene, raf = 0, last = 0, yaw = 0, pitch = -0.42;
    let pointerDown = false, lastX = 0, lastY = 0, pointerLocked = false, failed = false;

    try {
      const THREE_URL = "https://esm.sh/three@0.186.1";
      const TERRAIN_URL = "https://esm.sh/three-map-terrain@3.5.7?external=three";
      const THREE = await import(THREE_URL);
      const { Map: RealTerrainMap } = await import(TERRAIN_URL);
      if (!canvas.isConnected) return;

      renderer = new THREE.WebGLRenderer({
        canvas, antialias: !mobile, alpha: false, powerPreference: "low-power"
      });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1 : 1.35));
      renderer.setSize(innerWidth, innerHeight, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0xa9bdc4);
      scene.fog = new THREE.Fog(0xa9bdc4, 1050, 5200);

      camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 1, 9000);
      camera.up.set(0, 0, 1);
      camera.position.set(0, -1180, 620);

      scene.add(new THREE.HemisphereLight(0xe5f2ff, 0x66715d, 1.7));
      const sun = new THREE.DirectionalLight(0xfff0d8, 2.15);
      sun.position.set(-900, -500, 1800);
      scene.add(sun);

      // Knuckles Mountain Range, Sri Lanka: real elevation + Sentinel-2 imagery.
      map = new RealTerrainMap({
        source: { api: "eox" },
        location: { lat: 7.45, lon: 80.75 },
        options: {
          nTiles: 3,
          zoom: 12,
          tileSize: 900,
          tileSegments: mobile ? 48 : 72,
          exaggeration: 1.7,
          imageryZoomOffset: 0
        }
      });
      scene.add(map.terrain);
      map.focus = camera.position;
      status.textContent = "LOADING KNUCKLES MOUNTAIN RANGE…";
      await map.init();
      if (!canvas.isConnected) { map.clean?.(); return; }
      root.classList.add("apokolips-mountain-ready");
      credits.textContent = (map.attributions || []).join(" · ");
      status.textContent = "TERRAIN READY · KNUCKLES RANGE, SRI LANKA";
      loading.classList.add("is-hidden");

      function direction() {
        const cp = Math.cos(pitch);
        return new THREE.Vector3(Math.sin(yaw) * cp, Math.cos(yaw) * cp, Math.sin(pitch)).normalize();
      }
      function orient() {
        camera.lookAt(camera.position.clone().add(direction()));
      }
      orient();

      function look(dx, dy) {
        yaw -= dx * 0.0022;
        pitch = Math.max(-1.35, Math.min(1.25, pitch - dy * 0.002));
        orient();
      }

      function requestFlight() {
        if (!mobile && canvas.requestPointerLock) canvas.requestPointerLock();
        else status.textContent = "TOUCH TO LOOK · USE THE FLIGHT PAD";
      }
      enter.addEventListener("click", requestFlight);
      canvas.addEventListener("click", () => {
        if (!mobile && !pointerLocked) requestFlight();
      });
      document.addEventListener("pointerlockchange", () => {
        pointerLocked = document.pointerLockElement === canvas;
        enter.textContent = pointerLocked ? "Flight mode active" : "Enter flight mode";
      });
      document.addEventListener("mousemove", e => {
        if (pointerLocked) look(e.movementX, e.movementY);
      });

      canvas.addEventListener("pointerdown", e => {
        if (pointerLocked) return;
        pointerDown = true; lastX = e.clientX; lastY = e.clientY;
        canvas.setPointerCapture?.(e.pointerId);
      });
      canvas.addEventListener("pointermove", e => {
        if (!pointerDown || pointerLocked) return;
        look(e.clientX - lastX, e.clientY - lastY);
        lastX = e.clientX; lastY = e.clientY;
      });
      const releasePointer = () => { pointerDown = false; };
      canvas.addEventListener("pointerup", releasePointer);
      canvas.addEventListener("pointercancel", releasePointer);

      document.addEventListener("keydown", e => {
        if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
        keys.add(e.code);
      });
      document.addEventListener("keyup", e => keys.delete(e.code));
      window.addEventListener("blur", () => keys.clear());

      ui.querySelectorAll("[data-key]").forEach(button => {
        const code = button.dataset.key;
        const on = e => { e.preventDefault(); keys.add(code); };
        const off = e => { e.preventDefault(); keys.delete(code); };
        button.addEventListener("pointerdown", on);
        ["pointerup", "pointerleave", "pointercancel"].forEach(type => button.addEventListener(type, off));
      });

      function resize() {
        if (!camera || !renderer) return;
        camera.aspect = innerWidth / innerHeight;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1 : 1.35));
        renderer.setSize(innerWidth, innerHeight, false);
      }
      window.addEventListener("resize", resize, { passive: true });

      function frame(now) {
        raf = requestAnimationFrame(frame);
        if (document.visibilityState !== "visible") { last = now; return; }
        const dt = Math.min((now - (last || now)) / 1000, 0.05);
        last = now;
        const forward = direction();
        const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
        const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 520 : 190;
        if (keys.has("KeyW") || keys.has("ArrowUp")) camera.position.addScaledVector(forward, speed * dt);
        if (keys.has("KeyS") || keys.has("ArrowDown")) camera.position.addScaledVector(forward, -speed * dt);
        if (keys.has("KeyA") || keys.has("ArrowLeft")) camera.position.addScaledVector(right, -speed * dt);
        if (keys.has("KeyD") || keys.has("ArrowRight")) camera.position.addScaledVector(right, speed * dt);
        if (keys.has("Space")) camera.position.z += speed * dt;
        if (keys.has("ControlLeft") || keys.has("ControlRight")) camera.position.z -= speed * dt;
        camera.position.x = THREE.MathUtils.clamp(camera.position.x, -1280, 1280);
        camera.position.y = THREE.MathUtils.clamp(camera.position.y, -1280, 1280);
        camera.position.z = THREE.MathUtils.clamp(camera.position.z, 35, 1800);
        position.textContent = "ALT " + Math.round(camera.position.z) + " m";
        if (!reduced || keys.size) renderer.render(scene, camera);
        else renderer.render(scene, camera);
      }
      raf = requestAnimationFrame(frame);
      window.addEventListener("pagehide", () => {
        cancelAnimationFrame(raf);
        renderer?.dispose();
        map?.clean?.();
      }, { once: true });
    } catch (error) {
      failed = true;
      loading.classList.add("is-hidden");
      status.textContent = "3D WORLD UNAVAILABLE";
      const message = document.createElement("p");
      message.className = "ap-flight-error";
      message.textContent = "The terrain could not be loaded. Check the connection and reload the page.";
      ui.appendChild(message);
      console.error("[Apokolips mountain world]", error);
    }
  }
})();