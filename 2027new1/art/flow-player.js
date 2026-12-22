/* A still is visible before the first computed frame and remains available without JS. */
(()=>{
 const scene=document.querySelector('.stream-study')
 if(!scene)return
 const key=scene.dataset.key,studio=key==='services'
 const factory=studio?window.makeCurrent:window.buildForm
 if(typeof factory!=='function')return
 const canvas=scene.querySelector('canvas'),btn=scene.querySelector('button')
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const param=new URLSearchParams(location.search).get('motion')
 const prefersStill=()=>param==='off'||(param!=='on'&&location.protocol!=='file:'&&(reduce.matches||navigator.connection?.saveData))
 const context=canvas.getContext('2d',{alpha:true})
 if(!context)return
 const mobile=innerWidth<780||navigator.deviceMemory<=4
 const args=studio?[mobile]:[key,mobile]
 const width=mobile?714:1050,height=width*17/21
 canvas.width=width;canvas.height=height
 const image=context.createImageData(width,height),buffer=new Uint32Array(image.data.buffer)
 let timer=0,worker=null,engine=null,active=false,paused=prefersStill(),work=false
 let last=0,elapsed=0,cx=0,cy=0,tx=0,ty=0,push=0,target=0,shown=false
 function show(){
   context.putImageData(image,0,0)
   if(!shown){scene.classList.add('flowing');shown=true}
 }
 function reset(){
   if(worker){worker.terminate();worker=null}
   work=false
   if(!engine)engine=factory(...args)
   tick()
 }
 function start(){
   if(engine||worker)return
   if(typeof Worker==='undefined')return reset()
   let url
   try{
     const source='const render=('+factory.toString()+')(...'+JSON.stringify(args)+');'+
      'self.onmessage=({data:[time,x,y,f,w,h]})=>{const view=new Uint32Array(w*h);render(view,w,h,time,x,y,f);postMessage(view,[view.buffer])}'
     url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
     worker=new Worker(url)
     worker.onerror=e=>{e.preventDefault();reset()}
     worker.onmessage=e=>{
       work=false
       if(visible()){buffer.set(e.data);show()}
     }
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
   tick()
   if(work||(last&&now-last<31))return
   start()
   const dt=last?Math.min(90,now-last):0;last=now
   elapsed=(elapsed+dt*.001)%10.8
   const ease=1-Math.exp(-.009*dt)
   cx+=(tx-cx)*ease;cy+=(ty-cy)*ease;push+=(target-push)*ease
   if(worker){
     work=true
     worker.postMessage([elapsed,cx,cy,push,width,height])
   }else{
     engine(buffer,width,height,elapsed,cx,cy,push)
     show()
   }
 }
 function reflect(){
   btn.hidden=false
   btn.setAttribute('aria-label',paused?'Play particle animation':'Pause particle animation')
   btn.title=btn.getAttribute('aria-label')
   scene.classList.toggle('parked',paused)
   if(visible())tick()
   else{cancelAnimationFrame(timer);timer=0;last=0}
 }
 btn.addEventListener('click',()=>{paused=!paused;reflect()})
 reduce.addEventListener('change',()=>{paused=reduce.matches;reflect()})
 function shift(e){
   const r=canvas.getBoundingClientRect()
   tx=2*(e.clientX-r.left)/r.width-1;ty=2*(e.clientY-r.top)/r.height-1
   target=1
 }
 function calm(){target=tx=ty=0}
 canvas.addEventListener('pointermove',shift)
 canvas.addEventListener('pointerdown',shift)
 canvas.addEventListener('pointerleave',calm)
 canvas.addEventListener('pointercancel',calm)
 canvas.addEventListener('pointerup',e=>{if(e.pointerType==='touch')calm()})
 document.addEventListener('visibilitychange',reflect)
 if(window.IntersectionObserver){
   new IntersectionObserver(([entry])=>{active=entry.isIntersecting;reflect()}).observe(scene)
 }else{active=true;reflect()}
})()
