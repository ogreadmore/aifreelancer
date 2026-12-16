/* Flight — original point sculptures drawn in model coordinates. */
(()=>{
'use strict';
const {sin,cos,sqrt,pow,PI,abs,min,max,exp}=Math, TAU=2*PI;
let state=374199;
const rand=()=>((state=Math.imul(1664525,state)+1013904223|0)>>>0)/4294967296;
const normal=()=>rand()+rand()+rand()+rand()-2;
const lerp=(a,b,t)=>a+(b-a)*t, sat=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
const rgb=h=>[h>>16,h>>8&255,h&255], pal=(...cs)=>cs.map(rgb);
function shade(colors,t){
  const n=colors.length-1,k=min(.999999,sat(t))*n,i=k|0;return mix(colors[i],colors[i+1],k-i)
}
function curve(nodes,t){
  const n=nodes.length-1,k=min(.999999,sat(t))*n,i=k|0,v=k-i;
  const a=nodes[max(0,i-1)],b=nodes[i],c=nodes[i+1],d=nodes[min(n,i+2)];
  const f=j=>b[j]+.5*v*(c[j]-a[j]+v*(2*a[j]-5*b[j]+4*c[j]-d[j]+v*(3*(b[j]-c[j])+d[j]-a[j])));
  return [f(0),f(1),f(2)]
}
const white=rgb(0xfffcf8);
function sculpt(){
  let pts=[];
  const dot=(x,y,z,col,r=2.3,g=1,part=0)=>{
    const sparkle=rand();
    const f=rand()<.028?65:0;
    pts.push([x,y,z,part,col[0]*g+f,col[1]*g+f,col[2]*g+f,r,sparkle])
  };
  function finish(){
    for(let i=pts.length-1;i>0;i--){const j=rand()*(i+1)|0;[pts[i],pts[j]]=[pts[j],pts[i]]}
    const a=new Float32Array(pts.length*9);
    for(let i=0;i<pts.length;i++)a.set(pts[i],i*9);
    pts=[];return a;
  }
  return {dot,finish}
}
function bird(){
 const {dot,finish}=sculpt();
 // A single spine from the forehead to the base of the tail. Radii set the
 // breast, the narrow neck and the rump, while azimuth sets iridescence.
 const spine=[[296,272,1],[307,283,51],[331,310,81],[365,349,91],[397,394,93],[435,447,111],[473,502,123],[520,552,110],[562,590,80],[609,627,45],[648,658,16]];
 const belly=pal(0x06183a,0x025c8c,0x02c2c2,0x3edbb6,0x98e274,0xfce155,0xff722a,0xfe3151,0x963bd3,0x242770);
 const back=pal(0x081631,0x0050a1,0x00b2d4,0x005ace,0x142796,0x5415a9,0xe83b89);
 for(let i=0;i<74000;i++){
   let t=rand(),a=rand()*TAU;
   const [cx,cy,r]=curve(spine,t), d=cos(a),h=sin(a);
   const j=normal()*1.55,spread=rand()<.020?normal()*18:0;
   const width=(r+j+spread)*(1+.04*sin(4*a+t*9));
   const x=cx-.771*d*width, y=cy+.637*d*width, z=h*width*.90;
   const val=.12+.8*t+.11*d+.040*sin(t*25+2*d)+.025*normal();
   let c=shade(back,val+.09*sin(a*5+t*4));
   const chest=shade(belly,.10+t*.87+.10*d-.05*cos(t*19)+.018*normal());
   c=mix(c,chest,sat(.38+(d+.02+.21*sin(t*12))*1.93));
   if(t<.49){
     const mask=exp(-(((x-349)/84)**2+((y-343)/32)**2)*1.46);
     c=mix(c,rgb(0x081945),mask*.98);
   }
   const scales=sin(55*t*TAU+3*sin(24*a)+9*d);
   let brightness=.66+.24*h+.11*d+.09*scales+normal()*.29+.14*sin(2*a+t*6);
   if(rand()<.08)brightness+=.52;
   dot(x,y,z,c,2.33+rand()*2.36,brightness,t<.36?4:0)
 }
 // The throat is a layered collar of individual, curved barbules.
 const gorget=pal(0x001346,0x005b91,0x00b88a,0xf1d232,0xfa7523,0xf63131,0xdd1347,0x5f1f8d);
 for(let i=0;i<1080;i++){
   const t=.297+.42*rand(),a=.95*normal()+.31;
   const len=.035+.048*rand(),shine=.57+.67*rand();
   for(let k=0;k<17;k++){
     const v=k/17,T=t+v*len;
     const [cx,cy,r]=curve(spine,T),q=a-.122*v, D=cos(q),H=sin(q);
     const rr=r+5+v*5+normal()*1.17;
     const X=cx-.771*D*rr,Y=cy+.637*D*rr;
     if(Y<368+27*normal()||D<.32+normal()*.17)continue;
     const c=shade(gorget,(T-.30)*2.26+.09*D+.058*sin(8*a));
     dot(X,Y,H*rr*.91,c,1.08+1.72*(1-v),shine+.27*v,0);
   }
 }
 // Sickled bill. A thin warm enamel line on its underside.
 for(let i=0;i<5400;i++){
   const t=rand(),a=rand()*TAU,r=1.1+17*(t**2.75);
   dot(24+t*296,416-69*t-5*sin(PI*t)+r*cos(a),r*sin(a)*.84,
     cos(a)>.71&&t>.39?rgb(0xf96636):rgb(0x0b122a),1.42+rand()*.85,1+normal()*.25,4)
 }
 for(let side of [-1,1])for(let i=0;i<2700;i++){
   const t=rand(),a=TAU*t,r=19*sqrt(rand()),dx=r*cos(a),dy=r*sin(a);
   const c=(dx+4)**2+(dy+5)**2<10?white:r<12.6?rgb(0x040810):r<14.4?rgb(0x2f4056):r<16.4?rgb(0x8afdf5):rgb(0x005499);
   // Small, forward-tilted corneas set into the curve of the skull.
   const cap=6.2*(1-r*r/361);
   const depth=75.6+side+.47*dx+.034*dy+cap*.88;
   dot(322+.88*dx-.47*cap,330+dy,side*depth,c,1.9,1,4)
 }
 const colors=[
  pal(0x06102f,0x163095,0x0766ef,0x00bed2,0x5ae9ed),
  pal(0x06142e,0x2025ac,0x6240ee,0xbd20b4,0xfa0f63,0xff4225,0xff8b25),
  pal(0x0b144f,0x4a22ba,0xb51fa4,0xff2e54,0xff7803,0xffc448),
  pal(0x131661,0x4049e9,0x08b6f2,0x03c3be,0x8dea8f),
  pal(0x071a60,0x0845c2,0x6a42ff,0xb81acf,0xff4762)
 ];
 // Five mirrored pairs of tail feathers. Their roots follow the rump
 // and their vanes spread across one cupped fan centered on the spine.
 for(let j=0;j<5;j++){
   const v=(j+.5)/5;
   for(let i=0;i<22;i++){
     const lane=rand()*2-1,shine=.6+.55*rand(),loose=rand()<.065;
     const length=1-.062*lane*lane+(loose?.048:.010)*normal();
     for(let k=0;k<92;k++){
       const q=(k+rand())/92,u=q*length;
       const a=sin(PI*q),s=sin(PI*sat(u));
       const t=v+.128*lane*pow(a,.46)*(loose?1.52:1.18);
       const w=sat(t),edge=w**1.32;
       const rootX=556+33*t,rootY=601-32*t;
       const tipX=653+246*edge,tipY=878-147*w+39*w*w;
       const x=lerp(rootX,tipX,u)-s*(13+26*w)+normal()*.9;
       const y=lerp(rootY,tipY,u)+s*(15+21*w)+normal()*.9;
       const z=lerp(39,174,u)*t+s*(9*w+lane*2)+normal()*.8;
       const g=shine*(.91+.16*sin(u*15+v*6)+.11*cos(lane*7)+.16*lane);
       const color=shade(colors[j<2?0:j===4?2:4],.012+u*(.79+.14*v)+.04*lane+.029*normal()+.035*sin(u*10));
       const r=(loose?1.25:2.1)+rand()*1.8;
       dot(x,y,z,color,r,g,3);
       dot(x,y,-z,color,r,g,3);
     }
   }
 }
 // The shoulders are two copies of the same hinge line on opposite
 // sides of the breast. Build each corresponding pair in body space.
 // u follows a shaft outward, v runs from leading to trailing feather.
 const cool=pal(0x031333,0x123076,0x0e67c2,0x009fd1,0x06c5bc,0x8feabd);
 // A single continuous surface per side, from the shoulder to the tips.
 function fan(u,v,ripple,brightness,size,variation){
   const v0=sat(v),arc=sin(PI*u),sweep=sin(PI*v);
   const tipX=736+132*sweep-126*v0**1.44;
   const tipY=19+498*v0**1.29+(v-v0)*200;
   const tipZ=427-249*v0**1.34+20*sweep;
   const curve=arc*(1-v0)**2;
   const x=lerp(438+65*v,tipX,u)-curve*53+normal()*.82;
   const y=lerp(411+84*v,tipY,u)-curve*37+normal()*.86;
   const z=lerp(74+12*v,tipZ,u)+arc*(21-8*v0)+ripple+normal()*.84;
   const band=.035+.13*v0+u*(.945-.38*v0)+variation;
   const a=mix(shade(colors[1],band),shade(colors[4],band),sat((v0-.49)*2.4));
   const b=shade(cool,.015+u*(.95-.16*v0)+variation);
   dot(x,y,z,a,size,brightness,1);
   dot(x,y,-z,b,size,brightness*1.05,2);
 }
 const feathers=19,rows=25,samples=141;
 for(let j=0;j<feathers;j++){
   const v=j/(feathers-1);
   for(let i=0;i<rows;i++){
     const lane=rand()*2-1,loose=rand()<.06;
     const length=1-.055*lane*lane+(loose?.055:.008)*normal();
     const glint=(.62+.53*rand())*(rand()<.063?1.52:1);
     for(let k=0;k<samples;k++){
       const q=(k+rand())/samples,u=length*q;
       const fanWidth=(loose?1.42:1)*.057*pow(sin(PI*q),.54);
       const light=glint*(.86+.17*sin(u*13+v*8)+.10*cos(lane*7)+.15*lane);
       fan(u,v+lane*fanWidth,(1-abs(lane))*6*sin(PI*q),light,
           (loose?1.32:1.95)+rand()*1.88,.038*lane+.026*normal()+.049*sin(u*9+lane*.5));
     }
   }
 }
 // Densify the seam on the same surface where it enters the body.
 const seamCount=68036-feathers*rows*samples;
 for(let i=0;i<seamCount;i++){
   const v=rand(),u=.02+.13*rand();
   fan(u,v,normal()*1.5,.73+.53*rand(),2.7+1.22*rand(),.09*normal())
 }
 // Keep the downstream dust, shuffle, and three other sculptures identical.
 state=-195316889;
 for(let i=0;i<8400;i++){
   const t=rand(),a=rand()*TAU,q=rand(),r=exp(-q*1.68);
   const x=467+524*t+100*normal(),y=457-320*t+302*sin(t*PI)+357*normal()*r;
   dot(x,y,200*normal(),shade(colors[1],t),.67+rand()**5*4.6,.83+rand()*.62,6)
 }
 return finish()
}
window.flightModels={bird,sculpt,shade,rand,normal,pal,white,rgb,lerp,sat,mix,curve};
})();
