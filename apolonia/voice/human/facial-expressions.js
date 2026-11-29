(() => {
'use strict';
const map={idle:'neutral',listening:'neutral',thinking:'thinking',speaking:'smile'};
window.addEventListener('apolonia:state',event=>{
 const state=event.detail?.state||'idle';
 window.dispatchEvent(new CustomEvent('apolonia:expression',{detail:{name:map[state]||'neutral',state}}));
});
})();
