// Loaded after app.js. Calendar keys keep bookmarks stable when posts are reordered.
;(() => {
  const title = document.title
  const originalRead = read
  const originalPanel = panel
  const keys = journalEntries.map(p=>p.slug)
  const fragment = i => '#post/' + keys[i]
  const linkedPost = () => keys.findIndex((_, i) => location.hash === fragment(i))
  const remembered = i => Math.min(1, Math.max(0, Number(get('read-' + keys[i])) || 0))
  const unfinished = fraction => fraction > .04 && fraction < .98
  let active = -1
  let pendingSave

  function markCards() {
    for (const item of document.querySelectorAll('.grid article')) {
      const i = item.querySelector('[data-save]')?.dataset.save
      const label = item.querySelector('time')
      if (!label || !keys[i]) continue
      const fraction = remembered(i)
      label.querySelector('.read-status')?.remove()
      if (fraction <= .04) continue
      const badge = document.createElement('span')
      badge.className = 'read-status'
      badge.textContent = unfinished(fraction) ? '续读 ' + Math.round(fraction * 100) + '%' : '已读'
      label.append(badge)
    }
  }

  function persist() {
    clearTimeout(pendingSave)
    if (active < 0 || !modal.open) return
    const range = modal.scrollHeight - modal.clientHeight
    if (range < 1) return
    const fraction = Math.max(0, Math.min(1, modal.scrollTop / range))
    if (!fraction && remembered(active) >= .98) return
    put('read-' + keys[active], fraction.toFixed(4))
  }

  // A single history entry represents the reading session, including chapter changes.
  function leave() {
    clearTimeout(pendingSave)
    if (active < 0) return
    active = -1
    document.title = title
    markCards()
    if (linkedPost() < 0) return
    if (history.state?.astraReading) history.back()
    else history.replaceState(history.state, '', location.pathname + location.search)
  }

  function shareButton(i) {
    const button = document.createElement('button')
    button.className = 'copy-article'
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 15l6-6M7 11l-2 2a4.25 4.25 0 0 0 6 6l2-2M11 7l2-2a4.25 4.25 0 0 1 6 6l-2 2"/></svg><span aria-live="polite">复制链接</span>'
    const label = button.querySelector('span')
    let timer
    button.onclick = async () => {
      const url = new URL(location.pathname, location.origin === 'null' ? location.href : location.origin)
      url.hash = fragment(i)
      try {
        await navigator.clipboard.writeText(url.href)
        label.textContent = '已复制'
        clearTimeout(timer)
        timer = setTimeout(() => { label.textContent = '复制链接' }, 1800)
      } catch {
        if (!button.isConnected) return
        let field = body.querySelector('.copy-url')
        if (!field) {
          field = document.createElement('input')
          field.className = 'copy-url'
          field.readOnly = true
          field.setAttribute('aria-label', '文章链接，请手动复制')
          button.parentElement.after(field)
        }
        field.value = url.href
        field.focus()
        field.select()
        label.textContent = '手动复制'
      }
    }
    return button
  }

  function open(i, fromLocation) {
    if (!posts[i]) return
    persist()
    originalRead(i)
    active = i
    document.title = posts[i][0] + ' · ' + title
    if (!fromLocation) {
      const replacing = linkedPost() >= 0
      const state = replacing ? history.state : { astraReading: true }
      try {
        history[replacing ? 'replaceState' : 'pushState'](state, '', fragment(i))
      } catch { /* File previews may restrict history writes. */ }
    }

    body.querySelector('.meta').append(shareButton(i))
    const previous = (i + posts.length - 1) % posts.length
    const nextButton = body.querySelector('.end + .row')
    if (nextButton && posts.length > 2) {
      const previousButton = document.createElement('button')
      previousButton.className = 'row flex'
      previousButton.innerHTML = '<img alt=""><span><small>上一篇</small></span>'
      previousButton.querySelector('img').src = posts[previous][3] + '.jpg'
      previousButton.querySelector('span').append(posts[previous][0])
      previousButton.onclick = () => read(previous)
      const nav = document.createElement('div')
      nav.className = 'read-neighbors'
      nextButton.before(nav)
      nav.append(previousButton, nextButton)
    }
    buildPathways(i)
    const fraction = remembered(i)
    if (unfinished(fraction)) {
      const button = document.createElement('button')
      button.className = 'read-start'
      button.textContent = '从头读'
      button.onclick = () => {
        put('read-' + keys[i], '0')
        modal.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' })
      }
      body.querySelector('.end').append(button)
      modal.scrollTop = (modal.scrollHeight - modal.clientHeight) * fraction
    }
    progress()
  }

  read = i => open(i, false)
  panel = (...args) => {
    persist()
    leave()
    originalPanel(...args)
  }
  modal.addEventListener('scroll', () => {
    clearTimeout(pendingSave)
    if (active >= 0) pendingSave = setTimeout(persist, 90)
  }, { passive: true })
  // Native close fires after layout is gone; save while geometry is still available.
  const close = modal.close.bind(modal)
  modal.close = (...args) => {
    persist()
    leave()
    close(...args)
  }
  modal.addEventListener('close', leave)
  window.addEventListener('pagehide', persist)
  function followLocation() {
    const i = linkedPost()
    if (i === active) return
    if (viewer.open) viewer.close()
    if (i >= 0) open(i, true)
    else if (active >= 0) backToList()
  }
  window.addEventListener('popstate', followLocation)
  window.addEventListener('hashchange', followLocation)
  new MutationObserver(markCards).observe($('.grid'), {childList:true})
  markCards()
  followLocation()
})()
