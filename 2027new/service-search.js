;(()=>{
 const finder=document.querySelector('.service-finder')
 if(!finder)return
 const input=finder.querySelector('input'),clear=finder.querySelector('button'),
   status=finder.querySelector('[role=status]'),nav=document.querySelector('.jump'),empty=document.querySelector('.no-match')
 const matches=finder.querySelector('.matches'),go=finder.querySelector('.find-submit')
 const norm=s=>s.toLowerCase().replace(/e[‑ -]commerce/g,'ecommerce').replace(/quick books/g,'quickbooks').replace(/[^a-z0-9]+/g,' ').trim()
 const groups=[...document.querySelectorAll('.directory-row')].map(section=>{
   const category=section.querySelector('h2').textContent
   const links=[...section.querySelectorAll('.directory-link')].map(node=>({
     node,text:norm([category,node.textContent,node.dataset.terms].join(' '))
   }))
   return {section,links}
 })
 function update(){
   const query=norm(input.value),raw=query.split(' ')
   const useful=raw.filter(t=>!/^(why|do|does|i|my|we|us|are|is|the|a|an|can|how|to|with|need|our|for|in|it|me|from|and|have|on|can’t|t)$/.test(t))
   const terms=(useful.length?useful:raw).map(t=>t.length>4?t.replace(/s$/,''):t)
   const results=[]
   for(const {section,links} of groups){
     let found=0
     for(const {node,text} of links){
       node.hidden=!terms.every(t=>text.includes(t))
       if(!node.hidden){found++;results.push(node)}
     }
     section.hidden=!found
   }
   const count=results.length
   nav.hidden=!!query;clear.hidden=!input.value;empty.hidden=count>0
   matches.replaceChildren()
   matches.hidden=!query||!count
   if(query&&count){
     for(const result of results.slice(0,3)){
       const copy=result.cloneNode(true)
       copy.className='service-hit'
       copy.removeAttribute('data-terms')
       matches.appendChild(copy)
     }
     if(count>3){
       const more=document.createElement('a');more.href='#options'
       more.textContent='See all '+count+' results ↓';more.className='service-hit'
       matches.appendChild(more)
     }
   }
   go.href=count?'#options':'#inquiry'
   go.setAttribute('aria-label',!count?'Ask about this project':query?'View matching services':'Browse all services')
   finder.parentElement.querySelector('.actions').hidden=!!query
   status.textContent=query?(count===1?'1 result':count+' results'):''
 }
 const reset=()=>{input.value='';update()}
 clear.addEventListener('click',()=>{reset();input.focus()})
 input.addEventListener('input',update)
 input.addEventListener('keydown',e=>{
   if(e.key==='Escape')reset()
   if(e.key==='Enter'&&!e.isComposing){e.preventDefault();go.click()}
   if(e.key==='ArrowDown'&&matches.childElementCount){e.preventDefault();matches.firstElementChild.focus()}
 })
 matches.addEventListener('keydown',e=>{
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
     e.preventDefault()
     const el=e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling
     ;(el||input).focus()
   }
   if(e.key==='Escape'){reset();input.focus()}
 })
 window.addEventListener('hashchange',()=>{
   if(input.value && groups.some(g=>g.section.contains(document.getElementById(location.hash.slice(1))))){
     reset();document.getElementById(location.hash.slice(1)).scrollIntoView()
   }
 })
 finder.hidden=false;update()
})()
