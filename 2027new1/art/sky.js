// Two depth planes of individually seeded stars. Paint once per size so the
// sky costs no JS on animation frames. Leave more negative space behind type.
(()=>{
 const layers=[...document.querySelectorAll('.orbit canvas')];
 if(layers.length!==2)return;
 let key='';
 function draw(){
  const {clientWidth:w,clientHeight:h}=layers[0];
  const scale=Math.min(devicePixelRatio||1,2,Math.sqrt(5800000/(w*h)));
  if(!w||!h||key===[w,h,scale].join())return;
  key=[w,h,scale].join();
  let seed=5341332;
  const r=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const portrait=w<=h||w<760,area=w*h;
  for(let plane=0;plane<2;plane++){
   const c=layers[plane],p=c.getContext('2d');
   if(!p)continue;
   c.width=Math.round(w*scale);c.height=Math.round(h*scale);p.scale(scale,scale);
   const stars=Math.max(220,Math.min(2400,area/784))*(plane?.18:1);
   for(let i=0;i<stars;i++){
    const x=r()*w,y=r()*h,q=r()**6;
    const ink=portrait?y/h>.5:x/w<.45&&y/h>.18&&y/h<.82;
    if(ink && r()<.56)continue;
    const size=(.37+q*.88)*(plane?1.28:1);
    const rgb=['194,224,255','118,184,255','255,255,255','251,193,158','202,198,255'][Math.floor(r()*5)];
    p.globalAlpha=(ink?.32:1)*(.25+.45*r()+.33*q);
    p.fillStyle='rgb('+rgb+')';
    p.beginPath();p.arc(x,y,size,0,Math.PI*2);p.fill();
    if(q>.70){
     const glow=size*(plane?8:4);
     const g=p.createRadialGradient(x,y,0,x,y,glow);
     g.addColorStop(0,'#f6fbff');g.addColorStop(.17,'rgba('+rgb+',.27)');g.addColorStop(1,'rgba('+rgb+',0)');
     p.fillStyle=g;p.fillRect(x-glow,y-glow,2*glow,2*glow);
     if(plane && !ink && q>.83){
      p.fillStyle='rgba('+rgb+',.84)';p.beginPath();
      for(let j=0;j<8;j++){
       const a=j*Math.PI/4,rad=(j%2)?.78:(j%4?glow*.61:glow*.4);
       p.lineTo(x+rad*Math.cos(a),y+rad*Math.sin(a))
      }
      p.closePath();p.fill()
     }
    }
   }
  }
 }
 const start=()=>{new ResizeObserver(draw).observe(layers[0]);draw()};
 if(document.getElementById('home').dataset.scene==='1')start();
 else window.addEventListener('orbit',start,{once:true});
})();
