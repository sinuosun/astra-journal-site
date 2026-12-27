// Zero-dependency offline LaTeX-to-MathML renderer for Studio live preview.
// Mirrors astra_math.py closely so formulas match the Reading Room verbatim.
;(() => {
  const NS = 'http://www.w3.org/1998/Math/MathML'
  const GREEK = {
    alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ϵ',varepsilon:'ε',zeta:'ζ',eta:'η',
    theta:'θ',vartheta:'ϑ',iota:'ι',kappa:'κ',lambda:'λ',mu:'μ',nu:'ν',xi:'ξ',pi:'π',
    varpi:'ϖ',rho:'ρ',varrho:'ϱ',sigma:'σ',varsigma:'ς',tau:'τ',upsilon:'υ',phi:'ϕ',
    varphi:'φ',chi:'χ',psi:'ψ',omega:'ω',Gamma:'Γ',Delta:'Δ',Theta:'Θ',Lambda:'Λ',
    Xi:'Ξ',Pi:'Π',Sigma:'Σ',Upsilon:'Υ',Phi:'Φ',Psi:'Ψ',Omega:'Ω'
  }
  const SYMBOLS = {
    infty:'∞',partial:'∂',nabla:'∇',pm:'±',mp:'∓',times:'×',div:'÷',cdot:'·',ast:'∗',
    star:'⋆',circ:'∘',bullet:'•',oplus:'⊕',otimes:'⊗',perp:'⊥',parallel:'∥',
    leq:'≤',le:'≤',geq:'≥',ge:'≥',neq:'≠',ne:'≠',approx:'≈',equiv:'≡',sim:'∼',
    simeq:'≃',cong:'≅',propto:'∝',ll:'≪',gg:'≫',in:'∈',notin:'∉',ni:'∋',
    subset:'⊂',subseteq:'⊆',supset:'⊃',supseteq:'⊇',cup:'∪',cap:'∩',setminus:'∖',
    emptyset:'∅',varnothing:'∅',forall:'∀',exists:'∃',nexists:'∄',neg:'¬',land:'∧',
    lor:'∨',to:'→',rightarrow:'→',leftarrow:'←',leftrightarrow:'↔',Rightarrow:'⇒',
    Leftarrow:'⇐',Leftrightarrow:'⇔',iff:'⇔',implies:'⇒',mapsto:'↦',
    dots:'…',ldots:'…',cdots:'⋯',vdots:'⋮',ddots:'⋱',ell:'ℓ',hbar:'ℏ',Re:'ℜ',Im:'ℑ',
    aleph:'ℵ',angle:'∠',degree:'°',prime:'′',quad:'\u2003',qquad:'\u2003\u2003',
    ',':'\u2009',';':'\u2005',':':'\u2005','!':'',' ':' ','{':'{','}':'}','%':'%','&':'&','_':'_','#':'#','$':'$'
  }
  const BIG_OPS = {
    sum:'∑',prod:'∏',coprod:'∐',int:'∫',iint:'∬',iiint:'∭',oint:'∮',
    bigcup:'⋃',bigcap:'⋂',bigoplus:'⨁',bigotimes:'⨂',
    lim:'lim',limsup:'lim sup',liminf:'lim inf',sup:'sup',inf:'inf',max:'max',min:'min'
  }
  const FUNCS = new Set(['sin','cos','tan','cot','sec','csc','arcsin','arccos','arctan','sinh','cosh','tanh','log','ln','lg','exp','det','dim','ker','deg','gcd','mod','arg','rank','tr','Pr','sgn'])
  const ACCENTS = { hat:'^',bar:'¯',vec:'→',tilde:'˜',dot:'˙',ddot:'¨',widehat:'^',widetilde:'˜',overline:'¯',underline:'_' }
  const BB = { R:'ℝ',N:'ℕ',Z:'ℤ',Q:'ℚ',C:'ℂ',E:'𝔼',P:'ℙ',F:'𝔽' }
  const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

  function parseBody(src){
    const n = src.length
    let i = 0
    const skip = () => { while(i < n && /\s/.test(src[i])) i++ }
    const readRaw = () => {
      skip()
      if(src[i] === '{'){
        i++; const start = i; let depth = 1
        while(i < n && depth > 0){
          if(src[i] === '{') depth++
          else if(src[i] === '}'){ depth--; if(!depth){ const t = src.slice(start,i); i++; return t } }
          i++
        }
        return src.slice(start)
      }
      return i < n ? src[i++] : ''
    }
    const readCmd = () => {
      i++
      if(i >= n) return ''
      if(/[a-zA-Z]/.test(src[i])){ const s = i; while(i < n && /[a-zA-Z]/.test(src[i])) i++; return src.slice(s,i) }
      return src[i++]
    }
    const readGroup = () => { skip(); if(i >= n) return '<mrow/>'; if(src[i] === '{'){ i++; return parseSeq('}') } return parseAtom() }
    const readBracket = () => { skip(); if(src[i] === '['){ i++; return parseSeq(']') } return null }
    const parseEnv = () => {
      const name = readRaw().trim(), endTag = `\\end{${name}}`, ep = src.indexOf(endTag, i)
      const body = ep < 0 ? src.slice(i) : src.slice(i, ep)
      i = ep < 0 ? n : ep + endTag.length
      const rows = body.trim().split(/\\\\/).filter(r => r.trim())
      const tbl = '<mtable>' + rows.map(r => '<mtr>' + r.split('&').map(c => `<mtd>${parseBody(c.trim())}</mtd>`).join('') + '</mtr>').join('') + '</mtable>'
      if(name === 'pmatrix') return `<mrow><mo>(</mo>${tbl}<mo>)</mo></mrow>`
      if(name === 'bmatrix') return `<mrow><mo>[</mo>${tbl}<mo>]</mo></mrow>`
      if(name === 'vmatrix') return `<mrow><mo>|</mo>${tbl}<mo>|</mo></mrow>`
      if(name === 'Bmatrix') return `<mrow><mo>{</mo>${tbl}<mo>}</mo></mrow>`
      if(name === 'cases') return `<mrow><mo>{</mo>${tbl}</mrow>`
      return tbl
    }
    const parseAtom = () => {
      skip(); if(i >= n) return ''
      const ch = src[i]
      if(ch === '{'){ i++; return parseSeq('}') }
      if(ch === '\\'){
        const cmd = readCmd()
        if(cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') return `<mfrac>${readGroup()}${readGroup()}</mfrac>`
        if(cmd === 'sqrt'){ const idx = readBracket(), rad = readGroup(); return idx ? `<mroot>${rad}${idx}</mroot>` : `<msqrt>${rad}</msqrt>` }
        if(cmd === 'begin') return parseEnv()
        if(cmd === 'left' || cmd === 'right'){
          skip(); if(i >= n) return ''
          const d = src[i] === '\\' ? (SYMBOLS[readCmd()] || '') : src[i++]
          return d === '.' || !d ? '' : `<mo fence="true">${esc(d)}</mo>`
        }
        if(cmd === 'text' || cmd === 'textrm' || cmd === 'operatorname') return `<mtext>${esc(readRaw())}</mtext>`
        if(cmd === 'mathrm') return `<mi mathvariant="normal">${esc(readRaw())}</mi>`
        if(cmd === 'mathbf' || cmd === 'boldsymbol') return `<mi mathvariant="bold">${esc(readRaw())}</mi>`
        if(cmd === 'mathbb') return `<mi mathvariant="double-struck">${esc([...readRaw().trim()].map(c=>BB[c]||c).join(''))}</mi>`
        if(Object.hasOwn(ACCENTS, cmd)){ const tag = cmd==='underline'?'munder':'mover'; return `<${tag}>${readGroup()}<mo stretchy="true">${esc(ACCENTS[cmd])}</mo></${tag}>` }
        if(Object.hasOwn(GREEK, cmd)) return `<mi>${GREEK[cmd]}</mi>`
        if(Object.hasOwn(BIG_OPS, cmd)) return `<mo>${esc(BIG_OPS[cmd])}</mo>`
        if(FUNCS.has(cmd)) return `<mi mathvariant="normal">${esc(cmd)}</mi>`
        if(Object.hasOwn(SYMBOLS, cmd)) return SYMBOLS[cmd] ? `<mo>${esc(SYMBOLS[cmd])}</mo>` : ''
        return `<mi>${esc(cmd)}</mi>`
      }
      if(/[0-9]/.test(ch)){ const s = i; while(i < n && /[0-9.]/.test(src[i])) i++; return `<mn>${esc(src.slice(s,i))}</mn>` }
      if(/[a-zA-Z]/.test(ch)){ i++; return `<mi>${esc(ch)}</mi>` }
      i++; return `<mo>${esc(ch)}</mo>`
    }
    const parseScripted = () => {
      const base = parseAtom(); if(!base) return ''
      let sub = null, sup = null
      while(true){
        skip(); if(i >= n) break
        if(src[i] === '_'){ i++; sub = readGroup() }
        else if(src[i] === '^'){ i++; sup = readGroup() }
        else if(src[i] === "'"){ i++; sup = '<mo>′</mo>' }
        else break
      }
      if(sub === null && sup === null) return base
      const uo = ['∑','∏','∐','lim','lim sup','lim inf','sup','inf','max','min'].some(op => base.includes(`>${op}<`))
      if(sub !== null && sup !== null){ const t = uo?'munderover':'msubsup'; return `<${t}>${base}${sub}${sup}</${t}>` }
      if(sub !== null){ const t = uo?'munder':'msub'; return `<${t}>${base}${sub}</${t}>` }
      const t = uo?'mover':'msup'; return `<${t}>${base}${sup}</${t}>`
    }
    const parseSeq = stop => {
      const parts = []
      while(i < n){
        skip(); if(i >= n) break
        if(stop && src[i] === stop){ i++; break }
        if(src[i] === '_' || src[i] === '^'){
          const c = src[i++]; parts.push(`<${c==='_'?'msub':'msup'}><mrow/>${readGroup()}</${c==='_'?'msub':'msup'}>`); continue
        }
        const a = parseScripted(); if(a) parts.push(a)
      }
      return !parts.length ? '<mrow/>' : parts.length === 1 ? parts[0] : `<mrow>${parts.join('')}</mrow>`
    }
    return parseSeq()
  }

  window.astraLatexToMathML = (expr, display=false) => {
    const inner = parseBody(String(expr || '').trim())
    return display
      ? `<div class="math-block"><math xmlns="${NS}" display="block">${inner}</math></div>`
      : `<math xmlns="${NS}" class="math-inline">${inner}</math>`
  }
})()
