const stops = [
  { id: '1', title: '行星的晨昏线', note: '留意球面边缘那一道薄蓝。光线到此为止，我们只能用轮廓想象暗处的体积。' },
  { id: 'sky', title: '银河之下', note: '把视线从亮处移开，沿银河中的黑色裂隙走一遍。挡住星光的尘埃也在构成这幅画。' },
  { id: 'rhone', title: '罗讷河上的星夜', note: '回到地球。对照天上的星和水中的金色竖笔，看看河面如何接过夜空的光。' }
];

export function bindGalleryGuide({ exhibits, essays, focus, onExit }) {
  const dialog = document.querySelector('#gallery-guide');
  const entries = dialog.querySelector('ol');
  const guide = [];
  const sequence = document.querySelector('#gallery-sequence');
  const [previous, next] = sequence.querySelectorAll('button');
  const position = sequence.querySelector('output');
  let current = null;
  for (const stop of stops) {
    const exhibit = exhibits.find(item => item.work.id === stop.id);
    const essay = essays.find(item => item.slug && item.slug === exhibit?.work.slug);
    guide.push({ ...stop, exhibit, essay });
  }

  for (const stop of guide) {
    const row = document.createElement('li');
    const heading = document.createElement('h3');
    heading.textContent = stop.exhibit?.work.title ?? stop.title;
    const note = document.createElement('p');
    note.textContent = stop.note;
    const actions = document.createElement('div');
    actions.className = 'guide-actions';
    if (stop.exhibit) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '走到作品前';
      button.onclick = () => {
        dialog.close();
        select(stop);
      };
      actions.append(button);
    } else {
      const fallback = document.createElement('a');
      fallback.href = '../#gallery';
      fallback.textContent = '前往二维画廊';
      actions.append(fallback);
    }
    if (stop.essay) {
      const link = document.createElement('a');
      link.href = '../#post/' + encodeURIComponent(stop.essay.slug);
      link.textContent = stop.essay.title + ' ↗';
      actions.append(link);
    }
    row.append(heading, note, actions);
    entries.append(row);
  }

  const available = guide.filter(stop => stop.exhibit);
  function select(stop) {
    if (!stop) return;
    current = stop;
    focus(stop.exhibit);
  }
  function step(direction) {
    if (current) select(available[available.indexOf(current) + direction]);
  }
  previous.onclick = () => step(-1);
  next.onclick = () => step(1);
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', onExit);
  dialog.addEventListener('keydown', event => event.stopPropagation());
  document.querySelector('#btn-gallery-guide').onclick = () => dialog.showModal();

  return {
    contains(exhibit) {
      return current?.exhibit === exhibit;
    },
    resume(exhibit) {
      const stop = available.find(item => item.exhibit === exhibit);
      if (!stop) return false;
      select(stop);
      return true;
    },
    update(exhibit) {
      if (current?.exhibit !== exhibit) current = null;
      sequence.hidden = !current;
      if (!current) return;

      const index = available.indexOf(current);
      position.textContent = (index + 1) + ' / ' + available.length;
      previous.disabled = index === 0;
      next.disabled = index === available.length - 1;
      if (document.activeElement === previous && previous.disabled) next.focus();
      if (document.activeElement === next && next.disabled) previous.focus();
    }
  };
}
