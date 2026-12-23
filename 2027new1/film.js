(()=>{
 'use strict'
 const dialog=document.getElementById('cinema')
 if(!dialog)return
 const screen=dialog.querySelector('.film-screen')
 const close=dialog.querySelector('.film-close')
 const direct=dialog.querySelector('.film-youtube')
 let trigger
 function open(e){
   if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
   if(location.protocol==='file:'||!dialog.showModal){
     if(e.currentTarget.tagName==='BUTTON')location.assign(direct.href)
     return
   }
   e.preventDefault()
   if(dialog.open)return
   trigger=e.currentTarget
   window.stopTour?.()
   window.closeNavigation?.()
   dialog.showModal()
   const player=document.createElement('iframe')
   player.title=dialog.getAttribute('aria-label')
   player.referrerPolicy='strict-origin-when-cross-origin'
   player.allow='autoplay; encrypted-media; picture-in-picture; fullscreen'
   player.allowFullscreen=true
   player.src='https://www.youtube-nocookie.com/embed/'+screen.dataset.video+'?autoplay=1&playsinline=1&rel=0'
   screen.replaceChildren(player)
 }
 function stop(){
   screen.replaceChildren()
   if(dialog.open)dialog.close()
 }
 document.querySelectorAll('[data-play-intro]').forEach(t=>t.addEventListener('click',open))
 close.addEventListener('click',stop)
 dialog.addEventListener('cancel',()=>screen.replaceChildren())
 dialog.addEventListener('click',e=>{
   if(e.target!==dialog)return
   const b=dialog.getBoundingClientRect()
   if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)stop()
 })
 dialog.addEventListener('close',()=>{
   if(dialog.open)return
   screen.replaceChildren()
   trigger?.focus({preventScroll:true})
   trigger=null
   window.repaintFlight?.()
 })
 window.addEventListener('pagehide',stop)
})()
