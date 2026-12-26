// Editorial links are keyed on the immutable slug. Skip links to withdrawn articles.
function buildPathways(i) {
 const part = document.createDocumentFragment()
 const links = typeof connections === 'undefined' ? [] : connections[keys[i]] || []
 for (const [slug, note] of links) {
  const index=keys.indexOf(slug)
  if(index<0||index===i)continue
  const [name,tag,,file]=posts[index]
  const row=document.createElement('button')
  row.className='next-reading'
  row.innerHTML=`<img loading="lazy" alt="" src="${file}.jpg"><span><small>${escapeText(tag)}</small><strong>${escapeText(name)}</strong><em>${escapeText(note)}</em></span><svg viewBox="0 0 24 24"><path d="M3 12h18m-6-6 6 6-6 6"/></svg>`
  row.onclick=()=>read(index)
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
