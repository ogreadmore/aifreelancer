/* The compact SVG is both first paint and the non-WebGL renderer.
   Both use the same optical spacing, pointer position and animation clock. */
(()=>{
 'use strict';
 const slot=document.querySelector('.sculpture');
 if(!slot)return;
 const palette=[
  ['#0934a1','#174ce7','#29c7fa','#8afaff','#2933bc'],
  ['#2f1089','#6032dc','#9169ff','#efc7ff','#4933b5'],
  ['#730963','#be197e','#f85e9b','#ffc29d','#811898']
 ];
 const ramp=(id,colors,angle='x1="0" y1="0" x2=".25" y2="1"')=>
   '<linearGradient id="'+id+'" '+angle+'>'+colors.map(([at,c,o=1])=>'<stop offset="'+at+'" stop-color="'+c+'" stop-opacity="'+o+'"/>').join('')+'</linearGradient>';
 function make(){
  let body='',defs='';
  const grains=new Map();
  let state=30949;
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  const noise=()=>random()+random()+random()-1.5;
  const white='#ffffff';
  defs+=ramp('polish',[[0,white,.06],[.22,white,0],[.32,white,.2],[.36,white,.86],[.385,white,.29],[.47,white,.04],[.78,white,0],[.98,white,.51]],'x1="0" y1=".1" x2="1" y2=".95"');
  defs+=ramp('rim',[[0,white,.95],[.19,white,.3],[.54,white,.83],[.66,white,.1],[.9,white,.26],[1,white,.86]],'x1=".1" y1="0" x2=".6" y2="1"');
  defs+='<rect id="sliver" width="107" height="293" rx="11"/>';
  defs+='<clipPath id="face"><use href="#sliver"/></clipPath>';
  for(let i=2;i>=0;i--){
   const [dark,base,glow,shine,core]=palette[i],id='slab'+i;
   defs+=ramp(id,[[0,shine],[.04,glow],[.27,base],[.47,dark],[.68,base],[.95,glow],[1,shine]]);
   defs+=ramp(id+'light',[[0,shine],[.18,glow],[.42,base],[.66,core],[.925,base],[1,shine]],'x1=".85" y1="0" x2=".1" y2="1"');
   defs+=ramp(id+'wall',[[0,core],[.14,base],[.53,glow],[.77,base],[1,dark]]);
   const x=225+145*i, y=137-13*i;
   body+='<g class="pane" style="--n:'+i+'"><g transform="translate('+x+' '+y+') skewX(-24) skewY(-5)">';
   // Rear face and inlaid ribs, with a bevel catching the light at each end.
   body+='<g class="slice"><use href="#sliver" fill="url(#'+id+'wall)" transform="translate(26 22)"/>';
   for(let j=22;j>=1;j--){
     if(j%4===0 && j<=16)body+='</g><g class="slice">';
     const t=j/22;
     body+='<use href="#sliver" transform="translate('+(25*t).toFixed(1)+' '+j+')" fill="url(#'+id+')" fill-opacity=".77" stroke="'+(j%4===0?dark:shine)+'" stroke-width=".82" stroke-opacity=".73"/>';
   }
   body+='</g><g class="slice"><use href="#sliver" fill="url(#'+id+'light)" stroke="'+core+'" stroke-width="1.5"/>';
   body+='<g clip-path="url(#face)"><path d="M-6 150 Q38 141 118 26 L111 123 Q70 187 -4 218Z" fill="'+shine+'" opacity=".21"/>';
   body+='<path d="M-6 12 Q51 38 115 -2V36 Q47 79 -4 65Z" fill="'+white+'" opacity=".15"/>';
   body+='<path d="M-4 253 Q65 195 114 184V293H-4Z" fill="'+dark+'" opacity=".32"/>';
   // Hairline diffraction on the front surface.
   for(let k=0;k<11;k++){
    let d='';
    for(let j=0;j<5;j++){
     const u=(k*5+j)/54;
     d+='M-5 '+(113+182*u).toFixed(1)+' Q68 '+(68+185*u).toFixed(1)+' 112 '+(27+167*u).toFixed(1);
    }
    body+='<path d="'+d+'" stroke="'+shine+'" opacity="'+(.08+.032*k).toFixed(2)+'" stroke-width=".85" fill="none"/>';
   }
   body+='<use href="#sliver" fill="url(#polish)" opacity=".48"/></g>';
   body+='<rect x="2" y="2" width="103" height="289" rx="9" stroke="url(#rim)" fill="none" stroke-width="2.6"/>';
   body+='<rect x="5" y="5" width="97" height="283" rx="7" stroke="'+shine+'" fill="none" opacity=".48" stroke-width=".95"/>';
   body+='</g></g></g>';
   for(let j=0;j<380;j++){
     const h=random(),side=random()>.54?1:-1;
     const a=x+50-h*130+side*(41+random()**3*152)+noise()*45,b=y+h*295+noise()*142;
     if(a<10||a>710||b<18||b>495)continue;
     const r=random()**5,color=random()<.76?base:glow;
     const key='stroke="'+color+'" stroke-width="'+(r<.1?1:r<.45?1.95:4.05)+'" opacity="'+[.22,.48,.73][Math.floor(random()*3)]+'"';
     grains.set(key,(grains.get(key)||'')+'M'+Math.round(a)+' '+Math.round(b)+'h.01');
   }
  }
  // One compound path per material, so the dust does not add a thousand DOM nodes.
  const particles=[...grains].map(([style,d])=>'<path '+style+' stroke-linecap="round" d="'+d+'"/>').join('');
  slot.innerHTML='<svg viewBox="0 0 720 520" fill="none" stroke="none" aria-hidden="true"><defs>'+defs+'</defs><g class="grains">'+particles+'</g>'+body+'</svg>';
 }
 // plates.webp contains three caps above three thinner cross sections.
 // Each plate is a model render; CSS projects its normal into screen space.
 const button=slot.closest('button'),dialog=document.getElementById('cinema');
 const fine=matchMedia('(any-hover:hover) and (any-pointer:fine)');
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const asset=new URL('plates.webp',document.currentScript.src);
 let frame=0,last=0,scale=1,hot=false,inside=false,enabled=false,loaded=false;
 let cursorX=360,cursorY=260,lightX=360,lightY=260,spread=0;
 const stacks=[];
 function mount(){
   if(loaded)return;
   loaded=true;
   make();
   const image=new Image();
   image.onload=()=>{
     const group=document.createElement('span');
     group.className='glass-set';
     for(let i=0;i<3;i++){
       const stack=document.createElement('span'),layers=document.createElement('span');
       stack.className='stack';layers.className='plates';
       stack.style.cssText='--col:'+i*50+'%;--delay:'+(i*-2.4)+'s;left:'+((215+145*i-128)*100/720)+'%;top:'+((279-13*i-160)*100/520)+'%';
       const pieces=[];
       for(let j=5;j>=0;j--){
         const piece=document.createElement('span');
         piece.className='plate'+(j?'':' cap');
         if(!j)piece.innerHTML='<span class="polish"><span class="beam"></span></span>';
         layers.appendChild(piece);pieces[j]=piece
       }
       stack.append(layers);group.append(stack);
       stacks.push({pieces,beam:stack.querySelector('.beam'),intensity:0})
     }
     slot.appendChild(group);
     slot.classList.add('has-glass');
     slot.querySelectorAll('.pane').forEach(el=>el.remove());
     size();sync()
   };
   image.src=asset.href
 }
 // The cap and each of five thinner panes travel independently along
 // the shared surface normal. The back stays seated. No plane tilts.
 function position(){
   for(let i=0;i<stacks.length;i++){
     const {pieces,beam,intensity:p}=stacks[i];
     const extension=spread*3.5+p*30,rise=p*7;
     const x=(i-1)*spread*24+.445*rise,y=-rise;
     for(let j=0;j<6;j++){
       const depth=(j===0?0:-5.1-j*5)+(1-j*.2)*extension;
       pieces[j].style.transform='translate3d('+x*scale+'px,'+y*scale+'px,'+depth*scale+'px)'
     }
     const dx=lightX-(215+i*145+x-.551*extension),dy=lightY-(279-i*13+y-.6*extension);
     beam.style.opacity=String(Math.min(1,p*1.25));
     beam.style.transform='translate3d('+((1.415*dx+1.062*dy)/4.26+3.1)+'%,0,0)'
   }
 }
 function size(){scale=slot.getBoundingClientRect().width/720;position()}
 function tick(now){
   frame=0;
   const dt=last?Math.min((now-last)*.001,.058):.016;last=now;
   const follow=1-Math.exp(-19*dt);
   lightX+=(cursorX-lightX)*follow;lightY+=(cursorY-lightY)*follow;
   const target=hot?1:0;
   spread+=(target-spread)*(1-Math.exp(-dt*(hot?15:6)));
   let delta=Math.abs(target-spread)+.01*(Math.abs(cursorX-lightX)+Math.abs(cursorY-lightY));
   for(let i=0;i<stacks.length;i++){
     const item=stacks[i];
     const side=(cursorX+(cursorY-266)*.445-360-(i-1)*139)/104;
     const end=Math.max(0,Math.abs(cursorY-266+13*(i-1))-131)/90;
     const strength=hot?Math.exp(-side*side-end*end):0;
     item.intensity+=(strength-item.intensity)*(1-Math.exp(-dt*(hot?11:8)));
     delta+=Math.abs(strength-item.intensity);
   }
   if(delta>.001)frame=requestAnimationFrame(tick);
   else{last=0;if(!hot)reset()}
   position()
 }
 function wake(){if(!frame&&enabled&&stacks.length)frame=requestAnimationFrame(tick)}
 function reset(){
   hot=false;spread=0;last=0;
   for(const item of stacks)item.intensity=0;
   slot.classList.remove('is-lit')
 }
 function move(e){
   if(!enabled||!fine.matches||e.pointerType==='touch')return;
   const box=slot.getBoundingClientRect();
   cursorX=(e.clientX-box.left)*720/box.width;cursorY=(e.clientY-box.top)*520/box.height;
   if(!hot){lightX=cursorX;lightY=cursorY;slot.classList.add('is-lit')}
   hot=true;wake()
 }
 function leave(){if(hot){hot=false;wake()}}
 function sync(){
   const still=document.documentElement.classList.contains('no-motion')||(reduced.matches&&window.flying!==true);
   slot.classList.toggle('static',still);
   enabled=inside&&!document.hidden&&!dialog?.open&&!still;
   if(!enabled){
     cancelAnimationFrame(frame);frame=0;reset();position()
   }else if(hot)wake()
 }
 button.addEventListener('pointermove',move,{passive:true});
 button.addEventListener('pointerenter',move,{passive:true});
 for(const key of ['pointerleave','pointercancel','click'])button.addEventListener(key,leave);
 addEventListener('blur',leave);
 document.addEventListener('visibilitychange',sync);
 reduced.addEventListener('change',sync);
 const changes=new MutationObserver(sync);
 changes.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
 if(dialog)changes.observe(dialog,{attributes:true,attributeFilter:['open']});
 if('ResizeObserver' in window)new ResizeObserver(size).observe(slot);
 else addEventListener('resize',size);
 if(!('IntersectionObserver' in window)){inside=true;mount();sync();return}
 const nearby=new IntersectionObserver(([e])=>{
   if(e.isIntersecting){nearby.disconnect();mount()}
 },{rootMargin:'340px 0px'});
 nearby.observe(slot);
 new IntersectionObserver(([e])=>{
   inside=e.isIntersecting;
   slot.classList.toggle('in-frame',inside);
   if(inside)mount();
   sync()
 }).observe(slot)
})();
