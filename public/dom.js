export function el(tag, className = '', text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function numCell(text, { bold = false, color = null, title = null } = {}) {
  const td = el('td', 'num', text);
  if (bold) td.style.fontWeight = '700';
  if (color) td.style.color = color;
  if (title) td.title = title;
  return td;
}

export function modelCell(primary, secondary = '') {
  const td = el('td');
  td.append(el('span', 'model-primary', primary));
  if (secondary) td.append(el('span', 'model-secondary', secondary));
  return td;
}

export function badgeEl(text, variant = 'slate', title = '') {
  const span = el('span', `badge badge-${variant}`, text);
  if (title) span.title = title;
  return span;
}

export function barCell(text, ratio, colorClass = '', subText = '') {
  const td = el('td', 'num');
  const wrap = el('span', 'bar-cell');
  const val = el('span', 'bar-val', text);
  const track = el('span', 'bar-track');
  const fill = el('span', `bar-fill${colorClass ? ` ${colorClass}` : ''}`);
  fill.style.width = `${Math.max(2, Math.min(100, ratio * 100))}%`;
  track.append(fill);
  wrap.append(val, track);
  td.append(wrap);
  if (subText) {
    const sub = el('span', 'model-secondary', subText);
    sub.style.textAlign = 'right';
    td.append(sub);
  }
  return td;
}

export function inlineValuePlugin(id, formatter) {
  return {
    id,
    afterDatasetsDraw(chart) {
      const bars = chart.getDatasetMeta(0)?.data;
      if (!bars) return;
      const ctx = chart.ctx;
      const data = chart.data.datasets[0].data;
      ctx.save();
      ctx.font = '700 10.5px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#394152';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      bars.forEach((bar, i) => {
        if (data[i] == null) return;
        ctx.fillText(formatter(data[i], i), bar.x + 6, bar.y);
      });
      ctx.restore();
    },
  };
}
