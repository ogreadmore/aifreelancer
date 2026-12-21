/* Examples and project planning run locally. Only the contact form's submit action sends data. */
(()=>{
 const area=document.querySelector('#your-message'), form=document.querySelector('#inquiry')
 function add(text){
   if(!area.value.includes(text)){
     const original=area.value.trimEnd()
     const next=(original?original+'\n\n':'')+text
     if(next.length<=area.maxLength){area.value=next;area.dispatchEvent(new Event('input',{bubbles:true}))}
     else{area.setCustomValidity('There’s no room to add this note. Shorten the message and try again.');area.reportValidity();return}
   }
   form.scrollIntoView({block:'start'});area.focus({preventScroll:true})
 }
 document.querySelectorAll('[data-exercise]').forEach(box=>{
   const buttons=box.querySelectorAll('button')
   const link=box.querySelector('[data-use]')
   buttons.forEach(btn=>btn.addEventListener('click',()=>{
     buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===btn)))
     box.querySelector('p').textContent=btn.dataset.feedback
     if(link)link.hidden=false
   }))
   if(link)link.addEventListener('click',e=>{
    e.preventDefault();e.stopPropagation()
    add('I’d like to discuss '+document.querySelector('h1').textContent+'. My starting point is “'+box.querySelector('[aria-pressed=true]').textContent+'”.')
   })
 })
 document.querySelector('[data-estimate]')?.addEventListener('click',()=>{
   const count=document.querySelector('[name=jobs]').value,minutes=document.querySelector('[name=mins]').value
   add('I’d like to discuss automating a task I do '+count+(count==='1'?' time':' times')+' a week. I estimate I could save '+minutes+(minutes==='1'?' minute':' minutes')+' each time.')
 })
})()
