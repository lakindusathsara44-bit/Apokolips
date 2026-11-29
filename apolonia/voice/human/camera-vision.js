/* Camera is opt-in. No frames upload until the capture button is pressed. */
(() => {
'use strict';
const start=document.getElementById('cameraStartButton'),stop=document.getElementById('cameraStopButton'),capture=document.getElementById('cameraCaptureButton'),panel=document.getElementById('cameraPanel'),video=document.getElementById('apoloniaCameraPreview'),status=document.getElementById('cameraStatus'),note=document.getElementById('humanToolStatus');
if(!start||!stop||!capture||!video)return;
let stream=null,busy=false;
const apiBase=String(window.APOKOLIPS_APOLONIA_API||'').replace(/\/$/,'');
const visionPath=window.APOLONIA_VISION_PATH||'/api/vision';
function say(text){if(status)status.textContent=text;if(note)note.textContent=text;}
function stopCamera(){if(stream)stream.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;panel.hidden=true;start.disabled=false;stop.disabled=true;capture.disabled=true;say('Camera is off. No video is being captured.');}
start.addEventListener('click',async()=>{
 if(!navigator.mediaDevices?.getUserMedia){say('Camera access requires HTTPS and a supported browser.');return;}
 start.disabled=true;
 try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}},audio:false});video.srcObject=stream;panel.hidden=false;stop.disabled=false;capture.disabled=false;say('Camera is on locally. Nothing uploads until you choose Ask Apolonia.');}
 catch(error){start.disabled=false;say(error.name==='NotAllowedError'?'Camera permission was denied.':'Could not start camera: '+error.message);}
});
stop.addEventListener('click',stopCamera);
capture.addEventListener('click',async()=>{
 if(!stream||busy||!video.videoWidth||!apiBase){say(!apiBase?'Apolonia vision service is not configured.':'Camera is not ready yet.');return;}
 busy=true;capture.disabled=true;
 try{
  const canvas=document.createElement('canvas'),scale=Math.min(1,960/video.videoWidth);canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d',{alpha:false}).drawImage(video,0,0,canvas.width,canvas.height);
  say('Sending this single snapshot to Apolonia…');
  const response=await fetch(apiBase+visionPath,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:canvas.toDataURL('image/jpeg',.78)})});
  const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'Vision service returned HTTP '+response.status);
  const answer=String(data.reply||data.description||'').trim();if(!answer)throw new Error('Vision service returned no description.');
  window.dispatchEvent(new CustomEvent('apolonia:vision-result',{detail:{text:answer}}));say('Apolonia: '+answer);
 }catch(error){say(error.message||'Could not analyze the image.');}
 finally{busy=false;capture.disabled=!stream;}
});
window.addEventListener('pagehide',stopCamera);
})();
