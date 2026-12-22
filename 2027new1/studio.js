(()=>{
'use strict';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const icon=(id='north')=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';

 const header=$('header'),reduce=matchMedia('(prefers-reduced-motion:reduce)');
 const menu=()=>window.closeNavigation();
 function route(key){stop();menu();location.hash=key}
// Map scroll distance to a path with a resting interval around each object.
// Clicking a chapter, dragging the page, and playing the tour share this path.
const home=$('#home'),stopper=$('#control'),nav=all('.timeline button'),beats=all('.beat');
const backdrop=$('#still'),effects=$('#effects'),stage=$('.stage');
let active=-1,span=1,redraw=0,playing=false,elapsed=0,last=0,autoframe=0;
const marks=[0,.309,.613,.92];
const palette=['#fbfaf7','#060d23','#180e2b','#96d3ff'];
const labels=[window.robotLabel,'Planet with orbiting rings','Hourglass','Flower in bloom'];
// The local review copy demonstrates the opening on launch. On the web,
 // follow the visitor's preference. An explicit URL or button choice wins.
let choice=window.motionChoice;
let landing;
let enabled=choice??!reduce.matches;
function chooseMotion(value){
 choice=value;
 enabled=value;
 motion();
}
effects.onclick=()=>{
 chooseMotion(!enabled);
 if(enabled&&active===0){window.arrival.play();render()}
};
function motion(){
 document.documentElement.classList.toggle('no-motion',!enabled);
 window.flying=enabled;
 effects.setAttribute('aria-pressed',String(enabled));
 effects.title=enabled?'Turn off motion':'Turn on motion';effects.setAttribute('aria-label','Motion effects');
 if(!enabled){stop();window.arrival.finish();$('#plume').classList.remove('painted')}
 else window.arrival.reflect();
 render();
}
function scrollProgress(){return Math.min(1,Math.max(0,scrollY/span))}
function render(){
 redraw=0;
 const p=scrollProgress();
 let segment=0;
 while(segment<2&&p>marks[segment+1])segment++;
 const step=(p-marks[segment])/(marks[segment+1]-marks[segment]);
 const local=Math.min(1,Math.max(0,(step-.17)/.66));
 const coordinate=segment+local;
 // Keep the small scroll margin built into the first chapter. Incidental
 // movement on a trackpad should not end the opening.
 if(coordinate>.001&&window.arrival.active)window.arrival.finish();
 const next=Math.min(3,Math.round(coordinate));
 if(next!==active){
   active=next;
   home.dataset.scene=active;
   for(let i=0;i<4;i++){
     const on=active===i;
     nav[i].toggleAttribute('data-passed',i<active);
     if(on)nav[i].setAttribute('aria-current','step');else nav[i].removeAttribute('aria-current');
     beats[i].classList.toggle('active',on);beats[i].inert=!on;
     beats[i].setAttribute('aria-hidden',String(!on))
   }
   $('#counter').textContent='0'+(active+1);
   home.style.setProperty('--tone',palette[active]);
   home.classList.toggle('night',next===1||next===2);
   header.classList.toggle('night',next===1||next===2);
   backdrop.alt=labels[next]+(next?' made of colored particles':'');

   $('#advance span').textContent=next===3?'Watch the intro':'Scroll to explore';
   $('#advance').setAttribute('aria-label',next===3?'Watch the intro':'Next scene');
 }
 const canvas=$('#plume');
 const key=next?'still-'+next:(enabled&&window.arrival.active?'arrival':'perch');
 const poster=window.stillURL(key);
 if(!enabled || !canvas.classList.contains('painted')){
   if(backdrop.getAttribute('src')!==poster)backdrop.src=poster;
 }
 if(next===1)window.dispatchEvent(new Event('orbit'));
 window.firstPosition=enabled?coordinate:next;
 const label=labels[next]+(enabled?'. Drag to turn the sculpture.':'.');
 if(canvas.getAttribute('aria-label')!==label)canvas.setAttribute('aria-label',label);
 header.classList.toggle('solid',scrollY>span+3);
 window.flyTo?.(window.firstPosition);
 const tone=scrollY>span+3?'#fbfaf7':active===3 && innerWidth<=innerHeight?'#72bdff':palette[active];
 const theme=$('meta[name="theme-color"]');
 if(theme.content!==tone)theme.content=tone;
 clearTimeout(landing);
 if(enabled && local>0 && local<1)landing=setTimeout(()=>window.settleFlight?.(next),220);
}
function resize(){
 span=Math.max(1,home.offsetHeight-stage.offsetHeight);render();
}
function cue(){if(!redraw)redraw=requestAnimationFrame(render)}
function jump(i){
 if(i>3)route('intro',true);
 else window.scrollTo({top:Math.round(marks[Math.max(0,i)]*span),behavior:enabled?'smooth':'instant'});
}
function stop(){
 if(!playing)return;
 playing=false;cancelAnimationFrame(autoframe);last=0;
 stopper.innerHTML=icon('auto');stopper.title='Auto-scroll through all four scenes';stopper.setAttribute('aria-label',stopper.title);
}
function advance(now){
 if(!playing)return;
 const dt=last?Math.min(100,now-last):0;last=now;elapsed+=dt;
 if(window.arrival.active){elapsed=0;autoframe=requestAnimationFrame(advance);return}
 const scene=Math.floor(elapsed/5900);
 const v=Math.max(0,Math.min(1,(elapsed%5900-2570)/3330));
 if(scene>=3){
   if(elapsed>=21650){stop();return}
   window.scrollTo({top:marks[3]*span,behavior:'instant'})
 }else{
   const p=marks[scene]+(marks[scene+1]-marks[scene])*v;
   window.scrollTo({top:p*span,behavior:'instant'})
 }
 autoframe=requestAnimationFrame(advance)
}
stopper.onclick=()=>{
 if(playing){stop();return}
 if(!enabled)chooseMotion(true);
 if(active===3)window.scrollTo({top:0,behavior:'instant'});
 if(active===0)window.scrollTo({top:0,behavior:'instant'});
 if(active===3)window.arrival.play()
 elapsed=active===3?0:active*5900;playing=true;
 stopper.innerHTML=icon('pause');stopper.title='Pause tour';stopper.setAttribute('aria-label','Pause tour');
 autoframe=requestAnimationFrame(advance)
};
for(const ev of ['wheel','touchmove','pointerdown'])addEventListener(ev,e=>{if(!stopper.contains(e.target))stop()},{passive:true});
$('#arrival').onclick=()=>{
 stop();
 if(window.arrival.active){window.arrival.finish();render();return}
 window.scrollTo({top:0,behavior:'instant'});
 if(!enabled)chooseMotion(true);
 window.arrival.play();
 render()
};
nav.forEach((button,n)=>button.onclick=()=>{stop();jump(n)});
$('#advance').onclick=()=>{stop();jump(active+1)};
addEventListener('keydown',e=>{
 if(e.key==='Escape'){
   stop()
 }
 if(e.target.closest('dialog,input,textarea,select'))return;
 if(['ArrowDown','ArrowUp','PageDown','PageUp','Tab','Home','End'].includes(e.key))stop();
 if(['ArrowRight','ArrowLeft'].includes(e.key)&&scrollY<=span&&!header.matches('.open,:has([open])')&&!e.target.closest('video,header')){
    e.preventDefault();stop();jump(active+(e.key==='ArrowRight'?1:-1));
 }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
addEventListener('resize',resize);addEventListener('scroll',cue,{passive:true});
reduce.addEventListener('change',()=>{if(choice===null){enabled=!reduce.matches;motion()}});
addEventListener('pageshow',resize);
window.syncFlight=render;
window.stopTour=stop;
window.freezeArtwork=()=>{
 choice=false;enabled=false;motion();
 for(const el of [stopper,effects,$('#arrival')])el.style.setProperty('display','none','important');
};
span=Math.max(1,home.offsetHeight-stage.offsetHeight);motion();
addEventListener('load',()=>{
 resize();if(location.hash && document.getElementById(location.hash.slice(1)))document.getElementById(location.hash.slice(1)).scrollIntoView()
});
})();
