(()=>{
 const $=s=>document.querySelector(s)
 const library=$('#episodes'), dialog=$('#watch')
 if(!library||!dialog)return
 const tabs=[...library.querySelectorAll('.jump-list a')]
 const cards=[...library.querySelectorAll('[data-series]')]
 function filter(move){
   const current=tabs.find(a=>a.hash===location.hash)||tabs[0]
   for(const tab of tabs)tab.setAttribute('aria-current',String(tab===current))
   for(const card of cards)card.hidden=current.id!=='all'&&current.id!==card.dataset.series
   const n=cards.filter(c=>!c.hidden).length
   $('.video-count').textContent=n+' episode'+(n===1?'':'s')+(current.id==='all'?'':' · '+current.textContent)
   if(move&&current.hash===location.hash)library.scrollIntoView({block:'start',behavior:'instant'})
 }
 window.addEventListener('hashchange',()=>filter(true))
 window.addEventListener('pageshow',()=>filter(true))
 filter(true)
 const box=$('#watch-box')
 let opener
 document.addEventListener('click',e=>{
   const a=e.target.closest('a.video-cover')
   if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!dialog.showModal||location.protocol==='file:')return
   e.preventDefault()
   opener=a
   $('#watch-title').textContent=a.dataset.title
   $('#full-episode').href=a.href
   const frame=document.createElement('iframe')
   frame.title=a.dataset.title
   frame.referrerPolicy='strict-origin-when-cross-origin'
   frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen'
   frame.allowFullscreen=true
   frame.src='https://www.youtube-nocookie.com/embed/'+a.dataset.video+'?autoplay=1&playsinline=1&rel=0'
   box.replaceChildren(frame)
   dialog.showModal()
 })
 dialog.querySelector('button').onclick=()=>dialog.close()
 dialog.addEventListener('click',e=>{
   if(e.target!==dialog)return
   const r=dialog.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
 })
 dialog.addEventListener('close',()=>{box.replaceChildren();opener?.focus({preventScroll:true})})
})()
