(()=>{
const {sculpt,shade,rand,normal,pal,white,rgb,lerp,sat,mix,curve}=window.flightModels;
const {sin,cos,sqrt,abs,pow,PI}=Math,tau=2*PI;
function world(){
 const {dot,finish}=sculpt(),water=pal(0x16114f,0x202ccb,0x2856ff,0x027de4,0x0bbdcc,0x96f1dc,0xfee4b3);
 const gold=pal(0xf9333b,0xff653c,0xffbc09,0xffdfa5);
 for(let i=0;i<169000;i++){
    const a=tau*rand(),y=rand()*2-1,m=sqrt(1-y*y);
    const wave=sin(5*a+8*y)+.45*sin(13*a+20*y)+.54*cos(a*3-y*4);
    const depth=.32+.34*y+.15*wave*m+.115*sin(30*y+wave*3);
    const R=313+wave*5*m+depth*12+normal()*3;
    const c=rand()<.04?white:shade(water,.44-y*.32+.19*wave+.034*normal());
    const grid=abs(sin(108*y+wave*4))*abs(sin(43*a+y*28));
    dot(500+R*cos(a)*m,450+y*R,R*sin(a)*m,c,1.6+rand()*2.6,.64+.25*normal()+.49*grid);
 }
 for(let j=0;j<12;j++){
   let off=rand();
   for(let i=0;i<6300;i++){
      const a=rand()*tau, t=i/6300, r=357+j*12+5*t+3*normal(),b=cos(a)*r,f=sin(a)*r;
      const tilt=.09*cos(j*.62)+.20;
      dot(500+b,450+f*tilt+normal()*(1+j*.25),f*(1-tilt*tilt*.5),
      j%4<2?shade(gold,sin(a*2+off)*.44+.5):shade(water,rand()*.8),1+2.4*rand(),.85+.42*normal())
   }
 }
 for(let j=0;j<18000;j++){
   let a=tau*rand(),r=330+rand()**2*217,z=sin(a)*r;
   dot(500+cos(a)*r,450+z*.2+normal()*115,z,rand()<.46?shade(water,rand()):shade(gold,rand()),1+rand()**5*4,.9+normal()*.3)
 }
 return finish()
}
function hour(){
 const {dot,finish}=sculpt(),glass=pal(0x13093b,0x3c1c92,0x605cf7,0x1dadff,0x6fe8fb,0xf4f9ff);
 const sand=pal(0xc40b48,0xff2437,0xff6422,0xffad2d,0xffdd91);
 for(let j of [-1,1]){
   for(let i=0;i<69000;i++){
     const a=tau*rand(),b=rand(),y=b*353;
     const r=16+258*pow(sin(b*1.61),1.44)+normal()*1.74;
     let g=a+3*b*j;
     const c=shade(glass,.48+.25*cos(a*4-b*2)+.23*sin(a*2+b*19)+.16*normal());
     dot(500+cos(g)*r,450+j*y,sin(g)*r,c,1.3+rand()*2.1,.87+.18*normal());
   }
   for(let i=0;i<16200;i++){
     const r=279+normal()*9,a=tau*rand(),y=j*(358+normal()*6);
     dot(500+cos(a)*r,450+y,sin(a)*r,shade(glass,.38+.31*cos(a*2)+rand()*.23),2+rand()*2,.95+.24*normal());
   }
   for(let i=0;i<40000;i++){
     const a=rand()*tau,v=sqrt(rand());
     let r=v*205;
     let y=(j>0?225+v*101:198+normal()*4)+rand()**4*(j>0?102:142);
     if(j<0 && rand()<.46){y=rand()*201;r=v*216*pow(sin(y/353*1.61),1.53)}
     dot(500+r*cos(a),450+j*y,r*sin(a),shade(sand,.35+.49*rand()-.14*cos(a)),1.75+rand()*2.9,.9+.29*normal())
   }
 }
 for(let i=0;i<11000;i++){
    dot(500+normal()*36,450+rand()*470-235,normal()*36,shade(sand,rand()),1.6+rand()*2.6,1,9)
 }
 for(let i=0;i<8400;i++){
    const a=rand()*tau,r=270+rand()*162;
    dot(500+r*cos(a),450+normal()*340,r*sin(a),shade(glass,rand()),.85+rand()*1.85,1)
 }
 return finish()
}
function bloom(){
 const {dot,finish}=sculpt();
 // An open cosmos. Each petal is a separate, cupped 3D surface.
 const colors=[
  pal(0x47115d,0xad125f,0xf52177,0xff5c57,0xffaa4d),
  pal(0x3f177d,0x8a139e,0xd020a5,0xfc4385,0xff8d7b),
  pal(0x291160,0x5322bf,0x8148da,0x6d78f3,0x46d4ed),
  pal(0x410739,0xab1057,0xf5354b,0xff8147,0xffc059)];
 const order=[1,0,3,0,1,2,1,0,3];
 for(let j=0;j<9;j++){
   const heading=tau*j/9-.15+.045*sin(j*23.4), len=385+17*cos(j*4.8), span=112+9*sin(j*5.1);
   const grad=colors[order[j]];
   const neighbor=colors[order[(j+1)%9]];
   for(let v=0;v<126;v++){
     const s=((v+rand())/126-.5)*2;
     const stripe=.8+.26*rand()+.09*cos(39*s);
     for(let i=0;i<186;i++){
       const t=(i+rand())/186, wave=sin(t*PI);
       const breadth=span*pow(sin(PI*pow(t,1.44)),.48);
       const r=43+(len-43)*t+7*sin(s*12+j)*t**4 + normal()*1.4;
       const offset=breadth*(s+.12*sin(t*4+j*8))+normal()*1.68;
       // +Z points toward the viewer. The throat sits at the bottom
       // of a shallow cup. Petal lips rise forward and turn outward.
       const lift=260*pow(t,1.06)+27*sin(PI*t);
       const z=-159+lift+(j%2)*wave*46+66*s*s*wave+13*cos(15*s+t*3)*wave+
          27*cos(j*7.4)*t+42*s*t-65*t**9+normal()*2.1;
       const hue=.06+.87*t-.094*s+.057*sin(14*s+3*t)+normal()*.04;
       const shadeV=stripe*(.54+.53*sqrt(t)+.084*cos(15*s-6*t)+normal()*.08);
       dot(500+r*cos(heading)-offset*sin(heading),450+r*sin(heading)+offset*cos(heading),z,
        rand()<.016?white:mix(shade(grad,hue),shade(neighbor,hue),.5*(s+1)**2*.35),1.61+rand()*2.32,shadeV,10+j);
     }
   }
 }
 const seed=pal(0x271136,0x60134d,0xb13116,0xfc8517,0xffce19,0xffed80);
 // A bed of dark florets sits lower than the curled petal edges.
 // Fine gold stamens spring from the recess at slightly different angles.
 for(let i=0;i<12800;i++){
   const a=i*2.399963,r=86*sqrt(i/12800),z=-151+7*cos(r*.042);
   dot(500+r*cos(a),450+r*sin(a),z+normal()*5,shade(seed,.09+.15*rand()),1.62+rand()*2.54,.86+.3*rand(),22)
 }
 for(let i=0;i<1390;i++){
   const a=i*2.399963,r=75*sqrt(i/1390),h=13+24*rand()+8*sin(r*.12);
   const x=r*cos(a),y=r*sin(a),tone=.48+.39*rand()-.17*(r/75)**3;
   for(let k=0;k<20;k++){
     const t=k/19,spread=1+.095*t;
     const hue=k<14?.10+t*.41:tone+.16*(t-.67);
     dot(500+spread*x+normal()*1.38,450+spread*y+normal()*1.38,-143+h*t+normal()*1.2,
      shade(seed,hue),k<14?1.22+rand()*.8:1.95+rand()*2.1,.81+.36*rand(),22)
   }
 }
 for(let i=0;i<15654;i++){
   const a=rand()*tau,r=270+rand()*225;
   dot(500+r*cos(a)+normal()*24,450+r*sin(a),120*normal(),
    shade(colors[i%4],rand()),.6+rand()**6*3.23,1,23)
 }
 return finish()
}
Object.assign(window.flightModels,{world,hour,bloom});
})();
