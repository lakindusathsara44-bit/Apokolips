/* Apokolips — photorealistic-style solar-system navigation with JPL approximate ephemerides.
 * Planet maps are loaded from Solar System Scope (CC BY 4.0); see in-scene credits.
 * Rendering is an educational visualisation: distances and radii are compressed, not a 1:1 scale model.
 */
(() => {
  "use strict";
  if (window.__APOKOLIPS_PLANETARY_WORLD__) return;
  window.__APOKOLIPS_PLANETARY_WORLD__ = true;
  const MOBILE=matchMedia("(max-width:700px)").matches;
  const REDUCED=matchMedia("(prefers-reduced-motion:reduce)").matches;
  const pages=[
    {id:"sun",name:"Home",kind:"Star",href:"./",desc:"The centre of the Apokolips universe. Explore the worlds and discover what is being built."},
    {id:"mercury",name:"Assignments",kind:"Mercury",href:"./assignment.html",desc:"Notes, study work and assignment resources."},
    {id:"venus",name:"Learning",kind:"Venus",href:"./notes.html",desc:"Learning resources and educational projects."},
    {id:"earth",name:"About Me",kind:"Earth",href:"./info.html",desc:"Meet the independent creator behind Apokolips."},
    {id:"mars",name:"My Projects",kind:"Mars",href:"./My-project.html",desc:"Explore software, experiments and things made real."},
    {id:"jupiter",name:"Apokolips Blog",kind:"Jupiter",href:"./Apokolips.Blog.html",desc:"Ideas, updates and development notes."},
    {id:"saturn",name:"Community Gallery",kind:"Saturn",href:"./project.gallery.html",desc:"Creative work and community contributions."},
    {id:"uranus",name:"Community",kind:"Uranus",href:"./Community.chat.html",desc:"Connect and take part in the community."},
    {id:"neptune",name:"Apolonia AI",kind:"Neptune",href:"./apolonia/",desc:"The Apokolips AI companion."}
  ];
  const root=document.querySelector(".app-shell");
  if(!root){const wait=new MutationObserver(()=>{const shell=document.querySelector(".app-shell");if(shell){wait.disconnect();start(shell);}});wait.observe(document.documentElement,{childList:true,subtree:true});return;}
  start(root);
  function start(shell){
    const canvas=document.createElement("canvas");canvas.className="apokolips-planet-canvas";
    canvas.setAttribute("aria-label","Interactive solar system with realistic planetary textures and approximate NASA JPL orbital positions.");canvas.setAttribute("role","img");
    shell.insertBefore(canvas,shell.firstChild);
    Promise.all([import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js"),import("./planetary-ephemeris.js")]).then(([THREE,EPH])=>{
      if(!canvas.isConnected)return;
      const {Scene,PerspectiveCamera,Color,Vector2,Vector3,Group,Mesh,SphereGeometry,MeshStandardMaterial,MeshBasicMaterial,
        CanvasTexture,TorusGeometry,BufferGeometry,Float32BufferAttribute,Points,PointsMaterial,AmbientLight,PointLight,
        Raycaster,MathUtils,TextureLoader,AdditiveBlending,DoubleSide,BackSide,Line,LineBasicMaterial,Clock}=THREE;
      const renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:!MOBILE,powerPreference:"low-power"});
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,MOBILE?1.0:1.5));renderer.setSize(innerWidth,innerHeight,false);
      renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
      const scene=new Scene();scene.background=new Color(0x01030a);
      const camera=new PerspectiveCamera(48,innerWidth/innerHeight,.05,2600);camera.position.set(0,18,52);
      scene.add(new AmbientLight(0x52617e,.38));
      const sunlight=new PointLight(0xffe3b4,2600,0,2);sunlight.position.set(0,0,0);scene.add(sunlight);
      const system=new Group();scene.add(system);
      const bodies=[],orbits=[],bodyById=new Map(),fallbackCache=new Map();
      const textureLoader=new TextureLoader();textureLoader.setCrossOrigin("anonymous");
      const palette={sun:["#fff1a8","#ff9c38","#d94b12"],mercury:["#b6a89c","#665b53","#d3c6b7"],venus:["#e6bd80","#a96c3e","#f6d6a1"],earth:["#164b83","#247bb6","#4b9c5a"],mars:["#8f3826","#c66b45","#e4a06d"],jupiter:["#d4a77c","#9b684b","#f0d3a4"],saturn:["#e6d0a0","#b18d5d","#f1dfb7"],uranus:["#a3d8d7","#5eaaa9","#d2efec"],neptune:["#2754bd","#15327d","#4b80e5"]};
      function fallbackTexture(id){
        if(fallbackCache.has(id))return fallbackCache.get(id);
        const cv=document.createElement("canvas");cv.width=1024;cv.height=512;const c=cv.getContext("2d"),colors=palette[id]||palette.earth;
        const g=c.createLinearGradient(0,0,0,512);colors.forEach((v,i)=>g.addColorStop(i/2,v));c.fillStyle=g;c.fillRect(0,0,1024,512);
        for(let i=0;i<1800;i++){c.globalAlpha=Math.random()*.22;c.fillStyle=Math.random()>.5?"#fff":"#10131b";c.beginPath();c.ellipse(Math.random()*1024,Math.random()*512,Math.random()*18+1,Math.random()*5+1,0,0,Math.PI*2);c.fill();}
        c.globalAlpha=1;const t=new CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;fallbackCache.set(id,t);return t;
      }
      function loadPlanetMap(id,material){
        const file=EPH.TEXTURES[id];if(!file)return;
        textureLoader.load(EPH.TEXTURE_BASE+file,t=>{t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());material.map=t;material.needsUpdate=true;},undefined,()=>{material.map=fallbackTexture(id);material.needsUpdate=true;});
      }
      const sizes={mercury:.34,venus:.58,earth:.64,mars:.46,jupiter:1.72,saturn:1.43,uranus:.96,neptune:.94};
      const orbitData=EPH.PLANETS;
      function addOrbit(id){
        const pts=EPH.displayOrbit(id,220).map(p=>new Vector3(p.x,p.y,p.z));
        const geo=new BufferGeometry().setFromPoints(pts),line=new Line(geo,new LineBasicMaterial({color:0x7096c3,transparent:true,opacity:.22}));
        system.add(line);orbits.push(line);
      }
      function addPlanet(d){
        const id=d.id,r=sizes[id],geo=new SphereGeometry(r,MOBILE?36:64,MOBILE?28:48);
        const mat=new MeshStandardMaterial({map:fallbackTexture(id),roughness:id==="earth"?.92:.86,metalness:0});
        const mesh=new Mesh(geo,mat);mesh.rotation.x=THREE.MathUtils.degToRad(d.tilt);mesh.userData.page=pages.find(p=>p.id===id);mesh.userData.radius=r;loadPlanetMap(id,mat);
        system.add(mesh);bodies.push(mesh);bodyById.set(id,mesh);
        if(id==="earth"){
          const cloudMat=new MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.2,roughness:1,depthWrite:false});const cloud=new Mesh(new SphereGeometry(r*1.012,40,30),cloudMat);cloud.userData.cloudLayer=true;mesh.add(cloud);textureLoader.load(EPH.TEXTURE_BASE+"2k_earth_clouds.jpg",t=>{t.colorSpace=THREE.SRGBColorSpace;cloudMat.map=t;cloudMat.needsUpdate=true;},undefined,()=>{});
          const atm=new Mesh(new SphereGeometry(r*1.075,40,30),new MeshBasicMaterial({color:0x3c9fff,transparent:true,opacity:.105,side:BackSide,blending:AdditiveBlending,depthWrite:false}));mesh.add(atm);
          const moon=new Mesh(new SphereGeometry(.17,22,16),new MeshStandardMaterial({color:0xbfc5ce,roughness:1}));moon.position.set(1.12,.12,0);moon.userData.moon=true;mesh.add(moon);
        }
        if(id==="saturn"){
          const ring=new Mesh(new TorusGeometry(r*1.72,r*.43,5,160),new MeshStandardMaterial({color:0xcbb88f,roughness:1,transparent:true,opacity:.72,side:DoubleSide}));ring.rotation.x=Math.PI/2.16;mesh.add(ring);
          const inner=new Mesh(new TorusGeometry(r*1.48,r*.08,4,140),new MeshStandardMaterial({color:0x8e795b,roughness:1,transparent:true,opacity:.38,side:DoubleSide}));inner.rotation.x=Math.PI/2.16;mesh.add(inner);
        }
        return mesh;
      }
      orbitData.forEach(d=>{addOrbit(d.id);addPlanet(d);});
      const sunMat=new MeshBasicMaterial({map:fallbackTexture("sun")}),sun=new Mesh(new SphereGeometry(2.05,MOBILE?40:64,MOBILE?28:48),sunMat);
      sun.userData.page=pages[0];system.add(sun);bodies.push(sun);bodyById.set("sun",sun);loadPlanetMap("sun",sunMat);
      const corona=new Mesh(new SphereGeometry(2.38,36,28),new MeshBasicMaterial({color:0xffa044,transparent:true,opacity:.09,side:BackSide,blending:AdditiveBlending,depthWrite:false}));system.add(corona);
      const starCount=MOBILE?600:2200,pos=new Float32Array(starCount*3),col=new Float32Array(starCount*3);
      for(let i=0;i<starCount;i++){const a=Math.random()*Math.PI*2,z=Math.random()*2-1,r=800;pos[i*3]=Math.sqrt(1-z*z)*Math.cos(a)*r;pos[i*3+1]=z*r;pos[i*3+2]=Math.sqrt(1-z*z)*Math.sin(a)*r;const tint=.72+Math.random()*.28;col[i*3]=tint*.78;col[i*3+1]=tint*.88;col[i*3+2]=tint;}
      const sg=new BufferGeometry();sg.setAttribute("position",new Float32BufferAttribute(pos,3));sg.setAttribute("color",new Float32BufferAttribute(col,3));
      const stars=new Points(sg,new PointsMaterial({size:MOBILE?1.05:1.35,vertexColors:true,transparent:true,opacity:.9,sizeAttenuation:false}));scene.add(stars);
      const ui=document.createElement("div");ui.className="apokolips-space-ui";
      ui.innerHTML='<div class="apokolips-space-brand"><small>APOKOLIPS · SOLAR SYSTEM EXPLORER</small><strong>Explore the real Solar System.</strong><p>Photographic planet maps · JPL-based orbital motion</p></div><aside class="apokolips-space-list" aria-label="Planet navigation"><h3>Explore worlds</h3><div class="apokolips-space-worlds"></div></aside><section class="apokolips-space-selected" aria-live="polite"><small>LIVE SOLAR SYSTEM</small><h2>Solar System</h2><p>Drag to orbit · Scroll to zoom · Select a world to fly closer.</p><div class="apokolips-space-actions"><button type="button" class="primary" data-action="reset">Reset view</button></div></section><div class="apokolips-space-controls"><button type="button" data-action="orbits" aria-pressed="true">Orbits: On</button><button type="button" data-action="pause" aria-pressed="false">Pause time</button><button type="button" data-action="speed">Speed: 30 days/s</button><button type="button" data-action="home">Overview</button><button type="button" data-action="credits">Sources</button></div><div class="apokolips-space-time" aria-live="polite">SIMULATION DATE <strong data-time></strong></div><div class="apokolips-space-hint">DRAG TO ORBIT · PINCH / SCROLL TO ZOOM · TAP A PLANET</div>';
      shell.appendChild(ui);const list=ui.querySelector(".apokolips-space-worlds");
      pages.forEach(p=>{const b=document.createElement("button");b.type="button";b.className="apokolips-planet-choice";b.dataset.planet=p.id;b.setAttribute("aria-pressed","false");const sw=document.createElement("span");sw.className="apokolips-planet-dot";sw.style.background=p.id==="sun"?"#ffb44f":({mercury:"#a99b8e",venus:"#e5bb80",earth:"#398fe0",mars:"#c86c4d",jupiter:"#d4a77c",saturn:"#d6c08d",uranus:"#8fd7d8",neptune:"#5479e8"}[p.id]);sw.style.color=sw.style.background;const label=document.createElement("span");label.textContent=p.name;const sub=document.createElement("small");sub.textContent=p.kind;label.appendChild(sub);b.append(sw,label);list.appendChild(b);b.addEventListener("click",()=>selectPage(p.id));});
      let selected=null,paused=false,showOrbits=true,dragging=false,moved=false,lastX=0,lastY=0,rotX=.24,rotY=.18,zoom=52,fly=null,speedIndex=1;
      const speeds=[1,30,365,3650],speedLabels=["1 day/s","30 days/s","1 year/s","10 years/s"];
      let simDate=new Date(),lastTick=performance.now();const raycaster=new Raycaster(),pointer=new Vector2(),selectedBox=ui.querySelector(".apokolips-space-selected");
      const dateLabel=ui.querySelector("[data-time]");
      function selectPage(id){
        const p=pages.find(x=>x.id===id),target=bodyById.get(id);if(!p||!target)return;selected=p;
        ui.querySelectorAll(".apokolips-planet-choice").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.planet===id)));
        const wp=new Vector3();target.getWorldPosition(wp);const off=id==="sun"?new Vector3(0,4.5,8):new Vector3(0,Math.max(1.8,target.userData.radius*2.1),Math.max(4,target.userData.radius*4.5));
        fly={from:camera.position.clone(),to:wp.clone().add(off),lookFrom:camera.getWorldDirection(new Vector3()).multiplyScalar(10).add(camera.position),lookTo:wp.clone(),start:performance.now(),duration:REDUCED?80:1700};
        selectedBox.innerHTML='<small>'+p.kind.toUpperCase()+' · APOKOLIPS DESTINATION</small><h2>'+p.name+'</h2><p>'+p.desc+'</p><div class="apokolips-space-actions"><button type="button" data-action="back">Solar system</button><a class="primary" href="'+p.href+'">'+(id==="sun"?"Back to Home":"Open "+p.name)+'</a></div>';
        selectedBox.querySelector('[data-action="back"]').addEventListener("click",resetView);
      }
      function resetView(){selected=null;fly={from:camera.position.clone(),to:new Vector3(0,18,52),lookFrom:new Vector3(0,0,0),lookTo:new Vector3(0,0,0),start:performance.now(),duration:REDUCED?80:1250};ui.querySelectorAll(".apokolips-planet-choice").forEach(b=>b.setAttribute("aria-pressed","false"));selectedBox.innerHTML='<small>LIVE SOLAR SYSTEM</small><h2>Solar System</h2><p>Drag to orbit · Scroll to zoom · Select a world to fly closer.</p><div class="apokolips-space-actions"><button type="button" class="primary" data-action="reset">Reset view</button></div>';selectedBox.querySelector('[data-action="reset"]').addEventListener("click",resetView);}
      ui.addEventListener("click",e=>{const a=e.target.closest("[data-action]")?.dataset.action;if(!a)return;
        if(a==="reset"||a==="home")resetView();
        if(a==="back")resetView();
        if(a==="orbits"){showOrbits=!showOrbits;orbits.forEach(o=>o.visible=showOrbits);const b=ui.querySelector('[data-action="orbits"]');b.textContent="Orbits: "+(showOrbits?"On":"Off");b.setAttribute("aria-pressed",String(showOrbits));}
        if(a==="pause"){paused=!paused;const b=ui.querySelector('[data-action="pause"]');b.textContent=paused?"Resume time":"Pause time";b.setAttribute("aria-pressed",String(paused));}
        if(a==="speed"){speedIndex=(speedIndex+1)%speeds.length;ui.querySelector('[data-action="speed"]').textContent="Speed: "+speedLabels[speedIndex];}
        if(a==="credits"){const old=ui.querySelector(".apokolips-space-credits");if(old)old.remove();else{const c=document.createElement("div");c.className="apokolips-space-credits";c.innerHTML='<strong>DATA & IMAGE SOURCES</strong><p>Orbital elements: NASA/JPL Solar System Dynamics, J2000 approximate planetary elements.</p><p>Planet maps: Solar System Scope texture library (CC BY 4.0).</p><p>Visual distances and diameters are compressed for navigation; this is not a 1:1 scale model or a precision mission-planning tool.</p>';ui.appendChild(c);}}
      });
      function onDown(e){dragging=true;moved=false;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture?.(e.pointerId);}
      function onMove(e){if(!dragging)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;if(Math.abs(dx)+Math.abs(dy)>3)moved=true;rotY+=dx*.004;rotX=MathUtils.clamp(rotX+dy*.003,-1.05,1.05);lastX=e.clientX;lastY=e.clientY;fly=null;}
      function onUp(e){if(!dragging)return;dragging=false;if(!moved){const r=canvas.getBoundingClientRect();pointer.x=(e.clientX-r.left)/r.width*2-1;pointer.y=-(e.clientY-r.top)/r.height*2+1;raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(bodies,false)[0];if(hit?.object?.userData.page)selectPage(hit.object.userData.page.id);}}
      function onWheel(e){zoom=MathUtils.clamp(zoom+e.deltaY*.025,9,150);fly=null;}
      canvas.addEventListener("pointerdown",onDown);canvas.addEventListener("pointermove",onMove);canvas.addEventListener("pointerup",onUp);canvas.addEventListener("pointercancel",()=>dragging=false);canvas.addEventListener("wheel",onWheel,{passive:true});
      function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio||1,MOBILE?1.15:1.65));renderer.setSize(innerWidth,innerHeight,false);}
      window.addEventListener("resize",resize,{passive:true});
      const clock=new Clock();let frame=0,lastRender=0,visible=true,disposed=false;
      document.addEventListener("visibilitychange",()=>{visible=document.visibilityState==="visible";lastTick=performance.now();});
      function render(now){
        if(disposed)return;frame=requestAnimationFrame(render);if(!visible||now-lastRender<(MOBILE?45:30))return;lastRender=now;
        const dt=Math.min(clock.getDelta(),.08),elapsedDays=(now-lastTick)/1000*speeds[speedIndex];lastTick=now;
        if(!paused&&!REDUCED){simDate=new Date(simDate.getTime()+elapsedDays*86400000);sun.rotation.y+=dt*.035*speeds[speedIndex];}
        const jd=EPH.julianDate(simDate);
        orbitData.forEach(d=>{const m=bodyById.get(d.id),p=EPH.positionAt(d.id,jd);m.position.set(p.x,p.y,p.z);if(!paused&&!REDUCED)m.rotation.y+=dt*(2*Math.PI/(d.spin/24))*speeds[speedIndex];});
        const earth=bodyById.get("earth");if(earth){const moon=earth.children.find(c=>c.userData.moon);if(moon)moon.position.set(Math.cos(jd*.229)*1.12,.12,Math.sin(jd*.229)*1.12);}
        dateLabel.textContent=simDate.toISOString().replace("T"," ").slice(0,16)+" UTC";
        if(!dragging&&!fly){system.rotation.x=MathUtils.damp(system.rotation.x,rotX,.9,dt);system.rotation.y=MathUtils.damp(system.rotation.y,rotY,.9,dt);}
        if(fly){const t=MathUtils.clamp((now-fly.start)/fly.duration,0,1),ease=1-Math.pow(1-t,3);camera.position.lerpVectors(fly.from,fly.to,ease);camera.lookAt(new Vector3().lerpVectors(fly.lookFrom,fly.lookTo,ease));if(t>=1)fly=null;}
        else if(!selected){const dir=new Vector3(Math.sin(rotY)*Math.cos(rotX),Math.sin(rotX)+.22,Math.cos(rotY)*Math.cos(rotX));camera.position.copy(dir.multiplyScalar(zoom));camera.lookAt(0,0,0);}
        stars.rotation.y+=paused?0:dt*.0007;renderer.render(scene,camera);
      }
      shell.classList.add("apokolips-space-ready");frame=requestAnimationFrame(render);
      window.addEventListener("pagehide",()=>{disposed=true;cancelAnimationFrame(frame);window.removeEventListener("resize",resize);canvas.removeEventListener("pointerdown",onDown);canvas.removeEventListener("pointermove",onMove);canvas.removeEventListener("pointerup",onUp);canvas.removeEventListener("wheel",onWheel);renderer.dispose();sg.dispose();fallbackCache.forEach(t=>t.dispose());bodies.forEach(b=>{b.geometry.dispose();if(b.material?.dispose)b.material.dispose();});orbits.forEach(o=>{o.geometry.dispose();o.material.dispose();});},{once:true});
    }).catch(err=>{console.warn("Apokolips solar-system scene could not load; standard homepage remains available.",err);canvas.remove();});
  }
})();
