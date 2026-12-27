// Personal Home, Author-Mode Menu ("＋ 创作"), Quick Capture ("今天想留下些什么？"),
// Adaptive 6-Form Content Views, Photobook Monograph, Pure-View Lightbox,
// and 12-Slot "展入永恒博物馆" Curation Modal.
// Supports future Cloudflare R2 migration via optional `window.ASTRA_MEDIA_BASE`.
;(() => {
  const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const isVid = n => /\.(mp4|webm|mov)$/i.test(String(n || ''))
  const fmtDur = s => {
    if(!Number.isFinite(s) || s <= 0) return ''
    const m = Math.floor(s/60), sec = Math.floor(s%60)
    return `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`
  }
  const coverUrl = c => !c ? '' : (c.includes('/') || /\.\w+$/.test(c) ? c : c + '.jpg')
  const MUSEUM_SLOTS = [
    ['','自动排展'],
    ['GOM-W1','展位 I · 西壁第一跨'], ['GOM-E1','展位 II · 东壁第一跨'],
    ['GOM-W2','展位 III · 西壁第二跨'], ['GOM-E2','展位 IV · 东壁第二跨'],
    ['GOM-W3','展位 V · 西壁第三跨'], ['GOM-E3','展位 VI · 东壁第三跨'],
    ['GOM-W4','展位 VII · 西壁第四跨'], ['GOM-E4','展位 VIII · 东壁第四跨'],
    ['GOM-W5','展位 IX · 西壁第五跨'], ['GOM-E5','展位 X · 东壁第五跨'],
    ['GOM-W6','展位 XI · 西壁第六跨'], ['GOM-E6','展位 XII · 东壁第六跨'],
  ]
  window.astraCoverUrl = coverUrl

  let deskRecords = []
  let authorSession = null
  let streamFilter = 'all'
  let lbItems = [], lbIndex = 0, lbReturnFocus = null
  // Quick capture local state (Author Mode only)
  const qc = { open:false, id:'', text:'', files:[], composing:false, timer:null, status:'' }

  const deskMediaSrc = (name, isDraft=false) => {
    if(isDraft) return `/api/media-file/${encodeURIComponent(name)}`
    const base = window.ASTRA_MEDIA_BASE || 'media/'
    return base.replace(/\/?$/, '/') + encodeURIComponent(name)
  }
  const thumbSrc = (item, file) => {
    const t = item.thumbs?.[file] || item.posters?.[file]
    if(t) return deskMediaSrc(t, item.draft)
    if(isVid(file)) return ''
    return deskMediaSrc(file, item.draft)
  }
  const imgFallbackAttr = `onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'ps-img-fallback',textContent:'图片暂时无法加载'}));"`

  async function probeAuthorMode(){
    if(!['127.0.0.1','localhost'].includes(location.hostname)) return false
    if(!location.pathname.startsWith('/docs/')) return false
    if(new URLSearchParams(location.search).has('visitor')) return false
    try {
      const r = await fetch('/api/session', { cache:'no-store' })
      if(!r.ok) return false
      const d = await r.json()
      if(d && d.authorMode){ authorSession = d; return true }
    } catch {}
    return false
  }

  async function loadPersonalRecords(){
    try {
      const r = await fetch('exhibits.json', { cache:'no-cache' })
      if(r.ok){
        const raw = await r.json()
        if(Array.isArray(raw)){
          deskRecords = raw.map(x => ({
            ...x,
            kind: x.kind === 'note' ? 'moment' : x.kind,
            origin: x.origin || 'personal',
            draft: false
          }))
        }
      }
    } catch {}
    window.dispatchEvent(new Event('astra:personal-loaded'))
  }

  window.getPersonalRecords = () => deskRecords.slice()
  window.isAstraAuthorMode = () => !!authorSession
  window.getPersonalStreamItems = () => {
    const artItems = journalEntries
      .map((p, idx) => ({ p, idx }))
      .filter(({ p }) => p.origin === 'personal')
      .map(({ p, idx }) => ({
        uid:'art:' + p.slug, kind:'article', id:p.slug, idx,
        title:p.title, subtitle:p.subtitle || '', body:p.body,
        date:p.date, updated:p.updated || '', category:p.category,
        cover:p.cover, pinned:!!p.pinned, origin:'personal', files:[]
      }))
    const dkItems = deskRecords
      .filter(d => d.origin === 'personal')
      .map(d => ({
        uid:'desk:' + d.id, kind:d.kind, id:d.id,
        title:d.title || '', body:d.body || '', date:d.date,
        place:d.place || '', tags:d.tags || [], files:d.files || [],
        captions:d.captions || [], thumbs:d.thumbs || {}, posters:d.posters || {},
        durations:d.durations || {}, dimensions:d.dimensions || {},
        cover:d.cover || '', albumId:d.albumId || '',
        workType:d.workType || '', link:d.link || '',
        inMuseum:!!d.inMuseum, museumSlot:d.museumSlot || '', framePreset:d.framePreset || '',
        pinned:!!d.pinned, origin:'personal', draft:false, rev:d.rev || 1
      }))
    return [...artItems, ...dkItems].sort((a,b) => (b.pinned - a.pinned) || b.date.localeCompare(a.date))
  }

  /* ==================== AUTHOR MODE "＋ 创作" ENTRY ==================== */
  function mountAuthorEntry(){
    if(!authorSession || $('#ps-author-root')) return
    const rail = $('#rail'), mast = rail?.querySelector('.mast')
    if(!mast) return
    const root = document.createElement('div')
    root.id = 'ps-author-root'; root.className = 'ps-create-wrap'
    root.innerHTML = `
      <div class="ps-author-bar">
        <span>本地作者模式</span>
        <button type="button" id="ps-visitor-toggle">访客视角</button>
      </div>
      <button type="button" class="ps-create-btn" id="ps-create-toggle" aria-expanded="false">
        ${icon('plus')}<span>创作</span>
      </button>
      <div class="ps-author-menu" id="ps-create-menu" hidden>
        <a href="/studio#new/article">${icon('article')}写文章</a>
        <a href="/studio#new/moment">${icon('moment')}写随笔</a>
        <a href="/studio#new/photo">${icon('camera')}上传照片</a>
        <a href="/studio#new/film">${icon('film')}发布视频</a>
        <a href="/studio#new/album">${icon('album')}创建相册</a>
        <a href="/studio#new/work">${icon('work')}添加作品</a>
        <hr>
        <a href="/studio">${icon('studio')}打开创作工作台 Studio</a>
        <button type="button" id="ps-quick-build">${icon('shield')}生成公开网站文件</button>
      </div>`
    mast.after(root)

    const toggle = $('#ps-create-toggle'), menu = $('#ps-create-menu')
    toggle.onclick = () => {
      const open = menu.hidden
      menu.hidden = !open
      toggle.setAttribute('aria-expanded', String(open))
    }
    document.addEventListener('click', e => {
      if(!root.contains(e.target)){ menu.hidden = true; toggle.setAttribute('aria-expanded','false') }
    })
    $('#ps-visitor-toggle').onclick = () => {
      const u = new URL(location.href); u.searchParams.set('visitor','1'); location.href = u.href
    }
    $('#ps-quick-build').onclick = async () => {
      const b = $('#ps-quick-build')
      b.textContent = '正在构建…'; b.disabled = true
      try {
        const r = await fetch('/api/build', {
          method:'POST',
          headers:{ 'Content-Type':'application/json', 'X-Astra-Token': authorSession.csrfToken },
          body:'{}'
        })
        const out = await r.json()
        if(!r.ok) throw Error(out.error)
        alert(`已生成本地公开预览（${out.publicArticles} 篇文章 · ${out.publicItems} 条个人内容）。\n访客预览：${out.previewUrl}\n注意：尚未推送至互联网。`)
      } catch(e){ alert('构建失败：' + e.message) }
      finally { b.innerHTML = `${icon('shield')}生成公开网站文件`; b.disabled = false; menu.hidden = true }
    }

    const phone = $('.phonebar')
    if(phone && !$('#ps-phone-create')){
      const a = document.createElement('a')
      a.id = 'ps-phone-create'; a.className = 'ps-phone-create'; a.href = '/studio#new/moment'
      a.innerHTML = `${icon('plus')}创作`
      phone.insertBefore(a, phone.lastElementChild)
    }
  }

  /* ==================== MUSEUM CURATION MODAL ("展入博物馆") ==================== */
  function openCurateModal(item){
    if(!authorSession) return
    let dlg = $('#ps-curate-dlg')
    if(!dlg){
      dlg = document.createElement('dialog')
      dlg.id = 'ps-curate-dlg'
      document.body.append(dlg)
    }
    dlg.innerHTML = `<div class="dlg-head"><h3>展入三维永恒博物馆</h3><button type="button" class="btn" id="cur-close">关闭</button></div>
      <div class="cur-body">
        <p style="margin:0;font:14px/1.7 var(--song);color:var(--soft)">为「${esc(item.title || '无题作品')}」选择记忆长廊中的固定展位：</p>
        <label style="display:grid;gap:6px;font:12.5px var(--sans)"><span>展厅展位</span>
          <select id="cur-slot">${MUSEUM_SLOTS.map(([k,l])=>`<option value="${k}" ${(item.museumSlot||'')===k?'selected':''}>${l}</option>`).join('')}</select>
        </label>
        <label style="display:grid;gap:6px;font:12.5px var(--sans)"><span>古典画框材质</span>
          <select id="cur-frame">
            <option value="" ${!item.framePreset?'selected':''}>自动匹配</option>
            <option value="gilded-grand" ${item.framePreset==='gilded-grand'?'selected':''}>鎏金雕花</option>
            <option value="walnut-gilt" ${item.framePreset==='walnut-gilt'?'selected':''}>胡桃木镶金</option>
            <option value="bronze-archival" ${item.framePreset==='bronze-archival'?'selected':''}>古铜档案</option>
          </select>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:6px">
          <button type="button" id="cur-save" style="padding:8px 16px;border-radius:3px;background:#122630;color:#fff6e5;font:13px var(--sans)">保存并更新预览</button>
        </div>
      </div>`
    dlg.querySelector('#cur-close').onclick = () => dlg.close()
    dlg.querySelector('#cur-save').onclick = async () => {
      const btn = dlg.querySelector('#cur-save'); btn.disabled = true; btn.textContent = '保存中…'
      try {
        const slot = dlg.querySelector('#cur-slot').value
        const framePreset = dlg.querySelector('#cur-frame').value
        const payload = {
          id: item.id, kind: item.kind, title: item.title, body: item.body, date: item.date,
          place: item.place || '', files: item.files || [], captions: item.captions || [],
          posters: item.posters || {}, durations: item.durations || {}, dimensions: item.dimensions || {},
          cover: item.cover || '', workType: item.workType || '', link: item.link || '',
          inMuseum: true, museumSlot: slot, framePreset, pinned: !!item.pinned,
          expectedRev: item.rev || undefined, draft: false, publish: true, origin: 'personal'
        }
        const r = await fetch('/api/desk', {
          method:'POST', headers:{ 'Content-Type':'application/json', 'X-Astra-Token': authorSession.csrfToken },
          body: JSON.stringify(payload)
        })
        if(!r.ok) throw Error((await r.json()).error || '保存失败')
        await fetch('/api/build', {
          method:'POST', headers:{ 'Content-Type':'application/json', 'X-Astra-Token': authorSession.csrfToken },
          body:'{}'
        })
        dlg.close()
        await loadPersonalRecords()
        window.renderHomePersonalStream()
        location.href = `./museum/?work=${encodeURIComponent(item.id)}`
      } catch(e){ alert('展入失败：' + e.message); btn.disabled = false; btn.textContent = '保存并更新预览' }
    }
    dlg.showModal()
  }

  /* ==================== FULLSCREEN PHOTOBOOK LIGHTBOX ==================== */
  let lbDlg = null
  function ensureLightbox(){
    if(lbDlg) return lbDlg
    lbDlg = document.createElement('dialog')
    lbDlg.id = 'ps-lightbox'
    lbDlg.setAttribute('aria-label', '照片与影像放大查看')
    lbDlg.innerHTML = `
      <div class="lb-top">
        <span id="lb-count"></span>
        <div class="lb-top-acts">
          <button type="button" id="lb-pure" title="纯净观赏 (H)">纯净观赏</button>
          <button type="button" id="lb-close" aria-label="关闭">${icon('close')}</button>
        </div>
      </div>
      <div class="lb-stage" id="lb-stage">
        <button type="button" class="lb-nav prev" id="lb-prev" aria-label="上一张">${icon('arrowLeft')}</button>
        <div id="lb-media"></div>
        <button type="button" class="lb-nav next" id="lb-next" aria-label="下一张">${icon('arrowRight')}</button>
      </div>
      <div class="lb-bot"><p id="lb-cap"></p><small id="lb-meta"></small></div>`
    document.body.append(lbDlg)

    const closeLb = () => {
      lbDlg.classList.remove('pure-view')
      lbDlg.close()
      lbDlg.querySelector('#lb-media').replaceChildren()
      lbReturnFocus?.focus?.({ preventScroll:true })
    }
    lbDlg.querySelector('#lb-close').onclick = closeLb
    lbDlg.querySelector('#lb-pure').onclick = () => lbDlg.classList.toggle('pure-view')
    lbDlg.querySelector('#lb-prev').onclick = () => stepLightbox(-1)
    lbDlg.querySelector('#lb-next').onclick = () => stepLightbox(1)
    lbDlg.addEventListener('keydown', e => {
      if(e.key === 'ArrowLeft') stepLightbox(-1)
      if(e.key === 'ArrowRight') stepLightbox(1)
      if(e.key.toLowerCase() === 'h') lbDlg.classList.toggle('pure-view')
      if(e.key === 'Escape'){ e.preventDefault(); closeLb() }
    })
    // Mobile touch swipe
    let sx = 0, sy = 0
    const st = lbDlg.querySelector('#lb-stage')
    st.addEventListener('touchstart', e => { if(e.touches.length===1){ sx = e.touches[0].clientX; sy = e.touches[0].clientY } }, { passive:true })
    st.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy
      if(Math.abs(dx) > Math.max(48, Math.abs(dy)*1.5)) stepLightbox(dx < 0 ? 1 : -1)
    }, { passive:true })
    return lbDlg
  }
  function paintLightbox(){
    const it = lbItems[lbIndex]; if(!it) return
    const mediaBox = lbDlg.querySelector('#lb-media')
    mediaBox.innerHTML = it.video
      ? `<video controls playsinline autoplay src="${esc(it.src)}"></video>`
      : `<img src="${esc(it.src)}" alt="${esc(it.caption || it.title || '')}" ${imgFallbackAttr}>`
    lbDlg.querySelector('#lb-count').textContent = `${lbIndex+1} / ${lbItems.length}`
    lbDlg.querySelector('#lb-cap').textContent = it.caption || it.title || ''
    lbDlg.querySelector('#lb-meta').textContent = [it.date, it.place].filter(Boolean).join(' · ')
    lbDlg.querySelector('#lb-prev').hidden = lbItems.length < 2
    lbDlg.querySelector('#lb-next').hidden = lbItems.length < 2
  }
  function stepLightbox(d){ lbIndex = (lbIndex + d + lbItems.length) % lbItems.length; paintLightbox() }
  window.openPersonalLightbox = (item, startIdx=0) => {
    lbReturnFocus = document.activeElement
    const d = ensureLightbox()
    lbItems = (item.files || []).map((f, idx) => ({
      src: deskMediaSrc(f, item.draft),
      video: isVid(f),
      caption: item.captions?.[idx] || '',
      title: item.title || '',
      date: item.date || '',
      place: item.place || ''
    }))
    if(!lbItems.length) return
    lbIndex = Math.max(0, Math.min(startIdx, lbItems.length - 1))
    paintLightbox()
    if(!d.open) d.showModal()
  }

  /* ==================== HOMEPAGE QUICK CAPTURE (Author Mode Only) ==================== */
  function genHex32(){ return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('') }
  function renderQuickCaptureHTML(){
    if(!authorSession) return ''
    if(!qc.open){
      return `<div class="ps-quick-cap" id="ps-qc">
        <button type="button" class="ps-qc-prompt" id="ps-qc-open">
          <span>今天想留下些什么？</span>
          <span style="font:12px var(--sans);color:var(--rust)">＋ 快速记录</span>
        </button>
      </div>`
    }
    return `<div class="ps-quick-cap is-open" id="ps-qc">
      <div class="ps-qc-body">
        <textarea id="ps-qc-text" placeholder="写下一句话、一个念头，或直接粘贴/拖入照片…">${esc(qc.text)}</textarea>
        ${qc.files.length ? `<div class="ps-qc-thumbs">${qc.files.map((f,i) => `<div class="ps-qc-thumb">${isVid(f)?`<video muted preload="metadata" src="/api/media-file/${encodeURIComponent(f)}"></video>`:`<img src="/api/media-file/${encodeURIComponent(f)}" alt="">`}<button type="button" data-qc-rm="${i}" aria-label="移除">×</button></div>`).join('')}</div>` : ''}
        <div class="ps-qc-bar">
          <div class="ps-qc-tools">
            <label>${icon('camera')}照片<input type="file" id="ps-qc-img" multiple accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif"></label>
            <label>${icon('film')}视频<input type="file" id="ps-qc-vid" accept="video/mp4,video/webm,video/quicktime,video/*"></label>
            <a href="/studio#${qc.id ? 'edit/moment/' + qc.id : 'new/moment'}">展开完整编辑 ↗</a>
          </div>
          <div class="ps-qc-actions">
            <span class="ps-qc-status" id="ps-qc-status">${esc(qc.status)}</span>
            <button type="button" class="ps-qc-save" id="ps-qc-save">保存草稿</button>
          </div>
        </div>
      </div>
    </div>`
  }

  function wireQuickCapture(host){
    const root = host.querySelector('#ps-qc'); if(!root) return
    const openBtn = root.querySelector('#ps-qc-open')
    if(openBtn){
      openBtn.onclick = () => {
        qc.open = true; if(!qc.id) qc.id = genHex32()
        window.renderHomePersonalStream()
        $('#ps-qc-text')?.focus()
      }
      return
    }
    const ta = root.querySelector('#ps-qc-text')
    const st = root.querySelector('#ps-qc-status')
    const saveDraft = async (silent=false) => {
      if(!qc.text.trim() && !qc.files.length) return
      if(st) st.textContent = '正在保存…'
      try {
        const d = new Date(); const today = new Date(+d - d.getTimezoneOffset()*60000).toISOString().slice(0,10)
        const r = await fetch('/api/autosave', {
          method:'POST',
          headers:{ 'Content-Type':'application/json', 'X-Astra-Token': authorSession.csrfToken },
          body: JSON.stringify({
            refType:'desk', id: qc.id, kind:'moment', seq: Date.now(),
            payload:{ title:'', body:qc.text, date:today, files:qc.files, origin:'personal' }
          })
        })
        if(!r.ok) throw Error((await r.json()).error || '保存失败')
        const ts = new Date().toTimeString().slice(0,8)
        qc.status = `✓ 已存草稿 · ${ts}`
        if(st) st.textContent = qc.status
        if(!silent){
          qc.open = false; qc.text = ''; qc.files = []; qc.id = ''; qc.status = ''
          window.renderHomePersonalStream()
          notice('已保存至本地草稿箱（未公开）')
        }
      } catch(e){ qc.status = '⚠ ' + e.message; if(st) st.textContent = qc.status }
    }
    const sched = () => {
      if(qc.composing) return
      clearTimeout(qc.timer); qc.timer = setTimeout(() => saveDraft(true), 1000)
    }
    ta.addEventListener('compositionstart', () => { qc.composing = true })
    ta.addEventListener('compositionend', () => { qc.composing = false; qc.text = ta.value; sched() })
    ta.oninput = () => { qc.text = ta.value; sched() }

    const uploadFiles = async files => {
      const errors = []
      if(st) st.textContent = '上传中…'
      for(const f of files){
        try {
          const r = await fetch('/api/media?name=' + encodeURIComponent(f.name || 'paste.png'), {
            method:'POST', headers:{ 'X-Astra-Token': authorSession.csrfToken }, body: f
          })
          const out = await r.json()
          if(!r.ok) throw Error(out.error)
          if(!qc.files.includes(out.name)) qc.files.push(out.name)
        } catch(e){ errors.push(f.name + ' · ' + e.message) }
      }
      qc.status = errors.length ? '未能添加 ' + errors.join('、') : '已附加上传'
      window.renderHomePersonalStream()
      if(!errors.length) saveDraft(true)
    }
    root.querySelector('#ps-qc-img').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if(fs.length) uploadFiles(fs) }
    root.querySelector('#ps-qc-vid').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if(fs.length) uploadFiles(fs) }
    ta.addEventListener('paste', e => {
      const fs = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/') || f.type.startsWith('video/'))
      if(fs.length){ e.preventDefault(); uploadFiles(fs) }
    })
    root.querySelectorAll('[data-qc-rm]').forEach(b => b.onclick = () => {
      qc.files.splice(Number(b.dataset.qcRm), 1); window.renderHomePersonalStream(); sched()
    })
    root.querySelector('#ps-qc-save').onclick = () => saveDraft(false)
  }

  /* ==================== CARD / STREAM RENDERERS ==================== */
  const editBadge = item => !authorSession ? '' : `<a class="ps-edit-link" href="/studio#edit/${item.kind==='article'?'article':item.kind}/${encodeURIComponent(item.id)}">${icon('edit')}编辑</a>`
  const curateBadge = (item, idxKey) => (!authorSession || (item.kind !== 'work' && item.kind !== 'photo') || !item.files?.length) ? '' : `<button type="button" class="ps-curate-btn" data-curate="${idxKey}">${icon('museum')}${item.inMuseum?'调整展位':'展入博物馆'}</button>`
  const pinBadge = item => item.pinned ? `<span class="ps-pin-tag">${icon('pin')}置顶</span>` : ''

  window.renderPersonalItemHTML = (item, idxKey) => {
    const files = item.files || []
    if(item.kind === 'moment'){
      const isBrief = !files.length && !item.title && item.body.length <= 72
      const mediaHtml = files.length ? `<div class="ps-inline-media">${files.map((f, fi) =>
        isVid(f)
          ? `<video controls playsinline preload="none" ${item.posters?.[f]?`poster="${deskMediaSrc(item.posters[f],item.draft)}"`:''} src="${deskMediaSrc(f,item.draft)}"></video>`
          : `<button type="button" data-lb="${idxKey}:${fi}" aria-label="放大照片"><img loading="lazy" src="${thumbSrc(item,f)}" alt="${esc(item.captions?.[fi]||item.title||'随笔照片')}" ${imgFallbackAttr}></button>`
      ).join('')}</div>` : ''
      return `<article class="ps-item ps-moment ${isBrief?'is-brief':''}">
        <div class="ps-date-col"><strong>${esc(item.date.slice(5).replace('-','.'))}</strong>${esc(item.date.slice(0,4))} ${pinBadge(item)} ${editBadge(item)}</div>
        <div class="ps-moment-body">${item.title?`<h3>${esc(item.title)}</h3>`:''}${item.body?`<p>${esc(item.body)}</p>`:''}${mediaHtml}</div>
      </article>`
    }
    if(item.kind === 'photo'){
      const show = files.slice(0, 4)
      const d0 = item.dimensions?.[files[0]]
      const isPortraitSingle = show.length === 1 && d0 && d0[1] > d0[0] * 1.05
      const museumBadge = item.inMuseum ? `<a class="ps-action-link" href="./museum/?work=${encodeURIComponent(item.id)}">已在 3D 展厅${item.museumSlot?' · '+item.museumSlot:''}展出 ${icon('external')}</a>` : ''
      if(isPortraitSingle){
        return `<article class="ps-item ps-photo">
          <div class="ps-photo-meta"><span class="ps-kind">摄影</span><time>${esc(item.date.replaceAll('-','.'))}</time>${item.place?`<span>${esc(item.place)}</span>`:''}${pinBadge(item)}${editBadge(item)}${curateBadge(item,idxKey)}</div>
          <div class="ps-photo-single-portrait">
            <button type="button" data-lb="${idxKey}:0" aria-label="查看照片"><img loading="lazy" src="${deskMediaSrc(files[0],item.draft)}" alt="${esc(item.captions?.[0]||item.title||'摄影作品')}" ${imgFallbackAttr}></button>
            <div>${item.title?`<h3>${esc(item.title)}</h3>`:''}${item.body?`<p>${esc(item.body)}</p>`:''}${museumBadge}</div>
          </div>
        </article>`
      }
      const gridCls = show.length === 1 ? 'n1' : show.length === 2 ? 'n2' : show.length === 3 ? 'n3' : 'n4'
      return `<article class="ps-item ps-photo">
        <div class="ps-photo-meta"><span class="ps-kind">摄影</span><time>${esc(item.date.replaceAll('-','.'))}</time>${item.place?`<span>${esc(item.place)}</span>`:''}${pinBadge(item)}${editBadge(item)}${curateBadge(item,idxKey)}</div>
        <div class="ps-photo-grid ${gridCls}">${show.map((f,fi) => `<button type="button" data-lb="${idxKey}:${fi}" aria-label="查看照片 ${fi+1}"><img loading="lazy" src="${show.length===1?deskMediaSrc(f,item.draft):thumbSrc(item,f)}" alt="${esc(item.captions?.[fi]||item.title||'摄影作品')}" ${imgFallbackAttr}>${fi===3&&files.length>4?`<span class="ps-photo-more">+${files.length-4}</span>`:''}</button>`).join('')}</div>
        ${item.title?`<h3>${esc(item.title)}</h3>`:''}
        ${item.body?`<p>${esc(item.body)}</p>`:''}
        ${museumBadge}
      </article>`
    }
    if(item.kind === 'film'){
      const f0 = files[0] || ''
      const d0 = item.dimensions?.[f0]
      const isVert = d0 && d0[1] > d0[0]
      const pSrc = item.posters?.[f0] ? deskMediaSrc(item.posters[f0], item.draft) : (item.cover && !isVid(item.cover) ? deskMediaSrc(item.cover, item.draft) : '')
      const dur = fmtDur(item.durations?.[f0])
      return `<article class="ps-item ps-film ${isVert?'is-vertical':''}">
        <div class="ps-film-stage" data-vid-box="${idxKey}">
          ${pSrc ? `<img src="${pSrc}" alt="${esc(item.title||'视频封面')}" ${imgFallbackAttr}>` : `<video muted preload="metadata" src="${deskMediaSrc(f0,item.draft)}"></video>`}
          <button type="button" class="ps-film-play" data-play="${idxKey}" aria-label="播放视频"><i>${icon('play')}</i></button>
          ${dur?`<span class="ps-film-dur">${dur}</span>`:''}
        </div>
        <div class="ps-film-info">
          <div class="ps-item-meta"><span class="ps-kind">影像</span><time>${esc(item.date.replaceAll('-','.'))}</time>${item.place?`<span>${esc(item.place)}</span>`:''}${pinBadge(item)}${editBadge(item)}</div>
          <h3>${esc(item.title || '无题影像')}</h3>
          ${item.body?`<p>${esc(item.body)}</p>`:''}
        </div>
      </article>`
    }
    if(item.kind === 'album'){
      const covFile = item.cover || item.thumbs?.[files[0]] || item.posters?.[files[0]] || files[0]
      const cov = covFile && !isVid(covFile) ? deskMediaSrc(covFile, item.draft) : ''
      return `<article class="ps-item ps-album">
        <a class="ps-album-cov" href="#album/${encodeURIComponent(item.id)}">${cov?`<img loading="lazy" src="${cov}" alt="${esc(item.title)}" ${imgFallbackAttr}>`:''}</a>
        <div>
          <div class="ps-item-meta"><span class="ps-kind">相册</span><time>${esc(item.date.replaceAll('-','.'))}</time><span>${files.length} 件</span>${pinBadge(item)}${editBadge(item)}</div>
          <h3><a style="color:inherit;text-decoration:none" href="#album/${encodeURIComponent(item.id)}">${esc(item.title)}</a></h3>
          ${item.body?`<p>${esc(item.body)}</p>`:''}
          <a class="ps-action-link" href="#album/${encodeURIComponent(item.id)}">翻开相册 ${icon('arrowRight')}</a>
        </div>
      </article>`
    }
    if(item.kind === 'work'){
      const f0 = files[0] || ''
      const cov = item.cover && !isVid(item.cover) ? deskMediaSrc(item.cover, item.draft) : (f0 ? thumbSrc(item, f0) : '')
      return `<article class="ps-item ps-work">
        <div class="ps-album-cov">${cov?`<button type="button" style="padding:0;width:100%;height:100%;display:block" data-lb="${idxKey}:0"><img loading="lazy" src="${cov}" alt="${esc(item.title)}" ${imgFallbackAttr}></button>`:''}</div>
        <div>
          <div class="ps-item-meta"><span class="ps-kind">作品${item.workType?' · '+esc(item.workType):''}</span><time>${esc(item.date.replaceAll('-','.'))}</time>${pinBadge(item)}${editBadge(item)}${curateBadge(item,idxKey)}</div>
          <h3>${esc(item.title)}</h3>
          ${item.body?`<p>${esc(item.body)}</p>`:''}
          <div style="display:flex;gap:14px;flex-wrap:wrap">
            ${item.inMuseum?`<a class="ps-action-link" href="./museum/?work=${encodeURIComponent(item.id)}">已在 3D 记忆长廊${item.museumSlot?' · '+item.museumSlot:''}展出 ${icon('external')}</a>`:''}
            ${item.link?`<a class="ps-action-link" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">访问作品 ${icon('external')}</a>`:''}
          </div>
        </div>
      </article>`
    }
    const covSrc = coverUrl(item.cover)
    const ex = typeof excerpt === 'function' ? excerpt(item.body) : item.body.slice(0,80)
    return `<article class="ps-item ps-article ${covSrc?'':'no-cov'}">
      <button type="button" class="ps-article-btn" data-read-idx="${item.idx}">
        <div class="ps-item-meta"><span class="ps-kind">文章 · ${esc(item.category || '笔记')}</span><time>${esc(item.date.replaceAll('-','.'))}</time>${item.updated?`<span>修改于 ${esc(item.updated.replaceAll('-','.'))}</span>`:''}${pinBadge(item)}</div>
        <h3>${esc(item.title)}</h3>
        <p>${esc(ex)}</p>
      </button>
      ${covSrc?`<div class="ps-article-cov"><img loading="lazy" src="${esc(covSrc)}" alt="" ${imgFallbackAttr}></div>`:''}
    </article>`
  }

  function wirePersonalInteractions(container, items){
    container.querySelectorAll('[data-lb]').forEach(b => b.onclick = () => {
      const [key, fi] = b.dataset.lb.split(':')
      const it = items[Number(key)]
      if(it) window.openPersonalLightbox(it, Number(fi))
    })
    container.querySelectorAll('[data-curate]').forEach(b => b.onclick = () => {
      const it = items[Number(b.dataset.curate)]
      if(it) openCurateModal(it)
    })
    container.querySelectorAll('[data-read-idx]').forEach(b => b.onclick = () => read(Number(b.dataset.readIdx)))
    container.querySelectorAll('[data-play]').forEach(b => b.onclick = () => {
      const it = items[Number(b.dataset.play)]
      if(!it || !it.files?.length) return
      const box = container.querySelector(`[data-vid-box="${b.dataset.play}"]`)
      if(box) box.innerHTML = `<video controls autoplay playsinline src="${esc(deskMediaSrc(it.files[0], it.draft))}"></video>`
    })
  }

  /* ==================== HOMEPAGE "近况" STREAM ==================== */
  window.renderHomePersonalStream = () => {
    const host = $('#personal-stream')
    if(!host) return
    const all = window.getPersonalStreamItems()
    const filtered = all.filter(x => streamFilter === 'all' || x.kind === streamFilter)
    const tabs = [['all','全部'],['moment','随笔'],['article','文章'],['photo','摄影'],['film','影像'],['work','作品'],['album','相册']]
    host.innerHTML = `
      ${renderQuickCaptureHTML()}
      <div class="ps-head">
        <div><em>Recent Days</em><h2>近况</h2><p>我写下的字、拍到的光与留下的影像。宇宙是背景，日子才是内容。</p></div>
        <div class="ps-tabs" role="group" aria-label="筛选近况">
          ${tabs.map(([k,l]) => `<button type="button" data-sf="${k}" aria-pressed="${streamFilter===k}">${l}</button>`).join('')}
        </div>
      </div>
      <div id="ps-list"></div>`
    wireQuickCapture(host)
    const list = host.querySelector('#ps-list')
    if(!all.length){
      list.innerHTML = `<div class="ps-empty">
        <h3>这里还是一页空白的纸。</h3>
        <p>现有的手记与天文影像都保留在下方「星野特刊」与「观星台」中，不冒充你的个人记录。当你写下第一句随笔、拍下第一张照片时，这里会真正属于你。</p>
        ${authorSession?`<div class="ps-empty-acts">
          <a href="/studio#new/moment">${icon('moment')}写第一条随笔</a>
          <a href="/studio#new/photo">${icon('camera')}上传照片</a>
          <a href="/studio#new/article">${icon('article')}写长文章</a>
        </div>`:''}
      </div>`
    } else if(!filtered.length){
      list.innerHTML = `<p style="color:var(--soft);font:14.5px var(--song);padding:18px 0">这个分类下暂时还没有内容。</p>`
    } else {
      const shown = filtered.slice(0, 12)
      list.innerHTML = `<div class="ps-stream">${shown.map((it, i) => window.renderPersonalItemHTML(it, i)).join('')}</div>`
      wirePersonalInteractions(list, shown)
    }
    host.querySelectorAll('[data-sf]').forEach(b => b.onclick = () => {
      streamFilter = b.dataset.sf
      window.renderHomePersonalStream()
    })
  }

  /* ==================== DEDICATED SECTION PAGES ==================== */
  window.renderPersonalSection = (container, section, arg) => {
    const all = window.getPersonalStreamItems()
    if(section === 'album' && arg){
      const alb = deskRecords.find(d => d.id === arg && d.kind === 'album')
      if(!alb){ container.innerHTML = `<div class="ps-empty"><h3>未找到该相册</h3><a class="ps-action-link" href="#albums">返回相册列表</a></div>`; return }
      const cov = (alb.cover && !isVid(alb.cover)) ? deskMediaSrc(alb.cover, alb.draft) : (alb.files[0] && !isVid(alb.files[0]) ? deskMediaSrc(alb.files[0], alb.draft) : '')
      container.innerHTML = `<div class="ex-page">
        <p style="margin:0 0 14px"><a class="ps-action-link" href="#albums">${icon('arrowLeft')}返回相册</a></p>
        <div class="ps-album-hero">
          ${cov?`<img src="${cov}" alt="${esc(alb.title)}" ${imgFallbackAttr}>`:'<div></div>'}
          <div><div class="ps-item-meta"><span class="ps-kind">个人相册</span><time>${esc(alb.date.replaceAll('-','.'))}</time><span>${alb.files.length} 件</span>${editBadge({kind:'album',id:alb.id})}</div><h2>${esc(alb.title)}</h2><p>${esc(alb.body)}</p></div>
        </div>
        <div class="ps-book-grid">${alb.files.map((f,i) => `<figure>
          ${isVid(f) ? `<video controls playsinline preload="metadata" src="${deskMediaSrc(f,alb.draft)}"></video>` : `<button type="button" data-lb="0:${i}"><img loading="lazy" src="${deskMediaSrc(f,alb.draft)}" alt="${esc(alb.captions?.[i]||alb.title)}" ${imgFallbackAttr}></button>`}
          ${alb.captions?.[i]?`<figcaption>${esc(alb.captions[i])}</figcaption>`:''}
        </figure>`).join('')}</div>
      </div>`
      wirePersonalInteractions(container, [alb])
      return
    }

    const meta = {
      moments:{ em:'Moments', title:'随笔', desc:'不设门槛地记下一句话、一张照片、一段视频，或一个刚掠过的念头。', create:'moment', btn:'写随笔' },
      articles:{ em:'Articles', title:'文章', desc:'长文、学习笔记、数学与工程记录，支持公式与代码块排版。', create:'article', btn:'写文章' },
      photos:{ em:'Photos', title:'摄影', desc:'光曾经来过这里。保留原始构图，不加强制滤镜。', create:'photo', btn:'上传照片' },
      films:{ em:'Films', title:'影像', desc:'自己拍下的片段与短片，点击后按需加载播放。', create:'film', btn:'发布视频' },
      albums:{ em:'Albums', title:'相册', desc:'按时间与主题整理的个人摄影集。', create:'album', btn:'创建相册' },
      works:{ em:'Works', title:'作品', desc:'完成的摄影、设计、编程、绘画与三维作品。', create:'work', btn:'添加作品' }
    }[section]
    if(!meta) return

    const kindKey = section === 'moments' ? 'moment' : section === 'articles' ? 'article' : section === 'photos' ? 'photo' : section === 'films' ? 'film' : section === 'albums' ? 'album' : 'work'
    const items = all.filter(x => x.kind === kindKey)

    let collectionBlock = ''
    if(section === 'articles'){
      const legacyArts = journalEntries.map((p,idx) => ({ p, idx })).filter(({p}) => p.origin !== 'personal')
      if(legacyArts.length){
        collectionBlock = `<div class="ps-sep"><h3>星野特刊 · 既往手记</h3><small>${legacyArts.length} 篇（原有创刊卷，与个人新写文章分开展示）</small></div>
          <div class="ps-stream">${legacyArts.map(({p,idx}) => {
            const cov = coverUrl(p.cover)
            return `<article class="ps-item ps-article ${cov?'':'no-cov'}"><button type="button" class="ps-article-btn" data-read-idx="${idx}"><div class="ps-item-meta"><span class="ps-kind">${esc(p.category)}</span><time>${esc(p.date.replaceAll('-','.'))}</time></div><h3>${esc(p.title)}</h3><p>${esc(excerpt(p.body))}</p></button>${cov?`<div class="ps-article-cov"><img loading="lazy" src="${esc(cov)}" alt=""></div>`:''}</article>`
          }).join('')}</div>`
      }
    } else if(section === 'albums'){
      collectionBlock = `<div class="ps-sep"><h3>星野馆藏 · 航天影像选辑</h3><small>NASA / JPL 公开档案（非作者个人拍摄）</small></div>
        <div class="ps-stream"><article class="ps-item ps-album">
          <button type="button" class="ps-album-cov" style="padding:0;border:0" onclick="visit('atlas')"><img loading="lazy" src="earth.jpg" alt="四次回望地球"></button>
          <div><div class="ps-item-meta"><span class="ps-kind">馆藏档案</span><time>1968 — 2010</time><span>4 幅</span></div><h3>四次回望地球</h3><p>从月球轨道到太阳系深处，阿波罗八号、旅行者一号、卡西尼号与信使号回头看了一眼。</p><button type="button" class="ps-action-link" onclick="visit('atlas')">前往观星台 ${icon('arrowRight')}</button></div>
        </article></div>`
    } else if(section === 'works'){
      collectionBlock = `<div class="ps-sep"><h3>星野馆藏 · 艺术与程序图版</h3><small>含梵高公开画作与馆藏图版（附原始署名）</small></div>
        <p style="margin:0 0 14px"><button type="button" class="ps-action-link" onclick="location.hash='gallery/work'">查看原有画廊图版 ${icon('arrowRight')}</button>　·　<a class="ps-action-link" href="./museum/?hall=gallery">步入 3D 记忆长廊 ${icon('external')}</a></p>`
    }

    container.innerHTML = `<div class="ex-page">
      <div class="ex-head">
        <div><i>${meta.em}</i><h2>${meta.title}</h2><p style="margin:4px 0 0;color:var(--soft);font:14.5px var(--song)">${meta.desc}</p></div>
        ${authorSession?`<a class="ps-create-btn" style="display:inline-flex;align-items:center;gap:6px;padding:9px 16px;border-radius:4px;background:#122630;color:#ebd097;text-decoration:none;font:600 13px var(--sans)" href="/studio#new/${meta.create}">${icon('plus')}${meta.btn}</a>`:''}
      </div>
      ${items.length
        ? `<div class="ps-stream">${items.map((it,i) => window.renderPersonalItemHTML(it, i)).join('')}</div>`
        : `<div class="ps-empty"><h3>这里还没有你自己的${meta.title}。</h3><p>${authorSession?'点击右上角按钮即可开始创建，所有文件都会保存在你的电脑上。':'作者尚未公开这一栏目的个人内容。'}</p></div>`}
      ${collectionBlock}
    </div>`
    wirePersonalInteractions(container, items)
  }

  async function initPersonal(){
    await Promise.all([probeAuthorMode(), loadPersonalRecords()])
    mountAuthorEntry()
    window.renderHomePersonalStream()
  }
  initPersonal()
})()
