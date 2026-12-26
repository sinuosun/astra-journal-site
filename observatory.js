// Loaded after app.js. Coordinates refer to the bundled, uncropped images.
(() => {
  const sites = {
    earth: { x:1090/1920, y:991/1920, factor:2.3, diameter:.17 },
    dot: { x:3110/5230, y:2689/5175, factor:4, diameter:.009 },
    messenger: { x:283.5/1018, y:769.5/1024, factor:5, diameter:.017, moon:[295.5/1018,771.5/1024] }
  }
  const button = document.createElement('button')
  button.id='locate-earth'
  button.type='button'
  button.setAttribute('aria-controls','stage')
  button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><path d="M2 12h5m10 0h5M12 2v5m0 10v5"/></svg><b>寻找地球</b>'
  $('.viewTop').insertBefore(button,$('.viewTop button'))
  const ring=document.createElement('div')
  ring.id='earth-reticle'
  ring.setAttribute('aria-hidden','true')
  ring.innerHTML='<b>地球</b>'
  const lunar=ring.cloneNode(true)
  lunar.id='moon-reticle'
  lunar.firstChild.textContent='月球'
  stage.append(ring,lunar)
  let active=false, site=null, frameId=0, until=0
  const status=document.createElement('div')
  status.className='orbit-status'
  status.setAttribute('role','status')
  stage.append(status)
  function trace(){
    frameId=0
    if(!active || !viewer.open)return
    const s=stage.getBoundingClientRect(), r=target.getBoundingClientRect()
    const position=(node,x,y,diameter)=>{
      const cx=r.left-s.left+r.width*x, cy=r.top-s.top+r.height*y
      node.style.transform='translate('+cx+'px,'+cy+'px) translate(-50%,-50%)'
      node.style.width=diameter+'px'
      node.hidden=cx<0||cy<0||cx>s.width||cy>s.height
    }
    position(ring,site.x,site.y,Math.max(site.moon?16:36,site.diameter*r.width))
    lunar.hidden=true
    if(site.moon && r.width>=1320)position(lunar,...site.moon,r.width*.010)
    if(performance.now()<until)frameId=requestAnimationFrame(trace)
  }
  function follow(){
    if(!active)return
    until=performance.now()+330
    if(!frameId)frameId=requestAnimationFrame(trace)
  }
  function setState(value){
    active=value
    ring.hidden=lunar.hidden=true
    button.setAttribute('aria-pressed',String(value))
    button.querySelector('b').textContent=value?'返回全图':'寻找地球'
    status.textContent=value?(site.moon?'已定位地球。右侧较小的亮点是月球。':'已定位地球。'):''
  }
  function update(){
    setState(false)
    site=single?null:sites[archive[selected]?.[3]]
    button.hidden=!site
    button.disabled=!target.complete||!target.naturalWidth
  }
  button.onclick=()=>{
    if(!site||!target.naturalWidth)return
    setState(!active)
    if(!active){magnify(1);return}
    zoom=site.factor
    px=(.5-site.x)*target.offsetWidth*zoom
    py=(.5-site.y)*target.offsetHeight*zoom
    paint()
    follow()
  }
  new MutationObserver(update).observe(target,{attributes:true,attributeFilter:['src']})
  new MutationObserver(follow).observe(target,{attributes:true,attributeFilter:['style']})
  target.addEventListener('load',update)
  target.addEventListener('error',update)
  viewer.addEventListener('close',()=>setState(false))
  new ResizeObserver(follow).observe(stage)
  update()
})()
