/* A small displacement field keeps the pointer's wake between frames.
   Positions and distances are in the same projection as the sculptures.
   Every particle has its own trajectory, independent of the cursor angle. */
window.createFlightBrush=function(canvas,events){
 const N=192,extent=1440,units=N/extent;
 const field=new Uint8Array(N*N);
 let inside=false,lastX=null,lastY=null,remaining=0,x=0,y=0,energy=0,idle=0,pressed=false;
 function move(e){
   if(!window.flying)return;
   if(e.type==='pointerdown')pressed=true;
   if(pressed&&e.type==='pointermove'){reset();return}
   idle=0;
   const rect=canvas.getBoundingClientRect();
   const scale=Math.min(rect.width/1095,rect.height/987);
   if(!scale)return;
   x=(e.clientX-rect.left-rect.width*.5)*units/scale+N*.5;
   y=(e.clientY-rect.top-rect.height*.5)*units/scale+N*.5;
   inside=true
 }
 function leave(){inside=false;lastX=lastY=null;energy=0}
 for(const key of ['pointerenter','pointermove','pointerdown'])canvas.addEventListener(key,move,events);
 for(const key of ['pointercancel','pointerleave'])canvas.addEventListener(key,leave,events);
 for(const key of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(key,()=>{pressed=false},events);
 function reset(){leave();field.fill(0);remaining=energy=0}
 function update(dt){
   if(!window.flying){reset();return false}
   if(inside){
     idle+=dt;
     if(idle>1.12)leave()
   }
   if(!inside&&remaining<=0)return false;
   const fade=Math.exp(-dt*3.85);
   for(let i=0;i<field.length;i++)field[i]=field[i]*fade;
   remaining-=dt;
   if(!inside){energy=0;return remaining>0}
   remaining=1.18;
   const ax=lastX??x,ay=lastY??y,vx=x-ax,vy=y-ay,l2=vx*vx+vy*vy;
   lastX=x;lastY=y;
   // Sweep the entire segment even if the browser coalesces mouse samples.
   energy=1-(1-energy)*Math.exp(-dt*18);
   const radius=17.4+Math.min(5.8,Math.sqrt(l2)*.38);
   const amount=Math.max(energy,Math.min(.76,Math.sqrt(l2)*.19))*255*Math.min(1,(1.13-idle)*2.6);
   const x0=Math.max(0,Math.floor(Math.min(x,ax)-radius)),x1=Math.min(N-1,Math.ceil(Math.max(x,ax)+radius));
   const y0=Math.max(0,Math.floor(Math.min(y,ay)-radius)),y1=Math.min(N-1,Math.ceil(Math.max(y,ay)+radius));
   for(let py=y0;py<=y1;py++)for(let px=x0;px<=x1;px++){
     const dx=px+.5-ax,dy=py+.5-ay;
     const u=l2?Math.min(1,Math.max(0,(dx*vx+dy*vy)/l2)):0;
     const r=Math.sqrt((dx-u*vx)**2+(dy-u*vy)**2)/radius;
     if(r>=1)continue;
     const f=Math.min(1,(1-r)*1.17),i=py*N+px;
     field[i]=Math.max(field[i],Math.round(amount*f*f*(3-2*f)));
   }
   return true
 }
 function sample(px,py){
   const i=Math.floor(px*units+N*.5),j=Math.floor(py*units+N*.5);
   return i<0||i>=N||j<0||j>=N?0:field[j*N+i]/255
 }
 return {field,N,extent,update,reset,sample}
};
