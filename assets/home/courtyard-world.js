/* Apokolips Courtyard — original Three.js scene.
 * Procedural architecture and effects; no third-party scene assets.
 */
(() => {
  "use strict";
  if (window.__APOKOLIPS_COURTYARD__) return;
  window.__APOKOLIPS_COURTYARD__ = true;

  const boot = () => {
    const root = document.querySelector(".app-shell");
    if (!root) return false;
    start(root);
    return true;
  };
  if (!boot()) {
    const observer = new MutationObserver(() => {
      if (boot()) observer.disconnect();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  async function start(root) {
    const mobile = matchMedia("(max-width: 700px)").matches;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lowPower = mobile || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    const canvas = document.createElement("canvas");
    canvas.className = "ap-courtyard-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Interactive 3D concrete courtyard with water, architectural lighting and navigation.");
    root.insertBefore(canvas, root.firstChild);

    const ui = document.createElement("section");
    ui.className = "ap-courtyard-ui";
    ui.innerHTML =
      '<div class="ap-courtyard-topline"><span>APOKOLIPS / SPATIAL PORTAL</span><span class="ap-courtyard-live"><i></i> ENVIRONMENT ONLINE</span></div>' +
      '<div class="ap-courtyard-intro"><small>AN INTERACTIVE DIGITAL SPACE</small><h1>Ideas become<br><em>something real.</em></h1><p>A place where imagination takes form.</p></div>' +
      '<nav class="ap-courtyard-nav" aria-label="Explore Apokolips">' +
        '<a href="./info.html"><b>01</b><span>About Me<small>Discover the creator</small></span><i>↗</i></a>' +
        '<a href="./My-project.html"><b>02</b><span>My Projects<small>Explore what is being built</small></span><i>↗</i></a>' +
        '<a href="./project.gallery.html"><b>03</b><span>Community Gallery<small>Made by the community</small></span><i>↗</i></a>' +
        '<a href="./blog.html"><b>04</b><span>Journal<small>Notes and ideas</small></span><i>↗</i></a>' +
      '</nav>' +
      '<div class="ap-courtyard-enter-wrap"><button class="ap-courtyard-enter" type="button"><span class="ap-enter-ring"></span><span class="ap-enter-label">HOLD TO ENTER</span><small>Hold for a moment to reveal the space</small></button></div>' +
      '<div class="ap-courtyard-hud"><span class="ap-hud-coord">06°N · 80°E</span><span class="ap-hud-divider"></span><span class="ap-hud-state">BLUEPRINT MODE</span></div>' +
      '<div class="ap-courtyard-bottom"><span>APOKOLIPS © ' + new Date().getFullYear() + '</span><span>DRAG TO LOOK · SCROLL TO EXPLORE</span><span>DESIGNED IN SRI LANKA</span></div>' +
      '<div class="ap-courtyard-loader"><span class="ap-loader-mark">A</span><strong>Constructing the space</strong><small>Preparing geometry and light</small><div><i></i></div></div>' +
      '<div class="ap-courtyard-error" role="status" hidden>3D mode is unavailable in this browser. You can still use the navigation above.</div>';
    root.appendChild(ui);

    const enter = ui.querySelector(".ap-courtyard-enter");
    const enterLabel = ui.querySelector(".ap-enter-label");
    const loader = ui.querySelector(".ap-courtyard-loader");
    const hudState = ui.querySelector(".ap-hud-state");
    const error = ui.querySelector(".ap-courtyard-error");
    let renderer, scene, camera, raf = 0, disposed = false, entered = false;
    let holdTimer = 0, holdStart = 0, pointerDown = false, lastX = 0, lastY = 0;
    let targetYaw = 0, yaw = 0, targetPitch = -0.12, pitch = -0.12, zoom = 1;
    let waterGeometry, waterBase, waterPositions, waterMesh, particles, particleData = [];
    let revealStart = 0, lastFrame = 0, resizeObserver;

    try {
      const THREE = await import("https://esm.sh/three@0.186.1");
      if (!canvas.isConnected) return;
      const maxDpr = lowPower ? 1 : 1.5;
      const viewDistance = mobile ? 20.5 : 13.8;
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: !lowPower,
        alpha: false,
        powerPreference: "low-power",
        stencil: false,
        depth: true
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = !lowPower;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x10191b);
      scene.fog = new THREE.FogExp2(0x172426, 0.018);
      camera = new THREE.PerspectiveCamera(mobile ? 62 : 48, window.innerWidth / window.innerHeight, 0.1, 100);
      camera.position.set(0, 3.6, 13.8);

      const ambient = new THREE.HemisphereLight(0xc8e6e8, 0x171b1a, 1.55);
      scene.add(ambient);
      const key = new THREE.DirectionalLight(0xffe6c6, 3.0);
      key.position.set(-5, 10, 5);
      key.castShadow = !lowPower;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -12; key.shadow.camera.right = 12;
      key.shadow.camera.top = 12; key.shadow.camera.bottom = -12;
      scene.add(key);
      const cyan = new THREE.PointLight(0x45d8e7, 22, 16, 2);
      cyan.position.set(0, 3.2, -2.2); scene.add(cyan);
      const warm = new THREE.PointLight(0xe9b98a, 11, 14, 2);
      warm.position.set(-5, 2.8, 0); scene.add(warm);

      const world = new THREE.Group();
      scene.add(world);
      const concrete = new THREE.MeshStandardMaterial({ color: 0x777c78, roughness: 0.88, metalness: 0.04 });
      const paleConcrete = new THREE.MeshStandardMaterial({ color: 0xa4a69e, roughness: 0.82, metalness: 0.03 });
      const darkConcrete = new THREE.MeshStandardMaterial({ color: 0x343d3b, roughness: 0.72, metalness: 0.12 });
      const glass = new THREE.MeshPhysicalMaterial({ color: 0x8bcbd0, roughness: 0.12, metalness: 0.25, transmission: 0.22, transparent: true, opacity: 0.58, thickness: 0.4 });
      const emissive = new THREE.MeshBasicMaterial({ color: 0x64dce8 });
      const floorMat = new THREE.MeshStandardMaterial({ color: 0x343e3d, roughness: 0.34, metalness: 0.22 });

      function addBox(w, h, d, x, y, z, material, parent) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        mesh.position.set(x, y, z);
        mesh.castShadow = !lowPower;
        mesh.receiveShadow = !lowPower;
        (parent || world).add(mesh);
        return mesh;
      }
      function addColumn(x, z, height, width) {
        addBox(width, height, width, x, height / 2, z, paleConcrete);
        addBox(width * 1.22, 0.16, width * 1.22, x, height, z, concrete);
        addBox(width * 1.12, 0.12, width * 1.12, x, 0.12, z, darkConcrete);
      }

      // Floating courtyard plinth and architectural shell.
      addBox(18, 0.55, 18, 0, -0.38, 0, darkConcrete);
      addBox(16.8, 0.12, 16.8, 0, -0.04, 0, paleConcrete);
      addBox(16.8, 5.8, 0.48, 0, 2.85, -8.15, concrete);
      addBox(0.48, 5.8, 16.8, -8.15, 2.85, 0, concrete);
      addBox(0.48, 5.8, 16.8, 8.15, 2.85, 0, concrete);
      // Rear wall is a framed portal, leaving a view through the threshold.
      addBox(5.0, 5.8, 0.5, -5.9, 2.85, -8.1, paleConcrete);
      addBox(5.0, 5.8, 0.5, 5.9, 2.85, -8.1, paleConcrete);
      addBox(6.8, 0.75, 0.58, 0, 5.42, -8.1, paleConcrete);
      addBox(17.0, 0.32, 17.0, 0, 5.85, 0, darkConcrete);
      // Open roof ribs and a suspended light canopy.
      for (let i = -3; i <= 3; i++) {
        addBox(0.10, 0.12, 16.5, i * 2.35, 5.66, 0, paleConcrete);
      }
      addBox(0.08, 0.08, 15.8, 0, 5.48, 0, emissive);
      // Recessed reflecting pool.
      addBox(8.6, 0.18, 5.2, 0, 0.045, -2.2, darkConcrete);
      addBox(8.15, 0.08, 4.75, 0, 0.15, -2.2, floorMat);
      const rimMat = new THREE.MeshStandardMaterial({ color: 0x9ba39e, roughness: 0.55 });
      addBox(8.75, 0.12, 0.16, 0, 0.20, -4.82, rimMat);
      addBox(8.75, 0.12, 0.16, 0, 0.20, 0.42, rimMat);
      addBox(0.16, 0.12, 5.25, -4.30, 0.20, -2.2, rimMat);
      addBox(0.16, 0.12, 5.25, 4.30, 0.20, -2.2, rimMat);
      // Walkway slabs.
      for (let i = -3; i <= 3; i++) {
        addBox(1.8, 0.08, 1.1, i * 2.15, 0.12, 4.9, i % 2 ? paleConcrete : concrete);
      }
      // Columns, beams and glass fins.
      addColumn(-6.5, 4.8, 4.9, 0.72); addColumn(6.5, 4.8, 4.9, 0.72);
      addColumn(-6.5, -4.8, 4.9, 0.72); addColumn(6.5, -4.8, 4.9, 0.72);
      addBox(14.0, 0.38, 0.8, 0, 5.0, 4.8, paleConcrete);
      for (let i = 0; i < 5; i++) {
        const fin = addBox(0.055, 3.8, 2.6, -5.1 + i * 2.55, 2.05, -6.9, glass);
        fin.castShadow = false;
      }
      // Slender luminous architectural seams.
      addBox(0.035, 4.4, 0.04, -7.88, 2.4, -1.5, emissive);
      addBox(0.035, 4.4, 0.04, 7.88, 2.4, -1.5, emissive);
      addBox(3.2, 0.025, 0.035, 0, 4.98, -7.82, emissive);

      // Water surface: a subtle animated height field with restrained reflections.
      waterGeometry = new THREE.PlaneGeometry(7.95, 4.55, lowPower ? 22 : 38, lowPower ? 14 : 24);
      waterBase = waterGeometry.attributes.position.array.slice();
      waterPositions = waterGeometry.attributes.position;
      const waterMaterial = new THREE.MeshPhysicalMaterial({
        color: 0x285a60, roughness: 0.16, metalness: 0.42,
        clearcoat: 1, clearcoatRoughness: 0.08, transparent: true, opacity: 0.86
      });
      waterMesh = new THREE.Mesh(waterGeometry, waterMaterial);
      waterMesh.rotation.x = -Math.PI / 2;
      waterMesh.position.set(0, 0.235, -2.2);
      waterMesh.receiveShadow = !lowPower;
      world.add(waterMesh);

      // Water curtain at the far threshold.
      const fallCount = lowPower ? 180 : 420;
      const fallPositions = new Float32Array(fallCount * 3);
      const fallGeo = new THREE.BufferGeometry();
      const fallSpeeds = [];
      for (let i = 0; i < fallCount; i++) {
        fallPositions[i * 3] = (Math.random() - 0.5) * 5.4;
        fallPositions[i * 3 + 1] = Math.random() * 4.3 + 0.3;
        fallPositions[i * 3 + 2] = -7.62 + Math.random() * 0.12;
        fallSpeeds.push(1.1 + Math.random() * 2.4);
      }
      fallGeo.setAttribute("position", new THREE.BufferAttribute(fallPositions, 3));
      const fall = new THREE.Points(fallGeo, new THREE.PointsMaterial({ color: 0x9cecf0, size: lowPower ? 0.025 : 0.032, transparent: true, opacity: 0.52, depthWrite: false }));
      world.add(fall);

      // Atmospheric dust and cyan motes.
      const particleCount = lowPower ? 260 : 680;
      const pArray = new Float32Array(particleCount * 3);
      const pGeo = new THREE.BufferGeometry();
      for (let i = 0; i < particleCount; i++) {
        const x = (Math.random() - 0.5) * 15;
        const y = Math.random() * 5.2 + 0.2;
        const z = (Math.random() - 0.5) * 15;
        pArray[i * 3] = x; pArray[i * 3 + 1] = y; pArray[i * 3 + 2] = z;
        particleData.push({ x: x, y: y, z: z, speed: 0.12 + Math.random() * 0.32, phase: Math.random() * 6.28 });
      }
      pGeo.setAttribute("position", new THREE.BufferAttribute(pArray, 3));
      particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0x9be9ed, size: lowPower ? 0.025 : 0.035, transparent: true, opacity: 0.46, depthWrite: false, blending: THREE.AdditiveBlending }));
      world.add(particles);

      // Fine blueprint edges: architectural wireframe is the initial state.
      const wireGroup = new THREE.Group();
      const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x67dce8, transparent: true, opacity: 0.78 });
      world.traverse(obj => {
        if (!obj.isMesh || obj === waterMesh) return;
        const edges = new THREE.EdgesGeometry(obj.geometry, 22);
        const lines = new THREE.LineSegments(edges, edgeMaterial);
        lines.position.copy(obj.position);
        lines.rotation.copy(obj.rotation);
        lines.scale.copy(obj.scale);
        wireGroup.add(lines);
      });
      world.add(wireGroup);
      world.traverse(obj => {
        if (obj.isMesh && obj !== waterMesh && obj.material && obj.material.transparent !== true) {
          obj.material = obj.material.clone();
          obj.material.transparent = true;
          obj.material.opacity = 0.075;
        }
      });

      // A restrained cyan floor reflection and soft atmospheric volume.
      const glow = new THREE.Mesh(new THREE.CircleGeometry(4.8, 48), new THREE.MeshBasicMaterial({ color: 0x1c9aa6, transparent: true, opacity: 0.12, depthWrite: false }));
      glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.02, -2.2); world.add(glow);

      function updateWater(t) {
        const a = waterPositions.array;
        for (let i = 0; i < a.length; i += 3) {
          const x = waterBase[i], y = waterBase[i + 1];
          a[i + 2] = Math.sin(x * 1.6 + t * 1.15) * 0.025 + Math.cos(y * 2.0 - t * 0.8) * 0.018;
        }
        waterPositions.needsUpdate = true;
        waterGeometry.computeVertexNormals();
      }
      function reveal() {
        if (entered) return;
        entered = true;
        revealStart = performance.now();
        root.classList.add("ap-courtyard-entered");
        enter.classList.add("is-entered");
        enterLabel.textContent = "WELCOME TO APOKOLIPS";
        hudState.textContent = "COURTYARD / ACTIVE";
      }
      function beginHold(e) {
        if (entered) return;
        e.preventDefault();
        pointerDown = true;
        holdStart = performance.now();
        enter.classList.add("is-holding");
        holdTimer = window.setTimeout(reveal, reduced ? 80 : 920);
      }
      function endHold() {
        pointerDown = false;
        window.clearTimeout(holdTimer);
        if (!entered) enter.classList.remove("is-holding");
      }
      enter.addEventListener("pointerdown", beginHold);
      ["pointerup", "pointerleave", "pointercancel"].forEach(type => enter.addEventListener(type, endHold));
      enter.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); reveal(); }
      });

      canvas.addEventListener("pointerdown", e => {
        pointerDown = true; lastX = e.clientX; lastY = e.clientY;
        canvas.setPointerCapture?.(e.pointerId);
      });
      canvas.addEventListener("pointermove", e => {
        if (!pointerDown || !entered) return;
        const dx = e.clientX - lastX, dy = e.clientY - lastY;
        targetYaw -= dx * 0.004;
        targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.0025, -0.5, 0.34);
        lastX = e.clientX; lastY = e.clientY;
      });
      canvas.addEventListener("pointerup", () => { pointerDown = false; });
      canvas.addEventListener("pointercancel", () => { pointerDown = false; });
      canvas.addEventListener("wheel", e => {
        if (!entered) return;
        zoom = THREE.MathUtils.clamp(zoom + e.deltaY * 0.0012, 0.65, 1.55);
      }, { passive: true });
      window.addEventListener("keydown", e => {
        if (!entered) return;
        if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") targetYaw += 0.045;
        if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") targetYaw -= 0.045;
        if (e.key === "ArrowUp" || e.key.toLowerCase() === "w") targetPitch = THREE.MathUtils.clamp(targetPitch - 0.025, -0.5, 0.34);
        if (e.key === "ArrowDown" || e.key.toLowerCase() === "s") targetPitch = THREE.MathUtils.clamp(targetPitch + 0.025, -0.5, 0.34);
      });

      function resize() {
        if (!renderer || !camera) return;
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        renderer.setSize(window.innerWidth, window.innerHeight, false);
      }
      window.addEventListener("resize", resize, { passive: true });
      document.addEventListener("visibilitychange", () => { lastFrame = 0; });

      loader.classList.add("is-ready");
      window.setTimeout(() => loader.remove(), 500);

      function render(now) {
        if (disposed) return;
        raf = requestAnimationFrame(render);
        if (document.visibilityState !== "visible") { lastFrame = now; return; }
        const frameLimit = lowPower ? 1000 / 28 : 1000 / 45;
        if (now - lastFrame < frameLimit) return;
        const dt = Math.min((now - (lastFrame || now)) / 1000, 0.05);
        lastFrame = now;
        const elapsed = now * 0.001;
        if (entered) {
          yaw += (targetYaw - yaw) * Math.min(1, dt * 3.5);
          pitch += (targetPitch - pitch) * Math.min(1, dt * 3.5);
          camera.position.set(Math.sin(yaw) * viewDistance * zoom, 3.5 + pitch * 7, Math.cos(yaw) * viewDistance * zoom);
          camera.lookAt(0, 2.05, -1.2);
        } else {
          camera.position.set(reduced ? 0 : Math.sin(elapsed * 0.045) * 0.2, 3.6, viewDistance);
          camera.lookAt(0, 2.1, -1.4);
        }
        if (!reduced) {
          updateWater(elapsed);
          const fp = fallGeo.attributes.position.array;
          for (let i = 0; i < fallCount; i++) {
            fp[i * 3 + 1] -= fallSpeeds[i] * dt;
            if (fp[i * 3 + 1] < 0.2) fp[i * 3 + 1] = 4.5 + Math.random() * 0.6;
          }
          fallGeo.attributes.position.needsUpdate = true;
          const pp = pGeo.attributes.position.array;
          for (let i = 0; i < particleCount; i++) {
            const p = particleData[i];
            pp[i * 3 + 1] = p.y + Math.sin(elapsed * p.speed + p.phase) * 0.18;
            pp[i * 3] = p.x + Math.sin(elapsed * 0.22 + p.phase) * 0.12;
          }
          pGeo.attributes.position.needsUpdate = true;
        }
        if (entered) {
          const progress = THREE.MathUtils.clamp((now - revealStart) / (reduced ? 100 : 2100), 0, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          world.traverse(obj => {
            if (obj.isMesh && obj !== waterMesh && obj.material && obj.material.transparent) obj.material.opacity = 0.075 + eased * 0.925;
          });
          edgeMaterial.opacity = 0.78 * (1 - eased);
          wireGroup.visible = progress < 1;
          cyan.intensity = 22 + Math.sin(elapsed * 1.7) * 3;
        }
        renderer.render(scene, camera);
      }
      root.classList.add("ap-courtyard-ready");
      if (reduced) {
        // Reduced-motion users can enter with a single activation and see a static scene.
        enter.querySelector("small").textContent = "Activate to reveal the space";
      }
      raf = requestAnimationFrame(render);
      window.addEventListener("pagehide", () => {
        disposed = true;
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", resize);
        renderer?.dispose();
        waterGeometry?.dispose();
        fallGeo.dispose(); pGeo.dispose();
        scene?.traverse(obj => {
          if (obj.geometry && obj.geometry !== waterGeometry) obj.geometry.dispose();
          if (obj.material && obj.material !== waterMesh?.material) {
            if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
            else obj.material.dispose();
          }
        });
      }, { once: true });
    } catch (err) {
      console.error("[Apokolips courtyard]", err);
      loader.remove();
      error.hidden = false;
      hudState.textContent = "3D FALLBACK";
      canvas.remove();
      root.classList.add("ap-courtyard-fallback");
    }
  }
})();
