// Visual feedback only. Opening, persisting and closing remain synchronous in reader.js.
;(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const ease = 'cubic-bezier(.2,.78,.18,1)'
  const playing = new WeakMap()
  function play(el, frames, duration, options = {}) {
    if (!el || still.matches || typeof el.animate !== 'function') return
    playing.get(el)?.cancel()
    const effect = el.animate(frames, {duration, easing:ease, ...options})
    playing.set(el, effect)
    return effect
  }
  function visible(r) {
    return r?.width > 0 && r.height > 0 && r.bottom > 0 &&
      r.top < innerHeight && r.right > 0 && r.left < innerWidth
  }
  const rect = el => el?.getBoundingClientRect()
  let clicked, returnTo, transfer
  document.addEventListener('click', e => {
    clicked = e.target.closest('button')
    setTimeout(() => { clicked = null }, 0)
  }, true)

  // The crop changes while the print moves. A single uniform scale keeps the photo
  // undistorted even when moving between a square thumbnail and a wide article.
  function fly(img, start, end, reverse, target) {
    if (!img?.naturalWidth || !visible(start) || !visible(end) ||
        !('showPopover' in HTMLElement.prototype) || still.matches) return
    const copy = document.createElement('img')
    copy.className = 'reader-transfer'
    copy.popover = 'manual'
    copy.setAttribute('aria-hidden', 'true')
    copy.alt = ''
    copy.src = img.currentSrc || img.src
    const w = Math.max(start.width,end.width), h = Math.max(start.height,end.height)
    // Use a common uncropped plane. Its aspect must cover both end frames.
    const ratio = img.naturalWidth / img.naturalHeight
    const planeW = Math.max(w,h*ratio), planeH = planeW/ratio
    copy.style.width = planeW+'px'
    copy.style.height = planeH+'px'
    const crop = (r, radius) => {
      const factor = Math.max(r.width / planeW, r.height / planeH)
      const x = (planeW*factor - r.width)/2, y = (planeH*factor - r.height)/2
      return {
        transform:`translate3d(${r.x-x}px,${r.y-y}px,0) scale(${factor})`,
        clipPath:`inset(${y/factor}px ${x/factor}px round ${radius/factor}px)`
      }
    }
    document.body.append(copy)
    try { copy.showPopover() } catch { copy.remove(); return }
    const duration = reverse ? 320 : 465
    const motion = play(copy, [crop(start,reverse?2:10),crop(end,reverse?10:2)], duration)
    if (!motion) { copy.remove(); return }
    const veil = reverse ? null : play(target,[{opacity:0},{opacity:0,offset:.8},{opacity:1}], duration)
    const remove = () => {
      copy.remove()
      if (veil) veil.cancel()
      if (transfer === motion) transfer = null
    }
    transfer = motion
    motion.onfinish = motion.oncancel = remove
  }
  const stop = () => transfer?.cancel()
  window.addEventListener('resize',stop)
  window.addEventListener('scroll',stop,{passive:true})
  modal.addEventListener('wheel',stop,{passive:true})
  modal.addEventListener('touchmove',stop,{passive:true})
  still.addEventListener('change',stop)

  const openReader = read
  read = i => {
    stop()
    playing.get(body)?.cancel()
    const source = clicked || document.activeElement
    const button = source?.closest('.card,.lib-open,.lib-feature,.row')
    const thumbnail = button?.querySelector('img')
    const photo = button?.querySelector('.photo') || thumbnail
    const from = rect(photo)
    const existing = modal.open
    const previous = source?.closest('.read-neighbors .row:first-child')
    if (!existing) returnTo = photo
    openReader(i)
    if (still.matches || !modal.open) return
    const image = modal.querySelector('.expand img')
    const to = rect(image?.closest('.expand'))
    if (!existing) {
      const delta = visible(from) ? Math.sign(from.y+from.height/2-innerHeight/2) : 1
      play(modal, [{opacity:.08,translate:'0 '+delta*24+'px'},{opacity:1,translate:'none'}], 335)
    } else {
      const shift = previous ? -28 : 28
      play(body,[{opacity:.35,translate:shift+'px 0'},{opacity:1,translate:'none'}],330)
    }
    if (visible(from) && to?.top >= 0 && image && thumbnail?.src === image.src) {
      fly(thumbnail,from,to,false,image.closest('.expand'))
    }
  }

  const closeReader = modal.close.bind(modal)
  modal.close = (...args) => {
    stop()
    const image = modal.open && modal.classList.contains('reading') ? modal.querySelector('.expand img') : null
    const from = rect(image?.closest('.expand'))
    playing.get(modal)?.cancel()
    playing.get(body)?.cancel()
    closeReader(...args)
    const destination = returnTo
    returnTo = null
    if (!image || !destination?.isConnected || still.matches) return
    const to = rect(destination)
    const thumbnail = destination.matches('img') ? destination : destination.querySelector('img')
    if (thumbnail?.src === image.src && from?.top >= 0 && visible(from)) fly(image,from,to,true)
    else if (visible(to)) play(destination,[{opacity:.55},{opacity:1}],280)
  }

  const grid = $('#journal .grid')
  const cards = () => [...grid.querySelectorAll('article')]
  const cardKey = el => el.querySelector('[data-save]')?.dataset.save
  function arrange(action) {
    if (still.matches) return action()
    const before = new Map(cards().map(el => [cardKey(el),rect(el)]))
    const selected = $('.filters .active')?.offsetLeft || 0
    action()
    const side = Math.sign(($('.filters .active')?.offsetLeft || 0) - selected)
    let count = 0
    const placed = cards().map(el => {
      playing.get(el)?.cancel()
      return [el,rect(el),before.get(cardKey(el))]
    })
    for (const [el,now,was] of placed) {
      if (!visible(now)) continue
      const resized = was && Math.abs(was.width-now.width)>1
      const tracked = !resized && visible(was) && Math.abs(was.y-now.y)<innerHeight*.7
      const dx = tracked ? was.x-now.x : resized ? Math.sign(now.width-was.width)*15 : side*23
      const dy = tracked ? was.y-now.y : 14
      if (tracked && !dx && !dy) continue
      play(el,[{opacity:tracked ? .66 : 0,translate:dx+'px '+dy+'px'},{opacity:1,translate:'none'}],
        395,{delay:Math.min(count++,5)*27,fill:'backwards'})
    }
  }
  const setCategory = filter, setLayout = window.layout
  filter = name => arrange(() => setCategory(name))
  window.layout = mode => arrange(() => setLayout(mode))

  window.addEventListener('astra:save', ({detail}) => {
    const added = saved.has(detail)
    for (const node of document.querySelectorAll('[data-save="'+detail+'"] svg')) {
      if (!visible(rect(node))) continue
      play(node,[{transform:'scale(.8)'},{transform:'scale(1.22)',offset:.45},{transform:'none'}],310)
    }
    const counter = $('[data-route=saved] small')
    play(counter,[{opacity:.1,translate:'0 '+(added?8:-8)+'px'},{opacity:1,translate:'none'}],310)
  })

  // The route marker travels the exact distance between labels, including topics.
  let current = $('#rail [aria-current=page]')
  let dock = $('#dock [aria-current=page]')
  const routeObserver = new MutationObserver(() => {
    const next = $('#rail [aria-current=page]')
    const nextDock = $('#dock [aria-current=page]')
    if (current === next && dock === nextDock) return
    const dx = (rect(dock)?.x || 0) - (rect(nextDock)?.x || 0)
    const dy = (rect(current)?.y || 0) - (rect(next)?.y || 0)
    const direction = Math.sign(dx || dy)
    current = next
    dock = nextDock
    if (still.matches) return
    const moving = dx ? nextDock : next
    if (moving && window.KeyframeEffect && 'pseudoElement' in KeyframeEffect.prototype) {
      play(moving,[{transform:`translate(${dx}px,${dx?0:dy}px)`},{transform:'none'}],
        345,{pseudoElement:'::before'})
    }
    const region = $('#home').hidden ? $('#subpage') : $('#home')
    play(region,[{opacity:.32,translate:dx ? -direction*22+'px 0' : '0 '+(-direction*14)+'px'},
      {opacity:1,translate:'none'}],345)
  })
  for (const id of ['#rail','#dock']) routeObserver.observe($(id),{subtree:true,attributes:true,attributeFilter:['aria-current']})
})()
