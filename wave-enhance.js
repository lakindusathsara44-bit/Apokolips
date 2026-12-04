/* WaveForge browser-only audio enhancement engine.
   Uses Web Audio API; all processing stays on the user's device. */
(function(){
'use strict';
const BANDS=[31,62,125,250,500,1000,2000,4000,8000,16000];
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
async function process(buffer,settings){
  const s=settings||{},channels=buffer.numberOfChannels,rate=buffer.sampleRate,length=buffer.length;
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!Offline)throw new Error('Offline Audio Processing is not supported by this browser.');
  const ctx=new Offline(channels,length,rate),source=ctx.createBufferSource();
  source.buffer=buffer;
  let node=source;
  if(s.noise){
    const hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=28;hp.Q.value=.707;node.connect(hp);node=hp;
  }
  BANDS.forEach((frequency,i)=>{
    const gain=Number((s.eq||[])[i]||0);
    if(Math.abs(gain)<.05)return;
    const f=ctx.createBiquadFilter();f.type='peaking';f.frequency.value=Math.min(frequency,rate*.44);f.Q.value=1.05;f.gain.value=clamp(gain,-12,12);node.connect(f);node=f;
  });
  if(Number(s.bass||0)!==0){const f=ctx.createBiquadFilter();f.type='lowshelf';f.frequency.value=120;f.gain.value=clamp(Number(s.bass),-12,12);node.connect(f);node=f}
  if(Number(s.treble||0)!==0){const f=ctx.createBiquadFilter();f.type='highshelf';f.frequency.value=Math.min(8500,rate*.42);f.gain.value=clamp(Number(s.treble),-12,12);node.connect(f);node=f}
  if(s.compressor){const c=ctx.createDynamicsCompressor();c.threshold.value=-20;c.knee.value=12;c.ratio.value=3.5;c.attack.value=.008;c.release.value=.18;node.connect(c);node=c}
  if(s.limiter){const l=ctx.createDynamicsCompressor();l.threshold.value=-2;l.knee.value=0;l.ratio.value=20;l.attack.value=.003;l.release.value=.08;node.connect(l);node=l}
  node.connect(ctx.destination);source.start(0);
  const rendered=await ctx.startRendering();
  const outChannels=[];
  for(let c=0;c<rendered.numberOfChannels;c++)outChannels.push(new Float32Array(rendered.getChannelData(c)));
  // Gentle broadband noise gate: attenuates only very quiet 10 ms windows.
  // It is not spectral denoising and may affect quiet tails if set too aggressively.
  if(s.noise){
    const windowSize=Math.max(128,Math.floor(rate*.01)),threshold=Math.pow(10,-58/20);
    for(let c=0;c<outChannels.length;c++){
      const data=outChannels[c];
      for(let start=0;start<data.length;start+=windowSize){
        const end=Math.min(data.length,start+windowSize);let energy=0;
        for(let i=start;i<end;i++)energy+=data[i]*data[i];
        const rms=Math.sqrt(energy/Math.max(1,end-start));
        if(rms<threshold){const attenuation=clamp(rms/threshold,0,1);for(let i=start;i<end;i++)data[i]*=attenuation}
      }
    }
  }
  // Mid/side stereo width: 0% mono-compatible centre, 100% unchanged, 150% wider.
  if(outChannels.length>=2){
    const width=clamp(Number(s.width??100),0,150)/100;
    for(let i=0;i<outChannels[0].length;i++){
      const left=outChannels[0][i],right=outChannels[1][i],mid=(left+right)*.5,side=(left-right)*.5*width;
      outChannels[0][i]=mid+side;outChannels[1][i]=mid-side;
    }
  }
  // Approximate RMS loudness normalization, with a peak safety ceiling.
  if(s.normalize){
    let sum=0,count=0,peak=0;
    outChannels.forEach(a=>{for(let i=0;i<a.length;i++){const x=a[i];sum+=x*x;count++;peak=Math.max(peak,Math.abs(x))}});
    const rms=Math.sqrt(sum/Math.max(1,count)),target=Math.pow(10,Number(s.targetDb??-16)/20);
    const gain=rms>1e-7?Math.min(target/rms,.98/Math.max(peak,1e-7)):1;
    outChannels.forEach(a=>{for(let i=0;i<a.length;i++)a[i]=clamp(a[i]*gain,-1,1)});
  }
  return {numberOfChannels:outChannels.length,sampleRate:rate,length:rendered.length,duration:rendered.duration,getChannelData:i=>outChannels[i]};
}
window.WaveForgeDSP={bands:BANDS,process};
})();