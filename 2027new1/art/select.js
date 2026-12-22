// Both renderers use the same clock. Start with a brief still of the bird
// so the first paint, font load and GPU setup never eat the opening shot.
window.robotId='perch';
window.robotLabel='Lumi, a white robot smiling at a little teal bird perched on one finger';
window.arrival=(()=>{
 const duration=4.93;
 let time=0,running=true,ready=document.readyState==='complete',lead=.28,first=true;
 window.addEventListener('load',()=>{ready=true;first=true},{once:true});
 document.addEventListener('visibilitychange',()=>{first=true});
 function reflect(){
   const button=document.getElementById('arrival');
   if(!button)return;

   button.dataset.playing=String(running);
   button.querySelector('span').textContent=running?'Skip':'Replay';
   button.title=running?'Skip bird landing':'Replay bird landing';
   button.setAttribute('aria-label',button.title);
 }
 function finish(){
   running=false;time=duration;reflect()
 }
 function play(){
   time=0;lead=.06;running=first=true;reflect();
   window.flyTo?.(0)
 }
 function tick(dt,position){
   if(!running)return duration;
   if(!window.flying||position>.001){finish();return duration}
   if(!ready||document.hidden)return time;
   if(first){first=false;return time}
   const advance=Math.min(dt,.125);
   if(lead>0)lead-=advance;
   else time+=advance;
   if(time>=duration)finish();
   return time
 }
 return {tick,play,finish,reflect,get active(){return running}}
})();

// Only download the appropriate first frame. A static visit needs no bird close-up.
window.stillURL=key=>'art/'+key+(innerWidth<=700?'-640':'-1160')+'.webp';
window.firstStill=(()=>{
 const value=new URLSearchParams(location.search).get('motion');
 const local=location.protocol==='file:';
 window.motionChoice=value==='off'?false:value==='on'||local?true:null;
 const off=!(window.motionChoice??!matchMedia('(prefers-reduced-motion: reduce)').matches);
 const preload=document.createElement('link');preload.rel='preload';preload.as='image';preload.fetchPriority='high';preload.href=window.stillURL(off?'perch':'arrival');document.head.append(preload);
 return ()=>{
 const img=document.getElementById('still');
 img.src=window.stillURL(off?'perch':'arrival');
 img.alt=off?window.robotLabel:'A teal songbird in flight';
 document.documentElement.classList.toggle('no-motion',off);
 }
})();
