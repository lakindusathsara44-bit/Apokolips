/* Apokolips Mountain World — original procedural Three.js environment. */
(() => {
  "use strict";
  if (window.__APOKOLIPS_MOUNTAIN_WORLD__) return;
  window.__APOKOLIPS_MOUNTAIN_WORLD__ = true;

  const mobile = matchMedia("(max-width:700px)").matches;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const shell = document.querySelector(".app-shell");
  if (!shell) {
    const observer = new MutationObserver(() => {
      const ready = document.querySelector(".app-shell");
      if (ready) { observer.disconnect(); start(ready); }
    });
    observer.observe(document.documentElement, { childList:true, subtree:true });
    return;
  }
  start(shell);

  function start(shell) {

  const destinations = [
    { id:"about", name:"About Me", detail:"Meet the creator", href:"./info.html", x:-19, z:5 },
    { id:"projects", name:"My Projects", detail:"Explore what is being built", href:"./My-project.html", x:17, z:-2 },
    { id:"gallery", name:"Community Gallery", detail:"Discover community creations", href:"./project.gallery.html", x:-29, z:-22 },
    { id:"blog", name:"Apokolips Blog", detail:"Ideas and development notes", href:"./blog.html", x:28, z:-27 },
    { id:"home", name:"Home", detail:"Return to the beginning", href:"./", x:0, z:22 }
  ];

  const canvas = document.createElement("canvas");
  canvas.className = "apokolips-mountain-canvas";
  canvas.setAttribute("aria-label","Interactive 3D mountain valley. Drag to look around and select a destination.");
  canvas.setAttribute("role","img");
  shell.insertBefore(canvas, shell.firstChild);

  import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js").then(THREE => {
    if (!canvas.isConnected) return;
    const {
      Scene, PerspectiveCamera, Color, Vector2, Vector3, Fog, HemisphereLight,
      DirectionalLight, AmbientLight, Mesh, PlaneGeometry, BufferGeometry,
      Float32BufferAttribute, MeshStandardMaterial, MeshBasicMaterial, Group,
      CylinderGeometry, ConeGeometry, InstancedMesh, Object3D, SphereGeometry,
      MathUtils, Clock, DoubleSide
    } = THREE;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha:false, antialias:!mobile, powerPreference:"low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.35));
    renderer.shadowMap.enabled = !mobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(innerWidth, innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    const scene = new Scene();
    scene.background = new Color(0xb8c9c9);
    scene.fog = new Fog(0xb8c9c9, 42, 235);
    const camera = new PerspectiveCamera(54, innerWidth / innerHeight, .1, 420);
    let yaw = 0, pitch = .12, distance = 66;
    const target = new Vector3(0, 8, -24);
    function placeCamera() {
      const cp = Math.cos(pitch);
      camera.position.set(
        target.x + Math.sin(yaw) * cp * distance,
        target.y + Math.sin(pitch) * distance,
        target.z + Math.cos(yaw) * cp * distance
      );
      camera.lookAt(target);
    }
    placeCamera();

    scene.add(new HemisphereLight(0xdcecff, 0x53604d, 2.0));
    scene.add(new AmbientLight(0x9aabb1, .35));
    const sun = new DirectionalLight(0xffedcf, 3.1);
    sun.position.set(-65, 95, 45);
    sun.castShadow = !mobile;
    sun.shadow.mapSize.set(1024,1024);
    sun.shadow.camera.left = -95; sun.shadow.camera.right = 95;
    sun.shadow.camera.top = 95; sun.shadow.camera.bottom = -95;
    sun.shadow.bias = -.00025;
    scene.add(sun);

    const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
    const smooth = (a,b,x) => { const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
    function noise(x,z) {
      return Math.sin(x*.105 + Math.sin(z*.071)*1.7) * 2.1
        + Math.sin(z*.17 + x*.035) * 1.35
        + Math.sin(x*.31 + z*.27) * .48
        + Math.cos(x*.055-z*.09)*1.4;
    }
    function ridge(x,z,cx,cz,wx,wz,h) {
      const dx=(x-cx)/wx, dz=(z-cz)/wz;
      return h*Math.exp(-dx*dx-dz*dz);
    }
    function terrainHeight(x,z) {
      const base = 1.4 + noise(x,z);
      const far = ridge(x,z,-43,-75,24,30,44)
        + ridge(x,z,-4,-88,27,35,57)
        + ridge(x,z,39,-76,25,31,48)
        + ridge(x,z,75,-48,30,35,34)
        + ridge(x,z,-82,-40,32,38,31);
      const sides = Math.max(0,Math.abs(x)-22)*.42 + Math.max(0,Math.abs(x)-42)*.5;
      const front = Math.max(0,z-38)*.13;
      const valley = Math.exp(-Math.pow(x/17,2))*2.6;
      return base + far + sides + front - valley;
    }

    const terrainGeo = new PlaneGeometry(190,190,mobile?112:160,mobile?112:160);
    terrainGeo.rotateX(-Math.PI/2);
    const pos = terrainGeo.attributes.position;
    const colors = [];
    const low = new Color(0x344a3d), mid = new Color(0x64785c), high = new Color(0x899487), snow = new Color(0xe5e9e5);
    for (let i=0;i<pos.count;i++) {
      const x=pos.getX(i), z=pos.getZ(i), y=terrainHeight(x,z);
      pos.setY(i,y);
      const slope = Math.abs(noise(x+.8,z)-noise(x-.8,z)) + Math.abs(noise(x,z+.8)-noise(x,z-.8));
      const c = low.clone().lerp(mid,smooth(1,13,y)).lerp(high,smooth(16,36,y));
      if (y>34) c.lerp(snow,smooth(34,53,y)*.92);
      if (slope>2.4 && y>8) c.lerp(high,.22);
      colors.push(c.r,c.g,c.b);
    }
    terrainGeo.setAttribute("color",new Float32BufferAttribute(colors,3));
    terrainGeo.computeVertexNormals();
    const terrain = new Mesh(terrainGeo,new MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0}));
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Distant serrated mountain silhouettes add depth beyond the walkable valley.
    function makeRidge(points, material, depth) {
      const vertices=[], indices=[];
      points.forEach((p,i)=> {
        const [x,y,z,w]=p;
        vertices.push(x-w/2,0,z, x,y,z-depth, x+w/2,0,z);
        const k=i*3; indices.push(k,k+1,k+2);
      });
      const g=new BufferGeometry();
      g.setAttribute("position",new Float32BufferAttribute(vertices,3));
      g.setIndex(indices); g.computeVertexNormals();
      const m=new Mesh(g,material); scene.add(m);
    }
    const ridgeMat = new MeshStandardMaterial({color:0x536b70,roughness:1,side:DoubleSide});
    makeRidge([[-85,48,-112,38],[-61,57,-115,34],[-37,43,-110,42],[-12,66,-119,39],[15,52,-114,36],[42,62,-118,42],[69,45,-111,36],[91,54,-108,32]],ridgeMat,12);

    // A winding alpine river, built as a narrow ribbon following the valley floor.
    const riverVerts=[], riverIndices=[];
    const riverSteps=180;
    for(let i=0;i<=riverSteps;i++){
      const t=i/riverSteps, z=-92+t*176, x=Math.sin(t*8.2)*8+Math.sin(t*19)*2.1;
      const y=terrainHeight(x,z)+.18, width=1.05+Math.sin(t*13)*.24;
      riverVerts.push(x-width,y,z,x+width,y+.015,z);
      if(i<riverSteps){const k=i*2;riverIndices.push(k,k+2,k+1,k+1,k+2,k+3);}
    }
    const riverGeo=new BufferGeometry();
    riverGeo.setAttribute("position",new Float32BufferAttribute(riverVerts,3));
    riverGeo.setIndex(riverIndices);riverGeo.computeVertexNormals();
    const river=new Mesh(riverGeo,new MeshStandardMaterial({color:0x4b9eac,roughness:.2,metalness:.12,transparent:true,opacity:.88,side:DoubleSide}));
    scene.add(river);

    // Instanced conifers keep the scene detailed without thousands of draw calls.
    const forest = new Group(); scene.add(forest);
    const trunkGeo=new CylinderGeometry(.09,.15,1.5,5);
    const crownGeo=new ConeGeometry(1,3.7,6);
    const trunkMat=new MeshStandardMaterial({color:0x594b39,roughness:1});
    const crownMat=new MeshStandardMaterial({color:0x294b3a,roughness:1});
    const count=mobile?420:920;
    const trunks=new InstancedMesh(trunkGeo,trunkMat,count);
    const crowns=new InstancedMesh(crownGeo,crownMat,count);
    const dummy=new Object3D();
    let placed=0,seed=7123;
    const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<count*2 && placed<count;i++){
      const x=(random()-.5)*154, z=(random()-.5)*158;
      if(Math.abs(x)<7+Math.abs(z)*.045) continue;
      const y=terrainHeight(x,z);
      if(y>25 || y<0) continue;
      const scale=.62+random()*.75;
      dummy.position.set(x,y+.75*scale,z);dummy.scale.setScalar(scale);dummy.updateMatrix();trunks.setMatrixAt(placed,dummy.matrix);
      dummy.position.set(x,y+2.45*scale,z);dummy.scale.set(scale,scale,scale);dummy.updateMatrix();crowns.setMatrixAt(placed,dummy.matrix);
      placed++;
    }
    trunks.count=placed;crowns.count=placed;
    trunks.castShadow=!mobile;crowns.castShadow=!mobile;
    forest.add(trunks,crowns);

    // Soft high-altitude cloud banks, deliberately sparse on mobile.
    const clouds=new Group();scene.add(clouds);
    const cloudMat=new MeshBasicMaterial({color:0xf0f4f1,transparent:true,opacity:.42,depthWrite:false});
    const cloudCount=mobile?10:20;
    for(let i=0;i<cloudCount;i++){
      const g=new Group(),cx=(random()-.5)*190,cz=-100+random()*95,cy=47+random()*19;
      for(let j=0;j<4;j++){
        const puff=new Mesh(new SphereGeometry(3.2+random()*3.5,10,8),cloudMat);
        puff.position.set((random()-.5)*8,random()*2,(random()-.5)*5);puff.scale.y=.42;g.add(puff);
      }
      g.position.set(cx,cy,cz);clouds.add(g);
    }

    const ui=document.createElement("div");
    ui.className="apokolips-mountain-ui";
    ui.innerHTML='<div class="apokolips-mountain-brand"><span>APOKOLIPS · THE WORLD</span><strong>Ideas become something real.</strong><small>Explore the valley. Find what is being built.</small></div><div class="apokolips-mountain-hint">DRAG TO LOOK AROUND · SCROLL TO ZOOM · SELECT A DESTINATION</div><div class="apokolips-mountain-markers" aria-label="Explore Apokolips destinations"></div><button class="apokolips-mountain-reset" type="button">Reset view</button>';
    shell.appendChild(ui);
    const markerLayer=ui.querySelector(".apokolips-mountain-markers");
    const markers=[];
    destinations.forEach(d=>{
      const button=document.createElement("a");
      button.className="apokolips-mountain-marker";
      button.href=d.href;
      button.innerHTML='<span class="apokolips-marker-dot"></span><span class="apokolips-marker-copy"><strong></strong><small></small></span>';
      button.querySelector("strong").textContent=d.name;
      button.querySelector("small").textContent=d.detail;
      markerLayer.appendChild(button);
      const point=new Vector3(d.x,terrainHeight(d.x,d.z)+3.5,d.z);
      markers.push({element:button,point});
    });

    let pointers=new Map(),lastX=0,lastY=0,dragged=false;
    canvas.addEventListener("pointerdown",e=>{pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});lastX=e.clientX;lastY=e.clientY;dragged=false;canvas.setPointerCapture?.(e.pointerId);});
    canvas.addEventListener("pointermove",e=>{
      if(!pointers.has(e.pointerId))return;
      const dx=e.clientX-lastX,dy=e.clientY-lastY;
      if(Math.abs(dx)+Math.abs(dy)>2)dragged=true;
      yaw-=dx*.0045;pitch=clamp(pitch+dy*.003,-.12,.72);
      lastX=e.clientX;lastY=e.clientY;placeCamera();
    });
    const stop=e=>pointers.delete(e.pointerId);
    canvas.addEventListener("pointerup",stop);canvas.addEventListener("pointercancel",stop);
    canvas.addEventListener("wheel",e=>{distance=clamp(distance+e.deltaY*.045,28,112);placeCamera();},{passive:true});
    ui.querySelector(".apokolips-mountain-reset").addEventListener("click",()=>{yaw=0;pitch=.12;distance=66;placeCamera();});
    function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile?1:1.35));renderer.setSize(innerWidth,innerHeight,false);}
    window.addEventListener("resize",resize,{passive:true});

    const clock=new Clock();
    let frame=0,visible=true,disposed=false,lastRender=0;
    document.addEventListener("visibilitychange",()=>{visible=document.visibilityState==="visible";});
    function render(now){
      if(disposed)return;
      frame=requestAnimationFrame(render);
      if(!visible || now-lastRender<(mobile?42:30))return;
      lastRender=now;
      const dt=Math.min(clock.getDelta(),.06);
      if(!reduced){clouds.position.x=Math.sin(now*.000025)*2.5;river.material.opacity=.82+Math.sin(now*.001)*.035;}
      markers.forEach(({element,point})=>{
        const projected=point.clone().project(camera);
        const visiblePoint=projected.z<1 && projected.z>-1 && Math.abs(projected.x)<1.12 && Math.abs(projected.y)<1.12;
        element.style.display=visiblePoint?"flex":"none";
        if(visiblePoint){
          element.style.left=((projected.x*.5+.5)*innerWidth)+"px";
          element.style.top=((-projected.y*.5+.5)*innerHeight)+"px";
          element.style.opacity=String(clamp(1-(projected.z+1)*.28,.35,1));
        }
      });
      if(!reduced)clouds.rotation.y+=dt*.0015;
      renderer.render(scene,camera);
    }
    shell.classList.add("apokolips-mountain-ready");
    frame=requestAnimationFrame(render);
    window.addEventListener("pagehide",()=>{
      disposed=true;cancelAnimationFrame(frame);window.removeEventListener("resize",resize);
      renderer.dispose();terrainGeo.dispose();riverGeo.dispose();trunkGeo.dispose();crownGeo.dispose();
      terrain.material.dispose();river.material.dispose();trunkMat.dispose();crownMat.dispose();cloudMat.dispose();
    },{once:true});
  }).catch(error=>{
    console.warn("Apokolips mountain world could not load; standard homepage remains available.",error);
    canvas.remove();
  });
  }
})();