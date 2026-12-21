/* Parametric sculptures. Coordinates are world units with positive y up.
   Shaded point sampling and each secondary pose are deterministic. */
function buildForm(key,lite=false){
 const {cos,sin,abs,pow,floor,max,min,sqrt,PI,hypot,round}=Math,tau=2*PI
 let hash=708143
 for(const c of key)hash=(Math.imul(31,hash)+c.charCodeAt(0))>>>0
 const variant=hash%127
 const rnd=()=>((hash=(Math.imul(hash,1664525)+1013904223)>>>0)/4294967296)
 const noise=()=>rnd()+rnd()+rnd()-1.5
 const add=(p,q)=>[p[0]+q[0],p[1]+q[1],p[2]+q[2]]
 const mult=(p,f)=>[p[0]*f,p[1]*f,p[2]*f]
 const sub=(p,q)=>add(p,mult(q,-1))
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
 const unit=a=>mult(a,1/(hypot(...a)||1))
 const rotate=([x,y,z],[a=0,b=0,c=0])=>{
   const j=y*cos(a)-z*sin(a),k=z*cos(a)+y*sin(a),u=x*cos(b)+k*sin(b)
   return [u*cos(c)-j*sin(c),u*sin(c)+j*cos(c),k*cos(b)-x*sin(b)]
 }
 const smooth=(a,b,t)=>{const x=max(0,min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
 const palettes=['090c60 122fc3 1460ff 00b7f2 51f7eb e2ffff','20005a 3c10b8 682cf6 974dff dc83ff fff4ff','4a014e 951588 e72080 ff505a ffa44a fff6b5','180b60 5320b8 9629d9 e540d8 ff85ad fff4e5','080744 26239c 5433ed 4b8aff 9ee3ff f7ffff','280758 961970 f74747 f88c22 ffe64c fffff4','083565 044fa0 058fbb 16d8c4 96f6d8 e7fff7']
 const ramps=palettes.map(s=>{
   const cols=s.split(' ').map(x=>parseInt(x,16))
   return Uint32Array.from({length:256},(_,i)=>{
     const r=i/255*4.999,k=floor(r),f=r-k
     const channel=j=>((cols[k]>>j&255)*(1-f)+(cols[k+1]>>j&255)*f)|0
     return (255<<24)|(channel(0)<<16)|(channel(8)<<8)|channel(16)
   })
 })
 let family=0,view=[.19,-.37,-.08],pitch=.18,flourish=0
 const data=[],origin=[0,0,0],axis=[0,0,1]
 const theme=(kind,angles,strength=.18,motion=0)=>{family=kind;view=angles;pitch=strength;flourish=motion}
 // Queue primitives first so that large and small objects share a point budget.
 const shapes=[]
 function sample(n,fn){shapes.push([n,fn,part])}
 let part=0
 function point(p,n,col,light=0){
   const [x,y,z]=rotate(p,view),[a,b,c]=unit(rotate(n,view))
   const key=.48+.185*b-.123*a+.11*c+.19*(1-abs(c))**3+.26*max(0,-a*.34+b*.6+c*.721)**18
   const scatter=rnd(),dust=scatter<.091,glint=scatter>.972,dist=dust?.025+.35*rnd()**2:.006
   const tone=key+.11*y+.044*x+light+noise()*.225+(glint?.33:0)
   data.push(x+dist*noise(),y+dist*noise(),z+dist*noise(),col,tone,dust?.9+rnd()**3*3.7:glint?4.75:2.6+rnd()*1.85,rnd(),part)
 }
 function ball(o,r,col,brightness=0){
   let dims=typeof r==='number'?[r,r,r]:r
   sample(4*PI*max(dims[0]*dims[1],dims[0]*dims[2],dims[2]*dims[1]),()=>{
     const t=rnd()*tau,y=rnd()*2-1,d=sqrt(1-y*y),n=[d*cos(t),y,d*sin(t)]
     point(add(o,n.map((v,i)=>v*dims[i])),n,col,brightness)
   })
 }
 function box(o,w,h,d,col,rad=.06,rot=origin,light=0){
   const a=w*h,b=w*d,c=h*d,ds=[w/2,h/2,d/2],r=min(...ds,rad)
   sample((a+b+c)*2,()=>{
     const s=rnd()*(a+b+c),u=rnd()-.5,v=rnd()-.5,f=rnd()<.5?-.5:.5
     const raw=(s<a?[u,v,f]:s<a+b?[u,f,v]:[f,u,v]).map((q,i)=>q*2*ds[i])
     const core=raw.map((q,i)=>min(ds[i]-r,max(r-ds[i],q))),norm=unit(sub(raw,core))
     point(add(o,rotate(add(core,mult(norm,r)),rot)),rotate(norm,rot),col,light)
   })
 }
 function thread(curve,r,col,len=1,light=0){
   const radius=typeof r==='function'?r(.5):r
   sample(len*tau*max(radius,.011),()=>{
     const t=rnd(),p=curve(t),dir=unit(sub(curve(min(1,t+.0005)),curve(max(0,t-.0005))))
     const side=unit(cross(dir,abs(dir[2])>.89?[1,0,0]:axis)),up=cross(side,dir)
     const phi=rnd()*tau,v=add(mult(side,cos(phi)),mult(up,sin(phi)))
     point(add(p,mult(v,typeof r==='function'?r(t):r)),v,typeof col==='function'?col(t):col,light)
   })
 }
 function line(a,b,r,col,cap=true,light=0){
   thread(t=>add(a,mult(sub(b,a),t)),r,col,hypot(...sub(b,a)),light)
   if(cap){ball(a,r,col,light);ball(b,r,col,light)}
 }
 function route(points,r,col){
   for(let i=1;i<points.length;i++)line(points[i-1],points[i],r,Array.isArray(col)?col[i-1]:col)
 }
 function ring(o,r,width,col,rot=origin,start=0,span=tau,light=0){
   const curve=t=>add(o,rotate([r*cos(start+t*span),r*sin(start+t*span),0],rot))
   thread(curve,width,col,r*span,light)
   if(span<tau-.001&&typeof col==='number'){ball(curve(0),width,col);ball(curve(1),width,col)}
 }
 function coin(o,r,h,c,rot=origin){
   sample(tau*r*(r+h),()=>{
     const t=tau*rnd(),a=cos(t),b=sin(t),side=rnd()<h/(h+r),radius=side?r:r*sqrt(rnd()),z=side?(rnd()-.5)*h:h*(rnd()<.5?-.5:.5)
     const n=side?[a,b,0]:[0,0,Math.sign(z)]
     point(add(o,rotate([a*radius,b*radius,z],rot)),rotate(n,rot),c,side?-.14:.01)
   })
 }
 const xyz=(x,y,z=0)=>[x,y,z]
 const tick=(x,y,z,r=1,col=0)=>route([[x-r*.43,y-.01,z],[x-.13*r,y-r*.285,z],[x+.46*r,y+r*.34,z]],r*.077,col)
 const caret=(x,y,z,s,c)=>route([[x-s*.34,y,z],[x,y,z],[x,y-s*.34,z]],.065*s,c)
 function paper(o,w,h,c,rows=3){
   const [x,y,z]=o
   box(o,w,h,.064,c,.043)
   for(let i=0;i<rows;i++){
     const len=w*(i===rows-1?.39:.67)
     box([x-.33*w+len/2,y+h*(.28-.53*i/max(rows-1,1)),z+.053],len,.047,.045,(c+2)%5,.019)
   }
 }
 function arrow(a,b,r,c){
   const u=unit(sub(b,a)),v=[-u[1],u[0],0],end=add(b,mult(u,-.24))
   line(a,b,r,c)
   for(const s of [-1,1])line(b,add(end,mult(v,.24*s)),r,c)
 }
 function blocks(n){
   for(let i=0;i<n;i++)for(let j=0;j<n;j++)for(let k=0;k<n;k++){
     const q=(n-1)/2,S=1.63/n
     part=i+j*2+k*3
     box([(i-q)*S,(j-q)*S,(k-q)*S],S*.84,S*.84,S*.84,[0,4,1,3,2,5][(i+2*j+k)%6],S*.16)
   }
 }
 function pageFan(count){
   for(let i=0;i<count;i++){
     part=i
     const a=(i/(count-1)-.5)*2.68
     sample(1.9,()=>{
       const t=rnd(),q=rnd()-.5,u=a+.21*Math.sign(a)*sin(t*PI)
       point([1.09*sin(u)*t,1.18*t*cos(u)-.52,.99*q],[cos(u),-sin(u),.12], [0,4,1,3,2][min(4,floor(i/count*5))],.07*sin(t*10))
     })
   }
 }
 const markColors=[0,4,1,3,2]
 switch(key){
 case 'products':
   theme(0,[.42,-.57,-.19],.37,1);blocks(3);break
 case 'signal':
   theme(1,[.08,-.39,.22],.23,2)
   ball([-.65,0,0],.18,2)
   for(let i=0;i<5;i++){
     part=i
     ring([-.65,0,.12*i],.39+.287*i,.074,[5,2,3,1,0][i],origin,-1.02,2.04)
   }break
 case 'web':
   theme(2,[.25,-.52,-.12],.2,1)
   for(let i=0;i<4;i++){part=i;box([0,0,-.55+i*.35],1.76,1.29,.085,[2,3,1,4][i],.08)}
   box([0,.35,.54],1.68,.038,.033,0)
   for(let i=0;i<3;i++)ball([-.69+.143*i,.49,.56],.047,[2,5,6][i])
   box([-.37,-.1,.574],.65,.65,.07,0)
   for(let i=0;i<3;i++)box([.37,-.29+.18*i,.573],.56-.07*i,.07,.07,[2,3,1][i])
   break
 case 'workflow':
   theme(3,[.21,-.42,-.24],.21,3)
   for(let s of [-1,1]){
     part=s
     const o=[s*.598,0,0]
     ring(o,.409,.113,s===1?1:0)
     for(let i=0;i<10;i++){
       const a=i*tau/10+s*PI/20
       box(add(o,[cos(a)*.55,sin(a)*.55,0]),.224,.165,.212,s===1?2:4,.027,[0,0,a])
     }
   }break
 case 'it':
   theme(4,[.16,-.49,-.03],.3,1)
   for(let i=0;i<7;i++){
     part=i
     const s=1-i*.048,z=-.5+i*.12
     thread(t=>{
       const a=t*2-1,b=abs(a),x=Math.sign(a)*min(1,sqrt(b/.44),(1-b)/.29)
       const y=b<.71?-.99+1.35*b*b+1.35*b:.846+.72*(b-1)
       return [x*.84*s,y*s,z-.23*x*x]
     },.045,[0,4,1,3,2,5,2][i],5)
   }
   tick(0,.025,.46,1.01,0);break
 case 'ledger':
   theme(5,[.4,-.53,.12],.3,2)
   for(let k=0;k<3;k++){
     part=k
     const x=k*.61-.61
     for(let i=0;i<[3,5,8][k];i++){
       coin([x,-.65+.179*i,0],.302,.133,[2,1,0][k],[PI/2,0,0])
       ring([x,-.574+.179*i,0],.28,.019,[5,3,4][k],[PI/2,0,0])
     }
   }break
 case 'quickbooks':
   theme(6,[.1,-.32,.04],.27,1)
   for(let i=0;i<6;i++){part=i;ring([0,0,-.44+i*.15],.815-i*.019,.059,[2,3,1,4,0,6][i])}
   tick(0,0,.36,1.04,1);break
 case 'seo-local-search':
   theme(1,[.15,-.28,-.08],.3,2)
   for(let i=0;i<4;i++){part=i;ring([0,-.8,0],.25+.234*i,.025,markColors[i],[PI/2,0,0])}
   part=5;ring([0,.39,0],.419,.16,2)
   for(const s of [-1,1])thread(t=>[s*(1-t)*.384,.21-t*.885,0],t=>.186*(1-t)+.02,3,1)
   ball([0,.39,.05],.135,0)
   break
 case 'paid-ads-creative':
   theme(1,[.16,-.5,.01],.15,1)
   for(let i=0;i<4;i++){part=i;ring([-.21,-.12,i*.015],.24+.205*i,.076,[2,3,1,0][i])}
   ball([-.21,-.12,.1],.104,5)
   part=6;line([-.18,-.1,.12],[1.01,.8,.88],.047,5)
   for(let i=0;i<3;i++)route([[.59+i*.147,.83+i*.06,.72],[.57+i*.147,.475+i*.119,.61],[.89+.145*i,.4+.115*i,.55]],.047,2);break
 case 'lead-generation':
   theme(1,[.36,-.19,-.19],.23,2)
   for(let i=0;i<8;i++){part=i;ring([0,.68-.153*i,0],.172+.78*(1-i/7)**1.62,.049,markColors[floor(i*.61)],[PI/2,0,0])}
   ball([0,-.84,0],.149,5);break
 case 'web-design':
   theme(2,[.23,-.48,-.13],.23,1)
   box([-.2,0,-.1],1.56,1.13,.14,1,.09)
   box([-.2,.09,0],1.36,.76,.052,0)
   part=1;box([-.2,-.75,-.07],.22,.33,.13,1)
   box([-.2,-.908,.006],.85,.085,.29,4)
   part=2;box([.73,-.145,.54],.60,1.13,.105,2,.083)
   box([.73,-.122,.607],.47,.846,.055,3)
   box([.73,-.627,.621],.167,.033,.03,5);break
 case 'shopify':
   theme(2,[.22,-.52,.05],.34,2)
   box([0,-.18,0],1.39,1.19,.62,1,.10)
   for(const s of [-1,1]){
     part=s;ring([0,.37,.19*s],.36,.075,s<0?1:2,origin,0,PI)
   }
   part=2;for(let i=-1;i<=1;i++)box([i*.23,-.19,.352],.153,.46,.06,[0,3,2][i+1],.026,[0,0,-.36])
   break
 case 'conversion':
   theme(2,[.15,-.31,-.025],.22,2)
   route([[-1,-.57,0],[-.43,.015,0],[.03,-.31,0],[.84,.58,0]],.09,[0,1,2])
   caret(.86,.6,0,1.47,2)
   for(let i=0;i<3;i++){part=i+1;box([-.54+.4*i,-.596,-.21],.212,.38+.28*i,.24,markColors[i])}
   break
 case 'custom-apps':
   theme(3,[.22,-.31,-.18],.27,1)
   for(const s of [-1,1]){part=s;route([[s*.58,.4,0],[s*1.01,0,0],[s*.58,-.4,0]],.107,s<0?0:2)}
   part=3;line([-.19,-.63,0],[.19,.63,0],.094,1);break
 case 'workflow-automation':
   theme(3,[.21,-.17,.12],.2,3)
   for(let i=0;i<3;i++){
     part=i
     const a=i*tau/3
     ring(origin,.763,.078,[0,1,2][i],origin,a+.25,1.31)
     const uv=(r,b)=>[r*cos(a+b),r*sin(a+b),0]
     route([uv(.49,1.31),uv(.763,1.59),uv(.947,1.27)],.074,[0,1,2][i])
   }ball(origin,.23,4);break
 case 'customer-support':
   theme(3,[.12,-.42,.12],.28,1)
   for(let i=0;i<2;i++){
     part=i
     const s=i*2-1
     box([-.237*s,.17*s,.36*s],1.52,.88,.18,i?1:3,.22)
     line([-.61*s,.17*s-.32,.36*s],[-.78*s,.17*s-.64,.36*s],.121,i?1:3)
   }
   for(let i=0;i<3;i++)ball([-.57+.348*i,.165,.48],.097,[0,6,5][i],.13)
   break
 case 'team-training':
   theme(3,[.34,-.22,.05],.23,2)
   coin([0,-.16,0],.594,.56,1,[PI/2,0,0])
   box([0,.19,0],1.52,.118,1.52,4,.06,[0,.55,0])
   line([0,.3,0],[.75,.3,.32],.035,5)
   part=1;line([.75,.3,.32],[.75,-.34,.32],.038,2);ball([.75,-.39,.32],[.087,.16,.086],5)
   break


 case 'ai-security-assessments':
   theme(4,[.17,-.38,.02],.2,1)
   for(let i=-2;i<=2;i++){part=i;line([-.94,.25*i,-.28],[.44,.25*i,-.28],.044,i%2?1:4)}
   part=3;ring([-.12,.13,.15],.57,.081,0)
   tick(-.12,.11,.19,.74,2)
   line([.29,-.28,.14],[.95,-.93,.14],.115,3);break
 case 'gateway-setup':
   theme(4,[.25,-.54,-.06],.32,1)
   for(let i=-1;i<=1;i++){
     const y=i*.61;part=i
     for(const s of [-1,1]){
       ring([.51*s,y,0],.24,.047,i?4:3,origin,s<0?PI/2:-PI/2,PI)
       line([-.51,y+.24*s,0],[.51,y+.24*s,0],.047,i?4:3)
     }
     coin([i?.51:-.51,y,.1],.197,.18,i?0:2)
   }break
 case 'local-ai-setup-support':
   theme(4,[.34,.5,.05],.22,2)
   box([0,.12,-.38],1.87,1.28,.12,1,.075)
   box([0,.12,-.302],1.74,1.15,.05,4)
   box([0,-.55,.18],1.9,.13,1.25,0)
   for(let i=-3;i<=3;i++)for(let j=0;j<3;j++)box([i*.216,-.465,-.15+.189*j],.172,.032,.13,1)
   part=2;box([0,.14,-.24],.525,.51,.1,3)
   for(let i=-1;i<=1;i++)for(const s of [-1,1]){
     line([.27*s,.14+.164*i,-.24],[.52*s,.14+.164*i,-.24],.03,5)
     line([.164*i,.14+.27*s,-.24],[.164*i,.14+.416*s,-.24],.03,5)
   }break
 case 'it-support':
   theme(4,[.28,-.44,.12],.32,3)
   ring(origin,.647,.233,t=>[0,2,4,3,0,2,4,3][floor(8*t)])
   for(let i=0;i<4;i++){
     part=i
     ring(origin,.986,.028,1,origin,i*PI/2+.15,1.257)
     const a=i*PI/2
     line([cos(a)*.78,sin(a)*.78,0],[cos(a)*.99,sin(a)*.99,0],.056,1)
   }break
 case 'monthly-bookkeeping':
   theme(5,[.21,-.38,.06],.23,1)
   box([0,-.12,0],1.72,1.37,.22,4)
   box([0,.455,.04],1.74,.31,.267,1)
   for(let i=-1;i<=1;i++)ring([i*.581,.583,0],.194,.047,2,[0,1.31,0])
   for(let i=0;i<4;i++)for(let j=0;j<3;j++){
     part=i
     box([-.584+i*.39,.096-j*.328,.155],.272,.224,.066,i===2&&j===1?5:j===2?3:0,.045)
   }break
 case 'bookkeeping-cleanup':
   theme(5,[.18,-.41,.1],.24,1)
   for(let i=0;i<3;i++){part=i;paper([-.38+.105*i,-.14+i*.1,-.5+i*.335],1.05,1.47,markColors[i],5)}
   part=3;coin([.386,-.33,.378],.476,.16,3);tick(.386,-.33,.51,.71,6);break
 case 'cash-flow':
   theme(5,[.14,-.31,.04],.23,2)
   for(let j=0;j<8;j++){
     part=j
     thread(t=>[2.32*t-1.16,.33*sin(t*tau-.93)+.54*(t-.5)+.093*(j-4),.23*cos(t*tau+j*.14)],.039,markColors[floor(j*.61)],3.2)
   }
   for(const s of [-1,1]){coin([s*.678,.745*s,0],.192,.083,5);ring([s*.678,.745*s,.06],.164,.022,2)}break
 case 'quickbooks-help':
   theme(6,[.1,-.43,-.02],.32,1)
   for(let i=0;i<3;i++){
     part=i
     const z=-.28+i*.243,c=[2,1,0][i]
     ring([0,.344,z],.477,.116,c,origin,-1.57,4.645)
     line([0,-.13,z],[0,-.307,z],.116,c)
   }
   ball([0,-.753,.05],.175,3);break
 case 'quickbooks-setup':
   theme(6,[.16,-.41,.1],.29,2)
   for(let i=-1;i<=1;i++){
     part=i
     line([i*.61,-.766,0],[i*.61,.766,0],.054,4)
     const y=[.19,-.338,.398][i+1]
     coin([i*.61,y,.06],.239,.22,markColors[2+2*i])
     ring([i*.61,y,.18],.156,.034,i?1:5)
   }break
 case 'quickbooks-integrations':
   theme(6,[.104,.166,.48],.44,1)
   for(const s of [-1,1]){
     part=s
     ring([s*.421,0,0],.563,.122,s===1?0:3,[s*.8,0,0])
   }break
 case 'quickbooks-automation':
   theme(6,[.18,-.21,.07],.2,2)
   for(let i=0;i<4;i++){part=i;ring(origin,.646+i*.109,.024,markColors[i],[1.29,.2,.35])}
   for(let i=0;i<6;i++){
     const x=i*.048-.121
     route([[x+.33,.906,0],[x-.31,-.048,0],[x+.287,.047,0],[x-.292,-.927,0]],.088,[2,3,3,2,5,5][i])
   }break
 case 'quickbooks-reports':
   theme(6,[.27,-.44,-.03],.24,2)
   for(let i=0;i<5;i++){
     part=i
     const h=[.43,.896,.703,1.21,1.61][i]
     box([-.784+i*.391,h/2-.83,0],.299,h,.572,markColors[i],.063)
   }break
 case 'quickbooks-team':
   theme(6,[.17,.05,0],.35,2)
   for(let i=-1;i<=1;i++){
     part=i
     const x=i*.69,y=i?-.08:.172,z=i?-.44:.23,c=markColors[2+2*i]
     ball([x,y+.351,z],.27,c)
     box([x,y-.338,z],.712,.658,.59,c,.264)
   }break
 case 'quickbooks-support':
   theme(6,[.14,-.44,.07],.35,2)
   ring(origin,.81,.092,1,origin,-.13,PI+.26)
   for(const s of [-1,1]){
     part=s
     box([s*.77,-.268,0],.317,.764,.679,4,.155)
     box([s*.56,-.268,0],.155,.724,.602,3,.114)
   }
   thread(t=>[.767*cos(t*1.54),-.38-.404*sin(t*1.42),.69*sin(t*1.56)],.04,1,1.45)
   ball([.015,-.779,.69],[.177,.093,.09],2);break
 case 'hardware':
   theme(0,[.504,-.602,.314],.26,1)
   box(origin,1.37,1.37,.246,1)
   part=1;box([0,0,.19],1.06,1.06,.164,0)
   part=2;box([0,0,.34],.677,.677,.136,3)
   for(let i=-3;i<=3;i++)for(const s of [-1,1]){
     part=i
     line([s*.64,.17*i,0],[s*.964,.17*i,0],.043,i%2?2:5)
     line([.17*i,s*.64,0],[.17*i,s*.964,0],.043,i%2?4:0)
   }break
 case 'hosted':
   theme(0,[.18,-.34,.03],.24,2)
   for(const [x,y,r] of [[-.612,.31,.328],[-.243,.58,.387],[.161,.526,.481],[.636,.323,.315]])ball([x,y,-.1],r,0)
   box([0,.219,-.09],1.57,.43,.62,0,.211)
   for(let i=0;i<3;i++){
     part=i+1
     box([0,-.181-i*.316,.136],1.593,.251,.735,[4,1,3][i])
     for(let j=0;j<3;j++)ball([.313+.159*j,-.181-i*.316,.512],.049,j?5:6)
   }break
 case 'courses':
   theme(0,[.44,-.214,.06],.23,1);pageFan(12);break
 case 'gateway':
   theme(0,[.156,-.627,-.082],.25,1)
   for(let i=0;i<5;i++){
     part=i
     const z=-.77+.36*i
     ring([0,.133,z],.668,.066,markColors[i],origin,0,PI)
     for(const s of [-1,1])line([s*.668,.131,z],[s*.668,-.72,z],.066,markColors[i])
   }
   part=6;box([0,-.21,.749],.51,.51,.51,0,.054,[.32,-.37,.257]);break
 case 'security':
   theme(0,[.19,-.362,.05],.36,2)
   ring([0,.428,0],.43,.105,0,origin,0,PI)
   for(const s of [-1,1])line([s*.43,.43,0],[s*.43,0,0],.105,0)
   part=1;box([0,-.362,0],1.449,1,.54,1,.14)
   coin([0,-.291,.273],.152,.072,2);line([0,-.319,.3],[0,-.58,.3],.07,2);break
 case 'climate':
   theme(0,[.15,-.156,.065],.47,2)
   for(let j=0;j<7;j++){part=j;ring([0,-.28,0],.687,.023,j%2?4:0,[0,PI/7*j,0])}
   for(let j=-2;j<=2;j++)ring([0,-.28+.251*j,0],sqrt(.687**2-(.251*j)**2),.023,0,[PI/2,0,0])
   line([0,.353,0],[0,.726,0],.036,6)
   for(const s of [-1,1])thread(t=>[s*t*.69,.547+t*(s===1?.413:.246)+.064*sin(t*PI),0],t=>.152*sin(t*PI),s===1?6:3,.62);break
 case 'quickbooks-kit':
   theme(0,[.298,-.424,-.12],.22,1)
   for(let j=-1;j<=1;j++){part=j;paper([.079*j,.157-.088*j,.325*j],1.285,1.342,[2,1,0][j+1],4)}
   part=2;box([0,-.496,0],1.615,.78,1.094,1,.07);tick(0,-.481,.602,.732,6);break
 case 'time':
   theme(7,[.204,-.517,.074],.25,1)
   coin([0,-.082,0],.786,.302,1);ring([0,-.082,.176],.741,.06,0)
   for(let i=0;i<12;i++)ball([.604*cos(tau*i/12),-.082+.604*sin(tau*i/12),.16],.036,6)
   part=1;route([[-.32,.082,.215],[0,-.084,.215],[.314,.271,.215]],.047,5)
   box([0,.807,0],.268,.193,.216,2);break
 case 'process':
   theme(7,[.291,.34,-.044],.21,2)
   for(let i=0;i<4;i++){part=i;box([-.834+i*.506,-.613+i*.276,0],.472,.252,.916,markColors[i])}
   line([.669,.31,0],[.669,1.113,0],.033,1)
   box([.926,.946,0],.515,.331,.058,2);break
 case 'journal':
   theme(7,[.17,-.36,-.166],.29,2)
   box([0,.289,0],.664,1.16,.687,1,.33)
   for(let i=-2;i<=2;i++)ring([0,.309+i*.152,0],.335,.035,markColors[i+2],[PI/2,0,0])
   part=1;ring([0,.049,0],.511,.057,0,origin,PI,PI)
   line([0,-.447,0],[0,-.824,0],.063,4);coin([0,-.849,0],.368,.106,3,[PI/2,0,0]);break
 case 'meanwhile':
   theme(7,[.221,-.41,.065],.25,1)
   box([0,-.283,0],1.702,1.011,.225,4)
   part=1
   for(let j=0;j<2;j++)for(let i=0;i<8;i++){
     const a=j*.334
     box([-.75+.215*i*cos(a),.328+.277*j+.215*i*sin(a),0],.215,.209,.256,i%2?1:2,.022,[0,0,a])
   }
   route([[-.172,-.546,.153],[.251,-.287,.153],[-.172,-.044,.153],[-.172,-.546,.153]],.049,5);break
 case 'guide':
   theme(7,[.293,-.415,-.052],.31,3)
   for(let i=0;i<3;i++){part=i;ring([0,0,.152*i-.16],.831,.065,markColors[i])}
   for(let i=0;i<16;i++)ball([.708*cos(i*PI/8),.708*sin(i*PI/8),0],i%4?.027:.054,1)
   for(const s of [-1,1])thread(t=>[s*.438*t,s*.611*t,.09],t=>.226*(1-t),s>0?2:0,.8)
   ball([0,0,.241],.093,5);break
 default:throw Error('Unknown sculpture '+key)
 }


 const count=lite?57000:113000,sum=shapes.reduce((n,s)=>n+s[0],0)
 for(const [weight,emit,id] of shapes){
   part=id
   for(let j=0,n=round(count*weight/sum);j<n;j++)emit()
 }
 let l=10,b=10,r=-10,t=-10
 for(let i=0;i<data.length;i+=8)if(data[i+5]>=2.6&&data[i+5]<=4.45){
   l=min(l,data[i]);r=max(r,data[i]);b=min(b,data[i+1]);t=max(t,data[i+1])
 }
 const mag=min(968/(r-l),804/(t-b)),x0=(l+r)/2,y0=(b+t)/2
 const steps=lite?390:560,slices=steps*3,stride=14
 const sweep=new Float64Array(2048)
 const slot=x=>max(0,min(2047,floor(1024+1.5*x)))
 for(let i=0;i<data.length;i+=8)sweep[slot((data[i]-x0)*mag)]++
 for(let i=1;i<sweep.length;i++)sweep[i]+=sweep[i-1]
 const points=new Float32Array(data.length/8*stride)
 for(let i=0,j=0;i<data.length;i+=8,j+=stride){
   const u=rnd()*2-1,v=noise()
   points[j]=(data[i]-x0)*mag
   points[j+1]=(y0-data[i+1])*mag
   points[j+2]=data[i+2]*mag
   points[j+3]=data[i+3]
   points[j+4]=data[i+4]-.091
   points[j+5]=data[i+5]
   points[j+6]=data[i+6]
   points[j+7]=data[i+7]
   // Rank by screen position so the subject unwinds in strands without
   // folding the entire point cloud through its center.
   const rank=sweep[slot(points[j])]/sweep[2047]
   const band=floor(rnd()*3)
   points[j+8]=steps*band+min(steps-1,floor(rank*steps))
   points[j+9]=u
   points[j+10]=v
   points[j+11]=noise()
   points[j+12]=noise()
   points[j+13]=.11*cos(u*27)+.064*sin(43*u)
 }
 data.length=0
 const wave=new Float32Array(slices*9)
 const motif=[3,0,2,1,3,0,1,2][family]
 let zbuf
 return function frame(out,w,h,time,mx=0,my=0,pressure=0){
   if(!zbuf||zbuf.length!==out.length)zbuf=new Int16Array(out.length)
   zbuf.fill(-32000);out.fill(0)
   const phase=tau*time/10.8,ay=sin(phase)*pitch+mx*.31,ax=.081*sin(phase*2)+my*.19
   const ca=cos(ay),sa=sin(ay),cb=cos(ax),sb=sin(ax),scale=w/1260
   const pulse=sin(phase*2),arc=.13+sin(phase+family)*.23
   // A continuous three-band current. Each grain always returns to its own surface.
   for(let k=0,j=0;k<slices;k++,j+=9){
     const band=floor(k/steps),u=2*((k%steps+.5)/steps)-1
     const a=u*(3.31+.118*family)+phase*2+band*(1.17+family*.091)+variant*.57
     const bend=cos(a),high=sin(a),roll=u*3.2+phase*2+band*1.34
     const edge=1-u*u,wide=(41+edge*89)*(1+.16*cos(2*a))
     wave[j]=547*u+47*bend
     wave[j+1]=(137+31*cos(phase))*high+u*167*arc+(band-1)*71+58*sin(2*a+phase)*edge
     wave[j+2]=189*bend+34*sin(roll)
     wave[j+3]=wide*cos(roll)
     wave[j+4]=wide*sin(roll)
     wave[j+5]=.515+.16*sin(a+roll)+.085*cos(2*a)+.087*high
     wave[j+6]=smooth(.77,1,abs(u))
     wave[j+7]=[0,1,2][band]
     wave[j+8]=.159*sin(phase*3+4*u)
     if(motif){
       const f=PI*u,v=phase*2+band*tau/3+variant*.74
       const theta=f+PI*.5,warp=sin(f*3+v),fold=cos(f*3+v)
       const alpha=cos(theta),beta=sin(theta)
       if(motif===1){
         // A continuous figure eight, with the near and far crossings separated in depth.
         wave[j]=(425+52*warp)*alpha
         wave[j+1]=210*sin(2*theta)+76*fold+88*alpha*sin(phase*2)
         wave[j+2]=194*beta+61*warp
       }else if(motif===2){
         // Three tilted orbital planes with a soft twist.
         const angle=band*1.03+v*.25,dx=alpha*422,dy=beta*(143+46*warp)
         wave[j]=cos(angle)*dx+sin(angle)*dy
         wave[j+1]=.897*(cos(angle)*dy-sin(angle)*dx)
         wave[j+2]=beta*215+122*fold
       }else{
         const radius=274+103*warp
         wave[j]=1.24*radius*alpha
         wave[j+1]=.99*radius*beta
         wave[j+2]=177*fold+70*beta
       }
       wave[j+3]=67*cos(f*2+v)
       wave[j+4]=82*sin(f*2+v)
       wave[j+5]=.54+.18*fold+.08*beta
       wave[j+6]=0
       wave[j+8]=59*alpha
     }
   }
   const sway=sin(phase)*15,shine=sin(phase*2)*600
   for(let i=0;i<points.length;i+=stride){
     const x=points[i],y=points[i+1],z=points[i+2],seed=points[i+6],id=points[i+7]
     const u=points[i+9],s=points[i+8]*9
     const lag=.00166*x+.22*seed+.06*points[i+12]+.31*(wave[s+7]-1)
     const m=smooth(2.71,4.01,time-lag)*(1-smooth(6.57,8.01,time-lag))
     const q=1-m,scatter=4*m*q
     if(m*wave[s+6]>.99*seed)continue
     const nx=x*ca+z*sa,nz=z*ca-x*sa
     const expand=flourish===1?1+.008*(id+1)*pulse:1
     const bob=flourish===2?14*sin(phase*2+.72*id):flourish===3?id*9*pulse:0
     const dx=shine-x+.33*y
     const size=9+wave[s+6]*58+(seed>.94?44:0)
     let X=q*nx*expand+m*(wave[s]+points[i+10]*size+u*(motif?wave[s+8]:wave[s+3]*arc))+scatter*(points[i+10]*26+wave[s+3])
     let Y=q*((y*cb-nz*sb)*expand+sway+bob)+m*(wave[s+1]+u*wave[s+3]+size*points[i+11])+scatter*(points[i+11]*33+wave[s+4]*1.22)
     let Z=q*(nz*cb+y*sb)+m*(wave[s+2]+u*wave[s+4])+scatter*(points[i+12]*57+wave[s+2])
     let tone=q*(points[i+4]+.175*max(0,1-dx*dx/5000)+.078*pulse*nx/300)+m*(wave[s+5]+.18*u+.17*points[i+12]+points[i+13]+(motif?0:wave[s+8]))
     const perspective=1/(1-Z*.000275)
     X*=perspective;Y*=perspective
     if(pressure>.001){
       const a=X-mx*630,b=Y-my*510,d=a*a+b*b
       if(d<40500){
         const force=(1-d/40500)**2*pressure,angle=29*seed+phase*8+4*force
         X+=cos(angle)*force*(67+204*seed);Y+=sin(angle)*force*(67+204*seed)
         Z+=134*force;tone+=.32*force
       }
     }
     const edge=max(abs(X)/630,abs(Y)/510)
     if(edge>.854&&seed<smooth(.854,.996,edge))continue
     const xx=floor(w*.5+X*scale),yy=floor(h*.5+Y*scale)
     if(xx<4||xx>=w-4||yy<4||yy>=h-4)continue
     const idx=yy*w+xx,depth=Z*3|0
     if(depth<zbuf[idx])continue
     const radius=points[i+5]*perspective*scale*(lite?1.41:1)*(1-.2*m)
     const rad=radius>3.19?2:radius>1.46?1:0
     const color=ramps[m>seed?wave[s+7]:points[i+3]][min(255,max(0,tone*255|0))]
     for(let dy=-rad;dy<=rad;dy++){
       const len=rad&&abs(dy)===rad?rad-1:rad,base=idx+w*dy
       for(let j=base-len;j<=base+len;j++)if(depth>=zbuf[j]){zbuf[j]=depth;out[j]=color}
     }
   }
 }
}
if(typeof module==='object')module.exports=buildForm
