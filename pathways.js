// Editorial links are keyed on the immutable slug. Skip links to withdrawn articles.
function buildPathways(i) {
 const part = document.createDocumentFragment()
 const curated = typeof connections === 'undefined' ? [] : connections[keys[i]] || []
 const destinations = new Set([keys[i]])
 const links = []
 for (const [slug, note] of curated) {
  if (destinations.has(slug) || !keys.includes(slug)) continue
  destinations.add(slug)
  links.push([slug, note])
 }
 // New public articles can find peers before any editorial links are written.
 for (const post of journalEntries) {
  if (links.length >= 2) break
  if (post.category !== posts[i][1] || destinations.has(post.slug)) continue
  destinations.add(post.slug)
  links.push([post.slug, excerpt(post.body)])
 }
 for (const [slug, note] of links) {
  const index=keys.indexOf(slug)
  if(index<0||index===i)continue
  const [name,tag,,file]=posts[index]
  const row=document.createElement('a')
  row.href='#post/' + slug
  row.className='next-reading'
  const cov = file ? (file.includes('/') ? file : file + '.jpg') : ''
  row.innerHTML=`${cov?`<img loading="lazy" alt="" src="${escapeText(cov)}">`:''}<span><small>${escapeText(tag)}</small><strong>${escapeText(name)}</strong><em>${escapeText(note)}</em></span><svg viewBox="0 0 24 24"><path d="M3 12h18m-6-6 6 6-6 6"/></svg>`
  row.onclick=event=>{
   if(event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return
   event.preventDefault()
   read(index)
   body.querySelector('h2').tabIndex=-1
   body.querySelector('h2').focus({preventScroll:true})
  }
  part.append(row)
 }
 if(part.childElementCount){
  const related=document.createElement('aside')
  related.className='related'
  related.innerHTML='<h3>沿着这篇读下去</h3>'
  related.append(part)
  body.querySelector('.end').after(related)
 }
 const headings=[...body.querySelectorAll(':scope > h3')]
 if(!headings.length)return
 const outline=document.createElement('details')
 outline.className='outline'
 outline.innerHTML='<summary>'+icon('list')+'篇内目录 <small>'+headings.length+' 节</small></summary>'
 headings.forEach((h,k)=>{
  const button=document.createElement('button')
  button.textContent=String(k+1).padStart(2,'0')+'　'+h.textContent
  button.onclick=()=>{
   outline.open=false
   h.tabIndex=-1
   h.focus({preventScroll:true})
   modal.scrollTo({top:modal.scrollTop+h.getBoundingClientRect().top-modal.getBoundingClientRect().top-82,behavior:reduce?'instant':'smooth'})
  }
  outline.append(button)
 })
 body.querySelector('.byline').after(outline)
}
