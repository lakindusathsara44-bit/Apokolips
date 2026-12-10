(() => {
'use strict';
const DB_NAME='apokolips-wave-v1',STORE='tracks';
const $=id=>document.getElementById(id);
const audio=$('audio'),playButton=$('play'),trackHost=$('tracks'),canvas=$('viz');
let db=null,tracks=[],current=-1,objectUrl='',audioContext=null,analyser=null,sourceNode=null,raf=0,frequency=null,timeData=null;
const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt=value=>{if(!Number.isFinite(value)||value<0)return'0:00';const m=Math.floor(value/60),s=Math.floor(value%60);return m+':'+String(s).padStart(2,'0')};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function status(message){$('roomStatus').textContent=message}
function setPlaying(on){
 document.body.classList.toggle('playing',on);
 playButton.setAttribute('aria-pressed',on?'true':'false');
 $('playWord').textContent=on?'Pause':'Play';
 $('stState').textContent=on?'Playing':'Paused';
}
function updateTrack(){
 const t=tracks[current];if(!t)return;
 $('nowTitle').textContent=t.name;
 $('nowArtist').textContent='WaveForge WAV Library';
 $('nowGenre').textContent=(t.bitDepth||'PCM')+'-bit PCM · '+(t.channels||'')+' channel(s)';
 $('nowTime').textContent=fmt(t.duration);
 $('labelSide').textContent='A'+String(current+1);
 $('stBpm').textContent=(t.sampleRate||'WAV')+' Hz';
 document.querySelectorAll('.track').forEach((button,i)=>{const active=i===current;button.classList.toggle('is-cued',active);button.setAttribute('aria-pressed',active?'true':'false')});
}
function renderTracks(){
 trackHost.innerHTML='';
 if(!tracks.length){
  $('emptyLibrary').hidden=false;
  trackHost.innerHTML='<li class="track-fallback"><p>Your WAV library is empty. Open WAV Studio to add your first track.</p></li>';
  $('audioNote').hidden=false;status('No WAV tracks found in this browser yet.');return;
 }
 $('emptyLibrary').hidden=true;$('audioNote').hidden=true;
 tracks.forEach((t,i)=>{
  const li=document.createElement('li'),button=document.createElement('button');
  button.type='button';button.className='track'+(i===current?' is-cued':'');button.setAttribute('aria-pressed',i===current?'true':'false');
  button.innerHTML='<span class="t-idx">'+String(i+1).padStart(2,'0')+'<span class="t-eq" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="t-title">'+esc(t.name)+'</span><span class="t-artist">WaveForge Library</span><span class="t-genre">'+esc((t.bitDepth||'PCM')+'-bit WAV')+'</span><span class="t-time mono">'+fmt(t.duration)+'</span>';
  button.addEventListener('click',()=>playTrack(i,true));li.appendChild(button);trackHost.appendChild(li);
 });
 if(current<0)current=0;updateTrack();
}
function openLibrary(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB_NAME,1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE,{keyPath:'id'})};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('Could not open local WAV library'));
 });
}
function readTracks(){
 return new Promise((resolve,reject)=>{
  const request=db.transaction(STORE,'readonly').objectStore(STORE).getAll();
  request.onsuccess=()=>resolve(request.result||[]);request.onerror=()=>reject(request.error||new Error('Could not read WAV tracks'));
 });
}
async function playTrack(index,autoPlay){
 if(index<0||index>=tracks.length)return;
 current=index;const t=tracks[current];updateTrack();
 audio.pause();
 if(objectUrl)URL.revokeObjectURL(objectUrl);
 objectUrl=URL.createObjectURL(t.blob);audio.src=objectUrl;audio.load();
 if(autoPlay){
  try{await audio.play();status('Playing '+t.name)}
  catch(error){status('Playback needs a tap on the Play button: '+(error.message||'browser audio permission'))}
 }else{status('Selected '+t.name+'. Press Play when ready.')}
}
async function togglePlayback(){
 if(!tracks.length){$('audioNote').hidden=false;status('Open WAV Studio and convert a track first.');return}
 if(current<0){await playTrack(0,false)}
 if(audio.paused){
  try{await audio.play()}catch(error){status('Could not start playback: '+(error.message||'audio error'))}
 }else audio.pause();
}
async function ensureAnalyser(){
 if(audioContext||!audio.src)return;
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
 audioContext=new AC();analyser=audioContext.createAnalyser();analyser.fftSize=1024;analyser.smoothingTimeConstant=.82;
 sourceNode=audioContext.createMediaElementSource(audio);sourceNode.connect(analyser);analyser.connect(audioContext.destination);
 frequency=new Uint8Array(analyser.frequencyBinCount);timeData=new Uint8Array(analyser.fftSize);
}
function resizeCanvas(){
 const dpr=Math.min(window.devicePixelRatio||1,1.25),w=canvas.clientWidth||400,h=canvas.clientHeight||400;
 canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));const context=canvas.getContext('2d');context.setTransform(dpr,0,0,dpr,0,0);
}
function draw(now){
 const context=canvas.getContext('2d'),w=canvas.clientWidth,h=canvas.clientHeight;if(!context||!w||!h)return;
 context.clearRect(0,0,w,h);const cx=w/2,cy=h/2,R=Math.min(w,h)*.5,base=R*.86;
 const live=!!(analyser&&!audio.paused&&!audio.ended);if(live){analyser.getByteTimeDomainData(timeData);analyser.getByteFrequencyData(frequency)}
 const gradient=context.createLinearGradient(0,0,w,h);gradient.addColorStop(0,'#27dfff');gradient.addColorStop(1,'#477fff');
 const N=128;let energy=0;context.beginPath();
 for(let i=0;i<=N;i++){
  const angle=i/N*Math.PI*2-Math.PI/2;let amplitude;
  if(live){const value=(timeData[Math.floor(i/N*(timeData.length-1))]-128)/128;amplitude=value*R*.11;energy+=value*value}
  else amplitude=(Math.sin(angle*3+now*.0011)*.5+Math.sin(angle*7-now*.0007)*.28)*R*.025;
  const radius=base+amplitude,x=cx+Math.cos(angle)*radius,y=cy+Math.sin(angle)*radius;
  if(i===0)context.moveTo(x,y);else context.lineTo(x,y);
 }
 context.closePath();context.lineWidth=Math.max(1.2,R*.01);context.strokeStyle=gradient;context.stroke();
 context.beginPath();context.arc(cx,cy,base*.985,0,Math.PI*2);context.strokeStyle='rgba(210,240,255,.14)';context.lineWidth=1;context.stroke();
 const level=live?Math.min(1,Math.sqrt(energy/N)*2.6):0;document.documentElement.style.setProperty('--level',level.toFixed(3));
 if(!reduceMotion)raf=requestAnimationFrame(draw);
}
playButton.addEventListener('click',togglePlayback);
$('volume').addEventListener('input',event=>{audio.volume=Number(event.target.value)});
audio.volume=.85;
audio.addEventListener('play',async()=>{await ensureAnalyser();if(audioContext&&audioContext.state==='suspended')await audioContext.resume();setPlaying(true);status('Playing '+(tracks[current]?.name||'WAV track'))});
audio.addEventListener('pause',()=>setPlaying(false));
audio.addEventListener('ended',()=>{if(current+1<tracks.length)playTrack(current+1,true);else{setPlaying(false);status('End of your WAV library.')}});
audio.addEventListener('timeupdate',()=>{if(tracks[current])$('nowTime').textContent=fmt(audio.duration||tracks[current].duration)});
window.addEventListener('keydown',event=>{if(event.code==='Space'&&!/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(event.target?.tagName||'')){event.preventDefault();togglePlayback()}});
window.addEventListener('resize',()=>{resizeCanvas();if(reduceMotion)draw(performance.now())});
(async()=>{
 try{
  db=await openLibrary();tracks=await readTracks();tracks=tracks.filter(t=>t&&t.blob instanceof Blob).sort((a,b)=>(b.created||0)-(a.created||0));
  renderTracks();if(tracks.length){current=0;updateTrack();status('Loaded '+tracks.length+' WAV track(s) from this device.')}
 }catch(error){status('Could not access the local WaveForge library: '+(error.message||'storage unavailable'));$('emptyLibrary').hidden=false}
 resizeCanvas();if(reduceMotion)draw(performance.now());else raf=requestAnimationFrame(draw);
})();
})();

/* Restore the original Revolver motion boot sequence.
   The CSS deliberately hides .reveal elements until this layer activates them. */
(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hero = document.querySelector('.hero');
  const revealAll = () => document.querySelectorAll('.reveal').forEach(el => el.classList.add('is-in'));

  if (hero) {
    const showHero = () => hero.classList.add('loaded');
    requestAnimationFrame(() => requestAnimationFrame(showHero));
    window.setTimeout(showHero, 450);
  }

  if (reduced || !('IntersectionObserver' in window)) {
    revealAll();
  } else {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });

    document.querySelectorAll('.reveal').forEach(el => {
      if (!el.closest('.hero')) observer.observe(el);
    });
  }

  const nav = document.querySelector('.nav');
  if (nav) {
    const updateNav = () => nav.classList.toggle('scrolled', window.scrollY > 40);
    window.addEventListener('scroll', updateNav, { passive: true });
    updateNav();
  }
})();
