// A lightweight point field at the end of the homepage.
(()=>{
'use strict';
 const {sin,cos,PI,abs,pow,round,min,max}=Math, tau=2*PI;
 const colors=['#2653ca','#344cef','#6739df','#9127ce','#ce2998','#fc4974','#ff9252','#ffce6f','#70dfda','#10aebc','#048ad2'];
 let seed=543;
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const noise=()=>rand()+rand()+rand()+rand()-2;
 const color=u=>colors[(Math.floor(u*colors.length)+110)%colors.length];
 const seen=new WeakMap();
 function draw(canvas){
  const box={width:canvas.clientWidth,height:canvas.clientHeight};
  const ratio=min(devicePixelRatio||1.45,2,Math.sqrt(2600000/(box.width*box.height)));
  const width=round(box.width*ratio),height=round(box.height*ratio);
  if(width<1||height<1||seen.get(canvas)===width+'-'+height)return;
  seen.set(canvas,width+'-'+height);
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  canvas.width=width;canvas.height=height;
  const n=28000;
  let i=0,local=34354;
  function dots(){
    if(seen.get(canvas)!==width+'-'+height)return;
    seed=local;
    const start=performance.now();
    for(;i<n;i++){
      if((i&255)===255 && performance.now()-start>5)break;
      let x,y,c,r,alpha;
      const size=rand()**5,grain=rand(),j=noise();
      {
        // A folded, ribbon-like surface with a low horizon under the CTA.
        const u=rand(),v=rand(),fade=abs(2*u-1);
        x=u;
        const wave=sin(7.2*u-1.9*v+.1)+.51*cos(10.4*u+1.8*v+.1);
        y=.734+.11*v-.26*fade*fade+.141*wave+.082*sin(3*v+8*u)+j*(.024+grain**6*.13);
        y+=.026*cos(18*u+v*4.5);
        alpha=(.44+.49*rand())*min(1,max(0,(1-y)*12))*(.72+.28*cos(8*v));
        c=color(.91+.58*u+.094*wave+.094*noise()+.05*v);
        r=(.52+size*1.52)*min(1.4,max(.68,width/1450));
      }
      if(y<0||y>1||alpha<=0)continue;
      ctx.globalAlpha=alpha;ctx.fillStyle=c;ctx.beginPath();
      ctx.arc(x*width,y*height,max(.45,r),0,tau);ctx.fill();
    }
    local=seed;
    if(i<n)requestAnimationFrame(dots);
    else canvas.classList.add('inked');
  }
  requestAnimationFrame(dots);
 }
 const fit=new ResizeObserver(entries=>entries.forEach(e=>draw(e.target)));
 const observer=new IntersectionObserver(entries=>{
   for(const e of entries){
     if(!e.isIntersecting)continue;
     const node=e.target;
     observer.unobserve(node);
     node.querySelectorAll('[data-trace]').forEach(c=>fit.observe(c));
   }
 },{rootMargin:'660px 0px'});
 observer.observe(document.querySelector('.reach-wave'));
})();
