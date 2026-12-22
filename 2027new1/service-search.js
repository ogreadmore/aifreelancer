(()=>{
 const finder=document.querySelector('.service-finder')
 if(!finder)return
 const input=finder.querySelector('input'),clear=finder.querySelector('button'),summary=finder.querySelector('[role=status]')
 const nav=document.querySelector('.jump'),empty=finder.querySelector('.no-match'),matches=finder.querySelector('.matches'),go=finder.querySelector('.find-submit')
 const norm=s=>s.toLowerCase().replace(/e[‑ -]commerce/g,'ecommerce').replace(/quick\s*books|\bqbo?\b/g,'quickbooks').replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim()
 const words=s=>norm(s).split(' ').filter(t=>t&&!/^(why|do|did|does|i|my|we|us|are|this|is|the|a|an|can|how|to|with|need|our|for|in|me|from|and|have|on|of|or|cant|dont|wont|get|wrong|you|help|want|some|your|please|would|like|by|out|more)$/.test(t))
 const aliases={
 'quickbooks-help':'qbo deposit discrepancy wrong error reconcile reconciliation troubleshooting payout',
 'quickbooks-integrations':'duplicate deposit invoices wrong sync connector shopify payouts import stripe square',
 'quickbooks-automation':'invoices automated recurring','bookkeeping-cleanup':'behind mess backlog catch up fix books',
 'cash-flow':'forecast short money unpaid bills receivables','web-design':'redesign designer bookings website site wordpress',
 'shopify':'sell online ecommerce storefront shopping cart orders retail',
 'conversion':'shopping cart checkout abandoned dropoff improve sales',
 'workflow-automation':'data entry automate busywork manual typing copy paste spreadsheet',
 'lead-generation':'leads followup follow up quotes prospects sales estimates crm missed losing sent unanswered bids proposals chasing leads reply replies no response tracker reminders google sheets',
 'seo-local-search':'maps local search traffic ranking find customers google business listing',
 'paid-ads-creative':'ad facebook instagram meta google',
 'it-support':'information technology laptop wifi email login accounts computer printer tech support',
 'hardware':'hardware inference gpu workstation build desktop','courses':'course training learn critical thinking',
 'local-ai-setup-support':'run model local llama llm','gateway':'agent approval safe action demo',
 'ai-security-assessments':'cybersecurity security review permissions risk privacy audit'
 }
 const groups=Array.from(document.querySelectorAll('.directory-row'),section=>{
  const category=norm(section.querySelector('h2').textContent)
  const product=section.classList.contains('catalog-results')
  const links=Array.from(section.querySelectorAll('.directory-link'),node=>{
    const id=node.getAttribute('href').split('.')[0]
    const title=norm(node.querySelector('span')?.firstChild?.textContent||node.textContent)
    const all=norm([title,category,node.textContent,node.dataset.terms,aliases[id]].join(' ')).replace(/\bpayroll\b/g,'')
    return {node,title,category,all,id}
  })
  return {section,links,product}
 })
 function update(){
  const query=norm(input.value),raw=words(query)
  const terms=[...new Set((raw.length?raw:query.split(' ')).map(t=>t.length>4?t.replace(/s$/,''):t))]
  const results=[]
  for(const {section,links,product} of groups){
   let found=0
   for(const entry of links){
    const {node,all,title,category,id}=entry
    let hits=0,score=0
    const has=(s,t)=>t.length<3?s.split(' ').includes(t):s.split(' ').some(w=>w.startsWith(t))
    for(const term of terms){
     if(!has(all,term))continue
     hits++;score+=has(title,term)?8:has(category,term)?4:2
    }
    const rank=score+(title.includes(query)?20:0)+(id==='quickbooks-help'&&query.includes('deposit')?10:0)
    node.hidden=query?hits<Math.ceil(terms.length*.60):product
    if(!node.hidden){found++;results.push({node,rank,hits})}
   }
   section.hidden=!found
  }
  results.sort((a,b)=>b.hits-a.hits||b.rank-a.rank)
  const count=results.length
  nav.hidden=!!query;clear.hidden=!input.value;empty.hidden=count>0
  matches.replaceChildren();matches.hidden=!query||!count
  if(query&&count){
   for(const {node} of results.slice(0,3)){
    const copy=node.cloneNode(true)
    copy.className='service-hit'
    copy.querySelector('small')?.remove()
    copy.removeAttribute('data-terms')
    matches.appendChild(copy)
   }
   if(count>3){
    const more=document.createElement('a');more.href='#options'
    more.textContent='See all '+count+' results ↓';more.className='service-hit';matches.appendChild(more)
   }
  }
  go.href=count?'#options':'#inquiry'
  go.setAttribute('aria-label',!count?'Ask about this project':query?'View matching services':'Browse all services')
  finder.parentElement.querySelector('.actions').hidden=!!query
  summary.textContent=query?(count===1?'1 result':count+' results'):''
 }
 const reset=()=>{input.value='';update()}
 clear.addEventListener('click',()=>{reset();input.focus()})
 input.addEventListener('input',update)
 finder.addEventListener('click',e=>{
  if(!empty.hidden&&e.target.closest('a')&&window.draftProject){
   e.preventDefault();e.stopPropagation();window.draftProject('I couldn’t find a match for “'+input.value.trim()+'”. Is that something you can help with? ')
  }
 })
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
  if(input.value&&groups.some(g=>g.section.contains(document.getElementById(location.hash.slice(1))))){
   reset();document.getElementById(location.hash.slice(1)).scrollIntoView()
  }
 })
 finder.hidden=false;update()
})()
