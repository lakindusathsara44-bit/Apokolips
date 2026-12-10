/* Apokolips — interactive planetary navigation.
 * Inspired by the interaction model of a browser-based solar-system simulator.
 * Original implementation; no source code or proprietary assets are copied.
 */
(() => {
  "use strict";
  if (window.__APOKOLIPS_PLANETARY_WORLD__) return;
  window.__APOKOLIPS_PLANETARY_WORLD__ = true;

  const MOBILE = matchMedia("(max-width:700px)").matches;
  const REDUCED = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const pages = [
    {id:"sun",name:"Home",kind:"Star",href:"./",color:0xffbd68,desc:"The centre of the Apokolips universe. Explore the worlds and discover what is being built."},
    {id:"mercury",name:"Assignments",kind:"Mercury",href:"./assignment.html",color:0xb7a99a,desc:"Notes, study work and assignment resources."},
    {id:"venus",name:"Learning",kind:"Venus",href:"./notes.html",color:0xe6b77d,desc:"Learning resources and educational projects."},
    {id:"earth",name:"About Me",kind:"Earth",href:"./info.html",color:0x4e9cff,desc:"Meet the independent creator behind Apokolips."},
    {id:"mars",name:"My Projects",kind:"Mars",href:"./My-project.html",color:0xd66d4c,desc:"Explore software, experiments and things made real."},
    {id:"jupiter",name:"Apokolips Blog",kind:"Jupiter",href:"./Apokolips.Blog.html",color:0xd6a77d,desc:"Ideas, updates and development notes."},
    {id:"saturn",name:"Community Gallery",kind:"Saturn",href:"./project.gallery.html",color:0xd8c08a,desc:"Creative work and community contributions."},
    {id:"uranus",name:"Community",kind:"Uranus",href:"./Community.chat.html",color:0x78d9dc,desc:"Connect and take part in the community."},
    {id:"neptune",name:"Apolonia AI",kind:"Neptune",href:"./apolonia/",color:0x5578e8,desc:"The Apokolips AI companion."}
  ];
  const root = document.querySelector(".app-shell");
  if (!root) {
    const wait = new MutationObserver(() => {
      const shell = document.querySelector(".app-shell");
      if (shell) { wait.disconnect(); start(shell); }
    });
    wait.observe(document.documentElement,{childList:true,subtree:true});
    return;
  }
  start(root);

  function start(shell) {
    const canvas = document.createElement("canvas");
    canvas.className = "apokolips-planet-canvas";
    canvas.setAttribute("aria-label","Interactive 3D solar system. Select a planet to explore an Apokolips page.");
    canvas.setAttribute("role","img");
    shell.insertBefore(canvas,shell.firstChild);

    import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js").then(THREE => {
      if (!canvas.isConnected) return;
      const {WebGLRenderer,Scene,PerspectiveCamera,Color,Vector2,Vector3,Group,Mesh,SphereGeometry,
        MeshStandardMaterial,MeshBasicMaterial,CanvasTexture,TorusGeometry,BufferGeometry,
        Float32BufferAttribute,Points,PointsMaterial,AmbientLight,PointLight,Raycaster,MathUtils} = THREE;
      const renderer = new WebGLRenderer({canvas,alpha:false,antialias:!MOBILE,powerPreference:"low-power"});
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,MOBILE?1.15:1.6));
      renderer.setSize(innerWidth,innerHeight,false);
      renderer.setClearColor(0x02040a,1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new Scene();
      scene.background = new Color(0x02040a);
      const camera = new PerspectiveCamera(48,innerWidth/innerHeight,.1,1800);
      camera.position.set(0,16,46);
      const ambient = new AmbientLight(0x8195b6,1.15); scene.add(ambient);
      const sunLight = new PointLight(0xffc77a,1800,420,1.5); scene.add(sunLight);
      const fill = new PointLight(0x276bc0,75,180,2); fill.position.set(-35,18,-24); scene.add(fill);
      const system = new Group(); scene.add(system);
      const bodies = [];
      const orbitPivots = [];
      const orbitLines = [];
      const textureCache = new Map();

      function makeTexture(type,seed) {
        if(textureCache.has(type)) return textureCache.get(type);
        const w=512,h=256,cv=document.createElement("canvas");cv.width=w;cv.height=h;
        const ctx=cv.getContext("2d");
        const palettes={
          sun:["#fff2a0","#ffb347","#e65b18"],mercury:["#a99d91","#71665e","#c3b7a8"],
          venus:["#e8c18a","#b77c45","#f2d4a3"],earth:["#1d4f91","#2479b9","#4a9a55"],
          mars:["#8f3826","#c66b45","#e4a06d"],jupiter:["#d4a77c","#9b684b","#f0d3a4"],
          saturn:["#e6d0a0","#b18d5d","#f1dfb7"],uranus:["#a3d8d7","#5eaaa9","#d2efec"],
          neptune:["#2754bd","#15327d","#4b80e5"]
        };
        const colors=palettes[type]||palettes.earth;
        const grad=ctx.createLinearGradient(0,0,0,h);
        colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
        ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
        if(["jupiter","saturn","sun","venus"].includes(type)){
          for(let y=0;y<h;y+=5+Math.floor(Math.random()*12)){
            ctx.globalAlpha=.12+Math.random()*.28;ctx.fillStyle=colors[Math.floor(Math.random()*colors.length)];
            ctx.fillRect(0,y,w,2+Math.random()*8);
          }
        }else{
          for(let i=0;i<950;i++){
            const x=Math.random()*w,y=Math.random()*h,r=Math.random()*3;
            ctx.globalAlpha=.08+Math.random()*.22;ctx.fillStyle=Math.random()>.5?"#fff":"#101827";
            ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
          }
          if(type==="earth"){
            ctx.globalAlpha=.7;ctx.fillStyle="#63a86c";
            for(let i=0;i<22;i++){ctx.beginPath();ctx.ellipse(Math.random()*w,Math.random()*h,10+Math.random()*45,5+Math.random()*20,Math.random()*3,0,Math.PI*2);ctx.fill();}
          }
        }
        ctx.globalAlpha=1;
        const tex=new CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;textureCache.set(type,tex);return tex;
      }
      function addOrbit(radius){
        const curve=new THREE.EllipseCurve(0,0,radius,radius,0,Math.PI*2,false,0);
        const pts=curve.getPoints(180).map(p=>new Vector3(p.x,0,p.y));
        const geo=new BufferGeometry().setFromPoints(pts);
        const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:0x4a82b9,transparent:true,opacity:.19}));
        system.add(line);orbitLines.push(line);
      }
      function addPlanet(def,index){
        const geo=new SphereGeometry(def.radius,MOBILE?28:44,MOBILE?22:34);
        const mat=new MeshStandardMaterial({map:makeTexture(def.id,index),roughness:.9,metalness:.02});
        const mesh=new Mesh(geo,mat);
        mesh.position.set(def.distance,0,0);
        mesh.userData.page=def;
        const pivot=new Group();
        pivot.add(mesh);
        system.add(pivot);
        orbitPivots.push({pivot,speed:.22/(Math.pow(def.distance,.72))});
        if(def.id==="saturn"){
          const ring=new Mesh(new TorusGeometry(def.radius*1.55,def.radius*.28,3,100),new MeshStandardMaterial({color:0xcab58d,roughness:1,transparent:true,opacity:.7,side:THREE.DoubleSide}));
          ring.rotation.x=Math.PI/2.18;mesh.add(ring);
        }
        if(def.id==="earth"){
          const moon=new Mesh(new SphereGeometry(.16,16,12),new MeshStandardMaterial({color:0xbfc9d4,roughness:1}));
          moon.position.set(1.2,.16,0);mesh.add(moon);
        }
        bodies.push(mesh);
        return mesh;
      }
      const defs=[
        {id:"mercury",radius:.38,distance:4.2},{id:"venus",radius:.62,distance:6.2},
        {id:"earth",radius:.67,distance:8.5},{id:"mars",radius:.48,distance:11},
        {id:"jupiter",radius:1.8,distance:16},{id:"saturn",radius:1.48,distance:21},
        {id:"uranus",radius:1.05,distance:26},{id:"neptune",radius:1.02,distance:31}
      ];
      defs.forEach((d,i)=>{addOrbit(d.distance);addPlanet(d,i);});
      const sun=new Mesh(new SphereGeometry(2.2,MOBILE?32:52,MOBILE?24:40),new MeshBasicMaterial({map:makeTexture("sun",0)}));
      sun.userData.page=pages[0];system.add(sun);bodies.push(sun);
      const sunHalo=new Mesh(new SphereGeometry(2.55,24,18),new MeshBasicMaterial({color:0xff9d42,transparent:true,opacity:.075,side:THREE.BackSide,depthWrite:false}));system.add(sunHalo);

      const starCount=MOBILE?550:1300,positions=new Float32Array(starCount*3);
      for(let i=0;i<starCount;i++){positions[i*3]=(Math.random()-.5)*260;positions[i*3+1]=(Math.random()-.5)*150;positions[i*3+2]=(Math.random()-.5)*260;}
      const starGeo=new BufferGeometry();starGeo.setAttribute("position",new Float32BufferAttribute(positions,3));
      const stars=new Points(starGeo,new PointsMaterial({color:0xa7cfff,size:MOBILE?.16:.22,transparent:true,opacity:.75,sizeAttenuation:true}));scene.add(stars);

      const ui=document.createElement("div");ui.className="apokolips-space-ui";
      ui.innerHTML='<div class="apokolips-space-brand"><small>APOKOLIPS · PLANETARY SYSTEM</small><strong>Ideas become something real.</strong><p>Explore the system. Select a world and fly to its destination.</p></div><aside class="apokolips-space-list" aria-label="Planet navigation"><h3>Explore worlds</h3><div class="apokolips-space-worlds"></div></aside><section class="apokolips-space-selected" aria-live="polite"><small>WELCOME TO APOKOLIPS</small><h2>Solar System</h2><p>Drag to orbit · Scroll to zoom · Select a planet to travel.</p><div class="apokolips-space-actions"><button type="button" class="primary" data-action="reset">Reset view</button></div></section><div class="apokolips-space-controls"><button type="button" data-action="orbits" aria-pressed="true">Orbits: On</button><button type="button" data-action="pause" aria-pressed="false">Pause rotation</button><button type="button" data-action="home">Home view</button></div><div class="apokolips-space-hint">DRAG TO ORBIT · SCROLL TO ZOOM · TAP A PLANET</div>';
      shell.appendChild(ui);
      const list=ui.querySelector(".apokolips-space-worlds");
      pages.forEach(p=>{
        const b=document.createElement("button");b.type="button";b.className="apokolips-planet-choice";b.dataset.planet=p.id;b.setAttribute("aria-pressed","false");
        const sw=document.createElement("span");sw.className="apokolips-planet-dot";sw.style.background="#"+p.color.toString(16).padStart(6,"0");sw.style.color=sw.style.background;
        const label=document.createElement("span");label.textContent=p.name;const sub=document.createElement("small");sub.textContent=p.kind;label.appendChild(sub);b.append(sw,label);list.appendChild(b);
        b.addEventListener("click",()=>selectPage(p.id));
      });
      let selected=null,paused=false,showOrbits=true,dragging=false,moved=false,lastX=0,lastY=0,rotX=0,rotY=0,zoom=46,fly=null;
      const raycaster=new Raycaster(),pointer=new Vector2();
      const selectedBox=ui.querySelector(".apokolips-space-selected");
      function selectPage(id){
        const p=pages.find(x=>x.id===id);if(!p)return;
        selected=p;
        ui.querySelectorAll(".apokolips-planet-choice").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.planet===id)));
        const target=id==="sun"?sun:bodies.find(m=>m.userData.page?.id===id);
        const worldPos=new Vector3();target.getWorldPosition(worldPos);
        const offset=id==="sun"?new Vector3(0,4.5,8):new Vector3(0,Math.max(1.5,target.geometry.parameters.radius*1.7),Math.max(3.4,target.geometry.parameters.radius*3.8));
        fly={from:camera.position.clone(),to:worldPos.clone().add(offset),lookFrom:camera.getWorldDirection(new Vector3()).multiplyScalar(10).add(camera.position),lookTo:worldPos.clone(),start:performance.now(),duration:REDUCED?50:1450};
        selectedBox.innerHTML='<small>'+p.kind.toUpperCase()+' · APOKOLIPS DESTINATION</small><h2>'+p.name+'</h2><p>'+p.desc+'</p><div class="apokolips-space-actions"><button type="button" data-action="back">Solar system</button><a class="primary" href="'+p.href+'">'+(p.id==="sun"?"Back to Home":"Open "+p.name)+'</a></div>';
        selectedBox.querySelector('[data-action="back"]').addEventListener("click",resetView);
      }
      function resetView(){selected=null;fly={from:camera.position.clone(),to:new Vector3(0,16,46),lookFrom:new Vector3(0,0,0),lookTo:new Vector3(0,0,0),start:performance.now(),duration:REDUCED?50:1100};ui.querySelectorAll(".apokolips-planet-choice").forEach(b=>b.setAttribute("aria-pressed","false"));selectedBox.innerHTML='<small>APOKOLIPS · PLANETARY SYSTEM</small><h2>Solar System</h2><p>Drag to orbit · Scroll to zoom · Select a planet to travel.</p><div class="apokolips-space-actions"><button type="button" class="primary" data-action="reset">Reset view</button></div>';selectedBox.querySelector('[data-action="reset"]').addEventListener("click",resetView);}
      ui.addEventListener("click",e=>{const action=e.target.closest("[data-action]")?.dataset.action;if(!action)return;if(action==="reset"||action==="home")resetView();if(action==="orbits"){showOrbits=!showOrbits;orbitLines.forEach(o=>o.visible=showOrbits);const b=ui.querySelector('[data-action="orbits"]');b.textContent="Orbits: "+(showOrbits?"On":"Off");b.setAttribute("aria-pressed",String(showOrbits));}if(action==="pause"){paused=!paused;const b=ui.querySelector('[data-action="pause"]');b.textContent=paused?"Resume rotation":"Pause rotation";b.setAttribute("aria-pressed",String(paused));}});
      function onDown(e){dragging=true;moved=false;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture?.(e.pointerId);}
      function onMove(e){if(!dragging)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;if(Math.abs(dx)+Math.abs(dy)>3)moved=true;rotY+=dx*.004;rotX=MathUtils.clamp(rotX+dy*.003,-.8,.8);lastX=e.clientX;lastY=e.clientY;fly=null;}
      function onUp(e){if(!dragging)return;dragging=false;if(!moved){const r=canvas.getBoundingClientRect();pointer.x=((e.clientX-r.left)/r.width)*2-1;pointer.y=-((e.clientY-r.top)/r.height)*2+1;raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(bodies,false)[0];if(hit?.object?.userData.page)selectPage(hit.object.userData.page.id);}}
      function onWheel(e){zoom=MathUtils.clamp(zoom+e.deltaY*.025,12,105);fly=null;}
      canvas.addEventListener("pointerdown",onDown);canvas.addEventListener("pointermove",onMove);canvas.addEventListener("pointerup",onUp);canvas.addEventListener("pointercancel",()=>dragging=false);canvas.addEventListener("wheel",onWheel,{passive:true});
      function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio||1,MOBILE?1.15:1.6));renderer.setSize(innerWidth,innerHeight,false);}
      window.addEventListener("resize",resize,{passive:true});
      let frame=0,last=0,visible=true,disposed=false;const clock=new THREE.Clock();
      document.addEventListener("visibilitychange",()=>visible=document.visibilityState==="visible");
      function render(now){
        if(disposed)return;frame=requestAnimationFrame(render);
        if(!visible||now-last<(REDUCED?1000:33))return;last=now;
        const dt=Math.min(clock.getDelta(),.05);
        if(!paused&&!REDUCED){rotY+=dt*.018;sun.rotation.y+=dt*.035;bodies.forEach((b,i)=>{if(b!==sun)b.rotation.y+=dt*(.1/(1+i*.12));});orbitPivots.forEach(({pivot,speed})=>{pivot.rotation.y+=dt*speed;});stars.rotation.y+=dt*.001;}
        if(!dragging&&!fly){system.rotation.x=MathUtils.damp(system.rotation.x,rotX,.9,dt);system.rotation.y=MathUtils.damp(system.rotation.y,rotY,.9,dt);}
        if(fly){const t=MathUtils.clamp((now-fly.start)/fly.duration,0,1),ease=1-Math.pow(1-t,3);camera.position.lerpVectors(fly.from,fly.to,ease);const look=new Vector3().lerpVectors(fly.lookFrom,fly.lookTo,ease);camera.lookAt(look);if(t>=1){fly=null;zoom=camera.position.length();}}
        else if(!selected){const direction=new Vector3(Math.sin(rotY)*Math.cos(rotX),Math.sin(rotX)+.25,Math.cos(rotY)*Math.cos(rotX));camera.position.copy(direction.multiplyScalar(zoom));camera.lookAt(0,0,0);}
        renderer.render(scene,camera);
      }
      shell.classList.add("apokolips-space-ready");
      frame=requestAnimationFrame(render);
      window.addEventListener("pagehide",()=>{disposed=true;cancelAnimationFrame(frame);window.removeEventListener("resize",resize);canvas.removeEventListener("pointerdown",onDown);canvas.removeEventListener("pointermove",onMove);canvas.removeEventListener("pointerup",onUp);canvas.removeEventListener("wheel",onWheel);renderer.dispose();starGeo.dispose();textureCache.forEach(t=>t.dispose());bodies.forEach(b=>{b.geometry.dispose();b.material.dispose();});},{once:true});
    }).catch(err=>{console.warn("Apokolips planetary scene could not load; standard homepage remains available.",err);canvas.remove();});
  }
})();
