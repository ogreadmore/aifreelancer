(()=>{
'use strict';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const icon=(id='north')=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const go=(slug,name,cls='row')=>'<a class="'+cls+'" href="'+(slug.startsWith("https://")?slug:"#"+slug)+'">'+name+icon()+'</a>';
const request=(name,label='Talk to Taylor')=>'<a class="link-pill dark" href="#contact" data-interest="'+name+'">'+label+icon()+'</a>';
const info=(title,copy)=>'<h3>'+title+'</h3><p>'+copy+'</p>';
const actions=(items)=>'<div class="actions">'+items+'</div>';
const topics=[
 ['hardware','Local AI workstations','Planned builds','A computer built for the models you want to run. You own the hardware. I assemble it, set it up, and test it on an example of your work.',[
  ['A workstation for one','Start with the model, document size, and response time you need at your desk.'],
  ['A shared system','Plan for the number of teammates who need to run jobs at the same time, and decide which tools should reach the machine.'],
  ['What’s included in a quote','You get a proposed parts list, assembly cost, and a test we agree on before ordering. Setup, integration, and ongoing support are available separately.']]],
 ['courses','AI & Critical Thinking','Courses in development','Practice deciding when to trust an answer, when to check it, and when to make the call yourself.',[
  ['Can you trust this answer?','Separate claims from evidence, check a citation, and spot an answer that sounds more certain than the source allows.'],
  ['A second opinion','Use a model to challenge a decision and bring the strongest objections back to your team.'],
  ['Who gets the final say?','Agree on the places where an AI assistant can prepare work and where it needs a person to approve the next step.']]],
 ['security','Security & IT packages','Proposed packages','Get a written review of the AI tools people already use at your business.',[
  ['AI access review','Choose the tools and accounts in scope. I’ll map the information they can reach and the tasks they can take on.'],
  ['A practical handoff','You receive a list of priorities and a walkthrough with your team. We can quote any changes separately.']]],
 ['hosted','Hosted AI access','Planned','Run models on a managed server without buying a workstation. Model options, capacity, data handling, and prices are still in development.',[
  ['Help shape the offering','Tell me the model you need, the typical size of a request, and how many people would share it.']]],
 ['gateway','Safe Action Gateway','Windows preview','A checkpoint for AI assistants that can act on your behalf.',[
  ['Review before sending','See the proposed action and its destination before you approve it.'],
  ['Try it with your team','Ask about a local Windows demonstration, setup, and support for your workflow.']]],
 ['climate','Climate Giving','In development','A planned monthly report about the potential climate impact of political giving.',[
  ['Monthly research','The report would compare candidates and campaigns, explain the evidence behind each assessment, and label uncertainty.'],
  ['Giving tools','This preview takes no payments or contributions. You can ask to hear when the first report is ready.']]]
];
const pages={};
const panel=(slug,label,title,body,film=false)=>{pages[slug]={label,title,body,film}};
const groupLinks=[];
for(const g of window.catalog){
 const items=[];
 for(const [slug,title,lead,body] of g.services){
   items.push(go(slug,title));
   panel(slug,g.name,title,'<p>'+lead+'</p><p>'+body+'</p>'+actions(request(title)+go(g.icon==='security'?'it':g.icon,'Related services','simple')))
 }
 const key=g.icon==='security'?'it':g.icon;
 groupLinks.push(go(key,g.name));
 $('#categories').insertAdjacentHTML('beforeend','<a href="#'+key+'"><small>0'+groupLinks.length+'</small><div><strong>'+g.name+'</strong><p>'+g.line+'</p></div>'+icon()+'</a>');
 panel(key,'Services',g.name,'<p>'+g.line+'</p>'+items.join('')+actions(go('process','Pricing & process','simple')))
}
$('#service-nav').innerHTML=groupLinks.join('')+go('process','Pricing & process')+go('services','All services','all');
$('#product-nav').innerHTML=topics.map(t=>go(t[0],t[1])).join('')+go('local-ai-setup-support','System support')+go('products','All products','all');
function object(j){
 let paths='';
 for(let i=0;i<29;i++){
  const v=i/28,t=i*4.7;
  if(j===0)paths+='<rect x="'+(20+69*v)+'" y="'+(10+62*v)+'" width="97" height="100" rx="17" fill="#7947e2" stroke="#dcd0ff" stroke-width="1.45" transform="rotate(-19 100 100)"/>';
  if(j===1)paths+='<ellipse cx="100" cy="100" rx="85" ry="'+(25+14*v)+'" transform="rotate('+t*1.3+' 100 100)" stroke="#063179" stroke-width="1.55"/>';
  if(j===2)paths+='<path d="M100 18 169 43Q170 131 100 178Q30 131 31 43Z" transform="translate(100 100) scale('+(1-v*.94)+') rotate('+(v*96)+') translate(-100 -100)" stroke="#41137a" stroke-width="1.8"/>';
 }
 return '<svg class="object" viewBox="0 0 200 200" aria-hidden="true">'+paths+'</svg>';
}
function timePanel(){
 return '<p>Try an example from your week. Set how often you repeat a task and how many minutes you could save each time.</p><label>Tasks per week &nbsp; <output id="frequency">20</output><input name="jobs" value="20" min="1" max="100" type="range"></label><label>Minutes saved per task &nbsp; <output id="duration">15</output><input name="mins" value="15" min="1" max="60" type="range"></label><p class="time-result" aria-live="polite">5 hours a week</p><p id="annual">That’s 250 hours over 50 working weeks.</p>'+actions(request('Workflow automation','Discuss this task'))
}
for(const [j,[slug,name,status,lead,list]] of topics.entries()){
 $('#shelf').insertAdjacentHTML('beforeend','<a href="#'+slug+'"><h3>'+name+'</h3><small>'+status+'</small><svg class="corner"><use href="#north"/></svg>'+(j<3?object(j):'')+'</a>');
 const other={hardware:go('local-ai-setup-support','System support','simple'),climate:go('guide','Read the guide','simple'),gateway:go('gateway-setup','Setup & support','simple')};
 panel(slug,'Products / '+status,name,'<p>'+lead+'</p>'+list.map(([n,p])=>info(n,p)).join('')+actions(request(name,slug==='hardware'?'Request a quote':'Ask about this')+(other[slug]||'')));
}
panel('time','Automation / estimate','What’s your time worth?',timePanel());
panel('medica','Client work / Shopify','Medica Veterinary','<img src="media/medica.webp" alt="The Medica storefront and product photography">'+info('The problem','Customers bought their equine care products in person. A repeat order meant another trip to the veterinary practice.')+info('The work','I built a Shopify store, created AI product photography for the catalog, and set up a way for customers to order from home. The store went live in one month.')+info('After launch','Medica reported double the sales and a 500% increase in site traffic.')+actions(request('E-commerce','Discuss a store')+go('shopify','Shopify services','simple')));
panel('process','Working together','Pricing & process',info('01 / Talk it through','The first conversation is free. Bring one task or a customer experience you want to improve. We’ll decide whether there’s a project worth doing.')+info('02 / Agree on a price','I’ll outline the work, timeline, and a way to measure the result. You approve a project-specific quote before work begins.')+info('03 / Build and test','We’ll try the solution together using a real example. I’ll walk your team through the finished work and explain your support options.')+actions(request('a project','Start a conversation')));
panel('answer','AI Answers / Pilot','When should an AI agent ask before it acts?','<video controls playsinline preload="metadata" poster="media/agent-review.jpg" src="media/agent-review.mp4"><track default label="English" kind="captions" srclang="en" src="media/agent-review.vtt"></video><p>I asked an AI assistant for help with an application. It submitted the form before I’d seen the answers. I couldn’t verify some of what it had written.</p><p>For a customer email or a vendor form, have the assistant prepare a draft and identify where it will go. Read the final version and approve the specific action before it sends.</p><p><small>The software screens in the video are dramatizations.</small></p>'+actions(request('a question for AI Answers','Suggest a question')),true);
panel('meanwhile','From the studio','Meanwhile in AI','<p>My weekly look at what I’m building at AI Freelancer, the decisions behind it, and what I’m learning along the way.</p><p>Follow the studio for new episodes and written editions.</p>'+actions(go('https://www.youtube.com/@aifreelancerco','YouTube','link-pill dark')+go('https://aifreelancer.substack.com/','Substack','simple')));
panel('guide','Resources / Field guide','Climate giving',info('What can the office change?','Find one specific decision the office controls. Look for public records, a budget, or a vote that can verify the claim.')+info('What would a contribution change?','Separate a campaign’s chances of winning from the likelihood that another dollar affects the outcome. Ask what evidence would change your mind.')+info('What remains uncertain?','Note gaps in the data and the date of each source. Review the assessment as conditions change.')+actions(go('climate','About the planned report','simple')));

const header=$('header'),toggle=$('#navswitch'),sheet=$('#sheet'),page=$('#page'),menus=all('#primary details');
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
const behavior=()=>window.flying?'smooth':'instant';
function menu(open){
 header.classList.toggle('open',open);toggle.setAttribute('aria-expanded',String(open));
 if(!open)menus.forEach(d=>d.open=false)
}
toggle.onclick=()=>menu(!header.classList.contains('open'));
menus.forEach(d=>d.ontoggle=()=>{if(d.open)menus.forEach(other=>{if(other!==d)other.open=false})});
document.addEventListener('pointerdown',e=>{if(!header.contains(e.target))menu(false)});
header.addEventListener('focusout',e=>{if(e.relatedTarget&&!header.contains(e.relatedTarget))menu(false)});
window.addEventListener('resize',()=>{if(innerWidth>930)menu(false)});
let routeBefore='',trigger=null;
function pop(slug){
 const item=pages[slug];if(!item)return;
 if(!sheet.open)trigger=document.activeElement;
 sheet.classList.toggle('film',item.film);
 page.innerHTML='<p class="kicker"><i></i>'+item.label+'</p><h2 id="sheet-title" tabindex="-1">'+item.title+'</h2>'+item.body;
 if(!sheet.open)sheet.showModal();
 sheet.scrollTop=0;$('#sheet-title').focus({preventScroll:true});
 if(slug==='time'){
  const count=page.querySelector('[name=jobs]'),minutes=page.querySelector('[name=mins]');
  count.oninput=minutes.oninput=()=>{
   const sum=count.valueAsNumber*minutes.valueAsNumber, h=Math.floor(sum/60),m=sum%60;
   $('#frequency').textContent=count.value;$('#duration').textContent=minutes.value;
   $('.time-result').textContent=[h?h+(h===1?' hour':' hours'):'',m?m+' min':''].filter(Boolean).join(' ')+' a week';
   $('#annual').textContent='That’s '+Number((sum*50/60).toFixed(1)).toLocaleString('en-US')+' hours over 50 working weeks.'
  }
 }
}
function dismiss(){
 if(sheet.open)sheet.close();page.replaceChildren();
 if(trigger?.isConnected)trigger.focus({preventScroll:true});
 trigger=null;
}
function close(){
 dismiss();history.replaceState(null,'',location.pathname+location.search+routeBefore)
}
sheet.oncancel=e=>{e.preventDefault();close()};
$('#dismiss').onclick=close;sheet.onclick=e=>{if(e.target===sheet)close()};
function route(slug,push=false){
 if(!Object.hasOwn(pages,slug)&&!document.getElementById(slug))return;
 menu(false);
 if(push){
   if(!sheet.open)routeBefore=location.hash;
   const state='#'+slug;
   if(location.hash!==state)history[sheet.open?'replaceState':'pushState'](null,'',state);
 }
 if(Object.hasOwn(pages,slug)){pop(slug);return}
 dismiss();
 document.getElementById(slug).scrollIntoView({block:'start',behavior:push?behavior():'instant'})
}
document.addEventListener('click',e=>{
 const link=e.target.closest('a[href^="#"],button[data-route]');
 if(!link||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
 const key=link.dataset.route||link.hash.slice(1);e.preventDefault();
 if(link.dataset.interest){
   const box=$('#project textarea');
   if(!box.value||box.value===box.dataset.last){
     box.value=key==='contact'?'I’d like to discuss '+link.dataset.interest+'. ':'';
     box.dataset.last=box.value;
   }
 }
 route(key,true);
});
window.addEventListener('popstate',()=>{
 if(!location.hash){dismiss();return}
 route(location.hash.slice(1))
});
// A single, locally hosted player for both ways into the introduction.
const reel=$('.production'), film=$('#hello'), still=$('.film-cover'), exitFilm=$('.film-close'), backup=$('.backup');
let watching=false,lastStart=0;
// The captions also work in a file:// preview, where Chrome blocks file-to-file text tracks.
if(location.protocol==='file:')film.querySelector('track').src='data:text/vtt;base64,V0VCVlRUCgowMDowMDowMS41MjAgLS0+IDAwOjAwOjA0LjMxOQpIZXksIHRoaXMgaXMgVGF5bG9yIGZyb20gQUkgRnJlZWxhbmNlciwKCjAwOjAwOjA0LjMxOSAtLT4gMDA6MDA6MDcuNDQwCmFuZCBJIGhhdGUgbWFraW5nIHRoZXNlIHZpZGVvcy4KCjAwOjAwOjA3LjQ0MCAtLT4gMDA6MDA6MDkuOTIwClVtLCBpdCdzIHJlYWxseSBoYXJkIHRvIGJlIGdlbnVpbmUKCjAwOjAwOjA5LjkyMCAtLT4gMDA6MDA6MTMuNTk5CmFuZCwgdWgsIG5vdCBiZSBsaWtlIGEgbWFya2V0aW5nIGd1eQphbmQganVzdOKApiBhIHdlaXJkIHZpYmUuCgowMDowMDoxMy41OTkgLS0+IDAwOjAwOjE3LjkyMApVbSwgYnV0IEkgd2FudGVkIHRvIHRlbGwgeW91CmFib3V0IEFJIEZyZWVsYW5jZXIuCgowMDowMDoxNy45MjAgLS0+IDAwOjAwOjIxLjQwMApBSSBGcmVlbGFuY2VyIGlzIG15IGF0dGVtcHQKCjAwOjAwOjIxLjQwMCAtLT4gMDA6MDA6MjQuMDgwCnRvIGhlbHAgdGhlIHdvcmxkIGJlbmVmaXQgZnJvbSBBSS4KCjAwOjAwOjI0LjA4MCAtLT4gMDA6MDA6MjcuMTE5Ck5vdywgcGVyc29uYWxseSBzcGVha2luZywKCjAwOjAwOjI3LjExOSAtLT4gMDA6MDA6MzAuNDAwCkkgdGhpbmsgYWxsIHRoaXMgQUkgc3R1ZmYKaXMgYmVpbmcga2luZCBvZgoKMDA6MDA6MzAuNDAwIC0tPiAwMDowMDozMy44NDAKZm9yY2VkIG9uIHRoZSBwdWJsaWMgYSBiaXQgdG9vIGZhc3QsCgowMDowMDozMy44NDAgLS0+IDAwOjAwOjM3LjEyMAphbmQgSSdtIGhvbmVzdGx5IG5vdCB3aWxkIGFib3V0CmEgbG90IG9mIHRoZXNlIEFJIGNvbXBhbmllcwoKMDA6MDA6MzcuMTIwIC0tPiAwMDowMDo0MC45NjAKYW5kIHRoZSBzb2NpYWwgaW1wYWN0cwp0aGF0IHRoZXkgYXJlIGhhdmluZy4KCjAwOjAwOjQwLjk2MCAtLT4gMDA6MDA6NDQuNjQwCkJ1dCB0aGVyZSBpcyBpbmNyZWRpYmxlIHNjaWVuY2UgaGVyZSwKCjAwOjAwOjQ0LjY0MCAtLT4gMDA6MDA6NDcuNjgwCmFuZCB5b3UgY2FuIGRvIHNvIG11Y2ggZ29vZAp3aXRoIHRoZSBzY2llbmNlLgoKMDA6MDA6NDcuNjgwIC0tPiAwMDowMDo1MC4yNDAKQW5kIEkgcmVhbGx5IHZpZXcgaXQKYXMgbXkgbWlzc2lvbiB0byB0cnkgYW5kCgowMDowMDo1MC4yNDAgLS0+IDAwOjAwOjU0LjI0MApoZWxwIHBlb3BsZSBkaWcgZGVlcCBhbmQgZmluZCB3aGF0IGNhbgpyZWFsbHkgbW92ZSB0aGUgbmVlZGxlIGZvciB0aGVtLgoKMDA6MDA6NTQuMjQwIC0tPiAwMDowMDo1Ny4yNDAKWW91IGtub3csIGl0J3Mgbm90IGVhc3kuClRoZXJlJ3MgYSBtaWxsaW9uIHRoaW5ncyBnb2luZyBvbi4KCjAwOjAwOjU3LjI0MCAtLT4gMDA6MDE6MDEuMjAwCkkgZG9uJ3QgdGhpbmsgdGhlIHdvcmxkIGhhcyBldmVyCmJlZW4gY2hhbmdpbmcgdGhpcyBmYXN0LgoKMDA6MDE6MDEuMjAwIC0tPiAwMDowMTowMy40NDAKSSBkb24ndCB0aGluayBwZW9wbGUgbGlrZSBpdC4KCjAwOjAxOjAzLjQ0MCAtLT4gMDA6MDE6MDYuMjAwCkknbSBnb2luZyB0byBkbyB3aGF0IEkgY2FuCnRvIGhlbHAsIHRob3VnaC4KDQo=';
function finished(){
 const focused=document.activeElement===exitFilm || document.activeElement===film;
 watching=false;
 reel.classList.remove('playing');
 film.pause();film.hidden=true;
 exitFilm.hidden=true;backup.hidden=true;still.hidden=false;
 if(focused)still.focus({preventScroll:true});
}
function playIntro(){
 stop();menu(false);
 if(location.hash!=='#intro')history.pushState(null,'','#intro');
 reel.classList.add('playing');
 if(film.ended)film.currentTime=0;
 if(film.error)film.load();
 watching=true;lastStart=performance.now();still.hidden=true;
 exitFilm.hidden=false;film.hidden=false;backup.hidden=true;
 $('#intro').scrollIntoView({behavior:'instant',block:'start'});
 film.focus({preventScroll:true});
 film.play().catch(e=>{
   if(watching && e.name!=='AbortError' && e.name!=='NotAllowedError')backup.hidden=false;
 })
}
all('[data-play-intro]').forEach(link=>link.onclick=playIntro);
exitFilm.onclick=finished;
film.addEventListener('ended',finished);
film.addEventListener('error',()=>{if(watching)backup.hidden=false});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape' && watching && !document.fullscreenElement && !sheet.open)finished()
});
new IntersectionObserver(([entry])=>{
 if(!entry.isIntersecting && entry.time>=lastStart && watching && !document.fullscreenElement && !document.pictureInPictureElement && !film.webkitDisplayingFullscreen)film.pause()
}).observe(reel);
function fineLines(){
 let d='';
 for(let i=0;i<65;i++){
   const a=i/64;
   d+='<path d="M-18 '+(550+a*188)+' C 245 '+(493+a*328)+' 416 '+(749-a*94)+' 542 '+(465-a*70)+' S '+(735+a*112)+' '+(56+a*85)+' '+(592+a*279)+' -38"/>';
 }
 $('.plumes').innerHTML=d;
}
fineLines();

const form=$('#project');
form.addEventListener('submit',async e=>{
 if(location.protocol==='file:')return;
 e.preventDefault();
 const status=form.querySelector('[role=status]'),send=form.querySelector('button');
 if(send.disabled)return;
 send.disabled=true;status.textContent='Sending…';
 try{
   const r=await fetch(form.action,{method:'POST',body:new FormData(form),headers:{Accept:'application/json'}});
   if(!r.ok)throw Error();
   form.reset();status.textContent='Thanks. Your inquiry is on its way to Taylor.'
 }catch{status.textContent='Couldn’t confirm delivery. Your message is still here. Email Taylor directly.'}
 finally{send.disabled=false}
});

// Map scroll distance to a path with a resting interval around each object.
// Clicking a chapter, dragging the page, and playing the tour share this path.
const home=$('#home'),stopper=$('#control'),nav=all('.timeline button'),beats=all('.beat');
const backdrop=$('#still'),effects=$('#effects'),stage=$('.stage');
let active=-1,span=1,redraw=0,playing=false,elapsed=0,last=0,autoframe=0;
const marks=[0,.309,.613,.92];
const palette=['#faf9f5','#060d23','#180e2b','#fff0eb'];
const labels=['Hummingbird','Planet with orbiting rings','Hourglass','Flower in bloom'];
// The standalone demonstration is an explicit motion preview. Hosted pages
// follow the OS preference until the visitor chooses a mode.
const requestedMotion=new URLSearchParams(location.search).get('motion');
let choice=requestedMotion==='off'?false:requestedMotion==='on'||location.protocol==='file:'?true:null;
let landing;
let enabled=choice??!reduce.matches;
function chooseMotion(value){
 choice=value;
 enabled=value;
 motion();
}
effects.onclick=()=>chooseMotion(!enabled);
function motion(){
 document.documentElement.classList.toggle('no-motion',!enabled);
 window.flying=enabled;
 effects.setAttribute('aria-pressed',String(enabled));
 effects.title=enabled?'Turn off motion':'Turn on motion';
 if(!enabled)stop();
 render();
}
function scrollProgress(){return Math.min(1,Math.max(0,scrollY/span))}
function render(){
 redraw=0;
 const p=scrollProgress();
 let segment=0;
 while(segment<2&&p>marks[segment+1])segment++;
 const step=(p-marks[segment])/(marks[segment+1]-marks[segment]);
 const local=Math.min(1,Math.max(0,(step-.17)/.66));
 const coordinate=segment+local;
 const next=Math.min(3,Math.round(coordinate));
 if(next!==active){
   active=next;
   home.dataset.scene=active;
   for(let i=0;i<4;i++){
     const on=active===i;
     nav[i].toggleAttribute('data-passed',i<active);
     if(on)nav[i].setAttribute('aria-current','step');else nav[i].removeAttribute('aria-current');
     beats[i].classList.toggle('active',on);beats[i].inert=!on;
     beats[i].setAttribute('aria-hidden',String(!on))
   }
   $('#counter').textContent='0'+(active+1);
   home.style.setProperty('--tone',palette[active]);
   home.classList.toggle('night',next===1||next===2);
   header.classList.toggle('night',next===1||next===2);
   backdrop.src='art/still-'+next+'.webp';backdrop.alt=labels[next]+' made of colored particles';

   $('#advance span').textContent=next===3?'Meet Taylor':'Scroll to explore';
   $('#advance').setAttribute('aria-label',next===3?'Meet Taylor':'Next scene');
 }
 const canvas=$('#plume');
 const label=labels[next]+(enabled?'. Drag to turn the sculpture.':'.');
 if(canvas.getAttribute('aria-label')!==label)canvas.setAttribute('aria-label',label);
 header.classList.toggle('solid',scrollY>span+3);
 window.flyTo?.(enabled?coordinate:next);
 clearTimeout(landing);
 if(enabled && local>0 && local<1)landing=setTimeout(()=>window.settleFlight?.(next),220);
}
function resize(){
 span=Math.max(1,home.offsetHeight-stage.offsetHeight);render();
}
function cue(){if(!redraw)redraw=requestAnimationFrame(render)}
function jump(i){
 if(i>3)route('intro',true);
 else window.scrollTo({top:Math.round(marks[Math.max(0,i)]*span),behavior:enabled?'smooth':'instant'});
}
function stop(){
 if(!playing)return;
 playing=false;cancelAnimationFrame(autoframe);last=0;
 stopper.innerHTML=icon('play');stopper.title='Play tour';stopper.setAttribute('aria-label','Play tour');
}
function advance(now){
 if(!playing)return;
 const dt=last?Math.min(100,now-last):0;last=now;elapsed+=dt;
 const scene=Math.floor(elapsed/5900);
 const v=Math.max(0,Math.min(1,(elapsed%5900-2570)/3330));
 if(scene>=3){
   if(elapsed>=21650){stop();return}
   window.scrollTo({top:marks[3]*span,behavior:'instant'})
 }else{
   const p=marks[scene]+(marks[scene+1]-marks[scene])*v;
   window.scrollTo({top:p*span,behavior:'instant'})
 }
 autoframe=requestAnimationFrame(advance)
}
stopper.onclick=()=>{
 if(playing){stop();return}
 if(!enabled)chooseMotion(true);
 if(active===3)window.scrollTo({top:0,behavior:'instant'});
 elapsed=active===3?0:active*5900;playing=true;
 stopper.innerHTML=icon('pause');stopper.title='Pause tour';stopper.setAttribute('aria-label','Pause tour');
 autoframe=requestAnimationFrame(advance)
};
for(const ev of ['wheel','touchmove','pointerdown'])addEventListener(ev,e=>{if(!stopper.contains(e.target))stop()},{passive:true});
nav.forEach((button,n)=>button.onclick=()=>{stop();jump(n)});
$('#advance').onclick=()=>{stop();jump(active+1)};
addEventListener('keydown',e=>{
 if(e.key==='Escape'){menu(false);stop()}
 if(e.target.closest('dialog,input,textarea,select'))return;
 if(['ArrowDown','ArrowUp','PageDown','PageUp','Tab','Home','End'].includes(e.key))stop();
 if(['ArrowRight','ArrowLeft'].includes(e.key)&&scrollY<=span&&!header.classList.contains('open')){
    e.preventDefault();stop();jump(active+(e.key==='ArrowRight'?1:-1));
 }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
addEventListener('resize',resize);addEventListener('scroll',cue,{passive:true});
reduce.addEventListener('change',()=>{if(choice===null){enabled=!reduce.matches;motion()}});
addEventListener('pageshow',resize);
resize();motion();
addEventListener('load',()=>{
 resize();if(location.hash)route(location.hash.slice(1))
});
})();
