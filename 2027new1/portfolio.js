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

;(()=>{
  const views=[...document.querySelectorAll('.piece[data-art]')]
  const modal=document.getElementById('work-viewer')
  const descriptions={
    store:['Medica Veterinary','Shopify storefront screenshot. Owners can browse by animal or use the condition guide.'],
    salve:['Medica Veterinary','AI-assisted product photography for the online catalog.'],
    clinic:['Inspire Wellness','The clinic’s WordPress homepage introduces the practice and directs patients to its services.']
  }
  if(modal&&modal.showModal){
    const [zoom,close,previous,next]=modal.querySelectorAll('button')
    const frame=modal.querySelector('.viewer-frame')
    const counter=modal.querySelector('.viewer-nav span')
    const caption=modal.querySelector('.viewer-foot p')
    const title=modal.querySelector('#viewer-title')
    let current=0,opener,drag=null
    const zoomed=()=>frame.classList.contains('zoomed')
    function setZoom(on,point){
      const image=frame.querySelector('img')
      const w=frame.clientWidth,h=frame.clientHeight
      frame.classList.toggle('zoomed',on)
      frame.tabIndex=on?0:-1
      zoom.title=on?'Zoom out':'Zoom in'
      zoom.setAttribute('aria-label',zoom.title)
      zoom.querySelector('path').setAttribute('d',on?'m15.2 15.2 6 6M6.8 10h6.4':'m15.2 15.2 6 6M10 6.8v6.4M6.8 10h6.4')
      if(!image||!on){
        image?.removeAttribute('style')
        frame.scrollTo(0,0)
        return
      }
      const ratio=image.naturalWidth/image.naturalHeight||1
      const fit=Math.min(w,h*ratio)
      const factor=Math.max(1.8,Math.min(3,1070/fit))
      const width=Math.max(w,fit*factor),height=Math.max(h,fit*factor/ratio)
      image.style.width=width+'px'
      image.style.height=height+'px'
      const bounds=frame.getBoundingClientRect()
      const dx=point?point.clientX-bounds.left-w/2:0
      const dy=point?point.clientY-bounds.top-h/2:0
      frame.scrollTo((width-w)/2+dx*factor,(height-h)/2+dy*factor)
    }
    zoom.addEventListener('click',()=>setZoom(!zoomed()))
    frame.addEventListener('click',e=>{
      if(!drag?.moved)setZoom(!zoomed(),e)
      drag=null
    })
    frame.addEventListener('pointerdown',e=>{
      drag=null
      if(!zoomed()||e.pointerType!=='mouse'||e.button!==0)return
      frame.setPointerCapture(e.pointerId)
      drag={x:e.clientX,y:e.clientY,left:frame.scrollLeft,top:frame.scrollTop}
    })
    frame.addEventListener('pointermove',e=>{
      if(!drag||!frame.hasPointerCapture(e.pointerId))return
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y
      if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true
      if(drag.moved)frame.scrollTo(drag.left-dx,drag.top-dy)
    })
    window.addEventListener('resize',()=>{if(zoomed())setZoom(false)})
    const show=i=>{
      setZoom(false)
      current=(i+views.length)%views.length
      const item=views[current],thumb=item.querySelector('img')
      const [company,description]=descriptions[item.dataset.art]
      const image=new Image()
      image.draggable=false
      image.alt=thumb.alt
      image.src=thumb.src
      frame.replaceChildren(image)
      title.textContent=company
      counter.textContent=(current+1)+' / '+views.length
      caption.textContent=description
      // Leave the smaller image visible until the original is ready.
      const original=new Image()
      original.onload=()=>{if(image.isConnected)image.src=original.src}
      original.src=item.href
    }
    views.forEach((el,i)=>el.addEventListener('click',e=>{
      if(e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return
      e.preventDefault()
      opener=el
      show(i)
      modal.showModal()
    }))
    previous.addEventListener('click',()=>show(current-1))
    next.addEventListener('click',()=>show(current+1))
    close.addEventListener('click',()=>modal.close())
    modal.addEventListener('keydown',e=>{
      if(zoomed()&&document.activeElement===frame)return
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault()
        show(current+(e.key==='ArrowRight'?1:-1))
      }
    })
    modal.addEventListener('click',e=>{
      const r=modal.getBoundingClientRect()
      if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))modal.close()
    })
    let contact
    frame.addEventListener('touchstart',e=>{contact=!zoomed()&&e.touches.length===1?e.touches[0]:null},{passive:true})
    frame.addEventListener('touchend',e=>{
      if(contact&&e.changedTouches.length===1&&window.visualViewport?.scale===1){
        const end=e.changedTouches[0],dx=end.clientX-contact.clientX,dy=end.clientY-contact.clientY
        if(Math.abs(dx)>55&&Math.abs(dx)>1.6*Math.abs(dy))show(current+(dx<0?1:-1))
      }
      contact=null
    },{passive:true})
    modal.addEventListener('close',()=>{setZoom(false);frame.replaceChildren();opener?.focus({preventScroll:true})})
  }

  // A short entrance as each project comes into view. After the entrance
  // the only motion is a response to a pointer. Honor the site's play setting.
  const media=matchMedia('(prefers-reduced-motion: reduce)')
  const motion=window.aifMotion
  const allowed=()=>motion?motion.read():!media.matches
  const panels=document.querySelectorAll('.case-montage')
  for(const panel of panels){
    if(window.IntersectionObserver){
      const observer=new IntersectionObserver(([entry])=>{
        if(!entry.isIntersecting)return
        observer.disconnect()
        if(allowed())panel.classList.add('arrive')
      },{threshold:.12})
      observer.observe(panel)
    }
    let x=0,y=0,id=0
    function paint(){
      id=0
      panel.style.setProperty('--mx',x.toFixed(4))
      panel.style.setProperty('--my',y.toFixed(4))
    }
    function settle(){
      x=y=0
      if(!id)id=requestAnimationFrame(paint)
    }
    panel.addEventListener('pointermove',e=>{
      if(e.pointerType==='touch'||!allowed())return
      const r=panel.getBoundingClientRect()
      x=(e.clientX-r.left)*2/r.width-1
      y=(e.clientY-r.top)*2/r.height-1
      if(!id)id=requestAnimationFrame(paint)
    })
    panel.addEventListener('pointerleave',settle)
    panel.addEventListener('pointercancel',settle)
    motion?.subscribe(on=>{
      if(!on){panel.classList.remove('arrive');settle()}
    })
  }
})()
