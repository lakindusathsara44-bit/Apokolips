/* Apokolips — scroll-driven 3D world.
 * Three.js is loaded lazily from its public ESM CDN. If WebGL/CDN is unavailable,
 * the existing homepage remains fully usable with its original ambient styling.
 */
(() => {
  "use strict";

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const MOBILE = window.matchMedia?.("(max-width: 700px)")?.matches;
  let started = false;

  function mount() {
    if (started) return;
    const shell = document.querySelector(".app-shell");
    if (!shell) return;
    started = true;

    const canvas = document.createElement("canvas");
    canvas.className = "apokolips-world-canvas";
    canvas.setAttribute("aria-hidden", "true");
    canvas.setAttribute("role", "presentation");
    shell.insertBefore(canvas, shell.firstChild);

    import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js")
      .then(({ WebGLRenderer, Scene, PerspectiveCamera, Color, Group, Mesh, SphereGeometry,
        MeshPhysicalMaterial, MeshStandardMaterial, IcosahedronGeometry, TorusGeometry,
        BufferGeometry, Float32BufferAttribute, Points, PointsMaterial, AmbientLight,
        PointLight, MathUtils }) => {
        if (!canvas.isConnected) return;

        const renderer = new WebGLRenderer({
          canvas,
          alpha: true,
          antialias: !MOBILE,
          powerPreference: "low-power"
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MOBILE ? 1.1 : 1.5));
        renderer.setSize(window.innerWidth, window.innerHeight, false);
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = "srgb";

        const scene = new Scene();
        scene.background = null;
        const camera = new PerspectiveCamera(48, window.innerWidth / window.innerHeight, .1, 90);
        camera.position.set(0, 0, 8);
        camera.lookAt(0, 0, -10);

        scene.add(new AmbientLight(0x7c9bc9, 1.25));
        const cyanLight = new PointLight(0x36bfff, 34, 30, 2);
        cyanLight.position.set(-3, 2, 1);
        scene.add(cyanLight);
        const blueLight = new PointLight(0x285bff, 26, 32, 2);
        blueLight.position.set(3, -2, -5);
        scene.add(blueLight);
        const softLight = new PointLight(0xb9eaff, 16, 24, 2);
        softLight.position.set(0, 4, -12);
        scene.add(softLight);

        const world = new Group();
        scene.add(world);

        const core = new Mesh(
          new SphereGeometry(1.12, MOBILE ? 36 : 56, MOBILE ? 28 : 44),
          new MeshPhysicalMaterial({
            color: 0x080d16,
            metalness: .88,
            roughness: .2,
            clearcoat: 1,
            clearcoatRoughness: .12,
            emissive: 0x061b31,
            emissiveIntensity: .65
          })
        );
        core.position.set(0, 0, -1.6);
        world.add(core);

        const halo = new Mesh(
          new SphereGeometry(1.18, 32, 24),
          new MeshStandardMaterial({
            color: 0x1c8dff,
            emissive: 0x087dff,
            emissiveIntensity: .22,
            transparent: true,
            opacity: .12,
            roughness: .4,
            metalness: .2
          })
        );
        halo.position.copy(core.position);
        world.add(halo);

        const ringMaterial = new MeshStandardMaterial({
          color: 0x70dfff,
          emissive: 0x168fff,
          emissiveIntensity: 1.7,
          metalness: .72,
          roughness: .24,
          transparent: true,
          opacity: .86
        });
        const ringA = new Mesh(new TorusGeometry(1.72, .012, 8, 160), ringMaterial);
        ringA.position.copy(core.position);
        ringA.rotation.x = Math.PI * .42;
        world.add(ringA);
        const ringB = new Mesh(new TorusGeometry(1.95, .006, 6, 160), ringMaterial.clone());
        ringB.material.opacity = .48;
        ringB.position.copy(core.position);
        ringB.rotation.set(Math.PI * .68, .12, .2);
        world.add(ringB);

        const rockMaterial = new MeshPhysicalMaterial({
          color: 0x111823,
          metalness: .48,
          roughness: .72,
          clearcoat: .24,
          emissive: 0x06101c,
          emissiveIntensity: .24,
          flatShading: true
        });
        const rocks = [];
        const rockCount = MOBILE ? 7 : 12;
        for (let i = 0; i < rockCount; i++) {
          const size = .42 + ((i * 17) % 7) * .105;
          const rock = new Mesh(
            new IcosahedronGeometry(size, i % 3 === 0 ? 2 : 1),
            rockMaterial
          );
          const side = i % 2 === 0 ? -1 : 1;
          rock.position.set(
            side * (1.8 + ((i * 13) % 5) * .48),
            Math.sin(i * 2.17) * 1.7,
            3.8 - i * 1.65
          );
          rock.rotation.set(i * .71, i * 1.13, i * .37);
          rock.scale.set(1 + (i % 3) * .3, .68 + (i % 4) * .19, .82 + (i % 2) * .38);
          world.add(rock);
          rocks.push({ mesh: rock, speed: .08 + (i % 4) * .025, baseY: rock.position.y });
        }

        const starCount = MOBILE ? 260 : 620;
        const starPositions = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i++) {
          starPositions[i * 3] = (Math.random() - .5) * 24;
          starPositions[i * 3 + 1] = (Math.random() - .5) * 16;
          starPositions[i * 3 + 2] = 5 - Math.random() * 30;
        }
        const starGeometry = new BufferGeometry();
        starGeometry.setAttribute("position", new Float32BufferAttribute(starPositions, 3));
        const stars = new Points(starGeometry, new PointsMaterial({
          color: 0x8acfff,
          size: MOBILE ? .018 : .024,
          transparent: true,
          opacity: .58,
          sizeAttenuation: true
        }));
        scene.add(stars);

        let scrollProgress = 0;
        let pointerX = 0;
        let pointerY = 0;
        let frame = 0;
        let lastRender = 0;
        let visible = true;
        let disposed = false;

        const readScroll = () => {
          const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          scrollProgress = MathUtils.clamp(window.scrollY / max, 0, 1);
        };
        const onPointer = (event) => {
          if (MOBILE || REDUCED) return;
          pointerX = (event.clientX / Math.max(1, window.innerWidth) - .5) * .32;
          pointerY = (event.clientY / Math.max(1, window.innerHeight) - .5) * .22;
        };
        const onResize = () => {
          camera.aspect = window.innerWidth / window.innerHeight;
          camera.updateProjectionMatrix();
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MOBILE ? 1.1 : 1.5));
          renderer.setSize(window.innerWidth, window.innerHeight, false);
          readScroll();
        };
        const onVisibility = () => { visible = document.visibilityState === "visible"; };

        readScroll();
        window.addEventListener("scroll", readScroll, { passive: true });
        window.addEventListener("pointermove", onPointer, { passive: true });
        window.addEventListener("resize", onResize, { passive: true });
        document.addEventListener("visibilitychange", onVisibility);

        const clockStart = performance.now();
        const render = (now) => {
          if (disposed) return;
          frame = requestAnimationFrame(render);
          if (!visible || now - lastRender < (REDUCED ? 1000 : 33)) return;
          lastRender = now;
          const t = (now - clockStart) * .001;
          const p = scrollProgress;

          camera.position.z = 8 - p * 17;
          camera.position.x = pointerX + Math.sin(p * Math.PI * 2) * .18;
          camera.position.y = -p * .5 + pointerY;
          camera.rotation.z = Math.sin(p * Math.PI * 2) * .018;
          camera.lookAt(pointerX * .22, -p * .3, -10);

          core.rotation.y = t * .11 + p * 1.8;
          core.rotation.x = .12 + Math.sin(t * .17) * .06 + p * .3;
          halo.rotation.copy(core.rotation);
          ringA.rotation.z = t * .09 + p * 1.3;
          ringB.rotation.y = -t * .07 - p;
          rocks.forEach(({ mesh, speed, baseY }, index) => {
            mesh.rotation.x += REDUCED ? 0 : .0008 * speed * 10;
            mesh.rotation.y += REDUCED ? 0 : .0012 * speed * 10;
            mesh.position.y = baseY + (REDUCED ? 0 : Math.sin(t * speed + index) * .12);
          });
          stars.rotation.z = p * .035;
          cyanLight.intensity = 30 + Math.sin(t * .45) * 4;
          renderer.render(scene, camera);
        };
        frame = requestAnimationFrame(render);
        shell.classList.add("apokolips-world-ready");

        window.addEventListener("pagehide", () => {
          disposed = true;
          cancelAnimationFrame(frame);
          window.removeEventListener("scroll", readScroll);
          window.removeEventListener("pointermove", onPointer);
          window.removeEventListener("resize", onResize);
          document.removeEventListener("visibilitychange", onVisibility);
          renderer.dispose();
          starGeometry.dispose();
          rockMaterial.dispose();
          ringMaterial.dispose();
          core.geometry.dispose();
          core.material.dispose();
          halo.geometry.dispose();
          halo.material.dispose();
        }, { once: true });
      })
      .catch((error) => {
        canvas.remove();
        console.info("Apokolips 3D layer unavailable; using the standard homepage background.", error);
      });
  }

  const observer = new MutationObserver(() => {
    if (document.querySelector(".app-shell")) {
      observer.disconnect();
      mount();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  if (document.querySelector(".app-shell")) {
    observer.disconnect();
    mount();
  }
})();
