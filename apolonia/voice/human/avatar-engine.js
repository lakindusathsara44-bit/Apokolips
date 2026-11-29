/* Optional GLB/GLTF loader. Existing SVG avatar remains the fallback. */
const statusNode=document.getElementById('humanModelStatus');
const host=document.getElementById('avatarMount');
const MODEL_URL=window.APOLONIA_HUMAN_MODEL_URL||'';
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const setStatus=s=>{if(statusNode)statusNode.textContent=s;};
if(MODEL_URL&&host){
 if(!/^https:\/\//i.test(MODEL_URL)){setStatus('3D model URL must use HTTPS. Existing companion remains active.');}
 else Promise.all([
  import('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js'),
  import('https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/GLTFLoader.js')
 ]).then(([THREE,loaderModule])=>{
  const canvas=document.createElement('canvas');canvas.id='apoloniaHumanCanvas';canvas.setAttribute('aria-label','Apolonia realistic 3D avatar');host.appendChild(canvas);
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.25));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(0,0);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(28,1,.1,100);camera.position.set(0,1.28,5.15);
  const key=new THREE.DirectionalLight(0xc7eaff,2.2);key.position.set(-2,3,4);scene.add(key);
  const fill=new THREE.DirectionalLight(0x4a9eff,1.15);fill.position.set(3,1,-2);scene.add(fill);scene.add(new THREE.AmbientLight(0xffffff,1.15));
  let model=null,mixer=null,morphTargets=[],lastTime=0;
  new loaderModule.GLTFLoader().load(MODEL_URL,gltf=>{
   model=gltf.scene;const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),height=Math.max(size.y,.01);
   model.position.sub(center);model.position.y+=height*.02;model.scale.setScalar(2.5/height);scene.add(model);
   if(gltf.animations?.length){mixer=new THREE.AnimationMixer(model);const idle=gltf.animations.find(a=>/idle|breath|stand/i.test(a.name))||gltf.animations[0];mixer.clipAction(idle).play();}
   model.traverse(n=>{if(n.isMesh&&n.morphTargetDictionary&&n.morphTargetInfluences)morphTargets.push({dictionary:n.morphTargetDictionary,influences:n.morphTargetInfluences});});
   setStatus('Realistic 3D avatar loaded · expressions synchronized');host.dataset.modelReady='true';
  },undefined,error=>{console.error('Apolonia 3D avatar failed:',error);canvas.remove();setStatus('3D model could not load · existing companion restored');});
  function resize(){const r=host.getBoundingClientRect();renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=Math.max(1,r.width)/Math.max(1,r.height);camera.updateProjectionMatrix();}
  function setMorph(pattern,value){morphTargets.forEach(t=>Object.entries(t.dictionary).forEach(([name,index])=>{if(pattern.test(name))t.influences[index]=value;}));}
  window.addEventListener('apolonia:expression',e=>{const name=e.detail?.name||'neutral';setMorph(/mouthSmile|mouth_smile|smile/i,name==='smile'?.48:0);setMorph(/browInnerUp|brow_inner_up/i,name==='thinking'?.22:0);});
  window.addEventListener('apolonia:phoneme',e=>{const v=Math.max(0,Math.min(1,Number(e.detail?.intensity)||0));setMorph(/jawOpen|mouthOpen|viseme_aa|viseme_oh/i,v*.58);});
  window.addEventListener('apolonia:mouth',e=>{const v=Math.max(0,Math.min(1,Number(e.detail?.open)||0));setMorph(/jawOpen|mouthOpen|viseme_aa|viseme_oh/i,v*.58);});
  const observer=new ResizeObserver(resize);observer.observe(host);resize();
  function animate(t){if(!host.isConnected)return;const dt=Math.min(.05,lastTime?(t-lastTime)/1000:.016);lastTime=t;if(mixer)mixer.update(dt);if(model&&!reducedMotion){model.rotation.y=Math.sin(t*.00022)*.035;model.position.y+=((Math.sin(t*.00115)*.008)-(model.userData.breath||0))*.08;model.userData.breath=Math.sin(t*.00115)*.008;}renderer.render(scene,camera);requestAnimationFrame(animate);}requestAnimationFrame(animate);
 }).catch(error=>{console.error('Apolonia 3D engine unavailable:',error);setStatus('3D engine unavailable · existing companion remains active');});
}else setStatus('Existing animated companion active · configure a licensed GLB model to enable realistic 3D');
