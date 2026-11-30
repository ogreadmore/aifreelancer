(() => {
  const header=document.querySelector('.mast');
  const nav=document.querySelector('#primary');
  const toggle=document.querySelector('.nav-toggle');
  const menus=[...nav.querySelectorAll('details')];
  function closeMenus(except) {
    for(const menu of menus)if(menu!==except)menu.open=false;
  }
  function closeNav() {
    closeMenus();
    nav.removeAttribute('data-open');
    toggle.setAttribute('aria-expanded','false');
  }
  document.documentElement.classList.add('nav-ready');
  toggle.hidden=false;
  toggle.addEventListener('click',()=>{
    if(nav.hasAttribute('data-open'))closeNav();
    else{nav.setAttribute('data-open','');toggle.setAttribute('aria-expanded','true');}
  });
  for(const menu of menus)menu.addEventListener('toggle',()=>{if(menu.open)closeMenus(menu);});
  document.addEventListener('pointerdown',e=>{if(!header.contains(e.target))closeNav();});
  header.addEventListener('focusout',e=>{if(e.relatedTarget&&!header.contains(e.relatedTarget))closeNav();});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    const menu=menus.find(m=>m.open);
    if(menu){menu.open=false;menu.querySelector('summary').focus();}
    else if(nav.hasAttribute('data-open')){closeNav();toggle.focus();}
  });
  header.addEventListener('click',e=>{if(e.target.closest('a'))closeNav();});
  window.matchMedia('(max-width:800px)').addEventListener('change',closeNav);

  const film=document.querySelector('#intro-film');
  if(film){
    const play=film.querySelector('[data-intro]'), fallback=film.querySelector('.video-fallback');
    const onDisk=location.protocol==='file:';
    play.hidden=onDisk;fallback.hidden=!onDisk;
    function openFilm(){
      if(film.querySelector('iframe'))return;
      const frame=document.createElement('iframe');
      frame.title='Meet Taylor · AI Freelancer introduction';
      frame.src='https://www.youtube-nocookie.com/embed/Hx7hXZxoXz4?autoplay=1';
      frame.allow='autoplay; encrypted-media; picture-in-picture';frame.allowFullscreen=true;
      frame.referrerPolicy='strict-origin-when-cross-origin';
      film.insertBefore(frame,play);play.hidden=true;fallback.hidden=false;
      fallback.classList.remove('film-card');fallback.textContent='Watch the introduction on YouTube';
      film.classList.add('has-player');
    }
    play.addEventListener('click',openFilm);
    if(!onDisk)document.querySelector('.watch')?.addEventListener('click',openFilm);
  }
  const form=document.querySelector('#inquiry');
  if(!form)return;
  const message=form.elements.message;
  const query=new URLSearchParams(location.search);
  const prompts={question:'My question for AI Answers is ',climate:'I’d like to hear when the Climate Giving Guide is available.'};
  const topic=query.get('topic');
  if(Object.hasOwn(prompts,topic) && !message.value)message.value=prompts[topic];
  const inquiries={
    'climate-report':['Climate Giving monthly report','What would you like to know about the first issue?'],
    workstation:['Workstation build quote','What would you like to run?'],
    'system-support':['Local AI setup & support','Which system do you own, and what would you like help with?'],
    'critical-thinking':['AI & Critical Thinking courses','Which course or team challenge would you like to discuss?'],
    hosted:['Hosted AI access','Which model or workload would you like to run on our server?'],
    'security-package':['AI access review package','Which AI tools would you like reviewed?']
  };
  if(Object.hasOwn(inquiries,topic)){
    const [name,prompt]=inquiries[topic];
    document.getElementById('message-label').firstChild.textContent=prompt;
    const type=document.createElement('input');
    type.type='hidden';type.name='inquiry_type';type.value=name;form.append(type);
    const caption=document.createElement('p');caption.className='inquiry-topic';caption.textContent=name;
    form.prepend(caption);
  }
  if (topic==='critical-thinking' && query.has('course') && !message.value) {
    const course=query.get('course');
    if(course.length<=100)message.value='I’m interested in '+course+'. ';
  }
  const slug=query.get('service');
  if(slug && /^[a-z-]+$/.test(slug)){
    const offering=[...nav.querySelectorAll('a')].find(a=>a.getAttribute('href')?.endsWith('/'+slug+'.html'));
    if(offering)message.value='I’d like to discuss '+offering.textContent+'. ';
  }
  // Local file previews use the form provider's native confirmation page.
  // On a web origin, show its confirmed response in place.
  if(location.protocol==='file:')return;
  const status=form.querySelector('[role=status]'),submit=form.querySelector('[type=submit]');
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(submit.disabled)return;
    submit.disabled=true;status.textContent='Sending…';
    try{
      const response=await fetch(form.action,{method:'POST',body:new FormData(form),headers:{Accept:'application/json'}});
      if(!response.ok)throw new Error('Submission failed');
      status.textContent='Thanks. Your inquiry has been sent to Taylor.';form.reset();
    }catch{
      status.replaceChildren('Couldn’t confirm delivery. Your message is still here. ');
      const a=document.createElement('a');a.href='mailto:taylor@aifreelancer.co';a.textContent='Email Taylor directly';status.append(a);
    }finally{submit.disabled=false;}
  });
})();
