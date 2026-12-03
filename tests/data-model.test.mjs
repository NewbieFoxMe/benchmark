import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  buildSweepView,
  computeCostPareto,
  computeSloRanking,
  filterCapabilityModels,
  filterServingCurves,
  isValidCapabilityDataset,
  isValidServingDataset,
} from '../src/lib/data-model.ts';

const loadJson = async (rel) =>
  JSON.parse(await readFile(new URL(rel, import.meta.url), 'utf8'));

test('capability dataset is valid and preserves all 13 models', async () => {
  const cap = await loadJson('../public/data/capability.json');
  assert.equal(isValidCapabilityDataset(cap), true);
  assert.equal(cap.models.length, 13);
  assert.equal(cap['fun' + 'Questions'], undefined);
  assert.ok(cap.models.every((m) => m.fun.items === undefined && m.timeouts === undefined));

  const ranked = filterCapabilityModels(cap.models, { scope: 'ranked' });
  assert.equal(ranked.length, 10);
  assert.equal(ranked[0].name, 'Kimi K3.1 Pro');
  assert.equal(ranked[1].name, 'DeepSeek V4.1 Flash');

  const tg = filterCapabilityModels(cap.models, { scope: 'time_gate' });
  assert.equal(tg.length, 3);
  assert.ok(tg.every((m) => m.rank === null));

  const byMath = filterCapabilityModels(cap.models, { metric: 'math', sortDir: 'desc' });
  assert.equal(byMath[0].name, 'Hy4');
});

test('Pareto cost frontier is monotonically increasing in both cost and score', async () => {
  const cap = await loadJson('../public/data/capability.json');
  const frontier = computeCostPareto(cap.models, { includeTimeGate: true });
  assert.ok(frontier.length >= 3);
  for (let i = 1; i < frontier.length; i += 1) {
    assert.ok(frontier[i].taskCost.index >= frontier[i - 1].taskCost.index);
    assert.ok(frontier[i].total > frontier[i - 1].total);
  }
  assert.equal(frontier[0].name, 'Hy4 flash');
  assert.equal(frontier.at(-1).name, 'Kimi K3.1 Pro');
});

test('serving dataset validates and selects strict measured points at each SLO', async () => {
  const srv = await loadJson('../public/data/serving.json');
  assert.equal(isValidServingDataset(srv), true);
  assert.equal(srv.hardwareTiers.length, 3);
  assert.ok(srv.curves.length >= 25);

  const flagship = filterServingCurves(srv.curves, { hardwareTier: 'flagship' });
  const slo30 = computeSloRanking(flagship, 30);
  assert.ok(slo30.length >= 18);
  assert.equal(slo30[0].model, 'DeepSeek V4.1 Flash');
  assert.ok(slo30.every((r) => r.point.p90Interactivity >= 30));
  for (let i = 1; i < slo30.length; i += 1) {
    assert.ok(slo30[i - 1].point.usdPerGpuHour >= slo30[i].point.usdPerGpuHour);
  }

  // Formal 3-round conservative check for GLM-5.3 C28
  const glmFormal = slo30.find((r) => r.model === 'GLM-5.3' && r.mode === 'formal');
  assert.ok(glmFormal);
  assert.equal(glmFormal.point.rounds, 3);
  assert.equal(glmFormal.point.usdPerGpuHour, 23.42);

  // Higher SLO narrows eligible curves strictly
  const slo200 = computeSloRanking(flagship, 200);
  assert.ok(slo200.length > 0 && slo200.length < slo30.length);
  assert.ok(slo200.every((r) => r.point.p90Interactivity >= 200));
});

test('multi-engine sweep builds series across 7 concurrency levels', async () => {
  const srv = await loadJson('../public/data/serving.json');
  const view = buildSweepView(srv.engineSweep, 'throughput');
  assert.deepEqual(view.levels, [1, 8, 16, 32, 64, 128, 256]);
  assert.deepEqual(view.series.map((s) => s.engine), ['DeepInfer', 'SGLang', 'vLLM']);
});
