/* Flight — original point sculptures drawn in model coordinates. */
function installSculptures(){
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
  // Write directly into a flat buffer to avoid hundreds of thousands of objects.
  const pts=new Float32Array(351000*9);
  let pos=0;
  function dot(x,y,z,col,r=2.3,g=1,part=0){
    const sparkle=rand(),f=rand()<.028?65:0;
    pts[pos++]=x;pts[pos++]=y;pts[pos++]=z;pts[pos++]=part;
    pts[pos++]=col[0]*g+f;pts[pos++]=col[1]*g+f;pts[pos++]=col[2]*g+f;
    pts[pos++]=r;pts[pos++]=sparkle;
  }
  function finish(){
    for(let i=pos/9-1;i>0;i--){
      const j=rand()*(i+1)|0;
      for(let k=0;k<9;k++){
        const tmp=pts[i*9+k];pts[i*9+k]=pts[j*9+k];pts[j*9+k]=tmp;
      }
    }
    return pts.subarray(0,pos);
  }
  return {dot,finish}
}

// The bird's points are distributed in lines of colour along each feather.
// Here a line follows the local curvature of an antenna, a cuff or a cheek.
const opal=true;
const unit=([x,y,z])=>{const m=Math.hypot(x,y,z)||1;return [x/m,y/m,z/m]};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const step=(a,b,x)=>{const u=sat((x-a)/(b-a));return u*u*(3-2*u)};
function figure(compact=false){
 const bodyDensity=compact?.55:1;
 const total=compact?237000:351000,arr=new Float32Array(total*9);
 let index=0;
 const spray=[];
 const ink=pal(0x040e27,0x0a1743,0x193278,0x125bd3,0x1be0e2);
 const night=pal(0x070c22,0x101034,0x250b54,0x5d199e,0x9836df);
 const iris=pal(0x061435,0x0c237c,0x0961ce,0x00a2ce,0x09cab6,0x94f5c7);
 const plume=pal(0x06142e,0x2025ac,0x6240ee,0xbd20b4,0xfa0f63,0xff4225,0xff9d25);
 const prism=pal(0x041841,0x0d278c,0x5833cc,0x9626cd,0xf52b93,0xff7852,0xffdb72);
 const frost=pal(0x1c1983,0x5244c9,0x9486f1,0xaac6ff,0xe2f7ff,0xfffdfb,0xffffff);
 const dawn=pal(0x0a1b60,0x2053cd,0x0697cf,0x06c7bf,0x6feec3,0xffeb71);
 const ruby=pal(0x3d075d,0x8c11a1,0xed157e,0xff344d,0xff8222,0xffc838,0xffef92,0xfffcef);
 const aqua=rgb(0x87fafa),pink=rgb(0xff5794);
 // Seed the loose points with the colour of the surface they broke away from.
 function particle(x,y,z,id,c,size,g=1,jitter=1,free=true){
   const r=rand(),halo=rand();
   const lift=(!free?0:(halo<.023?47:0)+(halo>.986?19:0));
   const spill=free&&r<.015?normal()*14:0;
   const j=jitter+Math.abs(spill);
   const i=index*9;
   arr[i]=x+j*normal();arr[i+1]=y+j*normal();arr[i+2]=z+j*normal();
   arr[i+3]=id;
   arr[i+4]=g*c[0]+lift;arr[i+5]=g*c[1]+lift;arr[i+6]=g*c[2]+lift;
   arr[i+7]=size*(spill?.76:1);arr[i+8]=rand();
   if(free&&id<11&&halo<.21)spray.push(i);
   index++
 }
 const signed=(v,e)=>Math.sign(v)*abs(v)**e;
 // Distribute points over a superellipsoid. The variable angle between
 // bands gives the luminous areas a woven grain without a solid surface.
 function oval(count,id,o,r,p,paint,flare=0,axes=null){
   const e=2/p,[rx,ry,rz]=r,phase=TAU*rand();
   count=Math.round(count*bodyDensity);
   for(let i=0;i<count;i++){
     const y0=2*(i+rand())/count-1,rr=sqrt(1-y0*y0),a=phase+2.39996323*i+.017*normal();
     const u=rr*cos(a),v=rr*sin(a),proj=pow(abs(u)**p+abs(y0)**p+abs(v)**p,-1/p);
     const ratio=.57;
     const X=lerp(signed(u,e),u*proj,ratio),Y=lerp(signed(y0,e),y0*proj,ratio),Z=lerp(signed(v,e),v*proj,ratio);
     const ux=rx*X*(1+flare*Y),uy=ry*Y,uz=rz*Z*(1+flare*Y);
     let x=o[0]+ux,y=o[1]+uy,z=o[2]+uz;
     const n=unit([signed(X,p-1),signed(Y,p-1),signed(Z,p-1)]);
     let [nx,ny,nz]=n;
     if(axes){
       const [u,v,w]=axes;
       x=o[0]+ux*u[0]+uy*v[0]+uz*w[0];y=o[1]+ux*u[1]+uy*v[1]+uz*w[1];z=o[2]+ux*u[2]+uy*v[2]+uz*w[2];
       nx=n[0]*u[0]+n[1]*v[0]+n[2]*w[0];ny=n[0]*u[1]+n[1]*v[1]+n[2]*w[1];nz=n[0]*u[2]+n[1]*v[2]+n[2]*w[2]
     }
     const key=sat(.50-.225*nx-.382*ny+.25*nz);
     const grain=.019*sin(52*Y+6*X)+.166*normal();
     const edge=.62+.49*key+grain+(rand()<.048?.35:0);
     const result=paint(X,Y,Z,key,a,nx,ny,nz);
     if(!result)continue;
     const [color,diameter=4.4,strength=1,noise=.98]=result;
     particle(x,y,z,id,color,(.82+.442*rand())*diameter,max(.2,edge*strength),noise)
   }
 }
 function beam(count,id,a,b,rx,rz,p,paint,flare=0){
   const axis=b.map((v,i)=>v-a[i]),dir=unit(axis),side=unit(cross(dir,[0,0,1])),up=cross(side,dir);
   oval(count,id,a.map((v,i)=>(v+b[i])/2),[rx,Math.hypot(...axis)*.5,rz],p,paint,flare,[side,dir,up])
 }
 function pearly(c,t,m=.83){
    return opal?mix(c,shade(frost,t+.032*normal()),m*step(.10,.61,t)):c
 }
 // Iridescence flows through deep blue and violet between cool and warm,
 // rather than desaturating to gray where the two hues meet.
 function silk(c,w,u){
   const indigo=shade([rgb(0x03185b),rgb(0x1645bb),rgb(0x5a3cde),rgb(0x8f58ff)],.20+.0021*(c[1]+w[0])+.02*normal());
   return mix(mix(c,indigo,step(.03,.49,u)),w,step(.49,.97,u))
 }
 const hinge=(X,Y,Z,key,a)=>[shade(ink,.055+.475*key+.08*cos(a*5+2*Y)+.036*normal()),4.5,.79];
 const pivot=(X,Y,Z,key,a)=>[shade(prism,.065+.378*key+.073*cos(5*a+2*Y)+.036*normal()),4.7,.84];

 // A rounded helmet, with a single unbroken indigo field for the face.
 oval(62800,1,[450,277,0],[245,181,181],2.83,(X,Y,Z,k,a,nx,ny,nz)=>{
   if(Z>.08 && (abs(245*X/202)**3.14+abs((181*Y-12)/131)**3.14)<1)return;
   const roll=.07*sin(Y*6+X*3)+.03*normal();
   const cool=shade(iris,.26-.25*Y-.135*X+.155*k+roll);
   const warm=shade(prism,.35-.20*Y+.174*X+.069*k+roll);
   const band=sin(14*Y+3*cos(a*3)+4*X);
   const c=silk(cool,warm,step(-.72,.92,X-.19*Y+.081*cos(Y*6)));
   return [pearly(c,.29+.53*k-.08*Y+.09*nz),4.70,.971+.036*band+.051*cos(Y*12+X*4)]
 });
 const faceZ=(x,y)=>117+99*pow(max(.004,1-abs(x/207)**3.14-abs(y/136)**3.14),1/3.14);
 for(let i=0;i<28000*bodyDensity;i++){
   const x=(2*rand()-1)*207,y=(2*rand()-1)*136;
   const q=abs(x/207)**3.14+abs(y/136)**3.14;
   if(q>=1)continue;
   const z=faceZ(x,y),L=exp(-(((x+123)/104)**2+((y+92)/44)**2));
   const sparkle=.04*normal()+.04*sin(x*.023+y*.033);
   const cool=shade(ink,.025+.255*q+.40*L+sparkle+.032);
   const warm=shade(night,.055+.38*q+.18*L+sparkle-.04*cos(x*.023));
   let color=mix(cool,warm,step(-149,105,x+y*.48));
   if(q>.906)color=shade(x<-25?iris:prism,.46+.35*(q-.906)/.072+.06*normal());
   particle(450+x,289+y,z,1,color,5.24+rand()*1.5,.73+normal()*.32,.51,false)
 }
 function expression(n,id,point,r,light){
   for(let i=0;i<n*bodyDensity;i++){
     const t=rand(),d=sqrt(rand()),a=rand()*TAU;
     const [u,v]=point(t),x=u+r*d*cos(a),y=v+r*d*sin(a);
     particle(450+x,289+y,faceZ(x,y)+6+(id!==1?4:0),id,light(d),2.23+rand()*1.57,1,.51,false)
   }
 }
 const glow=d=>mix(white,aqua,d**5*.69);
 for(const s of [-1,1]){
   expression(2100,s<0?2:3,t=>[s*86+(t-.5)*75,1-29*sin(t*PI)**.92],9.45,glow);
   for(let i=0;i<870;i++){
     const t=rand()*TAU,q=sqrt(rand()),x=s*120+27*cos(t)*q,y=32+10*sin(t)*q;
     const c=shade(ruby,.22+.42*(1-q)+normal()*.052);
     particle(450+x,289+y,faceZ(x,y)+6,1,mix(c,pink,.48),1.82+rand()*1.75,1.06+.22*normal(),1.35,false)
   }
 }
 expression(1370,1,t=>[(t-.5)*63,32+16.8*sin(t*PI)],5.65,d=>mix(white,rgb(0xff9cd4),.42*d**6));
 // Paired flat antennae. Long fibres run out from the hinges and loosen
 // gradually at the tips, like the leading edges of the original wings.
 for(const side of [-1,1]){
   const left=side<0,x=450+side*269;
   const family=left?iris:prism;
   oval(3700,1,[x-16*side,292,-9],[43,73,74],2.51,(X,Y,Z,k,a)=>{
     const rho=sqrt(Y*Y+Z*Z);
     return [shade(family,.18+.37*k+.057*cos(34*rho)+.062*normal()),4.05,.85]
   });
   oval(2200,1,[x+18*side,292,-7],[28,54,55],2.32,(X,Y,Z,k)=>{
     const rho=sqrt(Y*Y+Z*Z);
     return [shade(family,.05+.49*(1-rho)+.32*step(.65,.92,rho)+.08*normal()),3.65]
   });
   for(let j=0;j<94;j++){
     const a=TAU*j/94,lane=cos(a),depth=sin(a),loose=rand()<.093;
     const brightness=.62+.38*rand()+(rand()<.08?.41:0);
     const len=1-.059*lane*lane+(loose?.09:.013)*normal();
     for(let m=0;m<81;m++){
       const u=(m+rand())/81,t=u*len;
       const thick=pow(sin(u*PI),.22)*(1+.35*u);
       const px=x+side*(16+46*t+18*t*t+lane*21*thick)+.93*normal();
       const py=296-244*t-6*sin(t*PI)+2*normal();
       const pz=3-119*t+depth*26*thick+normal();
       const level=.21+.71*t+.065*lane+.027*normal()+.04*sin(t*10+.5*lane);
       const c=shade(left?dawn:plume,level);
       particle(px,py,pz,1,c,2.29+1.59*rand(),brightness*(1+.16*sin(t*11+4*lane)+.17*depth),.69)
     }
   }
 }

 // One continuous body, curving all the way under. The colour wraps
 // around to the back, with no separate waist layer or horizontal belt.
 oval(3300,0,[450,453,0],[78,53,77],2.6,hinge);
 oval(36800,0,[450,575,0],[158,138,134],2.45,(X,Y,Z,k,a,nx,ny,nz)=>{
   const t=Y+.208*X+.064*sin(X*6+Y*3);
   const v=.054*sin(2*a+Y*7)+.04*normal();
   const cool=shade(dawn,.43-.197*t-.215*X+v+.09*k);
   const warm=shade(prism,.39-.21*t+.217*X+v+.079*k);
   let c=silk(cool,warm,step(-.98,.88,X-.28*Y+.1*sin(Y*4)));
   c=pearly(c,.255+.54*k+.081*nz);
   const lit=exp(-((X*X+Y*Y)*3.7))*max(0,nz);
   c=mix(c,rgb(0xff395b),.21*lit);
   return [c,4.68,(.46+.51*step(-.94,-.27,Y))*(.98+.025*cos(Y*6))]
 },.058);
 // A flush inlay. Compute the distance to the two lobes and the lower
 // edges, so the opal rim and the rose centre follow the same contour.
 function heartDistance(x,y){
    x=abs(x);y=.556-y;
    if(x+y>1)return Math.hypot(x-.25,y-.75)-.353553;
    const z=.5*max(0,x+y);
    return min(Math.hypot(x,y-1),Math.hypot(x-z,y-z))*Math.sign(x-y)
 }
 const rose=pal(0x6d1053,0xca155e,0xf8225b,0xff4450,0xff7964,0xffbe98,0xffebe1);
 const bezel=pal(0x39226f,0x8c70bf,0xfffbff,0xffdbec,0x9f8dd4,0x523491);
 for(let i=0;i<20300*bodyDensity;i++){
   const X=(rand()-.5)*152,Y=(rand()-.5)*146;
   const d=heartDistance(X/98,Y/98)*98;
   if(d>9)continue;
   const v=(Y-6)/138,w=1+.058*v;
   const base=134*w*max(0,1-abs(X/(158*w))**2.45-abs(v)**2.45)**(1/2.45);
   const k=step(3,-24,d);
   const bloom=exp(-(((X+18)/34)**2+((Y+22)/26)**2));
   const c=d>0?shade(bezel,.98-d/9+.06*normal()):shade(rose,.155+.343*k+.35*bloom+.012*Y/10+.047*normal());
   const z=base+4.5+6*step(9,4,d)+4*k;
   particle(450+X,569+Y,z,4,c,2.45+rand()*1.69,.99+.084*normal(),.63,false)
 }
 for(let s of [-1,1]){
   const x=450+s*93,id=s<0?5:6;
   oval(5000,id,[x,724,1],[48,67,51],2.3,(X,Y,Z,k,a)=>[shade(ink,.09+.50*k+.063*cos(a*5+Y)+.04*normal()),4.62,.88]);
   oval(14600,id,[x,813,24],[82,63,100],2.53,(X,Y,Z,k,a)=>{
     const u=.148+.62*k-.108*Y+.044*sin(Z*6+3*X)+.023*normal();
     const c=silk(shade(iris,u),shade(prism,u*.76),step(-1.17,1.1,s*.38+.58*X+.25*Y));
     return [pearly(c,.23+.565*k,.78),4.27,.988+.028*cos(a*7+3*Y)]
   },.03);
 }
 const limb=(s,effort=1)=>(X,Y,Z,k,a)=>{
   const u=.175+.56*k+.057*sin(Y*4+X*2)+.085*Y+.026*normal();
   const c=silk(shade(iris,u),shade(prism,effort*u+.026),step(-1.4,.87,s*.55+.57*X+.17*cos(Y*4)));
   return [pearly(c,.264+.551*k,.81),4.86,.99+.029*sin(a*12+Y*7)]
 };
 // Right arm at rest. The forearm comes slightly forward from the
 // elbow, with the hand hanging from a ball inside the cuff.
 oval(2900,7,[296,530,10],[53,54,56],2,hinge);
 beam(3980,7,[293,515,1],[219,612,14],46,46,2.55,limb(-1));
 oval(2740,7,[229,603,14],[43,42,46],2,hinge);
 const socket=[194,669,56];
 beam(3420,7,[234,602,15],[188,676,62],45,45,2.55,limb(-1),-.125);
 oval(1120,7,socket,[29,25,28],2.24,hinge);

 // Local axes run toward the thumb, down the hand, and out through
 // the back of the hand. Fingertips turn into the palm as they relax.
 const along=unit([-.13,1,.29]);
 const back=unit(cross([.735,0,.678],along));
 const across=cross(along,back);
 const at=(u,v,w)=>socket.map((x,i)=>x+.946*(across[i]*u+along[i]*v+back[i]*w));
 const ceramic=(X,Y,Z,k,a,nx,ny,nz)=>{
   const v=.28+.41*k+.071*nz+.033*normal();
   const c=mix(shade(iris,v),shade(prism,v-.14),.49+.18*nx);
   return [pearly(c,.256+.556*k+.013*nz,.84),4.08,.974,.58]
 };
 oval(2310,7,at(-1,33,0),[46,30,26.8],2.45,ceramic,.156,[across,along,back]);
 // Sweep each soft finger along its own curved axis. Each sleeve
 // follows the same tangent as its rounded cap, with a recessed seam.
 function digit(count,root,middle,end,radius,seam){
   const a=at(...root),b=at(...middle),c=at(...end);
   const chord=Math.hypot(...c.map((x,i)=>x-a[i]));
   sleeve(count,7,back,chord,radius,seam,s=>{
     const u=mix(a,b,s),v=mix(b,c,s);
     return [mix(u,v,s),unit(v.map((x,j)=>x-u[j]))]
   })
 }
 // Both hands use the same opal shell, curved tips and recessed joints.
 // The centerline supplies the position and tangent at each cross section.
 function sleeve(count,id,guide,chord,radius,seam,path,profile=null){
   count=Math.round(count*bodyDensity);
   for(let i=0;i<count;i++){
     const t=(i+rand())/count*(1+1.42*radius/chord),s=min(t,1);
     const [o,axis]=path(s);
     const side=unit(cross(axis,guide)),out=cross(side,axis);
     const phi=i*2.39996323+.025*normal();
     const tip=PI*.5*(t-s)*chord/(1.42*radius);
     const d=abs(s-seam)*chord,groove=step(3.9,1.2,d);
     const r=(profile?profile(s):radius*(.984-.102*s))*(1-.093*groove);
     const n=side.map((x,j)=>cos(tip)*(x*cos(phi)+out[j]*sin(phi))+axis[j]*sin(tip));
     const [nx,ny,nz]=n,[x,y,z]=o.map((x,j)=>x+r*n[j]);
     const key=sat(.53-.19*nx-.35*ny+.266*nz);
     let shell=ceramic(0,0,0,key,phi,nx,ny,nz)[0];
     if(id===10)shell=warmShell(shell,key,ny);
     const color=mix(shell,shade(ink,.14+.32*key),step(2.1,1.32,d));
     const ao=(.63+.37*step(.05,.38,s))*(1-.187*groove);
     particle(x,y,z,id,color,3.02+rand()*.99,ao*(.61+.49*key+.13*normal()),.47)
   }
 }
 // Stagger the knuckles and turn the fingertips toward the palm.
 digit(1280,[-30,42,1],[-40,77,11],[-40,88,-19],13.7,.54);
 digit(1480,[  0,43,4],[ -6,91,12],[ -4,103,-19],14.6,.55);
 digit(1390,[ 29,42,2],[ 38,83,9],[ 34,98,-8],14.4,.57);
 digit(945, [ 27,25,-5],[ 63,37,-11],[ 50,68,-40],15.6,.58);
 // Keep the seed of the second arm and the bird stable across hand studies.
 state=1365589618;

 // Lift the forearm and offer the bird one nearly level index finger.
 oval(3630,8,[602,530,0],[54,52,54],2,pivot);
 beam(4500,8,[604,536,0],[690,570,18],46,46,2.54,limb(1,.86),-.03);
 oval(3100,8,[681,567,21],[43,43,42],2,pivot);
 beam(4920,9,[681,570,23],[728,455,97],44,44,2.6,limb(1,.78),-.09);
 oval(1610,9,[722,465,91],[32,31,33],2.2,pivot);
 // The left palm widens from the wrist to the three knuckles. The palm
 // faces slightly toward the viewer, with the thumb crossing the fingers.
 function warmShell(c,k,ny){
   return mix(c,shade(frost,.26+.50*k-.05*ny),.21)
 }
 const raised=(...args)=>{
   const paint=ceramic(...args);
   paint[0]=warmShell(paint[0],args[3],args[6]);
   return paint
 };
 const direction=unit([.808,-.588,.07]);
 const palm=unit(cross([-.59,-.8,.19],direction));
 const width=cross(direction,palm);
 oval(4470,10,[753,435,99],[47,45,30.5],2.46,raised,.118,[width,direction,palm]);

 // Keep the upper surface level at y=385 and leave an uninterrupted
 // seat under both sets of toes. The hinge sits behind the near foot.
 sleeve(5750,10,[0,0,1],119,19,.443,s=>{
   const t=sat(s/.43);
   return [[760+119*s,409-4*step(0,.43,s),103],unit([119,-24*t*(1-t)/.43,0])]
 },s=>18.8+1.2*step(.21,.55,s)-2.7*step(.85,1,s));

 // The two shorter digits fold toward the palm. Each turns through its
 // own knuckle and returns on the viewer's side of the hand.
 function fold(count,x,y,z,r,tilt){
   const sweep=2.88;
   sleeve(count,10,[0,1,0],r*sweep,15.8,.71,s=>{
     const a=sweep*s-.18,reach=r*(sin(a)+sin(.18));
     const o=[x+reach,y+tilt*reach,z+r*(cos(.18)-cos(a))];
     return [o,unit([cos(a),tilt*cos(a),sin(a)])]
   })
 }
 fold(2580,783,436,97,19.8,.16);
 fold(2460,769,461,96,19.3,.25);
 sleeve(3385,10,[0,0,1],72,17.65,.56,s=>{
   const a=mix([729,443,108],[741,394,153],s);
   const b=mix([741,394,153],[778,426,158],s);
   return [mix(a,b,s),unit(b.map((v,i)=>v-a[i]))]
 });
 // Preserve the original bird's particle distribution and timing.
 state=-353923414;

 // The local origin is the centre of the perch, between the two feet.
 // Each feather is generated along a shaft with fine, tapered barbs.
 const sea=pal(0x061b39,0x023975,0x025290,0x068ea7,0x04c4bc,0x62e4be,0xffefa5);
 const wing=pal(0x251145,0x7134d1,0x184aca,0x0092ce,0x13c7c0,0x95f6ca);
 const sun=pal(0x7c173e,0xe5363a,0xf75424,0xff8624,0xffbd53,0xffe8a2,0xffffdf);
 const down=pal(0x032454,0x07449c,0x007982,0x04b9ab,0x0ae3c1,0xc4ffd3);
 const pupil=rgb(0x03091c);
 function seed(x,y,z,j,c,r=2.7,g=1,v=.49){
   particle(x,y,z,j,c,r*(.72+.53*rand()),max(.23,g+normal()*.17+(rand()<.036?.33:0)),v,false)
 }
 // A round breast and tapered back. The gold throat sweeps into
 // the cinnamon bib and disappears under the blue side feathers.
 for(let i=0;i<13800;i++){
   const y=rand()*2-1,r=sqrt(1-y*y),a=rand()*TAU;
   const x=cos(a)*r,z=sin(a)*r;
   const u=.34+.22*z-.174*y+.093*x+.036*normal();
   const tint=shade(sea,u+.065*sin(7*y+2*a));
   const throat=shade(sun,.57+.19*y+.09*z+.05*sin(8*y)+.045*normal());
   const f=step(.42,-.45,x-.22*y+.29*z*z+.052*sin(6*a+5*y)+.037*normal());
   const c=mix(tint,throat,f);
   seed(3+70*x+26*y,-87+69*y-11*x,58*z,11,c,3.42,.93-.156*y+.073*z)
 }
 const hx=-39,hy=-145;
 for(let i=0;i<11400;i++){
   const y=2*rand()-1,r=sqrt(1-y*y),a=rand()*TAU,x=cos(a)*r,z=sin(a)*r;
   const band=step(.01,.43,y-.21*x-.27-.065*cos(x*5)+.041*normal());
   const c=mix(shade(sea,.457-.173*y-.133*x+.092*abs(z)+.048*normal()),shade(sun,.69-.26*y+.07*normal()),band);
   seed(hx+53*x,hy+52*y,z*51,12,c,3.05,.907-.132*y+.118*z)
 }
 // Two swept tufts above the crown.
 for(let k=0;k<2;k++)for(let i=0;i<740;i++){
   const t=rand(),a=rand()*TAU,r=pow(sin(PI*t),.7)*(10-3*t);
   seed(hx-10+53*t+3*k,hy-42-16*t+7*k+r*cos(a),r*sin(a)+(k-.5)*8,12,
     shade(down,.44+.33*t+.08*sin(a)+.044*normal()),2.47)
 }
 // Almond-shaped bill. Lower half opens slightly for the greeting.
 for(let m=0;m<2;m++)for(let i=0;i<1420;i++){
   const t=rand(),a=rand()*PI,base=1-t,rr=(.3+15*base);
   const y=hy+6+(m?1:-1)*(rr*sin(a)*(m?.65:.85)+.66*base);
   const c=m?shade(sun,.18+.43*base):shade(ink,.045+.23*base+.085*sin(a));
   seed(hx-42-(m?49:53)*t,y,rr*cos(a),m?18:12,c,2.07,1,.22)
 }
 for(const s of [-1,1]){
   // Bright catchlights stay on the curves of the eyes, also in profile.
   for(let i=0;i<1750;i++){
     const a=rand()*TAU,q=sqrt(rand()),x=15*q*cos(a),y=16*q*sin(a);
     const gleam=(x+4)**2+(y+5)**2<13||(x-4)**2+(y-4)**2<2.5;
     const color=gleam?white:q<.708?pupil:q<.81?shade(ink,.36+.14*sin(a)):q<.94?shade(sun,.69-.21*sin(a)):rgb(0x043966);
     const z=45+.50*x+.097*y+6*(1-q*q);
     particle(hx-23+x,hy-3+y,s*z,12,color,1.72+rand()*.86,.96+normal()*.085,.22,false)
   }
   // Ankle and curved toes, seated on the cylindrical finger.
   const xx=s*15;
   for(let i=0;i<490;i++){
     const t=rand(),a=rand()*TAU;
     seed(xx+5*(1-t)+3*cos(a),-50+51*t,s*(23-20*t)+2.8*sin(a),15,shade(sun,.23+.18*cos(a)),2.18)
   }
   for(let toe=-1;toe<=1;toe++)for(let i=0;i<228;i++){
     const t=rand(),a=(toe===-1?-1:1)*t*1.29;
     const x=xx+(toe===0?-5:5)*t;
     seed(x+1.18*normal(),20.1-22.3*cos(a),21*sin(a),15,shade(sun,.237+.127*rand()),2.28)
   }
 }
 // A fan of five short tail feathers.
 for(let j=-2;j<=2;j++)for(let n=0;n<11;n++){
   const line=rand()*2-1;
   for(let k=0;k<74;k++){
     const t=(k+rand())/74,r=sin(PI*t)**.59;
     seed(46+(119-7*abs(j))*t,-69-7*t+9*r+6*line*r+6*j*t,17*j*t+10*r*line,16,
       shade(wing,.14+.69*t+.072*line+.03*normal()),2.95,.93+.09*line,.6)
   }
 }
 for(const s of [-1,1]){
   const id=s<0?13:14;
   // The near and far wings follow the same shoulder hinge.
   for(let j=0;j<10;j++)for(let n=0;n<13;n++){
     const v=j/9,lane=(n+rand())/6.5-1,h=.79+.40*rand();
     const reach=(148-17*v-44*v*v)*(1-.115*lane*lane+.01*normal());
     for(let k=0;k<82;k++){
       const t=(k+rand())/82,r=sin(PI*t)**.59;
       const a=-.146+1.21*v+lane*(.108-.023*t)+.063*r;
       const x=3+cos(a)*reach*t;
       const y=-107+sin(a)*reach*t-8*r;
       const z=s*(45+22*r+5*v+8*sin(v*PI)-6*t+3*(1-abs(lane))*r);
       const c=shade(wing,.056+.36*(1-t)+.33*(1-v)+.086*sin(9*t+v*2)+.042*lane+.031*normal());
       seed(x,y,z,id,c,2.91,h*(1-.176*lane),.68)
     }
   }
   for(let i=0;i<3900;i++){
     const t=rand()*2-1,a=TAU*rand(),r=sqrt(1-t*t),x=r*cos(a),z=r*sin(a);
     const c=shade(down,.53-.205*t-.15*x+.055*sin(23*t-6*x)+.072*normal());
     seed(19+44*x,-96+30*t+12*x,s*(51+14*x+20*z),id,c,3.1,.91+.14*z)
   }
 }
 // A wake of loose particles at different depths. Far grains cross the
 // camera more slowly while the closer ones follow the wingtips.
 const sky=pal(0x0649be,0x08bcc6,0xffab2e,0xff635e,0xd71895,0x8c35e1);
 for(let i=0;i<4900;i++){
   const f=rand(),l=rand(),v=normal(),a=rand()*TAU;
   const x=85+f*340+78*normal();
   const y=-66+17*sin(.018*x+9*l)+(42+f*160)*v;
   const z=normal()*118-82;
   const hue=.25+.51*f+.18*sin(a);
   particle(x,y,z,19,shade(sky,hue),.32+rand()**5*2.05,.89+.41*rand(),1,false)
 }
 for(let i=0;i<2800;i++){
   particle(910+843*rand(),106+311*normal(),-124+166*normal(),20,shade(sky,rand()),.26+rand()**6*2,.91+.23*rand(),1,false)
 }
 // Use the same trailing distribution as the hummingbird, concentrating
 // the wake near the fingertips and trailing foot. Let the face breathe.
 const remaining=total-index;
 if(remaining<5600){if(compact){state=374199;return figure(false)}throw Error('Particle budget '+index)}
 for(let i=0;i<remaining-5200;i++){
   const j=spray[Math.floor(rand()*spray.length)];
   const r=rand(),x=arr[j],y=arr[j+1],z=arr[j+2];
   const d=pow(r,2.34)*(115+64*rand());
   const X=x+d*(x>520?.69:-.61)+d*.41*normal();
   const Y=y+(.19*(y-450)/450+.59*normal())*d;
   const Z=z+normal()*d*.37;
   const c=[arr[j+4],arr[j+5],arr[j+6]];
   particle(X,Y,Z,31,c,.58+rand()**4*3.05,.78+rand()*.54,1.4,false)
 }
 for(let i=0;i<5200;i++){
   const t=rand(),r=exp(-rand()*1.5);
   const x=301+718*t+106*normal(),y=766-304*t+78*sin(t*PI)+247*normal()*r;
   particle(x,y,192*normal()-40,31,shade(plume,t),.68+rand()**5*4.12,.81+.59*rand(),1,false)
 }
 for(let k=total-1;k>0;k--){
   const j=Math.floor(rand()*(k+1));
   for(let l=0;l<9;l++){const x=arr[k*9+l];arr[k*9+l]=arr[j*9+l];arr[j*9+l]=x}
 }
 state=1298813010;
 return arr
}

