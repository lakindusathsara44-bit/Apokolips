(() => {
'use strict';
const visemes={a:['viseme_aa','jawOpen'],e:['viseme_E','mouthSmile'],i:['viseme_I','mouthSmile'],o:['viseme_O','mouthFunnel'],u:['viseme_U','mouthPucker']};
window.addEventListener('apolonia:phoneme',event=>{
 const phoneme=String(event.detail?.symbol||'').toLowerCase(),intensity=Math.max(0,Math.min(1,Number(event.detail?.intensity)||.2));
 window.dispatchEvent(new CustomEvent('apolonia:viseme',{detail:{phoneme,targets:visemes[phoneme]||[],intensity}}));
});
window.addEventListener('apolonia:mouth',event=>{
 window.dispatchEvent(new CustomEvent('apolonia:viseme',{detail:{phoneme:'rest',targets:[],intensity:Math.max(0,Math.min(1,Number(event.detail?.open)||0))}}));
});
})();
