(()=>{
 'use strict'
 const $=s=>document.querySelector(s)
 const form=$('#project'),field=$('#your-message')
 if(!form||!field)return
 // Make the exact note visible and editable. Existing text always wins.
 let generated=''
 const draft=window.draftProject=text=>{
   const original=field.value.trim()
   const next=original===generated||!original?text:original.includes(text.trim())?field.value:original+'\n\n'+text
   if(next.length>field.maxLength){field.setCustomValidity('Shorten your existing message before adding a note.');field.reportValidity();return}
   generated=next.trim()===text.trim()?text.trim():''
   field.value=next
   field.dispatchEvent(new Event('input',{bubbles:true}))
   field.focus({preventScroll:true})
   field.setSelectionRange(next.length,next.length)
   field.scrollIntoView({block:'center'})
 }
 const example=$('[data-example]')
 if(example)example.addEventListener('click',event=>{
   event.preventDefault();event.stopPropagation()
   draft('I’d like to discuss '+$('h1').textContent+'. This example is close to my situation: “'+$('.pilot h2').textContent+'” ')
 })
 if(document.body.dataset.view==='contact'){
  const choices={workstation:'a local AI workstation',training:'training for my team',quickbooks:'QuickBooks Online',website:'a website project',automation:'automating a task',security:'a security review'}
  const key=new URLSearchParams(location.search).get('topic')
  if(Object.hasOwn(choices,key)&&!field.value){
    field.value='I’d like to discuss '+choices[key]+'. '
    form.elements.topic.value=choices[key]
  }
 }
 const planner=$('#plan')
 if(planner){
  const add=$('[data-build]')
  const workloads=[
   'Try a typical document and a question you can check. Measure answer quality and how long the response takes.',
   'Use a sample coding task. Test how much of the project fits at once and how quickly suggestions arrive.',
   'Pick a sample file and output size. Measure the memory needed and how long a finished image or clip takes.',
   'Choose a batch size and a deadline. Check the full run time and how failed items are reported.'
  ]
  let request=''
  function refresh(){
   const values=new FormData(planner),team=values.get('team'),work=values.get('work'),existing=values.get('equipment')==='existing'
   const index=name=>Array.from(planner.elements[name]).findIndex(el=>el.checked)
   $('.spec-result h3').textContent=existing?'Check your computer first.':['One desk.','A shared workstation.','Concurrent access.'][index('team')]
   $('#plan-outcome').textContent=['','Plan individual logins and file access. ','Test simultaneous requests at your busiest hour. '][index('team')]+workloads[index('work')]
   $('#plan-scope').textContent=existing?'We’ll scope a test of your current machine. If an upgrade is necessary, we can quote it separately.':'Parts, assembly and a test with your workload. Setup, training and ongoing support are priced separately.'
   request=(existing?'I’d like to check my existing computer for local AI':'Please quote a local AI workstation')+' for '+team+'. The main use is '+work+'. '+(existing?'Can we test it before deciding on an upgrade?':'Please include a workload test and list support options separately.')
  }
  planner.hidden=add.hidden=false
  planner.addEventListener('change',refresh)
  planner.addEventListener('submit',e=>e.preventDefault())
  add.addEventListener('click',()=>draft(request))
  refresh()
 }
 // Move keyboard focus to the destination after mobile navigation opens.
 const mobile=$('#navswitch')
 mobile.addEventListener('click',()=>{
   if(mobile.getAttribute('aria-expanded')==='true')$('#primary summary')?.focus({preventScroll:true})
 })
})()
