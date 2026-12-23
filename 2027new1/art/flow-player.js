// Resolve before the homepage picks its first image. Remember only deliberate choices.
window.aifMotion=(()=>{
 const media=matchMedia('(prefers-reduced-motion: reduce)')
 const param=new URLSearchParams(location.search).get('motion')
 const preview=location.pathname.split('/').length>2
 const key=preview?'aif.preview.motion':'aif.motion'
 const local=location.protocol==='file:'
 const listeners=new Set()
 let manual=null
 function read(){
   if(manual!==null)return manual
   if(param==='on'||param==='off')return param==='on'
   if(local)return true
   try{
     if(preview&&sessionStorage.getItem(key)==='demo')return true
     const saved=localStorage.getItem(key)
     if(media.matches&&saved==='reduce:on')return true
     if(!media.matches&&saved==='normal:off')return false
   }catch{}
   return !media.matches
 }
 // A review link can opt this tab into the demo without changing device settings.
 if(preview&&param==='on')try{sessionStorage.setItem(key,'demo')}catch{}
 function notify(){for(const fn of listeners)fn(read())}
 function select(on){
   manual=on
   try{
     if(preview)sessionStorage.removeItem(key)
     if(on===!media.matches)localStorage.removeItem(key)
     else localStorage.setItem(key,on?'reduce:on':'normal:off')
   }catch{}
   notify()
 }
 media.addEventListener('change',()=>{
   manual=null
   try{localStorage.removeItem(key);if(preview)sessionStorage.removeItem(key)}catch{}
   notify()
 })
 addEventListener('storage',e=>{if(e.key===key||e.key===null){manual=null;notify()}})
 addEventListener('pageshow',e=>{if(e.persisted){manual=null;notify()}})
 return {read,select,subscribe:fn=>listeners.add(fn)}
})();
// Keep the poster until the first complete frame. Prefer painting in the
// same worker that computes the particles, with a local canvas fallback.
(()=>{
 const scene=document.querySelector('.stream-study')
 if(!scene)return
 const key=scene.dataset.key,studio=key==='services'
 const factory=studio?window.makeCurrent:window.buildForm
 if(typeof factory!=='function')return
 const btn=scene.querySelector('button')
 let canvas=scene.querySelector('canvas')
 const mobile=innerWidth<780||navigator.deviceMemory<=4
 const args=studio?[mobile]:[key,mobile]
 const width=mobile?714:1050,height=width*17/21
 canvas.width=width;canvas.height=height
 let timer=0,worker=null,engine=null,active=false,paused=!window.aifMotion.read(),work=false
 let last=0,elapsed=0,cx=0,cy=0,tx=0,ty=0,push=0,target=0,shown=false
 let transferred=false,ctx,image,buffer
 function setup(){
   ctx=canvas.getContext('2d',{alpha:true})
   if(!ctx){active=false;btn.hidden=true;return false}
   image=ctx.createImageData(width,height)
   buffer=new Uint32Array(image.data.buffer)
   return true
 }
 function show(){
   if(!transferred)ctx.putImageData(image,0,0)
   if(!shown){scene.classList.add('flowing');shown=true}
 }
 function reset(){
   if(worker){worker.terminate();worker=null}
   if(transferred){
     const replacement=canvas.cloneNode(false)
     canvas.replaceWith(replacement)
     canvas=replacement;transferred=false
     scene.classList.remove('flowing');shown=false
   }
   work=false
   if(!ctx&&!setup())return
   if(!engine)engine=factory(...args)
   tick()
 }
 function paintFrames(render){
   let ctx,image,pixels
   self.onmessage=({data})=>{
     if(data.surface){
       ctx=data.surface.getContext('2d',{alpha:true})
       if(!ctx)throw Error('No worker canvas')
       image=ctx.createImageData(data.surface.width,data.surface.height)
       pixels=new Uint32Array(image.data.buffer)
       return
     }
     const [time,x,y,f,w,h]=data
     const view=pixels||new Uint32Array(w*h)
     if(pixels)view.fill(0)
     render(view,w,h,time,x,y,f)
     if(ctx){ctx.putImageData(image,0,0);postMessage(null)}
     else postMessage(view,[view.buffer])
   }
 }
 function start(){
   if(engine||worker)return
   if(typeof Worker==='undefined')return reset()
   let url
   try{
     const source='('+paintFrames.toString()+')(('+factory.toString()+')(...'+JSON.stringify(args)+'))'
     url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
     worker=new Worker(url)
     worker.onerror=e=>{e.preventDefault();reset()}
     worker.onmessage=e=>{
       work=false
       if(!visible())return
       if(!transferred)buffer.set(e.data)
       show();tick()
     }
     if(canvas.transferControlToOffscreen&&typeof OffscreenCanvas==='function'){
       const surface=canvas.transferControlToOffscreen()
       transferred=true
       worker.postMessage({surface},[surface])
     }else setup()
   }catch{reset()}finally{if(url)URL.revokeObjectURL(url)}
 }
 function visible(){return active&&!document.hidden&&!paused}
 function tick(){
   if(!visible()||timer)return
   timer=requestAnimationFrame(draw)
 }
 function draw(now){
   timer=0
   if(!visible())return
   if(work||(last&&now-last<31)){if(!work)tick();return}
   start()
   if(!visible())return
   const dt=last?Math.min(90,now-last):0;last=now
   elapsed=(elapsed+dt*.001)%10.8
   const ease=1-Math.exp(-.009*dt)
   cx+=(tx-cx)*ease;cy+=(ty-cy)*ease;push+=(target-push)*ease
   if(worker){
     work=true
     worker.postMessage([elapsed,cx,cy,push,width,height])
   }else if(engine){
     engine(buffer,width,height,elapsed,cx,cy,push)
     show();tick()
   }
 }
 function reflect(){
   btn.hidden=false
   btn.setAttribute('aria-label',paused?'Play particle animation':'Pause particle animation')
   btn.title=paused?'Play animations across this site':'Pause animations across this site'
   scene.classList.toggle('parked',paused)
   if(visible())tick()
   else{cancelAnimationFrame(timer);timer=0;last=0}
 }
 btn.addEventListener('click',()=>window.aifMotion.select(paused))
 window.aifMotion.subscribe(on=>{paused=!on;reflect()})
 function shift(e){
   if(e.target!==canvas)return
   const r=canvas.getBoundingClientRect()
   tx=2*(e.clientX-r.left)/r.width-1;ty=2*(e.clientY-r.top)/r.height-1
   target=1
 }
 function calm(){target=tx=ty=0}
 scene.addEventListener('pointermove',shift)
 scene.addEventListener('pointerdown',shift)
 scene.addEventListener('pointerleave',calm)
 scene.addEventListener('pointercancel',calm)
 scene.addEventListener('pointerup',e=>{if(e.pointerType==='touch')calm()})
 document.addEventListener('visibilitychange',reflect)
 reflect()
 if(window.IntersectionObserver){
   new IntersectionObserver(([entry])=>{active=entry.isIntersecting;reflect()}).observe(scene)
 }else{active=true;reflect()}
})()
