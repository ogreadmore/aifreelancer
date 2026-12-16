/* A small software rasterizer for browsers where WebGL 2 is unavailable.
   Uses the same shuffled 3D geometry, with a reduced number of samples. */
window.drawFlightOnCPU = function(canvas,view){
 const ctx=canvas.getContext('2d',{alpha:true});
 if(!ctx){document.documentElement.classList.add('still');return}
 const {sin,cos,min,max,round,abs,floor}=Math;
 const models=['bird','world','hour','bloom'],clouds=[];
 const count=83000,brush=window.createFlightBrush(canvas);
 function cloud(i){
   if(!clouds[i])clouds[i]=window.flightModels[models[i]]().slice(0,count*9);
   return clouds[i]
 }
 let w,h,pixels,depth,scale,live=true,job=0,previous=0,goal=0,p=0,t=0,spin=0,drag=0,down=null,look=0;
 function fit(){
   if(!canvas.clientWidth||!canvas.clientHeight)return;
   const d=min(1.7,1030/canvas.clientWidth,970/canvas.clientHeight);
   w=canvas.width=round(canvas.clientWidth*d);
   h=canvas.height=round(canvas.clientHeight*d);
   scale=min(w/1095,h/987);
   pixels=ctx.createImageData(w,h);
   depth=new Float32Array(w*h);
   queue()
 }
 function queue(){if(!job&&live&&!document.hidden)job=requestAnimationFrame(paint)}
 function paint(now){
   job=0;
   if(!live||document.hidden||!pixels)return;
   if(!window.flying){brush.reset();p=goal;canvas.dataset.position=p.toFixed(2);canvas.classList.remove('painted');return}
   let dt=previous?min(.065,(now-previous)/1000):.016;
   previous=now;t+=dt;
   const k=1-Math.exp(-dt*9),hover=brush.update(dt);
   spin+=(look+drag-spin)*k;
   if(down===null)drag*=1-k*.33;
   p+=(goal-p)*k;if(abs(goal-p)<.003)p=goal;
   const idx=min(2,floor(p)),f=p-idx, mix=f*f*(3-2*f),force=sin(f*Math.PI)**2;
   const data=pixels.data, a=cloud(idx), b=f===0?a:cloud(idx+1);
   const run=[[1,0],[cos(-.15*t),sin(-.15*t)],[cos(.23*t),sin(.23*t)],[cos(.29*sin(.62*t)-.2),sin(.29*sin(.62*t)-.2)]];
   const angle=[.019*sin(t*1.9),-.28,.17,.047*t];
   const cu=angle.map(cos),su=angle.map(sin);
   const cy=cos(spin),sy=sin(spin);
   const beat=sin(t*3.8+.08)+.26*sin(t*7.6-.5),breath=sin(t*1.9);
   const stroke=.018+.109*beat+.026*breath,tail=.071*breath+.043*beat;
   const axisLength=Math.hypot(65,84,12),ax=65/axisLength,ay=84/axisLength,az=12/axisLength;
   const facing=cos(spin-.32),bank=-.133*facing,cTilt=cos(bank),sTilt=sin(bank),cYaw=cos(-.32),sYaw=sin(-.32);
   const cTail=cos(tail),sTail=sin(tail),nod=.038*sin(t*2.1),sway=8*sin(t*.95);
   const u=min(1,p/.4),reveal=(1-cy)*.5*(1-u*u*(3-2*u)),zoom=1-.153*reveal;
   function smooth(v){v=min(1,max(0,v));return v*v*(3-2*v)}
   depth.fill(-2000);data.fill(0);
   let x,y,z;
   function pose(g,j,n){
     let xx=g[n]-500, yy=g[n+1]-450, zz=g[n+2],part=g[n+3];
     if(!j){
       if(part===1||part===2){
         // Same paired shoulder frames and delayed tip flex as the vertex shader.
         const side=part===1?1:-1;
         const a=xx+62,b=yy+39,c=zz*side-74,d=ax*a+ay*b+az*c;
         const rx=a-ax*d,ry=b-ay*d,rz=c-az*d;
         const reach=min(1,Math.sqrt(rx*rx+ry*ry+rz*rz)/583);
         const angle=-stroke+.033*reach*sin(3.8*t-reach*1.35),cs=cos(angle)-1,sn=sin(angle);
         xx+=rx*cs+(ay*rz-az*ry)*sn;
         yy+=ry*cs+(az*rx-ax*rz)*sn;
         zz+=side*(rz*cs+(ax*ry-ay*rx)*sn);
       }else if(part===3){
         const dx=xx-75,dy=yy-146;
         xx=cTail*dx-sTail*dy+75;yy=sTail*dx+cTail*dy+146;
       }else if(part===4){
         const dx=xx+95,dy=yy+48;
         const a=nod*smooth((Math.sqrt(dx*dx+dy*dy)-55)/85);
         const c=cos(a),s=sin(a);
         xx=c*(dx+46)-s*(dy+47)-141;yy=s*(dx+46)+c*(dy+47)-95;
       }else if(part===6){
         xx+=42*sin(t*.54+g[n+8]*19);yy+=67*cos(t*.7+g[n+8]*36);
       }
       if(part===0||part===4){
         const hx=xx+42,a=.25*facing*(1-smooth((.61*hx+.79*(yy+12)+168)/128));
         xx=cos(a)*hx-sin(a)*zz-42;zz=sin(a)*hx+cos(a)*zz;
       }
       const vertical=yy+12,horizontal=xx+42;
       yy=vertical*cTilt-zz*sTilt-12;zz=vertical*sTilt+zz*cTilt;
       xx=horizontal*cYaw-zz*sYaw-42;zz=horizontal*sYaw+zz*cYaw;
       yy+=10*breath-6*beat;xx+=sway;
     }
     if(j===3){
       const reach=min(1,(xx*xx+yy*yy)/151000),pulse=sin(t*1.64+part*1.57)*reach;
       xx*=1+.027*pulse;yy*=1+.027*pulse;zz+=19*pulse
     }
     if(j===2&&part===9){yy=((yy+470+170*t)%470)-235;xx*=.2}
     const rx=xx*run[j][0]-zz*run[j][1];
     z=xx*run[j][1]+zz*run[j][0];
     if(j>=2){yy+=z*(j===2?.16:.35-.115*sin(t*.81))}
     x=rx*cu[j]-yy*su[j];y=rx*su[j]+yy*cu[j]
   }
   for(let n=0;n<count*9;n+=9){
     pose(a,idx,n);
     if(f!==0){
       const ax=x,ay=y,az=z;
       pose(b,idx+1,n);
       x=ax+(x-ax)*mix;y=ay+(y-ay)*mix;z=az+(z-az)*mix;
       const q=a[n+8]*Math.PI*2,u=(f-.5)*5.8,d=.65*((q*719)%1-.5);
       const r=255+100*cos(3*q+u+d)+d*100, v=2*q+u+d;
       const j=min(1,force*1.32);
       x+=(r*cos(v)-x)*j;y+=(r*sin(v)*.82-y)*j;z+=(120*sin(q*3+u)-z)*j
     }
     let xx=(x*cy-z*sy)*zoom;
     z=(z*cy+x*sy)*zoom;y=y*zoom+32*reveal;
     const s=scale*1430/(1480-.68*z);
     let px=w*.5+s*xx,py=h*.5+s*y,drift=0,spark=0;
     if(hover){
       const heat=brush.sample((px-w*.5)/scale,(py-h*.5)/scale);
       if(heat>.004){
         const salt=a[n+8],seed=(salt*4751.471)%1,mass=(salt*831.77)%1;
         const gate=min(1,max(0,(heat-.16*mass)/.22));
         drift=gate*gate*(3-2*gate)*heat**(.62+.54*mass);
         const angle=6.283185*((salt*19203.2)%1)+.71*(1-drift)+.42*sin(t*(1.9+seed)+mass*33);
         const travel=(91+306*seed*seed+26*sin(t*3.1+salt*137))*drift;
         px+=scale*cos(angle)*travel;
         py+=scale*(sin(angle)*travel-drift*(16+53*mass));
         z+=drift*(418+470*mass);
         spark=max(0,(mass-.82)/.18)*drift;
       }
     }
     const veil=hover?brush.sample((px-w*.5)/scale,(py-h*.5)/scale):0;
     px=round(px);py=round(py);
     if(px<5||px>=w-5||py<5||py>=h-5)continue;
     const size=a[n+7]*(1-mix)+b[n+7]*mix;
     const r=min(4,max(1,round(size*s*.81*(1-.57*drift+spark))));
     const rr=r*r+.24-.52*drift+.75*spark;
     const R=a[n+4]*(1-mix)+b[n+4]*mix,G=a[n+5]*(1-mix)+b[n+5]*mix,B=a[n+6]*(1-mix)+b[n+6]*mix;
     for(let oy=-r;oy<=r;oy++)for(let ox=-r;ox<=r;ox++){
       if(ox*ox+oy*oy>rr)continue;
       const index=px+ox+(py+oy)*w;
       if(z<depth[index])continue;
       depth[index]=z;
       const i=index*4;data[i]=R;data[i+1]=G;data[i+2]=B;data[i+3]=(255-90*drift+86*spark)*(1-.53*veil*veil*(1-spark))
     }
   }
   ctx.putImageData(pixels,0,0);
   canvas.dataset.position=p.toFixed(2);canvas.dataset.points=count;
   canvas.classList.add('painted');queue()
 }
 canvas.addEventListener('pointerdown',e=>{if(window.flying){down=e.clientX;canvas.setPointerCapture(e.pointerId)}});
 canvas.addEventListener('pointermove',e=>{
   if(!window.flying)return;
   if(down!==null)drag=(e.clientX-down)*.008;
   else look=(e.offsetX/canvas.clientWidth-.5)*.5
 });
 for(const key of ['pointercancel','pointerup','lostpointercapture'])canvas.addEventListener(key,()=>{down=null});
 canvas.addEventListener('pointerleave',()=>look=0);
 new ResizeObserver(fit).observe(canvas);
 new IntersectionObserver(([e])=>{live=e.isIntersecting;if(!live)brush.reset();queue()}).observe(view);
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){down=null;look=0;brush.reset();cancelAnimationFrame(job);job=0;return}
   previous=0;queue()
 });
 window.flyTo=window.settleFlight=v=>{goal=v;queue()};
 fit();window.dispatchEvent(new Event('resize'))
};

