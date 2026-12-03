const ICON_RULES = [
  [/deepseek/i, '/icons/deepseek.svg'],
  [/kimi|moonshot/i, '/icons/kimi.svg'],
  [/\bglm\b|glm-|z\.ai|zhipu/i, '/icons/zai.svg'],
  [/\bling\b|ling-|inclusionai/i, '/icons/ling.svg'],
  [/minimax/i, '/icons/minimax.svg'],
  [/mimo|xiaomi/i, '/icons/mimo.svg'],
  [/mistral/i, '/icons/mistral.svg'],
  [/\bstep[-\s]|stepfun/i, '/icons/stepfun.svg'],
  [/qwen|alibaba/i, '/icons/qwen.svg'],
  [/\bhy\d|hunyuan|tencent/i, '/icons/hunyuan.svg'],
  [/ernie|wenxin|baidu/i, '/icons/wenxin.svg'],
  [/ergo|amazon|nova|aws/i, '/icons/aws.svg'],
  [/inkling|thinking\s*machines/i, '/icons/thinkingmachines.svg'],
  [/gemma/i, '/icons/gemma.svg'],
  [/gemini|google/i, '/icons/gemini.svg'],
  [/claude|anthropic/i, '/icons/claude.svg'],
  [/gpt|o[134]-|openai|chatgpt/i, '/icons/openai.svg'],
  [/llama|meta/i, '/icons/meta.svg'],
  [/grok|xai/i, '/icons/grok.svg'],
  [/doubao|seed|bytedance/i, '/icons/doubao.svg'],
  [/command|cohere/i, '/icons/cohere.svg'],
];

export function modelIconUrl(name = '', org = '') {
  const text = `${name} ${org}`;
  for (const [pattern, url] of ICON_RULES) {
    if (pattern.test(text)) return url;
  }
  return null;
}

export function iconEl(name, org = '', size = 22) {
  const url = modelIconUrl(name, org);
  if (!url) return null;
  const img = document.createElement('img');
  img.className = size >= 32 ? 'model-icon-lg' : size <= 16 ? 'model-icon-sm' : 'model-icon';
  img.src = url;
  img.alt = '';
  img.width = size;
  img.height = size;
  img.loading = size >= 24 ? 'eager' : 'lazy';
  img.decoding = 'async';
  img.setAttribute('aria-hidden', 'true');
  return img;
}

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

export function modelCell(primary, secondary = '', { icon = false, badge = null } = {}) {
  const td = el('td');
  const textWrap = el('div', 'model-text');
  const titleLine = el('span', 'model-primary', primary);
  if (badge) titleLine.append(document.createTextNode(' '), badge);
  textWrap.append(titleLine);
  if (secondary) textWrap.append(el('span', 'model-secondary', secondary));

  if (icon) {
    const row = el('div', 'model-with-icon');
    const ic = iconEl(primary, secondary, 24);
    if (ic) {
      row.append(ic);
    } else {
      row.append(el('span', 'model-icon-fallback', (primary || '?')[0].toUpperCase()));
    }
    row.append(textWrap);
    td.append(row);
  } else {
    td.append(textWrap);
  }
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

export function inlineValuePlugin(id, formatter, color = '#e2e8f8') {
  return {
    id,
    afterDatasetsDraw(chart) {
      const bars = chart.getDatasetMeta(0)?.data;
      if (!bars) return;
      const ctx = chart.ctx;
      const data = chart.data.datasets[0].data;
      ctx.save();
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.fillStyle = color;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      bars.forEach((bar, i) => {
        if (data[i] == null) return;
        ctx.fillText(formatter(data[i], i), bar.x + 8, bar.y);
      });
      ctx.restore();
    },
  };
}
