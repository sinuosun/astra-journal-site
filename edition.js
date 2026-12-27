;(() => {
const drawer = matchMedia('(max-width: 860px)')
const routes = {
  home:'首页',
  moments:'随笔',
  articles:'文章',
  photos:'摄影',
  films:'影像',
  albums:'相册',
  album:'相册详情',
  works:'作品',
  chronicle:'光阴',
  archive:'归档',
  constellation:'记忆星图',
  atlas:'观星台',
  gallery:'馆藏画廊',
  saved:'我的收藏',
  history:'阅读足迹'
}
let page = '', routeArg = '', timer, selectedYear = '', selectedMonth = '', selectedTag = '', selectedKind = 'all', ascending = false
const shell = $('#subpage')
const recent = () => recentItems().filter(item => Number.isFinite(item.at))

function notice(message){
  const n = $('#notice')
  n.textContent = message; n.classList.add('visible')
  clearTimeout(timer); timer = setTimeout(() => n.classList.remove('visible'), 1800)
}

const navIconMap = { moments:'moment', articles:'article', photos:'camera', films:'film', albums:'album', works:'work', chronicle:'chronicle' }
const navItem = (k, label) => `<button class="destination" data-route="${k}" title="${label}" onclick="visit('${k}')">${icon(navIconMap[k]||k)}<span>${label}</span><small></small></button>`

$('#routes').innerHTML =
  '<div class="navGroup">' +
    navItem('home', routes.home) +
    navItem('moments', routes.moments) +
    navItem('articles', routes.articles) +
    navItem('photos', routes.photos) +
    navItem('films', routes.films) +
    navItem('albums', routes.albums) +
    navItem('works', routes.works) +
  '</div>' +
  '<div class="navGroup"><label>时间与馆藏</label>' +
    navItem('chronicle', routes.chronicle) +
    navItem('constellation', routes.constellation) +
    navItem('atlas', routes.atlas) +
    `<a class="destination destination-link" href="./museum/" title="步入三维永恒博物馆">${icon('museum')}<span>永恒博物馆</span><small>3D</small></a>` +
  '</div>' +
  '<div class="navGroup"><label>索引</label>' +
    navItem('archive', routes.archive) +
    navItem('saved', routes.saved) +
    navItem('history', routes.history) +
    `<button class="destination" title="关于我" onclick="panel('关于')">${icon('about')}<span>关于我</span><small></small></button>` +
  '</div>'

$('[data-route=archive] small').textContent = posts.length
if(!/Mac|iPhone|iPad/.test(navigator.platform)) $('.find kbd').textContent = 'Ctrl K'

function updateRail(){
  $('[data-route=saved] small').textContent = saved.size
  $('[data-route=history] small').textContent = recent().length
  const last = recent().find(item => { const p = Number(get('read-'+item.slug)); return p > .04 && p < .98 })
  const i = last ? keys.indexOf(last.slug) : -1
  $('#resume').innerHTML = i < 0 ? '' : `<button onclick="read(${i})">${icon('book')}<small>继续阅读</small><span>${escapeText(posts[i][0])}</span><b>${Math.round(get('read-'+last.slug)*100)}%</b></button>`
}

$('#dock').innerHTML =
  ['home','moments','photos','chronicle','archive'].map((key,i) =>
    `<button data-dest="${key}">${icon(navIconMap[key]||key)}${['首页','随笔','摄影','光阴','归档'][i]}</button>`
  ).join('')
for(const node of $$('#dock button')) node.onclick = () => visit(node.dataset.dest)

function focusRoute(){
  for(const node of $$('#dock button')){
    if(node.dataset.dest === page) node.setAttribute('aria-current','page')
    else node.removeAttribute('aria-current')
  }
  for(const node of $$('.destination')){
    const chosen = node.dataset.route === page && !(page==='archive' && selectedTag) ||
      page === 'archive' && categoryList[Number(node.dataset.tag)+1] === selectedTag
    if(chosen) node.setAttribute('aria-current','page')
    else node.removeAttribute('aria-current')
  }
}

window.foldRail = () => {
  if(drawer.matches){ closeMenu(); return }
  document.body.classList.toggle('compact')
  put('compact', document.body.classList.contains('compact') ? '1' : '0')
  updateFold()
}
function updateFold(){
  const bl = drawer.matches ? '关闭导航' : document.body.classList.contains('compact') ? '展开侧栏' : '折叠侧栏'
  $('#fold').title = bl; $('#fold').setAttribute('aria-label', bl)
  $('#fold').innerHTML = icon(drawer.matches ? 'close' : 'fold')
}
drawer.addEventListener('change', () => { closeMenu(); updateFold() })
document.body.classList.toggle('compact', get('compact') === '1'); updateFold()

window.layout = mode => {
  const list = mode === 'lines'
  $('#journal').classList.toggle('linear', list)
  $('#tiles').setAttribute('aria-pressed', !list)
  $('#lines').setAttribute('aria-pressed', list)
  put('layout', mode)
}
layout(get('layout') || 'tiles')

function paintTheme(){
  const dark = get('night') === '1'
  document.body.classList.toggle('night', dark)
  $('#night').innerHTML = icon(dark ? 'sun' : 'moon')
  $('#night').title = dark ? '切换日间模式' : '切换夜间模式'
  $('#night').setAttribute('aria-label', $('#night').title)
}
window.switchNight = () => {
  const dark = get('night') !== '1'
  put('night', dark ? '1' : '0')
  theme = dark ? '夜色' : '纸白'
  put('mode', theme)
  if(document.startViewTransition && !reduce) document.startViewTransition(paintTheme)
  else paintTheme()
}
paintTheme()

window.shufflePost = () => {
  if(!keys.length){ notice('目前还没有公开长文'); return }
  const pool = keys.filter(slug => slug !== get('last-random'))
  const slug = pool[Math.floor(Math.random()*pool.length)] || keys[0]
  put('last-random', slug)
  read(keys.indexOf(slug))
}

function renderArchive(){
  const yearList = [...new Set(journalEntries.map(p => p.date.slice(0,4)))]
  const monthList = ['01','02','03','04','05','06','07','08','09','10','11','12']
  const totalWords = journalEntries.reduce((sum, p) => sum + Array.from(p.body.replace(/\s/g,'')).length, 0)
  shell.innerHTML = `<div class="catalog">
    <div class="pageHeading">
      <div><em>Archives</em><h2>手记归档</h2><p style="margin:6px 0 0;color:var(--soft);font:14px/1.75 var(--song)">有些年份已经很远了，翻开的时候，仍然听得见当时的雨。已收录 ${journalEntries.length} 篇 · 约 ${totalWords.toLocaleString()} 字。</p></div>
      <button class="bordered" onclick="shufflePost()">${icon('shuffle')} 随机翻阅</button>
    </div>
    <div class="facets" style="flex-wrap:wrap">
      <select aria-label="年份"><option value="">所有年份</option>${yearList.map(y=>'<option>'+y+'</option>').join('')}</select>
      <select aria-label="月份"><option value="">所有月份</option>${monthList.map(m=>'<option value="'+m+'">'+Number(m)+' 月</option>').join('')}</select>
      <select aria-label="分类"><option value="">所有主题</option>${categoryList.slice(1).map(c=>'<option>'+escapeText(c)+'</option>').join('')}</select>
      <select aria-label="收藏状态"><option value="all">全部篇目</option><option value="saved">仅看收藏</option><option value="long">长文 (≥ 600 字)</option></select>
      <button id="order"></button>
    </div>
    <div id="archiveBody"></div>
  </div>`
  const [ys, ms, ts, ks] = shell.querySelectorAll('select')
  ys.value = selectedYear; ms.value = selectedMonth; ts.value = selectedTag; ks.value = selectedKind

  function paintRows(){
    selectedYear = ys.value; selectedMonth = ms.value; selectedTag = ts.value; selectedKind = ks.value
    focusRoute()
    $('#order').innerHTML = icon('list') + (ascending ? '最早优先' : '最新优先')
    let last = '', out = ''
    const all = journalEntries
      .map((p,i) => ({...p, i}))
      .filter(p =>
        (!selectedYear || p.date.startsWith(selectedYear)) &&
        (!selectedMonth || p.date.slice(5,7) === selectedMonth) &&
        (!selectedTag || p.category === selectedTag) &&
        (selectedKind === 'all' || (selectedKind === 'saved' && saved.has(p.i)) || (selectedKind === 'long' && Array.from(p.body.replace(/\s/g,'')).length >= 600))
      )
    for(const p of ascending ? all.reverse() : all){
      const month = p.date.slice(0,7)
      if(last !== month) out += '<h3>' + month.replace('-',' 年 ') + ' 月</h3>'
      last = month
      const words = Array.from(p.body.replace(/\s/g,'')).length
      out += `<button class="archiveRow" onclick="read(${p.i})"><time>${p.date.slice(-2)} 日</time><span>${escapeText(p.title)}</span><small>${escapeText(p.category)} · ${words} 字</small>${saved.has(p.i)?icon('saved'):''}</button>`
    }
    $('#archiveBody').innerHTML = out || (!journalEntries.length
      ? '<div class="ps-empty" style="margin-top:16px"><h3>还没有公开的长文章。</h3><p>你已经写下的随笔、照片、影像和作品会按日期陈列在「光阴」时间轴中。</p><div class="ps-empty-acts"><button type="button" class="bordered" onclick="visit(\'chronicle\')">前往光阴时间轴</button></div></div>'
      : '<p style="color:var(--soft);padding:24px 0">这个时间段里还没有符合条件的手记。换个筛选条件试试。</p>')
  }
  ys.onchange = ms.onchange = ts.onchange = ks.onchange = () => {
    paintRows()
    history.replaceState({}, '', '#archive' + (selectedTag ? '/' + encodeURIComponent(selectedTag) : ''))
  }
  $('#order').onclick = () => { ascending = !ascending; paintRows() }
  paintRows()
}

window.topic = i => { selectedTag = categoryList[i+1]; selectedYear = ''; selectedMonth = ''; visit('archive', true) }

function renderPage(){
  $('#home').hidden = page !== 'home'
  shell.hidden = page === 'home'
  shell.replaceChildren()
  if(page === 'home') window.renderHomePersonalStream?.()
  if(['moments','articles','photos','films','albums','album','works'].includes(page)) window.renderPersonalSection?.(shell, page, routeArg)
  if(page === 'chronicle') window.renderChronicle?.(shell)
  if(page === 'archive') renderArchive()
  if(page === 'constellation') window.renderConstellation?.(shell)
  if(page === 'saved' || page === 'history') renderLibrary(shell, page)
  if(page === 'atlas') renderAtlas(shell)
  if(page === 'gallery') renderExhibition(shell)
  if(page === 'home') alignTab()
  document.title = page === 'home' ? 'Astra · 星野手记' : routes[page] + ' · 星野手记'
  focusRoute(); updateRail()
}

window.visit = (route, tagged=false, replace=false) => {
  closeMenu(); hidePeek()
  if(!Object.hasOwn(routes, route)) route = 'home'
  if(!tagged){ selectedTag = ''; selectedYear = ''; selectedMonth = ''; routeArg = '' }
  page = route
  const hash = route === 'home' ? '' : '#' + route + (selectedTag ? '/' + encodeURIComponent(selectedTag) : (routeArg ? '/' + encodeURIComponent(routeArg) : ''))
  if(!replace && location.hash !== hash) history.pushState({}, '', location.pathname + location.search + hash)
  renderPage()
  scrollTo(0, 0)
}

function fromURL(){
  if(location.hash.startsWith('#post/')){ if(!page){ page = 'home'; focusRoute(); updateRail() } return }
  let [route, tag] = location.hash.slice(1).split('/')
  try { tag = decodeURIComponent(tag || '') } catch { tag = '' }
  // Preserve legacy #gallery/note -> independent Moments view
  if(route === 'gallery' && tag === 'note'){ visit('moments', false, true); return }
  if(route === 'gallery' && page === 'gallery'){ renderExhibition(shell); return }
  if(route === 'album' && tag){ routeArg = tag; page = 'album'; renderPage(); scrollTo(0,0); return }
  if(page === (route || 'home') && (!tag || tag === selectedTag)) return
  selectedTag = categoryList.includes(tag) ? tag : ''
  visit(route, !!selectedTag, true)
}
window.addEventListener('astra:personal-loaded', () => {
  if(['moments','articles','photos','films','albums','album','works','chronicle'].includes(page)) renderPage()
})

window.addEventListener('popstate', fromURL)
window.addEventListener('hashchange', fromURL)
window.addEventListener('astra:historychange', updateRail)
window.addEventListener('astra:save', ({detail}) => {
  updateRail()
  if(!modal.open) notice(saved.has(detail) ? '已点亮，收存在我的收藏' : '已取消收藏')
})
modal.addEventListener('close', () => {
  updateRail()
  document.title = page === 'home' ? 'Astra · 星野手记' : routes[page] + ' · 星野手记'
  if(page === 'saved' || page === 'history' || page === 'archive'){
    const y = scrollY; renderPage(); scrollTo(0, y)
  }
})

window.viewPainting = () => {
  observe(-1, true); $('.viewTop span').textContent = '画作原览'
}
window.shortcuts = () => {
  origin = ''
  show('键盘快捷键', '<div class="shortcuts">' + [
    ['搜索全站','⌘ / Ctrl + K'],['随机翻阅','R'],['切换日夜','D'],
    ['打开快捷键','?'],['关闭窗口','Esc'],['观星台切换照片','← / →'],
    ['放大、缩小、复位','+ / − / 0']
  ].map(([a,b]) => '<div>'+a+'<kbd>'+b+'</kbd></div>').join('') + '</div>')
}
window.subscribe = () => {
  origin = ''
  show('订阅星野手记', '<p>把下面的地址添加到 RSS 阅读器，每当有新的公开手记，你都会在安静的订阅匣里读到它。</p><input readonly aria-label="RSS 地址"><div class="subActions"><button class="bordered">复制地址</button><a href="feed.xml">查看订阅源</a></div>')
  const input = body.querySelector('input'); input.value = new URL('feed.xml', location.href).href
  body.querySelector('.bordered').onclick = async e => {
    const b = e.currentTarget
    try { await navigator.clipboard.writeText(input.value); b.textContent = '已复制' }
    catch { input.select(); b.textContent = '请手动复制' }
  }
}

document.addEventListener('keydown', e => {
  if(e.metaKey || e.ctrlKey || e.altKey || modal.open || viewer.open || document.querySelector('dialog[open]') || e.isComposing) return
  if(e.key === 'Tab' && document.body.classList.contains('drawer-open')){
    const items = $$('#rail button, #rail a').filter(el => el.offsetWidth)
    if(e.shiftKey && document.activeElement === items[0]){ e.preventDefault(); items.at(-1).focus() }
    if(!e.shiftKey && document.activeElement === items.at(-1)){ e.preventDefault(); items[0].focus() }
  }
  if(e.target.matches('input,select,textarea')) return
  if(e.key === '?') shortcuts()
  if(e.key === 'r') shufflePost()
  if(e.key === 'd') switchNight()
})

// Asymmetric Editorial Portal Band (3D Museum of Eternity + Memory Constellation + Earth Archive)
$('#portal').innerHTML = `
  <div class="portal-museum">
    <div>
      <em>Museum of Eternity · 3D</em>
      <h3>星野 · 永恒博物馆</h3>
      <p>一座建在真实银河下的新古典空间。走过悬空石桥，仰望透明玻璃穹顶上的群像《仰观》，循光漫步于十二幅馆藏之间，或跟随三幅精选导览。</p>
    </div>
    <div class="pm-links">
      <a class="pm-main" href="./museum/?hall=atrium">${icon('museum')}踏入星穹大厅</a>
      <a href="./museum/?hall=gallery">记忆长廊</a>
      <a href="./museum/?hall=atrium&view=zenith">仰望穹顶《仰观》</a>
      <a href="./museum/?hall=terrace">观星露台</a>
    </div>
  </div>
  <div class="portal-side">
    <button class="portal-tile" onclick="visit('constellation')">
      <span><em>Constellation</em><strong>记忆星图</strong><small>把文章、作品与展厅按真实线索连成星座。</small></span>
      <b>${icon('constellation')}漫游</b>
    </button>
    <button class="portal-tile" onclick="visit('gallery')">
      <span><em>Gallery</em><strong>个人画廊</strong><small>摄影、程序绘图、相册与随笔的安静陈列。</small></span>
      <b>${icon('gallery')}浏览</b>
    </button>
    <button class="portal-tile" onclick="visit('atlas')">
      <span><em>Earth Archive</em><strong>回望地球</strong><small>1968 至 2010 年，四架相机从远处回头看了一眼。</small></span>
      <b>${icon('atlas')}观星台</b>
    </button>
  </div>`

fromURL()
})()
