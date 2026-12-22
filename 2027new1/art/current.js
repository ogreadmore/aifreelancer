/* A three-dimensional field of filaments. The same grains travel from
   the crests of the field to the faces and edges of the studio's slashes. */
function makeCurrent(lite=false){
 const {min,max,sin,cos,abs,pow,sqrt,floor,PI}=Math,TAU=2*PI
 const smooth=(a,b,t)=>{const x=max(0,min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
 let state=745463
 function rand(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
 const normal=()=>rand()+rand()+rand()-1.5
 const ramps=[
  [0x0a0a72,0x1426cb,0x1c64fc,0x03b8fb,0x47f3ed,0xdeffff],
  [0x21055c,0x350ab1,0x6524f2,0x944bff,0xd38dff,0xffefff],
  [0x43095b,0x9a0e94,0xe32593,0xff4775,0xff945a,0xfff1bb]
 ].map(stops=>Uint32Array.from({length:256},(_,i)=>{
   const t=i/255*4.999,k=floor(t),s=t-k
   const channel=n=>((stops[k]>>n&255)*(1-s)+(stops[k+1]>>n&255)*s)|0
   return (255<<24)|(channel(0)<<16)|(channel(8)<<8)|channel(16)
 }))
 const steps=lite?328:462,threads=lite?64:98,stride=11
 const grains=new Float32Array(3*steps*threads*stride)
 let cursor=0
 for(let band=0;band<3;band++){
   const tint=Float32Array.from({length:threads},(_,i)=>.10*normal()+.11*cos(i*1.32)+(rand()<.1?.14:0))
   for(let j=0;j<steps;j++)for(let row=0;row<threads;row++){
     const v=(row+.5)/threads*2-1,u=2*(j+rand())/steps-1
     // Front face, rounded corners, two narrow bevels and the side face.
     const side=rand()<.155
     const by=u*282,bound=85-18*(1-sqrt(1-max(0,(abs(by)-264)/18)**2))
     const bx=side?bound:v*bound
     const depth=side?50*(v-1):0
     const loose=rand()<.105,spread=loose?8+153*rand()**3:.88
     const sparkle=rand()<.019
     const radius=loose?.84+rand()**4*3.6:sparkle?4.2:1.8+rand()*1.8
     const diffuse=.48-u*.29-v*.063+.065*cos(u*6+band)
     const edge=abs(v)>.93||abs(u)>.975
     const face=side?.19+.085*v:(edge?.80+.078*normal():diffuse)
     grains[cursor++]=v+.004*normal()
     grains[cursor++]=bx+.4*by+(band-1)*247
     grains[cursor++]=-by
     grains[cursor++]=depth
     grains[cursor++]=face
     grains[cursor++]=tint[row]+normal()*.135+(sparkle?.39:0)
     grains[cursor++]=radius
     grains[cursor++]=normal()*spread
     grains[cursor++]=normal()*spread
     grains[cursor++]=normal()*spread
     grains[cursor++]=rand()
   }
 }
 let zbuf
 return function frame(out,w,h,t,mx=0,my=0,pressure=0){
   if(!zbuf||zbuf.length!==out.length)zbuf=new Int16Array(w*h)
   zbuf.fill(-3000);out.fill(0)
   const phase=t*TAU/10.8-1.1,scale=w/1260
   const yaw=-.26+.19*sin((phase+1.1)*2)+.17*mx,cy=cos(yaw),sy=sin(yaw)
   const tilt=.13*sin(phase*2-.7)+.25*my,ct=cos(tilt),st=sin(tilt)
   const cw=cos(phase*2)*.23+mx*.36,sw=sin(cw),ca=cos(cw)
   let pos=0
   for(let band=0;band<3;band++){
     const id=band-1,ink=ramps[band]
     for(let j=0;j<steps;j++){
       const u=(j+.5)/steps*2-1
       const p=4.45*u-2*phase+.43*id-.6
       const tip=smooth(.68,1,abs(u))
       const envelope=sqrt(max(0,1-u*u))
       const a=1.25+u*3.4+id*.54+phase*2
       const spin=sin(a),cross=cos(a)
       const slope=-118+envelope*(543*cos(p)+55*cos(p*2.22+phase))
       const nx=-slope/sqrt(slope*slope+470*470),ny=sqrt(1-nx*nx)
       const cy0=-108*u+id*110+envelope*(145*sin(p)+29*sin(2*p+phase+.6*id))
       const cx0=u*551+id*15+29*cos(p*1.16+phase+band)
       const cz0=155*cos(p-.5)+id*59+64*sin(u*6+phase)
       const wide=(.20+.8*envelope)*(145+32*sin(4*u+2*phase+id))
       const half=wide*cross,zSpan=wide*spin
       const light=.42+.16*cos(p-.8)+.16*spin+.12*sin(2*p+phase+band)
       const shine=max(0,cos(a*1.62+.4))**12*.22
       const drift=2.15*sin(phase*3+3*u)
       const lag=.23*band+.4*u
       const m=smooth(1.36+lag,3.53+lag,t)*(1-smooth(5.28+lag,7.7+lag,t))
       const wave=1-m,scatter=m*wave*4
       const dust=1+scatter*.50+wave*tip*5
       const spec=.32*max(0,cos(4*u+2*phase+id*.9))**25
       for(let k=0;k<threads;k++,pos+=stride){
         const v=grains[pos],bx=grains[pos+1],by=grains[pos+2],bz=grains[pos+3],r=grains[pos+10]
         const sx=cy*bx+sy*bz,sz=cy*bz-sy*bx
         const warped=v*half+(v*v-.35)*37*spin
         const xx=cx0+nx*warped,zz=cz0+zSpan*v
         if(r<tip*wave*.998)continue
         const ribbon=1.65*v+phase*2+u*4+band
         const throwOut=scatter*(51+(r-.5)*97)
         let X=m*sx+wave*(ca*xx+sw*zz+(r-.5)*tip*178)+dust*grains[pos+7]
         let Y=m*(ct*by-st*sz)+wave*(cy0+ny*warped)+dust*grains[pos+8]
         let Z=m*(st*by+ct*sz)+wave*(ca*zz-sw*xx)+dust*grains[pos+9]
         if(scatter>.001){
           X+=throwOut*sin(ribbon+drift)
           Y+=throwOut*cos(ribbon+drift)
           Z+=throwOut*1.8*sin(ribbon*2)
         }
         let shade=m*(grains[pos+4]+spec)+wave*(light+.16*v+shine+.15*(v*v)+.11*sin(v*12+u*5+phase*4))+grains[pos+5]
         const mag=1/(1-Z*.00037)
         X*=mag;Y*=mag
         const edge=max(abs(X)/630,abs(Y)/510)
         if(edge>.784&&grains[pos+10]<smooth(.784,.987,edge))continue
         if(pressure>.001){
           const dx=X-mx*630,dy=Y-my*510,sq=dx*dx+dy*dy
           if(sq<40804){
             const force=(1-sq/40804)**2*pressure
             const b=force*(54+149*r*r),a=18*r+phase*6+force
             X+=b*cos(a);Y+=b*sin(a)
             Z+=175*force;shade+=force*.26
           }
         }
         const x=floor(w*.5+X*scale),y=floor(h*.5+Y*scale)
         if(x<4||x>=w-4||y<4||y>=h-4)continue
         const index=y*w+x,z=Z*3|0
         if(z<zbuf[index])continue
         const size=grains[pos+6]*mag*scale*(lite?1.28:1)*(1+.28*m)
         const rad=size>3.49?2:size>1.52?1:0
         const color=ink[min(255,max(0,shade*255|0))]
         for(let dy=-rad;dy<=rad;dy++){
           const len=rad&&abs(dy)===rad?rad-1:rad,base=index+w*dy
           for(let q=base-len;q<=base+len;q++){
             if(z>=zbuf[q]){zbuf[q]=z;out[q]=color}
           }
         }
       }
     }
   }
 }
}
if(typeof module==='object')module.exports=makeCurrent
