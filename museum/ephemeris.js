/**
 * ASTRA — MUSEUM OF ETERNITY
 * Original Spatial Interaction: 「永恒天球仪 · 星历共鸣 (Armillary Ephemeris)」
 * Ties the central 8.6m brass armillary sphere directly to real astronomical & blog epochs.
 */

export const EPHEMERIS_EPOCHS = [
  {
    id: 'rhone',
    year: '1888',
    title: '罗讷河畔 · 阿尔勒',
    subtitle: '梵高写生 · 星夜倒影',
    lightTime: '地面记忆',
    eclipticDeg: 28,
    equatorialDeg: 112,
    note: '阿尔勒的煤气灯落在罗讷河上，比真正的星光离画布更近。首页那六颗能点开的星，正是从这张画上拓下来的位置。',
    workId: 'rhone',
    essaySlug: '2026-08-30'
  },
  {
    id: 'earth',
    year: '1968',
    title: '阿波罗八号 · 地出',
    subtitle: '1968.12.24 · 月球轨道',
    lightTime: '1.28 光秒',
    eclipticDeg: 95,
    equatorialDeg: 210,
    note: '圣诞前夜，比尔·安德斯从舷窗里看见地球越过灰白月面。第一次，地平线上升起的是我们的家。',
    workId: 'earth',
    essaySlug: '2026-10-28'
  },
  {
    id: 'dot',
    year: '1990',
    title: '旅行者一号 · 暗淡蓝点',
    subtitle: '1990.02.14 · 60 亿公里外',
    lightTime: '约 5.5 光时',
    eclipticDeg: 162,
    equatorialDeg: 48,
    note: '一束斜穿黑暗的阳光里悬着一粒微尘。34 分钟后，旅行者一号永远关掉了相机，独自驶向星际空间。',
    workId: 'dot',
    essaySlug: '2026-12-06'
  },
  {
    id: 'rings',
    year: '2006',
    title: '卡西尼号 · 土星的影子',
    subtitle: '2006.09.15 · 15 亿公里外',
    lightTime: '约 83 光分',
    eclipticDeg: 228,
    equatorialDeg: 145,
    note: '土星挡住太阳的那三个小时里，165 幅背光画面拼成这张全景。明亮主环上方藏着一个微小的蓝点。',
    workId: 'rings',
    essaySlug: '2026-08-12'
  },
  {
    id: 'carina',
    year: '2022',
    title: '韦布望远镜 · 宇宙悬崖',
    subtitle: 'NGC 3324 · 船底座星云',
    lightTime: '约 7,600 光年',
    eclipticDeg: 294,
    equatorialDeg: 288,
    note: '这束红外光离开星际尘埃崖时，地球上的新石器时代村落才刚刚学会烧制彩陶。',
    workId: 'carina',
    essaySlug: '2026-11-26'
  },
  {
    id: '1',
    year: '2026',
    title: '星野手记 · 当刻轨道',
    subtitle: '行星的晨昏线 · 当下',
    lightTime: '此刻',
    eclipticDeg: 348,
    equatorialDeg: 20,
    note: '「我把行星边缘的一圈蓝擦到只剩一根细线，玻璃球忽然有了地球那么大。」',
    workId: '1',
    essaySlug: '2026-12-18'
  }
];

export function bindEphemerisDialog({ onSelectEpoch, onJumpWork, onJumpEssay }) {
  let dlg = document.querySelector('#ephemeris-dialog');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'ephemeris-dialog';
    dlg.setAttribute('aria-labelledby', 'ephem-title');
    dlg.innerHTML = `
      <div class="ephem-head">
        <div>
          <em>ARMILLARY EPHEMERIS</em>
          <h2 id="ephem-title">永恒天球仪 · 星历共鸣</h2>
        </div>
        <button type="button" id="ephem-close" aria-label="关闭星历仪"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button>
      </div>
      <div class="ephem-list" role="tablist" aria-label="选择星历年代"></div>
      <div class="ephem-detail" aria-live="polite">
        <div class="ephem-meta"><span id="ephem-year"></span><b id="ephem-lt"></b></div>
        <h3 id="ephem-name"></h3>
        <p id="ephem-sub" class="ephem-sub"></p>
        <p id="ephem-note"></p>
        <div class="ephem-actions">
          <button type="button" id="ephem-go-work" class="btn-brass">前往对应展位</button>
          <a id="ephem-go-essay" class="btn-ghost" href="../">阅读相关手记 →</a>
        </div>
      </div>
    `;
    document.body.append(dlg);
  }

  const list = dlg.querySelector('.ephem-list');
  let active = EPHEMERIS_EPOCHS[0];

  function paint(epoch) {
    active = epoch;
    list.querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.epoch === epoch.id));
    });
    dlg.querySelector('#ephem-year').textContent = epoch.subtitle;
    dlg.querySelector('#ephem-lt').textContent = '光程 · ' + epoch.lightTime;
    dlg.querySelector('#ephem-name').textContent = epoch.title;
    dlg.querySelector('#ephem-sub').textContent = `黄道倾角偏移 ${epoch.eclipticDeg}° · 赤道环 ${epoch.equatorialDeg}°`;
    dlg.querySelector('#ephem-note').textContent = epoch.note;
    const essayLink = dlg.querySelector('#ephem-go-essay');
    essayLink.href = '../#post/' + encodeURIComponent(epoch.essaySlug);
    essayLink.hidden = !epoch.essaySlug;
    onSelectEpoch?.(epoch);
  }

  list.replaceChildren();
  EPHEMERIS_EPOCHS.forEach((epoch) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.role = 'tab';
    b.dataset.epoch = epoch.id;
    b.innerHTML = `<strong>${epoch.year}</strong><span>${epoch.title.split(' · ')[0]}</span>`;
    b.onclick = () => paint(epoch);
    list.append(b);
  });

  dlg.querySelector('#ephem-close').onclick = () => dlg.close();
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('keydown', (e) => e.stopPropagation());
  dlg.querySelector('#ephem-go-work').onclick = () => {
    dlg.close();
    onJumpWork?.(active.workId);
  };
  dlg.querySelector('#ephem-go-essay').onclick = (e) => {
    if (onJumpEssay) {
      e.preventDefault();
      dlg.close();
      onJumpEssay(active.essaySlug);
    }
  };

  return {
    open(initialId) {
      const ep = EPHEMERIS_EPOCHS.find((e) => e.id === initialId) || active;
      paint(ep);
      if (!dlg.open) dlg.showModal();
    },
    dialog: dlg
  };
}