// Transform each joint once per frame. WebGL and the fallback renderer
// read the same matrices so the sculpture stays intact on either path.
const joints=new Float32Array(16*32);
function pose(t,yaw,pitch,scroll,opening=t){
 const turn=(o,n,a)=>{
   const h=1/Math.hypot(...n),x=n[0]*h,y=n[1]*h,z=n[2]*h;
   const c=cos(a),s=sin(a);
   return p=>{
     const u=p[0]-o[0],v=p[1]-o[1],w=p[2]-o[2],d=(x*u+y*v+z*w)*(1-c);
     return [o[0]+x*d+c*u+s*(y*w-z*v),o[1]+y*d+c*v+s*(z*u-x*w),o[2]+z*d+c*w+s*(x*v-y*u)]
   }
 }
 const xy=(x,y,a)=>turn([x,y,0],[0,0,1],a);
 const xz=(x,z,a)=>turn([x,0,z],[0,-1,0],a);
 const yz=(y,z,a)=>turn([0,y,z],[1,0,0],a);
 const move=(x,y,z=0)=>p=>[p[0]+x,p[1]+y,p[2]+z];
 const scale=(x,y,z,a,b=a,c=a)=>p=>[x+(p[0]-x)*a,y+(p[1]-y)*b,z+(p[2]-z)*c];
 let camera=p=>p;
 function put(id,...ops){
   const apply=p=>camera(ops.reduce((q,fn)=>fn(q),p));
   const m=id*16,v=apply([0,0,0]);
   for(let i=0;i<3;i++){
     const axis=[0,0,0];axis[i]=1;
     const tip=apply(axis);
     for(let j=0;j<3;j++)joints[m+i*4+j]=tip[j]-v[j]
   }
   joints.set([v[0]-500,v[1]-450,v[2],1],m+12)
 }

 const breath=sin(2.08*t),sway=sin(1.05*t);
 const q=opening,flight=1-step(1.56,3.18,q),lock=1-step(3.12,4.83,q);
 const touch=3.13,impact=exp(-(((q-touch-.12)/.143)**2));
 const chirp=pow(.5+.5*cos(1.28*(t-4.32)),24);
 const flutter=pow(.5+.5*cos(1.28*(t-6.69)),14);
 const approach=step(.02,3.18,q);
 const base=[xz(450,0,-.092+.043*sway),xy(455,645,.002+.024*sway),move(-46+6*sway,-9*breath)];
 const upper=[xy(450,674,-.013*breath),move(0,-3*breath),...base];
 const elbow=xy(681,567,.259*flight+.023*breath+.048*impact);
 const wrist=xy(736,432,-.027*breath-.016*sway-.21*flight);
 const hand=[wrist,move(18,0),elbow,...upper];
 const perch=[move(850,385,103),...hand];
 const distance=1-approach;
 const air=move(535*distance, -distance*(326-79*sin(6.2*approach))-(27+19*sin(q*6.35))*flight, -159*distance+148*sin(PI*approach));
 const pitchBird=-.65*flight+.066*impact-.044*chirp;
 const body=[xy(0,-95,pitchBird),xz(0,0,-.088-.146*flight),yz(-98,0,.112*sin(2.7*q)*flight),move(0,3*impact+1.75*sway),air,...perch];
 // Dolly with the bird, then release the tracking target to frame the pair.
 const track=1-step(1.38,4.93,q);
 const magnify=1+1.53*(1-step(1.01,4.62,q));
 const target=body.reduce((p,f)=>f(p),[8,-105,0]);
 const aim=[lerp(500,target[0],track),lerp(450,target[1],track),target[2]*track];
 const heading=xz(0,0,-.246*flight+.37*sin(approach*PI)*track);
 const elevate=yz(0,0,-.10*cos(approach*PI)*lock);
 camera=p=>{
   const r=elevate(heading(p.map((v,j)=>v-aim[j])));
   return [500+r[0]*magnify+track*(15-96*step(0,1.75,q)),450+r[1]*magnify+track*(46+32*sin(4.1*q)),r[2]*sqrt(magnify)]
 };
 pose.zoom=magnify;
 put(0,...upper);
 const head=[xz(450,0,-.428+.026*sin(t*1.62)-.095*flight),yz(294,0,.04+.345*flight+.052*breath-pitch*.085),
    xy(451,362,-.076+.025*sin(1.08*t+.32)+.058*chirp),...upper];
 put(1,...head);
 const blink=1-.81*exp(-((sin(.91*t+.94)*14)**2));
 for(const s of [-1,1])put(s<0?2:3,scale(450+s*86,277,0,1,blink,1),...head);
 const beat=exp(-((sin(t*2.2)*3.3)**2))+.56*exp(-((sin(t*2.2-.9)*4.2)**2));
 put(4,scale(450,569,132,1+.019*beat),...upper);
 put(5,yz(692,0,-.42-.078*breath),xy(357,698,.21+.067*sway),...base);
 put(6,yz(690,0,.20+.061*breath),xy(543,698,-.07-.029*sway),...base);
 put(7,xy(303,545,.091+.066*sway),...upper);
 put(8,...upper);put(9,xy(681,567,.127),elbow,...upper);put(10,...hand);
 put(11,...body);
 const nod=xy(-29,-117,.45*flight+.046*sin(3.23*t)-.154*chirp);
 const gaze=xz(-36,0,.090*cos(t*1.73)-.08);
 put(12,gaze,nod,...body);
 put(18,xy(-84,-138,-.142*chirp*(.5+.5*cos(t*34))),gaze,nod,...body);
 const spread=1-step(3.00,3.82,q);
 const cycle=14.56*q+.55*sin(4*q)+.27;
 const flap=sin(cycle);
 for(const s of [-1,1]){
   const open=spread+.38*flutter;
   const lift=.067+.038*breath+(.19+.89*flap)*spread+(.32+.47*sin(19*t))*flutter;
   const wingRoot=xy(1,-107,-.27*open);
   put(s<0?13:14,scale(1,-107,s*45,.69+.48*open,.61+.46*open,.9),
     wingRoot,yz(-107,s*45,s*.69*open),xz(1,s*45,s*(.064+.99*open)),
     yz(-107,s*45,s*lift),xy(1,-107,-pitchBird-.018*open+.055),...body)
 }
 // Tuck along the breast in flight. Extend into a hand-relative transform
 // before landing so the feet stay anchored as the perched body sways.
 const tucked=1-step(1.73,2.84,q);
 const legs=xy(0,-35,-.83*tucked);
 put(15,p=>{
   const airPos=body.reduce((v,f)=>f(v),legs(p));
   const landPos=perch.reduce((v,f)=>f(v),air(p));
   return airPos.map((x,j)=>lerp(landPos[j],x,tucked))
 });
 put(16,xy(46,-69,.106*sin(3.24*t)-.134*chirp+.78*flight),...body);
 put(19,move(q*62+1320*step(1.61,3.67,q),0,0),air,...perch);
 put(20,move(980*step(2.1,4.3,q),0,0));
 put(31);
 return joints
}
window.flightModels={figure,pose,sculpt,shade,rand,normal,pal,white,rgb,lerp,sat,mix,curve};
}
installSculptures();