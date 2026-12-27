// Loaded after app.js. Adds deep links, reading progress resume, 3 paper themes,
// Focus Mode, wide-screen TOC scroll-spy, interactive footnote popovers,
// code-block copy buttons, bidirectional backlinks, Share Card & 3D Museum links.
;(() => {
  const title = document.title
  const originalRead = read
  const originalPanel = panel
  const keys = journalEntries.map(p => p.slug)
  const fragment = i => '#post/' + keys[i]
  const topicHash = name => '#topic/' + encodeURIComponent(name)
  const linkedTopic = () => categoryList.slice(1).find(name => location.hash === topicHash(name))
  const museumWorks = new Map([
    ['2026-12-18', ['1', '行星的晨昏线']],
    ['2026-07-03', ['sky', '银河之下']],
    ['2026-08-30', ['rhone', '罗讷河上的星夜']],
    ['2026-11-26', ['carina', '船底座星云']],
    ['2026-10-09', ['3', '山谷极光']],
    ['2026-10-28', ['earth', '地出']],
    ['2026-12-06', ['dot', '暗淡蓝点']],
    ['2026-08-12', ['rings', '土星的影子']],
    ['2026-09-21', ['messenger', '一对微光']]
  ])
  let topicActive = false
  const linkedPost = () => keys.findIndex((_, i) => location.hash === fragment(i))
  const remembered = i => Math.min(1, Math.max(0, Number(get('read-' + keys[i])) || 0))
  const unfinished = fraction => fraction > .04 && fraction < .98
  let active = -1
  let pendingSave
  let paperTone = get('paper-tone') || 'paper'
  let focusMode = false

  function applyTone(){
    modal.classList.remove('paper', 'sepia', 'night-paper')
    if(paperTone === 'sepia') modal.classList.add('paper', 'sepia')
    else if(paperTone === 'paper') modal.classList.add('paper')
    else modal.classList.add('night-paper')
    put('paper-tone', paperTone)
    const btn = $('#tone')
    if(btn){
      const nextLabel = paperTone === 'paper' ? '羊皮' : paperTone === 'sepia' ? '夜读' : '宣纸'
      btn.textContent = nextLabel
      btn.title = '切换纸温（宣纸 / 羊皮 / 夜读）'
    }
  }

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

  function leave() {
    clearTimeout(pendingSave)
    if (active < 0) return
    active = -1
    focusMode = false
    modal.classList.remove('focus-reading')
    document.title = title
    markCards()
    if (linkedPost() < 0) return
    if (history.state?.astraReading) history.back()
    else history.replaceState(history.state, '', location.pathname + location.search)
  }

  function shareButton(i) {
    const button = document.createElement('button')
    button.className = 'copy-article'
    button.innerHTML = icon('copy') + '<span aria-live="polite">复制链接</span>'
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

  function enhanceProse(i) {
    // 1. Copy button on fenced code blocks
    body.querySelectorAll('pre.code-block').forEach(pre => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'code-copy-btn'
      btn.textContent = '复制代码'
      btn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(pre.querySelector('code')?.textContent || '')
          btn.textContent = '已复制'
          setTimeout(() => { btn.textContent = '复制代码' }, 1500)
        } catch { btn.textContent = '请手动复制' }
      }
      pre.append(btn)
    })

    // 2. Interactive footnote jumps with "返回正文阅读处"
    body.querySelectorAll('.fn-ref a').forEach(a => {
      a.addEventListener('click', e => {
        e.preventDefault()
        const target = body.querySelector('#fn-' + a.dataset.fn)
        if (!target) return
        target.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth', block: 'center' })
        target.classList.add('fn-highlight')
        setTimeout(() => target.classList.remove('fn-highlight'), 1800)
      })
    })
    body.querySelectorAll('.fn-back').forEach(a => {
      a.addEventListener('click', e => {
        e.preventDefault()
        const id = a.getAttribute('href').slice(1)
        body.querySelector('#' + id)?.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth', block: 'center' })
      })
    })

    // 3. Light-time scale context inside article when cover is astronomical
    const byline = body.querySelector('.byline')
    const lt = window.lightTimeMarkup?.(posts[i][3])
    if (byline && lt && ['earth','dot','rings','messenger','carina','galaxy'].includes(posts[i][3])) {
      byline.insertAdjacentHTML('afterend', lt)
    }

    // 4. Bidirectional Backlinks ("双向回响")
    if (typeof connections !== 'undefined') {
      const incoming = Object.entries(connections)
        .filter(([, list]) => list.some(([to]) => to === keys[i]))
        .map(([from]) => keys.indexOf(from))
        .filter(idx => idx >= 0 && idx !== i)
      if (incoming.length) {
        const echo = document.createElement('div')
        echo.className = 'backlinks'
        echo.innerHTML = `<small>双向回响 · 提及这篇的手记</small>` +
          incoming.map(idx => `<button type="button" data-bl="${idx}">${escapeText(posts[idx][0])}<span>${journalEntries[idx].date.replaceAll('-','.')}</span></button>`).join('')
        echo.querySelectorAll('[data-bl]').forEach(b => b.onclick = () => read(+b.dataset.bl))
        body.querySelector('.end').after(echo)
      }
    }
  }

  function open(i, fromLocation) {
    if (!posts[i]) return
    persist()
    originalRead(i)
    active = i
    const entry = journalEntries[i]
    document.title = posts[i][0] + ' · ' + title
    if (!fromLocation) {
      const replacing = linkedPost() >= 0
      const state = replacing ? history.state : { astraReading: true }
      try {
        history[replacing ? 'replaceState' : 'pushState'](state, '', fragment(i))
      } catch { /* File previews may restrict history writes. */ }
    }

    // Optional subtitle
    if (entry.subtitle) {
      const sub = document.createElement('p')
      sub.className = 'reader-subtitle'
      sub.textContent = entry.subtitle
      body.querySelector('h2')?.after(sub)
    }

    const topic = document.createElement('a')
    topic.href = topicHash(posts[i][1])
    topic.className = 'reader-topic'
    topic.textContent = posts[i][1] + '专题'
    topic.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      history.replaceState(null, '', topic.href)
      modal.close()
      followLocation()
    })

    const metadata = body.querySelector('.meta')
    metadata.append(topic, shareButton(i))

    // Share Card Studio button
    const cardBtn = document.createElement('button')
    cardBtn.type = 'button'
    cardBtn.className = 'copy-article'
    cardBtn.innerHTML = icon('card') + '<span>书签卡</span>'
    cardBtn.onclick = () => {
      const sel = window.getSelection()?.toString()?.trim()
      const covImg = posts[i][3] ? (posts[i][3].includes('/') || /\.\w+$/.test(posts[i][3]) ? posts[i][3] : posts[i][3] + '.jpg') : 'sky.jpg'
      window.openShareCard?.({
        title: posts[i][0],
        date: entry.date.replaceAll('-', '.'),
        category: posts[i][1],
        imgSrc: covImg,
        quote: sel || excerpt(posts[i][4]),
        link: new URL(location.pathname + fragment(i), location.origin === 'null' ? location.href : location.origin).href
      })
    }
    metadata.append(cardBtn)

    // Native 3D Museum link (always visible when linked work exists, preserves tour context!)
    const work = museumWorks.get(keys[i]) || (entry.exhibit ? [entry.exhibit, posts[i][0]] : null)
    if (work) {
      const galleryLink = document.createElement('a')
      galleryLink.className = 'reader-topic reader-museum-link'
      const params = new URLSearchParams(location.search)
      const followsGuide = params.get('tour') === 'light' && params.get('work') === work[0]
      const destination = new URLSearchParams({ work: work[0] })
      if (followsGuide) destination.set('tour', 'light')
      galleryLink.href = './museum/?' + destination
      galleryLink.textContent = (followsGuide ? '返回导览站《' : '在 3D 展厅看《') + work[1] + '》'
      metadata.append(galleryLink)
    }

    const previous = (i + posts.length - 1) % posts.length
    const nextButton = body.querySelector('.end + .row')
    if (nextButton && posts.length > 2) {
      const previousButton = document.createElement('button')
      previousButton.className = 'row flex'
      previousButton.innerHTML = (posts[previous][3] ? '<img alt="">' : '') + '<span><small>上一篇</small></span>'
      if (posts[previous][3]) previousButton.querySelector('img').src = posts[previous][3].includes('/') ? posts[previous][3] : posts[previous][3] + '.jpg'
      previousButton.querySelector('span').append(posts[previous][0])
      previousButton.onclick = () => read(previous)
      const nav = document.createElement('div')
      nav.className = 'read-neighbors'
      nextButton.before(nav)
      nav.append(previousButton, nextButton)
    }
    buildPathways(i)
    enhanceProse(i)

    // Focus Mode button inside reader utilities bar
    const utils = $('#utilities')
    const focusBtn = document.createElement('button')
    focusBtn.type = 'button'
    focusBtn.id = 'btn-focus-read'
    focusBtn.title = '切换专注阅读模式'
    focusBtn.setAttribute('aria-pressed', String(focusMode))
    focusBtn.textContent = focusMode ? '退出专注' : '专注'
    focusBtn.onclick = () => {
      focusMode = !focusMode
      modal.classList.toggle('focus-reading', focusMode)
      focusBtn.setAttribute('aria-pressed', String(focusMode))
      focusBtn.textContent = focusMode ? '退出专注' : '专注'
    }
    utils.append(focusBtn)

    // Override #tone to cycle 3 paper warmth modes cleanly
    const toneBtn = $('#tone')
    if (toneBtn) {
      toneBtn.onclick = () => {
        paperTone = paperTone === 'paper' ? 'sepia' : paperTone === 'sepia' ? 'night' : 'paper'
        applyTone()
      }
    }
    applyTone()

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
    if (i === active && i >= 0) return
    if (viewer.open) viewer.close()
    if (i >= 0) open(i, true)
    else {
      if (active >= 0) backToList()
      const topic = linkedTopic()
      if (topic) {
        topicActive = true
        filter(topic)
        $('#journal').scrollIntoView()
      } else if (topicActive) {
        topicActive = false
        filter('全部')
      }
    }
  }
  window.addEventListener('popstate', followLocation)
  window.addEventListener('hashchange', followLocation)
  new MutationObserver(markCards).observe($('.grid'), { childList: true })
  $('.filters').addEventListener('click', event => {
    const name = event.target.closest('button')?.textContent
    if (!categoryList.includes(name)) return
    const target = name === '全部' ? '#journal' : topicHash(name)
    if (location.hash !== target) history.pushState(null, '', target)
    topicActive = name !== '全部'
  })
  markCards()
  followLocation()
})()
