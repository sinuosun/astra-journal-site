// Collectible Share Card Generator (星野典藏书签卡)
// Generates a high-DPI 1080x1350 PNG card entirely locally in Canvas.
;(() => {
  const dlg = document.createElement('dialog')
  dlg.id = 'share-card-dlg'
  dlg.setAttribute('aria-label', '生成典藏书签卡')
  dlg.innerHTML = `<div class="sc-head"><strong>典藏书签卡</strong><button type="button" id="sc-close" aria-label="关闭">${icon('close')}</button></div>
    <div class="sc-stage"><canvas id="sc-canvas" width="1080" height="1350"></canvas></div>
    <div class="sc-controls">
      <label>摘录文字<textarea id="sc-quote" rows="3" maxlength="160"></textarea></label>
      <div class="sc-row">
        <div class="sc-themes" role="group" aria-label="卡片纸温">
          <button type="button" data-sc-theme="paper" aria-pressed="true">宣纸</button>
          <button type="button" data-sc-theme="ink" aria-pressed="false">深墨</button>
          <button type="button" data-sc-theme="warm" aria-pressed="false">羊皮</button>
        </div>
        <button type="button" id="sc-save" class="sc-primary">${icon('download')}保存 PNG</button>
      </div>
      <small id="sc-status" role="status"></small>
    </div>`
  document.body.append(dlg)

  const canvas = dlg.querySelector('#sc-canvas')
  const ctx = canvas.getContext('2d')
  const quoteInput = dlg.querySelector('#sc-quote')
  const statusEl = dlg.querySelector('#sc-status')
  let state = { title:'', date:'', category:'', imgSrc:'', link:'', theme:'paper', img:null }

  const PAL = {
    paper: { bg:'#f7f4ec', fg:'#1b2c32', muted:'#5c6b68', accent:'#98522c', rule:'rgba(27,44,50,0.16)' },
    warm:  { bg:'#efe5d2', fg:'#251e18', muted:'#6b5e50', accent:'#8c4727', rule:'rgba(37,30,24,0.18)' },
    ink:   { bg:'#0e1c26', fg:'#f4efe2', muted:'#9cb0b8', accent:'#e2bd7c', rule:'rgba(244,239,226,0.18)' }
  }

  function wrapLines(text, maxW, font){
    ctx.font = font
    const lines = []
    for(const para of text.replace(/\r/g,'').split('\n')){
      let line = ''
      for(const ch of Array.from(para)){
        if(ctx.measureText(line + ch).width > maxW && line){
          lines.push(line); line = ch
        } else line += ch
      }
      lines.push(line)
    }
    return lines.slice(0, 6)
  }

  function draw(){
    const W = 1080, H = 1350, pad = 84
    const p = PAL[state.theme] || PAL.paper
    ctx.fillStyle = p.bg
    ctx.fillRect(0, 0, W, H)

    // Subtle hairline double frame
    ctx.strokeStyle = p.rule
    ctx.lineWidth = 2
    ctx.strokeRect(36, 36, W - 72, H - 72)

    // Header masthead
    ctx.fillStyle = p.accent
    ctx.font = 'italic 500 38px Georgia, serif'
    ctx.fillText('Astra', pad, 108)
    ctx.fillStyle = p.muted
    ctx.font = '400 22px system-ui, "PingFang SC", sans-serif'
    ctx.fillText('星野手记　·　' + (state.category || '典藏'), pad + 112, 105)
    ctx.textAlign = 'right'
    ctx.fillText(state.date || '', W - pad, 105)
    ctx.textAlign = 'left'

    // Artwork print block (preserved aspect cover)
    const imgX = pad, imgY = 148, imgW = W - pad * 2, imgH = 540
    ctx.fillStyle = '#091521'
    ctx.fillRect(imgX, imgY, imgW, imgH)
    if(state.img && state.img.naturalWidth){
      const ir = state.img.naturalWidth / state.img.naturalHeight
      const br = imgW / imgH
      let sx=0, sy=0, sw=state.img.naturalWidth, sh=state.img.naturalHeight
      if(ir > br){ sw = sh * br; sx = (state.img.naturalWidth - sw) / 2 }
      else { sh = sw / br; sy = (state.img.naturalHeight - sh) / 2 }
      ctx.drawImage(state.img, sx, sy, sw, sh, imgX, imgY, imgW, imgH)
    }

    // Vertical vermilion relief seal (星野)
    ctx.save()
    ctx.translate(W - pad - 44, imgY + imgH - 22)
    ctx.rotate(0.04)
    ctx.fillStyle = '#b3442d'
    ctx.fillRect(0, 0, 52, 92)
    ctx.strokeStyle = '#ffead0'
    ctx.lineWidth = 2
    ctx.strokeRect(5, 5, 42, 82)
    ctx.fillStyle = '#ffead0'
    ctx.font = '500 26px "Songti SC", "STSong", serif'
    ctx.textAlign = 'center'
    ctx.fillText('星', 26, 38)
    ctx.fillText('野', 26, 72)
    ctx.restore()

    // Title
    ctx.fillStyle = p.fg
    const titleLines = wrapLines(state.title || '星野手记', imgW - 70, '600 50px "Songti SC", "STSong", Georgia, serif').slice(0, 2)
    let y = 780
    for(const l of titleLines){
      ctx.fillText(l, pad, y)
      y += 68
    }

    // Hairline rule
    ctx.fillStyle = p.accent
    ctx.fillRect(pad, y - 24, 68, 3)

    // Excerpt quote
    const quote = (quoteInput.value || '').trim() || '写下星光，也写下寻常的一天。'
    ctx.fillStyle = p.fg
    const qLines = wrapLines(quote, imgW, '400 32px "Songti SC", "STSong", Georgia, serif')
    let qy = y + 38
    for(const l of qLines){
      ctx.fillText(l, pad, qy)
      qy += 56
    }

    // Footer permalink & minimal star glyph
    ctx.strokeStyle = p.rule
    ctx.beginPath(); ctx.moveTo(pad, H - 138); ctx.lineTo(W - pad, H - 138); ctx.stroke()
    ctx.fillStyle = p.muted
    ctx.font = '400 21px ui-monospace, Menlo, monospace'
    ctx.fillText(state.link.replace(/^https?:\/\//,'').slice(0, 56), pad, H - 88)

    // Engraved four-point Astra star emblem
    ctx.save()
    ctx.translate(W - pad - 20, H - 96)
    ctx.fillStyle = p.accent
    ctx.beginPath()
    ctx.moveTo(0, -18); ctx.quadraticCurveTo(2, -2, 16, 0)
    ctx.quadraticCurveTo(2, 2, 0, 18); ctx.quadraticCurveTo(-2, 2, -16, 0)
    ctx.quadraticCurveTo(-2, -2, 0, -18)
    ctx.fill()
    ctx.restore()
  }

  window.openShareCard = ({ title, date, category, imgSrc, quote, link }) => {
    state = { title, date, category, imgSrc, link: link || location.href, theme: document.body.classList.contains('night') ? 'ink' : 'paper', img: null }
    quoteInput.value = (quote || '').slice(0, 160)
    statusEl.textContent = ''
    dlg.querySelectorAll('[data-sc-theme]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scTheme === state.theme)))
    draw()
    if(imgSrc){
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => { state.img = img; draw() }
      img.onerror = () => { statusEl.textContent = '插图未能载入，已生成纯文字版书签卡。' }
      img.src = imgSrc
    }
    if(!dlg.open) dlg.showModal()
  }

  quoteInput.oninput = draw
  dlg.querySelectorAll('[data-sc-theme]').forEach(btn => btn.onclick = () => {
    state.theme = btn.dataset.scTheme
    dlg.querySelectorAll('[data-sc-theme]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)))
    draw()
  })
  dlg.querySelector('#sc-close').onclick = () => dlg.close()
  dlg.onclick = e => { if(e.target === dlg) dlg.close() }
  dlg.querySelector('#sc-save').onclick = () => {
    try {
      canvas.toBlob(blob => {
        if(!blob){ statusEl.textContent = '浏览器限制了图片导出，请长按或截图保存。'; return }
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'astra-card-' + (state.date || 'note').replace(/\D/g,'') + '.png'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 2000)
        statusEl.textContent = '已导出 1080 × 1350 高清书签卡'
      }, 'image/png')
    } catch {
      statusEl.textContent = '图片跨域限制导致导出失败，建议在本地或同源站点使用。'
    }
  }
})()
