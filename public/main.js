import { initArena } from './arena.js';
import { initCapability } from './capability.js';
import { preloadModelIcons } from './chart-kit.js';
import { isValidCapabilityDataset, isValidServingDataset } from './data-model.js';
import { initEconomics } from './economics.js';
import { initFun } from './fun.js';
import { renderHeroOverview } from './hero.js';
import { initServing } from './serving.js';

const Chart = window.Chart;

function setupScrollSpy() {
  const navLinks = [...document.querySelectorAll('.site-nav a')];
  const sections = navLinks.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  if (!('IntersectionObserver' in window) || sections.length === 0) return;
  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      const id = `#${visible.target.id}`;
      navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === id));
    },
    { rootMargin: '-20% 0px -65% 0px', threshold: [0.05, 0.25, 0.5] },
  );
  sections.forEach((s) => observer.observe(s));
}

async function fetchJson(url) {
  const resp = await fetch(url, { cache: 'no-store' });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${url}`);
  return resp.json();
}

setupScrollSpy();
const [capRes, srvRes, arenaRes] = await Promise.allSettled([
  fetchJson('/data/capability.json'),
  fetchJson('/data/serving.json'),
  fetchJson('/data/arena-text.json'),
]);

const capData = capRes.status === 'fulfilled' && isValidCapabilityDataset(capRes.value) ? capRes.value : null;
const srvData = srvRes.status === 'fulfilled' && isValidServingDataset(srvRes.value) ? srvRes.value : null;

preloadModelIcons([...(capData?.models ?? []), ...(srvData?.curves ?? [])]);
if (capData && srvData) renderHeroOverview(capData, srvData, Chart);
else document.querySelector('#header-updated').textContent = '数据加载异常';

if (capData) {
  initCapability(capData, Chart);
  initEconomics(capData, Chart);
  initFun(capData);
}
if (srvData) initServing(srvData, Chart);
if (arenaRes.status === 'fulfilled') {
  initArena(arenaRes.value, Chart, ['kimi', 'deepseek', 'glm5', 'minimax', 'mimo', 'qwen3', 'mistral', 'step', 'ling', 'ernie']);
} else {
  document.querySelector('#arena-empty').textContent = 'Arena 快照加载失败。';
}
