/* A small software rasterizer for browsers where WebGL 2 is unavailable.
   Uses the same shuffled 3D geometry, with a reduced number of samples. */
window.drawFlightOnCPU = function(canvas,view){
 const ctx=canvas.getContext('2d',{alpha:true});
 if(!ctx){document.documentElement.classList.add('still');return}
 const {sin,cos,min,max,round,abs,floor}=Math;
 const models=['figure','world','hour','bloom'],clouds=[];
 const count=83000,brush=window.createFlightBrush(canvas);
 function cloud(i){
   if(!clouds[i]){
     const full=window.clouds.take(i);
     clouds[i]=i===0?full:full.slice(0,count*9)
   }
   return clouds[i]
 }
 let w,h,pixels,depth,scale,live=true,job=0,previous=0,goal=window.clouds.goal,p=window.clouds.goal,t=0,spin=0,drag=0,down=null,look=0;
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
   if(!live||document.hidden||!pixels||document.querySelector('header.open, header details[open], dialog[open]')){previous=0;return;}
   if(!window.flying){brush.reset();previous=0;p=goal;canvas.dataset.position=p.toFixed(2);canvas.classList.remove('painted');return}
   const elapsed=previous?(now-previous)/1000:0;
   const intro=window.arrival.tick(elapsed,goal);
   canvas.dataset.camera=intro.toFixed(2);
   if(window.arrival.active){brush.reset();look=spin=drag=0}
   let dt=min(.085,elapsed);
   previous=now;t+=dt;
   const k=1-Math.exp(-dt*9),hover=brush.update(dt);
   spin+=(look+drag-spin)*k;
   if(down===null)drag*=1-k*.33;
   p+=(goal-p)*k;if(abs(goal-p)<.003)p=goal;
   if(!window.clouds.has(floor(p))||!window.clouds.has(Math.ceil(p))){
     if(!window.clouds.has(round(goal)))return;
     p=round(goal);
   }
   const idx=floor(p),f=p-idx, mix=f*f*(3-2*f),force=sin(f*Math.PI)**2;
   const data=pixels.data, a=cloud(idx), b=f===0?a:cloud(idx+1);
   const run=[[1,0],[cos(-.15*t),sin(-.15*t)],[cos(.23*t),sin(.23*t)],[cos(.29*sin(.62*t)-.2),sin(.29*sin(.62*t)-.2)]];
   const angle=[0,-.28,.17,.047*t];
   const cu=angle.map(cos),su=angle.map(sin);
   const cy=cos(spin),sy=sin(spin);
   const joints=idx===0?window.flightModels.pose(t,spin,0,p,intro):null;
   depth.fill(-2000);data.fill(0);
   let x,y,z;
   function pose(g,j,n){
     let xx=g[n]-500, yy=g[n+1]-450, zz=g[n+2],part=g[n+3];
     if(!j){
       const i=part*16,a=g[n],b=g[n+1],c=g[n+2],m=joints;
       x=a*m[i]+b*m[i+4]+c*m[i+8]+m[i+12];
       y=a*m[i+1]+b*m[i+5]+c*m[i+9]+m[i+13];
       z=a*m[i+2]+b*m[i+6]+c*m[i+10]+m[i+14];
       if((part===19||part===20)&&intro>4.3){x=780*(g[n+8]-.5);y=850*((g[n+8]*113)%1-.5);z=-155}
       if(part===31){x+=32*sin(t*.54+g[n+8]*19);y+=53*cos(t*.7+g[n+8]*36)}
       return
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
   // The wing close-up has much finer detail. At first the rest of
   // the figure is offscreen, so spend its budget on the feathers.
   const close=1-min(1,max(0,(intro-1.27)/1.0));
   const full=p===0;
   const points=full?round(152000+close*(a.length/9-152000)):count;
   const pointScale=full?.68-.155*close:.81;
   for(let n=0;n<points*9;n+=9){
     if(full&&intro<1.36&&a[n+3]<11)continue;
     if(full&&n>=152000*9&&a[n+3]<11)continue;
     if(!idx && (a[n+3]===19||a[n+3]===20) && intro>4.3 && p<.001)continue;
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
     let xx=x*cy-z*sy;
     z=z*cy+x*sy;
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
     const r=min(4,max(1,round(size*s*pointScale*(idx===0?Math.pow(window.flightModels.pose.zoom,.82):1)*(1-.57*drift+spark))));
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
   canvas.dataset.position=p.toFixed(2);canvas.dataset.points=points;
   canvas.classList.add('painted');queue()
 }
 canvas.addEventListener('pointerdown',e=>{if(window.flying){down=e.clientX;canvas.setPointerCapture(e.pointerId)}});
 canvas.addEventListener('pointermove',e=>{
   if(!window.flying)return;
   if(window.arrival.active){
     if(down===null||abs(e.clientX-down)<10)return;
     window.arrival.finish()
   }
   if(down!==null)drag=(e.clientX-down)*.008;
   else look=(e.offsetX/canvas.clientWidth-.5)*.5
 });
 for(const key of ['pointercancel','pointerup','lostpointercapture'])canvas.addEventListener(key,()=>{down=null});
 canvas.addEventListener('pointerleave',()=>look=0);
 const sizing=new ResizeObserver(fit);
 const visibility=new IntersectionObserver(([e])=>{live=e.isIntersecting;if(!live)brush.reset();queue()});
 sizing.observe(canvas);visibility.observe(view);
 function resume(){
   if(document.hidden){down=null;look=0;brush.reset();cancelAnimationFrame(job);job=0;return}
   previous=0;queue()
 }
 document.addEventListener('visibilitychange',resume);
 window.repaintFlight=queue;
 window.flyTo=window.settleFlight=v=>{goal=v;window.clouds.target(v);queue()};
 fit();window.syncFlight?.()
 return ()=>{
   live=false;cancelAnimationFrame(job);
   sizing.disconnect();visibility.disconnect();
   document.removeEventListener('visibilitychange',resume)
 }
};

