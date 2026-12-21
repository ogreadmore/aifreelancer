(()=>{
'use strict';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const icon=(id='north')=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';

const header=$('header'),toggle=$('#navswitch'),menus=all('#primary details');
function sync(){
 const expanded=header.classList.contains('open')||menus.some(d=>d.open);
 if(!expanded){window.startFlight?.();window.repaintFlight?.()}
}
function menu(open){
 header.classList.toggle('open',open);
 toggle.setAttribute('aria-expanded',String(open));
 if(!open)menus.forEach(d=>d.open=false);
 sync();
}
window.closeNavigation=()=>menu(false);
toggle.onclick=()=>menu(!header.classList.contains('open'));
menus.forEach(d=>d.ontoggle=()=>{
 if(d.open)menus.forEach(other=>{if(other!==d)other.open=false});
 sync();
});
document.addEventListener('pointerdown',e=>{if(!header.contains(e.target)&&header.matches('.open,:has([open])'))menu(false)});
header.addEventListener('focusout',e=>{if(e.relatedTarget&&!header.contains(e.relatedTarget))menu(false)});
window.addEventListener('resize',()=>{if(innerWidth>930 && header.classList.contains('open'))menu(false)});
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape')return;
 const opened=menus.find(d=>d.open);
 if(opened){opened.open=false;opened.querySelector('summary').focus();return}
 if(header.classList.contains('open')){toggle.focus();menu(false)}
});
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="#"]');if(!a)return;
 menu(false);window.stopTour?.();
 const target=document.getElementById(a.hash.slice(1));
 if(target){target.tabIndex=-1;target.focus({preventScroll:true})}
});
const form=$('#project');
if(form){
 const {name:sender,message,topic}=form.elements;
 const status=form.querySelector('[role=status]');
 const send=form.querySelector('button[type=submit]');
 const caption=send.querySelector('span');
 if(document.body.dataset.view==='contact'){
   const interest=new URLSearchParams(location.search).get('topic')?.trim();
   if(interest && interest.length<=110 && !/[\r\n]/.test(interest)){
     topic.value=interest;
     if(!message.value)message.value='I’d like to discuss '+interest+'. ';
   }
 }
 for(const field of [sender,message]){
   field.addEventListener('input',()=>field.setCustomValidity(''));
 }
 form.addEventListener('input',()=>{
   if(!send.disabled){status.textContent='';delete status.dataset.state}
 });
 form.addEventListener('submit',async e=>{
   if(send.disabled){e.preventDefault();return}
   for(const [field,note] of [[sender,'Please enter your name.'],[message,'Please include a message.']]){
     if(!field.value.trim()){
       e.preventDefault();field.setCustomValidity(note);field.reportValidity();return
     }
   }
   // Preserve the native Formspree submission for a local file preview.
   if(location.protocol==='file:')return;
   e.preventDefault();
   const payload=new FormData(form);
   const fields=[sender,form.elements.email,message];
   send.disabled=true;caption.textContent='Sending…';
   fields.forEach(field=>field.readOnly=true);
   status.textContent='';delete status.dataset.state;
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),20000);
   try{
     const result=await fetch(form.action,{method:'POST',body:payload,headers:{Accept:'application/json'},signal:controller.signal});
     if(!result.ok)throw Error('Delivery not confirmed');
     form.reset();
     status.dataset.state='success';status.textContent='Thanks! Your message is on its way to AI Freelancer.';
   }catch{
     status.dataset.state='error';
     const link=document.createElement('a');
     link.href='mailto:taylor@aifreelancer.co';link.textContent='Email us';
     status.replaceChildren('We couldn’t confirm delivery. Your message is still here. ',link,' or try again.');
   }finally{
     clearTimeout(timer);send.disabled=false;caption.textContent='Send message';
     fields.forEach(field=>field.readOnly=false);
     const box=send.getBoundingClientRect();
     if(box.bottom>0&&box.top<innerHeight)status.scrollIntoView({block:'nearest',behavior:'instant'})
   }
 });
}

if($('.time-result')){
   const count=document.querySelector('[name=jobs]'),minutes=document.querySelector('[name=mins]');
  count.oninput=minutes.oninput=()=>{
   const sum=count.valueAsNumber*minutes.valueAsNumber, h=Math.floor(sum/60),m=sum%60;
   $('#frequency').textContent=count.value;$('#duration').textContent=minutes.value;
   $('.time-result').textContent=[h?h+(h===1?' hour':' hours'):'',m?m+' min':''].filter(Boolean).join(' ')+' a week';
   $('#annual').textContent='That’s '+Number((sum*50/60).toFixed(1)).toLocaleString('en-US')+' hours over 50 working weeks.'
  }
}
})();
