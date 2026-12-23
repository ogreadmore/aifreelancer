// The geometry factory is shared by both renderers. Local file previews use
// the same worker code without a cross-origin import from file://.
function runCloudWorker() {
  if(typeof OffscreenCanvas==='function'){
    try{
      const probe=new OffscreenCanvas(1,1).getContext('webgl2',{antialias:false,powerPreference:'high-performance'});
      probe?.getExtension('WEBGL_lose_context')?.loseContext();
    }catch{}
  }
  self.onmessage = ({data:{index, compact}}) => {
    const target=compact?237000:351000;
    const values=self.flightModels[['figure','world','hour','bloom'][index]](compact);
    const cloud=values.length===target*9?values:new Float32Array(target*9);
    if(cloud!==values){
      for(let pos=0;pos<cloud.length;pos+=values.length)
        cloud.set(values.subarray(0,cloud.length-pos),pos);
    }
    postMessage({index,cloud},[cloud.buffer]);
  };
}
if(typeof document==='undefined'){
  self.window=self;
  importScripts('flight.js','forms.js');
  runCloudWorker();
}else{
  window.clouds=(()=>{
    const cache=[],done=new Set();
    let worker, busy=-1, goal=0, ready, first=true, paused=true, timer=0;
    const compact=matchMedia('(max-width: 760px)').matches || navigator.deviceMemory<=4;
    function fail(){
      worker?.terminate();worker=null;
      document.documentElement.classList.add('still');
      window.freezeArtwork?.();
    }
    function start(){
      try{
        if(location.protocol==='file:'){
          const src=['self.window=self;',installSculptures.toString(),installForms.toString(),
            'installSculptures();installForms();',runCloudWorker.toString(),'runCloudWorker();'].join('\n');
          const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
          worker=new Worker(url);URL.revokeObjectURL(url);
        }else worker=new Worker('art/clouds.js?v=worker2');
        worker.onerror=fail;
        worker.onmessage=({data:{index,cloud}})=>{
          done.add(index);cache[index]=cloud;busy=-1;
          if(first){first=false;ready()}
          window.repaintFlight?.();
          schedule();
        }
      }catch{fail()}
    }
    function schedule(){
      clearTimeout(timer);
      if(!ready || !window.flying || paused || document.hidden || busy!==-1 || done.size===4)return;
      if(!worker)start();
      if(!worker)return;
      const here=Math.floor(goal),next=Math.ceil(goal);
      // Prioritize what is visible. Warm the adjacent scene while the
      // current one plays, leaving the rest until the visitor scrolls.
      const order=[here,next,next+1,here-1];
      const index=order.find(i=>i>=0 && i<=3 && !done.has(i));
      if(index===undefined)return;
      const send=()=>{busy=index;worker.postMessage({index,compact})};
      if(index===here || index===next)send();
      else timer=setTimeout(send,150);
    }
    return {
      compact, get goal(){return goal},
      onReady(fn){ready=fn;schedule()},
      has(i){return done.has(i)},
      take(i){const value=cache[i];cache[i]=null;return value},
      target(p){if(goal===p&&worker&&done.has(Math.floor(p))&&done.has(Math.ceil(p)))return;goal=p;schedule()},
      pause(v){paused=v;schedule()},
      reset(){done.clear();cache.length=0;schedule()}
    }
  })();
}

