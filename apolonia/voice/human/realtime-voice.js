/* Uses a short-lived server-minted client secret; never a permanent browser API key. */
(() => {
'use strict';
const button=document.getElementById('realtimeButton'),note=document.getElementById('humanToolStatus');if(!button)return;
const apiBase=String(window.APOKOLIPS_APOLONIA_API||'').replace(/\/$/,'');
const tokenPath=window.APOLONIA_REALTIME_TOKEN_PATH||'/api/realtime/session';
let pc=null,mic=null,channel=null,remoteAudio=null,connecting=false;
function say(text){if(note)note.textContent=text;}
async function disconnect(){
 if(channel)channel.close();if(pc)pc.close();if(mic)mic.getTracks().forEach(t=>t.stop());
 if(remoteAudio){remoteAudio.pause();remoteAudio.srcObject=null;remoteAudio.remove();}
 channel=null;pc=null;mic=null;remoteAudio=null;button.textContent='Try real-time voice';
 window.dispatchEvent(new CustomEvent('apolonia:state',{detail:{state:'idle'}}));
 say('Real-time session ended. Standard voice remains available.');
}
button.addEventListener('click',async()=>{
 if(pc)return disconnect();if(connecting)return;
 if(!apiBase){say('Real-time voice needs a secure session endpoint. Standard voice remains available.');return;}
 if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){say('This browser does not support WebRTC microphone sessions.');return;}
 connecting=true;button.disabled=true;
 try{
  if(window.ApoloniaVoice?.isActive())window.ApoloniaVoice.endConversation();
  say('Requesting a short-lived secure voice session…');
  const context=window.ApoloniaMemorySync?.getContext?.()||{messages:window.ApoloniaVoice?.getRecentContext?.()||[]};
  const tokenResponse=await fetch(apiBase+tokenPath,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({context})});
  const tokenData=await tokenResponse.json().catch(()=>({}));if(!tokenResponse.ok)throw new Error(tokenData.error||'Realtime token endpoint is not configured (HTTP '+tokenResponse.status+').');
  const secret=tokenData.client_secret?.value||tokenData.value;if(!secret)throw new Error('Server did not return a short-lived client secret.');
  const model=tokenData.model||window.APOLONIA_REALTIME_MODEL||'gpt-realtime';
  pc=new RTCPeerConnection();remoteAudio=document.createElement('audio');remoteAudio.autoplay=true;remoteAudio.playsInline=true;remoteAudio.hidden=true;document.body.appendChild(remoteAudio);
  pc.ontrack=e=>{remoteAudio.srcObject=e.streams[0];};
  mic=await navigator.mediaDevices.getUserMedia({audio:true,video:false});mic.getAudioTracks().forEach(track=>pc.addTrack(track,mic));
  channel=pc.createDataChannel('oai-events');
  channel.addEventListener('open',()=>{button.textContent='End real-time voice';say('Connected. Apolonia has your recent conversation context. Speak naturally.');window.dispatchEvent(new CustomEvent('apolonia:state',{detail:{state:'listening'}}));});
  channel.addEventListener('message',event=>{try{const data=JSON.parse(event.data);if(data.type==='input_audio_buffer.speech_started')window.dispatchEvent(new CustomEvent('apolonia:state',{detail:{state:'listening'}}));if(data.type==='response.created')window.dispatchEvent(new CustomEvent('apolonia:state',{detail:{state:'thinking'}}));if(data.type==='response.audio.delta'){window.dispatchEvent(new CustomEvent('apolonia:state',{detail:{state:'speaking'}}));window.dispatchEvent(new CustomEvent('apolonia:mouth',{detail:{open:.22+Math.random()*.48}}));}if(data.type==='conversation.item.input_audio_transcription.completed'&&data.transcript)window.ApoloniaMemorySync?.appendTurn?.('user',data.transcript);if(data.type==='response.output_audio_transcript.done'&&data.transcript)window.ApoloniaMemorySync?.appendTurn?.('assistant',data.transcript);if(data.type==='response.done'){window.dispatchEvent(new CustomEvent('apolonia:mouth',{detail:{open:0}}));window.dispatchEvent(new CustomEvent('apolonia:state',{detail:{state:'listening'}}));}}catch(_){}});
  const offer=await pc.createOffer();await pc.setLocalDescription(offer);
  const answer=await fetch('https://api.openai.com/v1/realtime/calls?model='+encodeURIComponent(model),{method:'POST',body:offer.sdp,headers:{Authorization:'Bearer '+secret,'Content-Type':'application/sdp'}});
  if(!answer.ok)throw new Error('Realtime connection failed: '+(await answer.text()).slice(0,220));
  await pc.setRemoteDescription({type:'answer',sdp:await answer.text()});
  pc.addEventListener('connectionstatechange',()=>{if(pc&&['failed','disconnected','closed'].includes(pc.connectionState))disconnect();});
 }catch(error){await disconnect();say(error.message||'Could not start real-time voice.');}
 finally{connecting=false;button.disabled=false;}
});
window.addEventListener('pagehide',disconnect);
})();
