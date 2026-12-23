(()=>{
 const $=s=>document.querySelector(s)
 const dialog=$('#watch')
 if(!dialog)return
 const box=$('#watch-box')
 let opener
 document.addEventListener('click',e=>{
   const a=e.target.closest('a.work-watch')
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
