(()=>{
'use strict';
const view=document.querySelector('#air'), canvas=document.querySelector('#plume');
// A canvas that acquired WebGL cannot also provide a 2D context. On
// context loss move the software renderer to a fresh canvas in the same slot.
let fallbackActive=false, release=()=>{};
function fallback(error,restoreGL){
 if(fallbackActive)return;
 fallbackActive=true;
 release();
 clouds.reset();
 if(error)console.warn('Flight switched to software rendering.',error);
 const replacement=canvas.cloneNode(false);
 replacement.classList.remove('painted');
 replacement.removeAttribute('data-points');
 replacement.removeAttribute('data-position');
 canvas.replaceWith(replacement);
 const stopCPU=window.drawFlightOnCPU(replacement,view);
 if(restoreGL)canvas.addEventListener('webglcontextrestored',()=>{
   // The context is usable again, but every buffer and shader was lost.
   // Stop the temporary renderer before handing the scene back to WebGL.
   stopCPU?.();
   canvas.classList.remove('painted');
   replacement.replaceWith(canvas);
   fallbackActive=false;
   clouds.reset();
   start(restoreGL).catch(err=>fallback(err))
 },{once:true});
}
const clouds=window.clouds;

window.flyTo=window.settleFlight=v=>clouds.target(v);
const visible=new IntersectionObserver(([e])=>clouds.pause(!e.isIntersecting));
visible.observe(view);
document.addEventListener('visibilitychange',()=>clouds.pause(document.hidden || view.getBoundingClientRect().bottom<=0));
clouds.target(window.firstPosition||0);
clouds.onReady(()=>{
 window.startFlight=()=>{
 if(document.querySelector('header.open,header details[open]'))return;
 window.startFlight=null;

 try{
 const gl=canvas.getContext('webgl2',{antialias:false,alpha:true,premultipliedAlpha:true,powerPreference:'high-performance'});
 if(!gl){fallback();return}
 start(gl).catch(err=>fallback(err));
}catch(error){
 if(fallbackActive)throw error;
 fallback(error)
}
};window.startFlight();});
async function start(gl){
const vertex=`#version 300 es
precision highp float;
in vec4 start,end;
in vec4 colorA,colorB;
in float salt;
uniform float time,scene,ratio,swirl,hover,arrival;
uniform int phase;
uniform mat4 joint[32];
uniform vec2 look,aspect;
uniform highp sampler2D trail;
out vec3 tint;out float opacity;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
const float pi=3.14159265;
vec3 animate(vec4 inputPt,int role,float k){
 vec3 p=inputPt.xyz-vec3(500.,450.,0.);
 float part=inputPt.w;
 float t=time;
 if(role==0){
   p=(joint[int(part)]*vec4(inputPt.xyz,1.)).xyz;
   if((part==19.||part==20.) && arrival>4.3){
     p=vec3(780.*(salt-.5),850.*(fract(salt*113.)-.5),-155.);
   }
   if(part==31.){p.x+=32.*sin(t*.54+salt*19.);p.y+=53.*cos(t*.7+salt*36.);}
 }else if(role==1){
   p.xz=rot(-t*.15-.42*k)*p.xz;p.xy=rot(-.28)*p.xy;
 }else if(role==2){
   if(part==9.){p.y=mod(p.y+170.*t,470.)-235.;p.xz*=.12+abs(p.y)*.003;}
   p.xz=rot(t*.23+k*.9)*p.xz;p.yz=rot(-.16)*p.yz;p.xy=rot(.17)*p.xy;
 }else if(role==3){
    float reach=smoothstep(65.,402.,length(p.xy));
    float petal=sin(t*1.64+part*1.57)*reach;
    float opening=smoothstep(.02,.74,1.-k);
    p.z+=petal*19.+(1.-opening)*reach*218.;
    p.xy*=1.+.027*petal-(1.-opening)*reach*.47;
    p.xy=rot(.047*t+.016*petal)*p.xy;
    p.xz=rot(.29*sin(t*.62)-.2)*p.xz;p.yz=rot(-.35+.115*sin(t*.81))*p.yz;
 }
 return p;
}
void main(){
 float arc=scene;
 if(phase==0 && (start.w==19.||start.w==20.) && arrival>4.3 && arc<.001){
   gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
 }
 float f=smoothstep(0.,1.,arc);
 // Route each grain along a curved path through an intermediate ribbon.
 // At either rest pose only one animation needs to run.
 float kick=sin(pi*arc);
 kick*=kick;
 float random=fract(salt*19203.2);
 float u=smoothstep(.07+.16*salt,.77+.16*salt,f);
 vec3 p;
 vec3 streamColor=vec3(0.);
 if(arc<=0.)p=animate(start,phase,0.);
 else if(arc>=1.)p=animate(end,phase+1,0.);
 else{
   vec3 a=animate(start,phase,arc),b=animate(end,phase+1,1.-arc);
   float t=salt*2.*pi, track=fract(salt*157.04), grain=fract(salt*1387.787);
   float offset=(random-.5)*1.8;
   float turn=(arc-.5)*5.8;
   vec3 q;
   if(phase==0){
     // Three continuous threads fold through the center of an orbit.
     float r=255.+90.*cos(3.*t+turn+offset)+offset*35.;
     float az=t*2.+turn+.32*offset;
     q=vec3(r*cos(az),r*sin(az),165.*sin(3.*t+turn+offset));
     q.yz=rot(.7+turn*.37)*q.yz;
     q.xy=rot(-.51)*q.xy;
   }else if(phase==1){
     float az=t*1.54+turn*1.34+pi*floor(track*2.)+.7*offset;
     float r=194.+51.*offset+56.*cos(t);
     q=vec3(r*cos(az),(salt-.5)*740.,r*sin(az));
     q.xy=rot(-.34+.18*turn)*q.xy;
   }else{
     float az=t+.51*turn;
     float r=239.+(105.+49.*offset)*sin(t*5.+turn+.72*offset);
     q=vec3(r*cos(az),r*sin(az),125.*cos(t*5.+turn+offset));
     q.yz=rot(-.58+turn*.44)*q.yz;
   }
   float dust=7.+130.*pow(grain,6.);
   q+=dust*vec3(sin(track*115.),cos(track*89.),sin(track*190.));
   const vec3 tintA=vec3(.015,.52,.92),tintB=vec3(1.,.21,.029);
   float hue=sin(t*3.+float(phase)+turn+offset);
   streamColor=mix(mix(tintA,tintB,smoothstep(-.34,.27,hue)),vec3(.23,.04,.69),.75*(.5+.5*cos(2.*t+turn)));
   streamColor+=vec3(.02,.5,.28)*pow(abs(offset),3.)+vec3(.48)*step(.932,track);
   p=mix(a,b,u);
   p.xy=rot(1.75*kick*(u-.5))*p.xy;
   p=mix(p,q,smoothstep(.025,.72,kick));
 }
 float intro=phase==0?1.-smoothstep(0.,.4,arc):0.;
 p.xy=rot(mix(swirl,.35*sin(swirl),intro)*.04)*p.xy;
 p.xz=rot(look.x*.22+swirl)*p.xz;
 p.yz=rot(look.y*.14)*p.yz;
 float magnification=1430./(1480.-p.z*.68);
 vec2 screen=p.xy*magnification;
 float wind=0.,spark=0.;
 if(hover>.5){
    float heat=textureLod(trail,screen/1440.+.5,0.).r;
    if(heat>.001){
       // Stagger release, depth and launch angle for each individual grain.
       float seed=fract(salt*4751.471);
       float mass=fract(salt*831.77);
       float gate=smoothstep(.0,.22,heat-.16*mass);
       wind=gate*pow(heat,.62+.54*mass);
       float angle=6.2831853*random+.71*(1.-wind)+.42*sin(time*(1.9+seed)+mass*33.);
       float travel=(91.+306.*seed*seed+26.*sin(time*3.1+salt*137.))*wind;
       vec2 dir=vec2(cos(angle),sin(angle));
       screen+=dir*travel;
       screen.y-=wind*(16.+53.*mass);
       p.z+=wind*(418.+470.*mass);
       spark=smoothstep(.82,1.,mass)*wind;
    }
 }
 float scale=mix(colorA.a,colorB.a,u);
 // Very few of the airborne grains should wander back across the cursor.
 float clearSpace=hover>.5?textureLod(trail,screen/1440.+.5,0.).r:0.;
 scale*=1.-.33*clearSpace*(1.-spark);
 gl_Position=vec4(screen*aspect,clamp(-p.z/1800.,-.99,.99),1.);
 gl_PointSize=clamp(scale*ratio*magnification*(1.-.17*kick-.49*wind+1.13*spark),.86,15.);
 vec3 c=mix(colorA.rgb,colorB.rgb,u)/255.;
 c=mix(c,streamColor,.86*smoothstep(.12,.88,kick));
 float midnight=smoothstep(.55,.85,float(phase)+arc)*(1.-smoothstep(2.18,2.5,float(phase)+arc));
 c+=midnight*wind*(.11+spark*.27)*vec3(.73,1.1,1.18);
 float light=phase==0&&start.w==1.&&arc<.1?0.:pow(max(0.,cos(p.x*.01+p.y*.006+time*1.3+2.*look.x)),26.);
 tint=mix(c,vec3(1.),min(1.,.095*light+.22*spark+.48*light*step(.955,salt)));
 opacity=(1.-.20*kick)*(1.-.41*wind+.38*spark)*(1.-.53*clearSpace*clearSpace*(1.-spark));
}`;
const fragment=`#version 300 es
precision mediump float;
in vec3 tint;in float opacity;out vec4 outColor;
void main(){vec2 p=gl_PointCoord-.5;float r=dot(p,p);if(r>.241)discard;
float a=opacity*(1.-smoothstep(.184,.248,r));
outColor=vec4(tint*a,a);}`;
function compile(src,kind){const obj=gl.createShader(kind);gl.shaderSource(obj,src);gl.compileShader(obj);return obj}
const program=gl.createProgram();
gl.attachShader(program,compile(vertex,gl.VERTEX_SHADER));gl.attachShader(program,compile(fragment,gl.FRAGMENT_SHADER));
const parallel=gl.getExtension('KHR_parallel_shader_compile');
gl.linkProgram(program);
if(parallel){
 const limit=performance.now()+4000;
 gl.flush();
 while(!gl.isContextLost() && performance.now()<limit && !gl.getProgramParameter(program,parallel.COMPLETION_STATUS_KHR)){
   await new Promise(requestAnimationFrame);
 }
}
if(gl.isContextLost())throw new Error('Graphics context lost during setup');
if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
const uniform=name=>gl.getUniformLocation(program,name);
const U=Object.fromEntries(['aspect','ratio','time','phase','scene','trail','hover','look','swirl','arrival'].map(n=>[n,uniform(n)]));
const skeleton=uniform('joint[0]');
const lifetime=new AbortController();
const events={signal:lifetime.signal};
const brush=window.createFlightBrush(canvas,events);
const trail=gl.createTexture();
gl.activeTexture(gl.TEXTURE0);
gl.bindTexture(gl.TEXTURE_2D,trail);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,brush.N,brush.N,0,gl.RED,gl.UNSIGNED_BYTE,brush.field);
gl.uniform1i(U.trail,0);
const data=[];
let count=clouds.compact?237000:351000,current=-1,paired=false;
let closeCount=0;
// Only the bird and drifting points are in view for the first second.
// Keep the complete set of samples for those small shapes during the close-up.
const closeIndices=gl.createBuffer();
function load(i){
 if(data[i])return;
 const array=clouds.take(i);
 if(i===0){
   count=array.length/9;
   const list=new Uint32Array(count);
   for(let j=0;j<count;j++)if(array[9*j+3]>=11)list[closeCount++]=j;
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,closeIndices);
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,list.subarray(0,closeCount),gl.STATIC_DRAW)
 }
 const batch=array.length===count*9 && array instanceof Float32Array ? array : new Float32Array(count*9);
 if(batch!==array)for(let j=0;j<batch.length;j++)batch[j]=array[j%array.length];
 const buffer=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,batch,gl.STATIC_DRAW);
 data[i]=buffer;
}
// The opening needs no second cloud. Bind the figure at both ends
// until the visitor actually enters the transition to the planet.
function choose(i,opening){
 load(i);if(!opening)load(i+1);
 function attr(key,n,offset){
    const loc=gl.getAttribLocation(program,key);if(loc<0)return;
    gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,36,offset);
 }
 gl.bindBuffer(gl.ARRAY_BUFFER,data[i]);attr('start',4,0);attr('colorA',4,16);attr('salt',1,32);
 gl.bindBuffer(gl.ARRAY_BUFFER,data[opening?i:i+1]);attr('end',4,0);attr('colorB',4,16);
 gl.uniform1i(U.phase,i);current=i;paired=!opening;
}
// Subsample only while the visitor is moving the sculpture. A slow frame
// must never change the resting artwork or the canvas's pixel density.
let detail=1,slowFrames=0,stableFrames=0;
function resetQuality(){detail=1;slowFrames=stableFrames=0}
function motionDetail(dt){
 if(dt>.042){slowFrames++;stableFrames=0}
 else {slowFrames=Math.max(0,slowFrames-1);stableFrames+=dt<.022?1:0}
 if(slowFrames>12 && detail>.30){detail=Math.max(.30,detail*.64);slowFrames=0}
 if(stableFrames>180 && detail<1){detail=Math.min(1,detail*1.15);stableFrames=0}
 return detail
}
let width=0,height=0,scale=1,time=.055,last=0,progress=clouds.goal,aim=clouds.goal,x=0,y=0,sx=0,sy=0,job=0,live=true,spin=0,drag=0,down=null;
function fit(){
 width=canvas.clientWidth;height=canvas.clientHeight;if(!width||!height)return;
 const d=Math.min(clouds.compact?1.7:2,Math.max(1.34,window.devicePixelRatio||1),Math.sqrt(3600000/(width*height)));
 if(canvas.width!==Math.round(width*d))canvas.width=Math.round(width*d);if(canvas.height!==Math.round(height*d))canvas.height=Math.round(height*d);
 gl.viewport(0,0,canvas.width,canvas.height);
 scale=Math.min(width/1095,height/987);
 gl.uniform2f(U.aspect,2*scale/width,-2*scale/height);
 request();
}
function request(){if(!job&&live&&!document.hidden&&!fallbackActive)job=requestAnimationFrame(frame)}
function frame(now){
 if(fallbackActive||gl.isContextLost())return;
 try{paint(now)}catch(error){if(!gl.isContextLost())fallback(error)}
}
function paint(now){
 job=0;
 if(!live||document.hidden||document.querySelector('header.open, header details[open], dialog[open]')){last=0;return;}
 if(!window.flying){
   brush.reset();last=0;progress=aim;
   canvas.dataset.position=progress.toFixed(2);
   canvas.classList.remove('painted');return
 }
 const elapsed=last?Math.max(.001,(now-last)*.001):0;last=now;
 const dt=Math.min(.075,elapsed);
 const intro=window.arrival.tick(elapsed,aim);
 if(canvas.dataset.camera!==intro.toFixed(2))canvas.dataset.camera=intro.toFixed(2);
 time+=dt;
 // Exclude long scheduler gaps (hidden windows, sleep, debugger pauses).
 if(elapsed>.25){resetQuality();brush.reset()}
 const ease=1-Math.exp(-dt*10);
 if(window.arrival.active){spin=drag=sx=sy=x=y=0}
 const before=progress;
 if(Math.abs(aim-progress)>1.35)progress=aim;
 progress+=(aim-progress)*(landing?1-Math.exp(-dt*5.5):ease);
 if(abs(aim-progress)<.0007)progress=aim;
 let idx=Math.min(2,Math.floor(progress));
 const available=p=>clouds.has(Math.floor(p))&&clouds.has(Math.ceil(p));
 if(!available(progress)){
   if(available(aim))progress=aim;
   else if(available(before))progress=before;
   else if(clouds.has(Math.round(aim)))progress=Math.round(aim);
   else return;
   idx=Math.min(2,Math.floor(progress));
 }
 const single=progress===idx || progress===3;
 // Exact chapter poses need only one buffer, including a direct jump to the flower.
 if(progress===3)idx=3;
 if(current!==idx||(!paired&&!single))choose(idx,single);
 x+=(sx-x)*ease;y+=(sy-y)*ease;spin+=(drag-spin)*ease;
 if(down===null)drag*=Math.exp(-dt*2.9);
 gl.uniform1f(U.time,time);gl.uniform1f(U.scene,progress-idx);gl.uniform1f(U.arrival,intro);
 if(window.arrival.active)brush.reset();
 const hovering=brush.update(dt);
 gl.uniform1f(U.hover,hovering?1:0);
 if(hovering)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,brush.N,brush.N,gl.RED,gl.UNSIGNED_BYTE,brush.field);
 if(idx===0)gl.uniformMatrix4fv(skeleton,false,window.flightModels.pose(time,spin+x*.22,y,progress,intro));
 gl.uniform2f(U.look,x,y);gl.uniform1f(U.swirl,spin);
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const close=idx===0&&intro<1.36&&progress===0;
 const settled=single&&progress===aim&&!hovering&&down===null&&Math.abs(spin)<.001;
 if(settled)resetQuality();
 const density=close||settled||!dt||elapsed>.25?1:motionDetail(dt);
 gl.uniform1f(U.ratio,scale*(canvas.width/width)*1.08*(clouds.compact&&!close?1.16:1)*(idx===0?Math.pow(window.flightModels.pose.zoom,.78):1)*Math.pow(density,-.39));
 const drawn=close?closeCount:Math.round(count*density);
 if(close)gl.drawElements(gl.POINTS,drawn,gl.UNSIGNED_INT,0);
 else gl.drawArrays(gl.POINTS,0,drawn);
 if(canvas.dataset.points!==String(drawn))canvas.dataset.points=drawn;
 if(canvas.dataset.position!==progress.toFixed(2))canvas.dataset.position=progress.toFixed(2);
 canvas.classList.add('painted');
 request();
}
const abs=Math.abs;
canvas.addEventListener('pointermove',e=>{
 if(!window.flying)return;
 if(window.arrival.active){
   if(down===null||Math.abs(e.clientX-down)<10)return;
   window.arrival.finish()
 }
 const r=canvas.getBoundingClientRect();
 const px=(e.clientX-r.left-r.width*.5)/scale,py=(e.clientY-r.top-r.height*.5)/scale;
 sx=px*.0013;sy=py*.0013;
 if(down!==null)drag=(e.clientX-down)*.008
},events);
canvas.addEventListener('pointerdown',e=>{if(window.flying){down=e.clientX;canvas.setPointerCapture(e.pointerId)}},events);
for(const key of ['pointercancel','pointerup','lostpointercapture'])canvas.addEventListener(key,()=>{down=null},events);
canvas.addEventListener('pointerleave',()=>{sx=sy=0},events);
const sizing=new ResizeObserver(fit), visibility=new IntersectionObserver(([e])=>{live=e.isIntersecting;last=0;resetQuality();if(!live){brush.reset();progress=aim}request()});
function resume(){
 last=0;resetQuality();
 if(document.hidden){down=null;sx=sy=spin=drag=0;brush.reset();cancelAnimationFrame(job);job=0;return}
 fit()
}
release=()=>{
 live=false;cancelAnimationFrame(job);lifetime.abort();
 visibility.disconnect();sizing.disconnect();
 document.removeEventListener('visibilitychange',resume);
};
sizing.observe(canvas);visibility.observe(view);
document.addEventListener('visibilitychange',resume);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback(null,gl)},events);
let landing=false;
window.repaintFlight=request;
window.settleFlight=v=>{landing=true;aim=v;clouds.target(v);request()};
window.flyTo=v=>{landing=false;aim=Math.min(3,Math.max(0,v));clouds.target(aim);if(!live)progress=aim;request()};
fit();window.syncFlight?.();
}
})();
