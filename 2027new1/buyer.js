(()=>{
 'use strict'
 const $=s=>document.querySelector(s)
 const form=$('#project'),field=$('#your-message')
 if(!form||!field)return
 // The entry point travels only in a submitted form. Never log field contents.
 let generated='',entry=''
 form.addEventListener('formdata',event=>event.formData.set('request_path',entry||'Direct form'))
 const review=document.createElement('p')
 review.className='draft-note'
 review.hidden=true
 review.textContent='Review your message below. You can edit it before sending.'
 form.prepend(review)
 const recap=$('.rate-recap')
 const title=$('#inquiry-title'),lead=$('.reach-lead')
 const regular=recap?[title.textContent,lead.textContent,recap.dataset.default]:null
 function syncRequest(){
   if(!regular)return
   const custom=entry==='Custom quote'
   const [heading,help,terms]=custom?['Tell us about your project.','What would you like to do? Mention the tools you use today and what needs to change.','Free first conversation · Custom work by quote']:regular
   title.textContent=heading;lead.textContent=help;recap.textContent=terms
 }
 const clearDraft=()=>{generated=entry='';review.hidden=true;syncRequest()}
 form.addEventListener('reset',clearDraft)
 field.addEventListener('input',()=>{if(!field.value.trim())clearDraft()})
 const entryPoints={'[data-estimate]':'Time estimate','[data-use]':'Exercise','.score-link':'Quiz results','.no-match a,.find-submit[href="#inquiry"]':'Service search','header a[href="#inquiry"]':'Header'}
 document.addEventListener('click',event=>{
   if(entry||field.value.trim())return
   for(const [selector,which] of Object.entries(entryPoints)){
     if(event.target.closest(selector)){entry=which;break}
   }
 },true)
 const draft=window.draftProject=(text,path,keepExisting=false)=>{
   if(field.readOnly)return
   const original=field.value
   const replace=generated&&original.includes(generated)
   const append=original.trim()&&!original.includes(text.trim())&&!keepExisting
   const next=!original.trim()?text:replace?original.replace(generated,()=>text):append?original.trimEnd()+'\n\n'+text:original
   if(next.length>field.maxLength){field.setCustomValidity('Shorten your existing message before adding a note.');field.reportValidity();return}
   if(next!==original){
     generated=text.trim()
   }
   if(path)entry=path
   field.value=next
   field.dispatchEvent(new Event('input',{bubbles:true}))
   syncRequest()
   review.hidden=false
   // Keep name, email and the editable draft in view without opening the phone keyboard.
   form.tabIndex=-1
   form.focus({preventScroll:true})
   form.scrollIntoView({block:'start'})
 }
 const starter=$('[data-request]')
 $('[data-custom]')?.addEventListener('click',e=>{
   e.preventDefault();e.stopPropagation()
   draft(e.currentTarget.dataset.custom+' ','Custom quote',true)
 })
 if(starter)starter.addEventListener('click',event=>{
   event.preventDefault();event.stopPropagation()
   draft(starter.dataset.request+' ','Service button',true)
 })
 const example=$('[data-example]')
 if(example)example.addEventListener('click',event=>{
   event.preventDefault();event.stopPropagation()
   draft(example.dataset.example||'I’d like to discuss '+$('h1').textContent+'. This example is close to my situation: “'+$('.pilot h2').textContent+'” ','Service example')
 })
 if(document.body.dataset.view==='contact'){
  const choices={workstation:'a local AI workstation',training:'training for my team',quickbooks:'QuickBooks Online',website:'a website project',automation:'automating a task',security:'a security review'}
  const key=new URLSearchParams(location.search).get('topic')
  if(Object.hasOwn(choices,key)&&!field.value){
    field.value='I’d like to discuss '+choices[key]+'. '
    form.elements.topic.value=choices[key]
    entry='Topic link'
  }
 }
 const planner=$('#plan')
 if(planner){
  const add=$('[data-build]')
  const workloads=[
   'Check answer quality and response time on a document you know.',
   'Check how much of your project fits at once and how quickly suggestions arrive.',
   'Check how much memory the job uses and how long each export takes.',
   'Check the full run time and whether failed items are easy to find.'
  ]
  const tests=['Answer a question using a sample document','Make a change in a sample project and run its tests','Render a sample at your target resolution','Process a sample batch against a deadline']
  let request=''
  function refresh(){
   const values=new FormData(planner),team=values.get('team'),work=values.get('work'),existing=values.get('equipment')==='existing'
   const index=name=>Array.from(planner.elements[name]).findIndex(el=>el.checked)
   $('.spec-result h3').textContent=existing?'Check your computer first.':['One desk.','A shared workstation.','Concurrent access.'][index('team')]
   $('#plan-outcome').textContent=['','Plan individual logins and file access. ','Test simultaneous requests at your busiest hour. '][index('team')]+workloads[index('work')]
   $('#plan-kind').textContent=existing?'Review':'Build'
   $('#plan-scope').textContent=(existing?'Current hardware':'Parts and assembly')+' for '+team
   $('#plan-check').textContent=tests[index('work')]
   $('#plan-options').textContent=existing?'Any upgrades quoted separately':'Setup, training and support priced separately'
   request=(existing?'I’d like to check my existing computer for local AI':'Please quote a local AI workstation')+' for '+team+'. The main use is '+work+'. '+(existing?'Can we test it before deciding on an upgrade?':'Please include a workload test and list support options separately.')
  }
  planner.hidden=add.hidden=false
  planner.addEventListener('change',refresh)
  planner.addEventListener('submit',e=>e.preventDefault())
  add.addEventListener('click',()=>draft(request,'Workstation planner'))
  $('[data-quote]')?.addEventListener('click',e=>{
    e.preventDefault();e.stopPropagation()
    draft(request,'Workstation quote')
  })
  window.addEventListener('pageshow',refresh)
  refresh()
 }
 // Move keyboard focus to the destination after mobile navigation opens.
 const mobile=$('#navswitch')
 mobile.addEventListener('click',()=>{
   if(mobile.getAttribute('aria-expanded')==='true')$('#primary summary')?.focus({preventScroll:true})
 })
})()
