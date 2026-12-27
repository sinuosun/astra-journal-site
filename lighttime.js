// Light-Time Scale (光年刻度): historically verified photon travel time & Earth context
// for archival astronomical plates and procedural works.
window.LIGHT_TIME = {
  earth: {
    span: '1.28 光秒',
    distance: '约 38.4 万公里（月球轨道）',
    era: '光线在眨眼之间穿过地月黑暗；1968 年圣诞前夜，比尔·安德斯按下了哈苏快门。'
  },
  messenger: {
    span: '10.2 光分',
    distance: '约 1.83 亿公里（飞往水星途中）',
    era: '这束反射自地球与月球的微光，比正午的太阳晚了两分钟抵达信使号的镜头。'
  },
  rings: {
    span: '约 83 光分',
    distance: '约 15 亿公里（土星背光面）',
    era: '土星挡住太阳的那三个小时里，地球正处于另一端一个普通的周五。'
  },
  dot: {
    span: '约 5.5 光时',
    distance: '约 60 亿公里（海王星轨道外）',
    era: '快门落下时，光已独自走过一场长途旅行；34 分钟后，旅行者一号关闭了相机。'
  },
  carina: {
    span: '约 7,600 光年',
    distance: '船底座星云（NGC 3324 边缘）',
    era: '这束红外光离开星际尘埃崖时，地球上的新石器时代村落才刚刚学会烧制彩陶。'
  },
  galaxy: {
    span: '约 254 万光年',
    distance: '仙女座星系（M31）',
    era: '抵达望远镜的那一刻，这束紫外光已在虚空中飞行了两百余万年——早于直立人走出非洲。'
  },
  rhone: {
    span: '1888 年秋',
    distance: '法国阿尔勒 · 罗讷河畔',
    era: '没有光年的距离，只有煤气灯、河水倒影与画布上还未完全干透的群青色。'
  },
  sky: {
    span: '程序绘图',
    distance: '本地算法画布',
    era: '屏幕上的暗带并非来自某架望远镜，它只是几行数学函数对夜空的一次临摹。'
  },
  1: {
    span: '程序绘图',
    distance: '虚拟低地轨道',
    era: '晨昏线上那道极薄的蓝边，试着替肉眼测量黑夜与白昼之间的呼吸厚度。'
  },
  3: {
    span: '程序绘图',
    distance: '山谷夜色习作',
    era: '把多余的灯光留给城市，在代码搭起的山脊之间留出一小块黑暗。'
  }
}
window.lightTimeMarkup = function(key){
  const item = window.LIGHT_TIME[key]
  if(!item) return ''
  return `<div class="light-time-badge" aria-label="光年刻度"><span class="lt-label">光年刻度</span><strong>${escapeText(item.span)}</strong><span class="lt-dist">${escapeText(item.distance)}</span><p>${escapeText(item.era)}</p></div>`
}
