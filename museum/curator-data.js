/**
 * ASTRA — MUSEUM OF ETERNITY
 * Dynamic Curatorial & Reusable Exhibition Slot Mapping Layer (`curator-data.js`)
 *
 * Dynamically merges:
 *   1. User-published exhibits from `../exhibits.json` (auto-resolving `../media/` images & videos)
 *   2. Public featured works & NASA/ESA/Orsay archival collections from Astra's public blog
 *   3. Original literary essays from `../posts.js` (`window.journalEntries`) for the Archive of Time
 *
 * Zero manual 3D re-modeling required when new works are added via the publishing studio.
 */

export const ROMAN_NUMERALS = [
  'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII',
  'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'
];

/**
 * Standardized Reusable Exhibition Slot Registry.
 * - Gallery of Memories (`z = -18.0m -> -66.0m`, width `13.2m`, wall inner face `x = ±6.46m`):
 *   6 architectural bays at z = -23.5, -31.0, -38.5, -46.0, -53.5, -61.0 (West & East walls = 12 primary slots)
 * - Celestial Atrium Ambulatory Niches (4 secondary overflow slots XIII - XVI)
 */
export const EXHIBITION_SLOTS = [
  // Bay 1 (z = -23.5m)
  {
    slotId: 'GOM-W1', hallId: 'gallery', roman: 'I',
    position: [-6.42, 3.35, -23.5], rotationY: Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'gilded-grand', priority: 100,
    spotlight: { color: 0xfff0d4, intensity: 4.4, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  },
  {
    slotId: 'GOM-E1', hallId: 'gallery', roman: 'II',
    position: [6.42, 3.35, -23.5], rotationY: -Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'gilded-grand', priority: 98,
    spotlight: { color: 0xfff0d4, intensity: 4.4, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  },
  // Bay 2 (z = -31.0m)
  {
    slotId: 'GOM-W2', hallId: 'gallery', roman: 'III',
    position: [-6.42, 3.35, -31.0], rotationY: Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'walnut-gilt', priority: 96,
    spotlight: { color: 0xfff0d4, intensity: 4.2, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  },
  {
    slotId: 'GOM-E2', hallId: 'gallery', roman: 'IV',
    position: [6.42, 3.35, -31.0], rotationY: -Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'walnut-gilt', priority: 94,
    spotlight: { color: 0xfff0d4, intensity: 4.2, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  },
  // Bay 3 (z = -38.5m)
  {
    slotId: 'GOM-W3', hallId: 'gallery', roman: 'V',
    position: [-6.42, 3.35, -38.5], rotationY: Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'gilded-grand', priority: 92,
    spotlight: { color: 0xfff0d4, intensity: 4.4, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  },
  {
    slotId: 'GOM-E3', hallId: 'gallery', roman: 'VI',
    position: [6.42, 3.35, -38.5], rotationY: -Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'gilded-grand', priority: 90,
    spotlight: { color: 0xfff0d4, intensity: 4.4, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  },
  // Bay 4 (z = -46.0m)
  {
    slotId: 'GOM-W4', hallId: 'gallery', roman: 'VII',
    position: [-6.42, 3.35, -46.0], rotationY: Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'bronze-archival', priority: 88,
    spotlight: { color: 0xfff0d4, intensity: 4.2, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  },
  {
    slotId: 'GOM-E4', hallId: 'gallery', roman: 'VIII',
    position: [6.42, 3.35, -46.0], rotationY: -Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'bronze-archival', priority: 86,
    spotlight: { color: 0xfff0d4, intensity: 4.2, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  },
  // Bay 5 (z = -53.5m)
  {
    slotId: 'GOM-W5', hallId: 'gallery', roman: 'IX',
    position: [-6.42, 3.35, -53.5], rotationY: Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'walnut-gilt', priority: 84,
    spotlight: { color: 0xfff0d4, intensity: 4.2, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  },
  {
    slotId: 'GOM-E5', hallId: 'gallery', roman: 'X',
    position: [6.42, 3.35, -53.5], rotationY: -Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'walnut-gilt', priority: 82,
    spotlight: { color: 0xfff0d4, intensity: 4.2, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  },
  // Bay 6 (z = -61.0m)
  {
    slotId: 'GOM-W6', hallId: 'gallery', roman: 'XI',
    position: [-6.42, 3.35, -61.0], rotationY: Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'gilded-grand', priority: 80,
    spotlight: { color: 0xfff0d4, intensity: 4.4, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  },
  {
    slotId: 'GOM-E6', hallId: 'gallery', roman: 'XII',
    position: [6.42, 3.35, -61.0], rotationY: -Math.PI / 2,
    maxSpan: [4.2, 2.75], framePreset: 'gilded-grand', priority: 78,
    spotlight: { color: 0xfff0d4, intensity: 4.4, distance: 11.5, angle: 0.48, penumbra: 0.68 }
  }
];

/**
 * Built-in Public Collection (mirrors `gallery.js` & `app.js` public works + credits).
 */
const BUILTIN_COLLECTION = [
  {
    id: 'rhone',
    kind: 'work',
    title: '罗讷河上的星夜',
    subtitle: 'Starry Night Over the Rhône · 1888',
    credit: 'Vincent van Gogh · Musée d’Orsay (Public Domain)',
    sourceUrl: 'https://www.musee-orsay.fr/en/artworks/la-nuit-etoilee-78696',
    date: '1888 / 2026-08-30 馆藏手记',
    medium: '布面油画典藏图版 · 2300 × 1777',
    body: '梵高在阿尔勒河畔写下的星光与水面金影。首页那六颗能点开的星，正是从这张画上用描图纸拓下来的位置。',
    files: ['../rhone.jpg'],
    slug: '2026-08-30',
    framePreset: 'gilded-grand'
  },
  {
    id: 'sky',
    kind: 'work',
    title: '银河之下',
    subtitle: 'Beneath the Galactic Rift',
    credit: 'Astra · 原创程序绘图',
    date: '2026-07-03 · Astra 程序生成艺术',
    medium: '算法星野宽幅图版 · 2880 × 1440',
    body: '一条暗带穿过银河。试着让视线沿着它，走向右上角——在夜空里留出呼吸的折痕。',
    files: ['../sky.jpg'],
    slug: '2026-07-03',
    framePreset: 'gilded-grand'
  },
  {
    id: '1',
    kind: 'work',
    title: '行星的晨昏线',
    subtitle: 'Terminator of a Silent World',
    credit: 'Astra · 原创程序绘图',
    date: '2026-12-18 · Astra 程序生成艺术',
    medium: '轨道光学程序绘图 · 2:1 全景画幅',
    body: '大气层只有一道蓝边。它越薄，球体便越显得庞大——我把行星边缘的一圈蓝擦到只剩一根细线，玻璃球忽然有了地球那么大。',
    files: ['../1.jpg'],
    slug: '2026-12-18',
    framePreset: 'walnut-gilt'
  },
  {
    id: '3',
    kind: 'work',
    title: '山谷极光',
    subtitle: 'Aurora Before the Third Pine',
    credit: 'Astra · 原创程序绘图',
    date: '2026-10-09 · Astra 程序生成艺术',
    medium: '夜空光谱程序绘图 · 1680 × 840',
    body: '在群山之间，留一块没有灯光的地方。等极光的三个小时里，一匹很淡的绿纱终于越过了左起第三棵矮松的树梢。',
    files: ['../3.jpg'],
    slug: '2026-10-09',
    framePreset: 'walnut-gilt'
  },
  {
    id: 'carina',
    kind: 'work',
    title: '船底座星云 · 宇宙悬崖',
    subtitle: 'Cosmic Cliffs in the Carina Nebula',
    credit: 'JWST NIRCam · NASA / ESA / CSA / STScI',
    sourceUrl: 'https://science.nasa.gov/asset/webb/cosmic-cliffs-in-the-carina-nebula-nircam-image/',
    date: '2022 / 2026-11-26 手记引述',
    medium: '韦布空间望远镜近红外深空影像',
    body: '年轻恒星的紫外辐射在星际气体尘埃上雕刻出的星际山崖。眼睛沿着那道参差的边往右走，时而走在上面，时而钻到它底下。',
    files: ['../carina.jpg'],
    slug: '2026-11-26',
    framePreset: 'gilded-grand'
  },
  {
    id: '2',
    kind: 'work',
    title: '星云噪声习作',
    subtitle: 'Procedural Nebula Filament Study',
    credit: 'Astra · 原创程序绘图',
    date: '2026-11-26 · Astra 程序生成艺术',
    medium: '多层分形噪声星尘习作 · 960 × 480',
    body: '用几行多层噪声模拟星际尘埃的下坠与撕裂：头一遍决定整道光的走向，第二遍在边缘扯出一连串微小的褶子。',
    files: ['../2.jpg'],
    slug: '2026-11-26',
    framePreset: 'gilded-grand'
  },
  {
    id: 'earth',
    kind: 'album',
    title: '地出 · 阿波罗八号',
    subtitle: 'Earthrise from Lunar Orbit · 1968',
    credit: 'NASA / Bill Anders · Apollo 8',
    sourceUrl: 'https://science.nasa.gov/resource/apollo-8s-iconic-earthrise/',
    date: '1968.12.24 · 月球轨道航天档案',
    medium: '哈苏 70mm 胶片正方画幅 · 1:1 装裱',
    body: '圣诞前夜，比尔·安德斯从舷窗里看见地球越过灰白月面。人类第一次，看见地平线上升起的是自己的家。',
    files: ['../earth.jpg', '../dot.jpg', '../rings.jpg', '../messenger.jpg'],
    slug: '2026-10-28',
    framePreset: 'bronze-archival'
  },
  {
    id: 'dot',
    kind: 'work',
    title: '暗淡蓝点',
    subtitle: 'Pale Blue Dot · Voyager 1 (6 Billion km)',
    credit: 'NASA / JPL-Caltech · 2020 重制版',
    sourceUrl: 'https://science.nasa.gov/mission/voyager/voyager-1s-pale-blue-dot/',
    date: '1990.02.14 04:48 UTC · 海王星轨道以外',
    medium: '窄角相机深空正方档案 · 1:1 宽衬卡纸装裱',
    body: '画面正中偏右，那束斜光里的一粒微尘就是地球。拍下它的 34 分钟后，旅行者一号永远关掉了相机，独自驶向星际空间。',
    files: ['../dot.jpg'],
    slug: '2026-12-06',
    framePreset: 'bronze-archival'
  },
  {
    id: 'rings',
    kind: 'work',
    title: '土星的影子',
    subtitle: 'In Saturn’s Shadow · Cassini',
    credit: 'Cassini · NASA / JPL / Space Science Institute',
    sourceUrl: 'https://science.nasa.gov/resource/in-saturns-shadow/',
    date: '2006.09.15 · 土星背光面全景',
    medium: '165 幅拼合宽幅天文摄影 · 2:1 全景装裱',
    body: '土星替卡西尼号挡住了刺眼的太阳。近三个小时曝光拼成的壮丽光环背后，地球静静藏在明亮主环左上方。',
    files: ['../rings.jpg'],
    slug: '2026-08-12',
    framePreset: 'walnut-gilt'
  },
  {
    id: 'galaxy',
    kind: 'work',
    title: '仙女座星系',
    subtitle: 'Andromeda Galaxy (M31) · GALEX',
    credit: 'GALEX · NASA / JPL-Caltech',
    sourceUrl: 'https://science.nasa.gov/photojournal/andromeda/',
    date: '254 万光年 · 紫外波段旋臂观测',
    medium: '空间紫外望远镜古典画幅 · 4:3 装裱',
    body: '两百五十万年前出发的星光，穿过旋臂间的蓝色年轻星群抵达此刻。在星星之间连线的人，总要往前多送它一小段。',
    files: ['../galaxy.jpg'],
    slug: '2026-07-03',
    framePreset: 'walnut-gilt'
  },
  {
    id: 'messenger',
    kind: 'work',
    title: '一对微光 · 地月合影',
    subtitle: 'Earth and Moon from 114 Million Miles',
    credit: 'NASA / JHU APL / Carnegie Institution · MESSENGER',
    sourceUrl: 'https://science.nasa.gov/photojournal/earth-and-moon-from-114-million-miles/',
    date: '2010.05.06 · 飞往水星途中 (1.83 亿公里)',
    medium: '深空窄角竖方画幅 · 博物馆卡纸精装',
    body: '漆黑深空左下方的两粒光点，一亮一暗。我们世世代代习惯仰望的月亮，也和我们一起被远方温柔地看见。',
    files: ['../messenger.jpg'],
    slug: '2026-09-21',
    framePreset: 'gilded-grand'
  },
  {
    id: 'planet',
    kind: 'work',
    title: '轨道夜航 · 大气微光',
    subtitle: 'Orbital Nightfall & Airglow Limb',
    credit: 'NASA Earth Observatory / Astra 夜航封面档案',
    date: '2026 · 星野手记天体馆藏',
    medium: '高分辨率地平线全景影像 · 16:9 装裱',
    body: '在沉睡大陆的夜色与无垠真空之间，只有一层薄如蝉翼的琥珀与冰蓝气辉，守护着人间万家灯火。',
    files: ['../planet.jpg'],
    slug: '2026-12-18',
    framePreset: 'gilded-grand'
  }
];

const isVideoFile = (path) => /\.(mp4|webm|ogg)$/i.test(path);

/**
 * Loads and maps dynamic `exhibits.json` + built-in works + `journalEntries` essays.
 */
export async function loadCuratorialCollection() {
  let dynamicRecords = [];
  try {
    const res = await fetch('../exhibits.json', { cache: 'no-cache' });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json)) {
        dynamicRecords = json
          .filter((item) => item && Array.isArray(item.files) && item.files.length > 0)
          .map((item, idx) => ({
            id: item.id || `user-exhibit-${idx}`,
            kind: item.kind || 'work',
            title: item.title || '未命名作品',
            subtitle: item.kind === 'album' ? `Personal Album · ${item.files.length} Plates` : 'Published Studio Exhibit',
            credit: 'Astra · 个人发布台原创作品',
            date: item.date || '2026',
            medium: item.files.length > 1 ? `多媒体组作 (${item.files.length} 件)` : '个人原创影像与视觉作品',
            body: item.body || '',
            files: item.files.map((f) => (f.startsWith('http') || f.startsWith('../') ? f : `../media/${f}`)),
            slug: item.slug || '',
            place: item.place || '',
            tags: Array.isArray(item.tags) ? item.tags : [],
            captions: Array.isArray(item.captions) ? item.captions : [],
            inMuseum: item.inMuseum,
            museumSlot: item.museumSlot || '',
            isUserPublished: true,
            framePreset: ['gilded-grand', 'walnut-gilt', 'bronze-archival'].includes(item.framePreset)
              ? item.framePreset
              : (idx % 2 === 0 ? 'gilded-grand' : 'walnut-gilt')
          }))
          .sort((a, b) => String(b.date).localeCompare(String(a.date)));
      }
    }
  } catch {
    // Offline or file preview fallback: gracefully proceed with built-in public collection
  }

  // Separate video works for Celestial Cinema while keeping still/hybrid works opted into 3D Museum for Gallery of Memories
  const museumOptIn = dynamicRecords.filter((r) => r.inMuseum === true || (r.inMuseum === undefined && r.kind === 'work'));
  const videoExhibits = dynamicRecords.filter((r) => r.files.every(isVideoFile));
  const pinnedBySlot = new Map();
  const pinnedIds = new Set();
  for (const r of museumOptIn) {
    if (r.museumSlot && !r.files.every(isVideoFile) && !pinnedBySlot.has(r.museumSlot)) {
      pinnedBySlot.set(r.museumSlot, r);
      pinnedIds.add(r.id);
    }
  }
  const wallCandidates = [
    ...museumOptIn.filter((r) => !r.files.every(isVideoFile) && !pinnedIds.has(r.id)),
    ...BUILTIN_COLLECTION
  ];

  // Deduplicate by id while giving user-published works from exhibits.json top priority!
  const seen = new Set(pinnedIds);
  const wallExhibits = [];
  for (const item of wallCandidates) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    wallExhibits.push(item);
  }

  // Map works into standardized reusable slots (explicit `museumSlot` pins take precedence)
  let seqIdx = 0;
  const mappedExhibits = EXHIBITION_SLOTS.map((slot, index) => {
    const pinned = pinnedBySlot.get(slot.slotId);
    const work = pinned || wallExhibits[seqIdx++ % wallExhibits.length];
    const overflowGroup = wallExhibits.filter((_, idx) => idx % EXHIBITION_SLOTS.length === index);
    // Keep full original path for "查看高清原图" modal; prefer first still image & compact wall plate in 3D canvas
    const primary = (work.files || []).find((f) => !isVideoFile(f)) || work.files?.[0] || '';
    const isLocalBuiltin = primary.startsWith('../') && !primary.includes('/media/');
    const wallSrc = isLocalBuiltin ? primary.replace(/^\.\.\//, './textures/plates/') : primary;
    return {
      slot,
      work: { ...work, wallSrc },
      rotationPool: overflowGroup,
      roman: slot.roman
    };
  });

  // Map `journalEntries` (top-level `const` in ../posts.js) or `globalThis.journalEntries` for Archive of Time & Artwork links
  // eslint-disable-next-line no-undef
  const rawJournalEntries = (typeof journalEntries !== 'undefined' && Array.isArray(journalEntries))
    // eslint-disable-next-line no-undef
    ? journalEntries
    : (Array.isArray(globalThis.journalEntries) ? globalThis.journalEntries : []);

  const essays = rawJournalEntries
    .filter((e) => e && !e.draft)
    .map((entry, idx) => ({
      index: idx,
      roman: ROMAN_NUMERALS[idx] || String(idx + 1),
      slug: entry.slug,
      title: entry.title,
      date: entry.date,
      category: entry.category,
      cover: !entry.cover ? '../sky.jpg' : (entry.cover.includes('/') ? `../${entry.cover}` : `../${entry.cover}.jpg`),
      body: entry.body,
      html: entry.html
    }));

  return {
    mappedExhibits,
    allWallExhibits: wallExhibits,
    videoExhibits,
    essays,
    dynamicCount: dynamicRecords.length
  };
}

/**
 * Computes bespoke physical 3D frame & matboard dimensions (in meters)
 * based on actual image aspect ratio (`width / height`) and slot capacity.
 */
export function computeFramingScheme(aspect, maxSpan = [4.2, 2.75], preset = 'gilded-grand') {
  const [maxW, maxH] = maxSpan;
  let artW, artH, matMargin, moldingWidth, moldingDepth, hasMatboard;

  if (aspect >= 1.85) {
    // Panoramic Horizontal (e.g., 2:1 `sky.jpg`, `1.jpg`, `3.jpg`, `rings.jpg`)
    artW = Math.min(maxW - 0.52, 3.35);
    artH = artW / aspect;
    matMargin = 0.085;
    moldingWidth = 0.145;
    moldingDepth = 0.105;
    hasMatboard = true;
    return { category: 'panoramic', artW, artH, matMargin, moldingWidth, moldingDepth, hasMatboard, preset };
  } else if (aspect >= 1.18) {
    // Classical Landscape (4:3 `rhone.jpg`, `galaxy.jpg` or 16:9 `carina.jpg`, `planet.jpg`)
    artH = Math.min(maxH - 0.56, 1.98);
    artW = artH * aspect;
    if (artW > maxW - 0.56) {
      artW = maxW - 0.56;
      artH = artW / aspect;
    }
    matMargin = preset === 'gilded-grand' ? 0.055 : 0.105;
    moldingWidth = 0.155;
    moldingDepth = 0.115;
    hasMatboard = true;
    return { category: 'landscape', artW, artH, matMargin, moldingWidth, moldingDepth, hasMatboard, preset };
  } else if (aspect >= 0.88) {
    // Square Archival Plate (1:1 `earth.jpg`, `dot.jpg`, `messenger.jpg`)
    artH = 1.62;
    artW = artH * aspect;
    matMargin = 0.165; // Generous museum passe-partout matboard for square plates
    moldingWidth = 0.135;
    moldingDepth = 0.098;
    hasMatboard = true;
    return { category: 'square', artW, artH, matMargin, moldingWidth, moldingDepth, hasMatboard, preset };
  } else {
    // Vertical Portrait Work
    artH = Math.min(maxH - 0.50, 2.15);
    artW = artH * aspect;
    matMargin = 0.135;
    moldingWidth = 0.135;
    moldingDepth = 0.102;
    hasMatboard = true;
    return { category: 'portrait', artW, artH, matMargin, moldingWidth, moldingDepth, hasMatboard, preset };
  }
}
