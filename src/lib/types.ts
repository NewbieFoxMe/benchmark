export type CapabilityDim = 'total' | 'agent' | 'code' | 'long_context' | 'math';
export type ServingYMetric = 'usdPerGpuHour' | 'outputTpsPerGpu' | 'ttftP90';
export type SweepMetric = 'throughput' | 'ttft' | 'decode' | 'e2e';
export type AccessType = 'open-weight' | 'proprietary' | 'unknown';

export interface CapabilityModel {
  id: string;
  name: string;
  org: string;
  engine: string;
  precision: string;
  thinking?: string;
  tier: string;
  rank: number | null;
  rankLow: number | null;
  rankHigh: number | null;
  rankStatus: 'ranked' | 'time_gate';
  total: number;
  ciLow: number | null;
  ciHigh: number | null;
  scores: Record<Exclude<CapabilityDim, 'total'>, number>;
  taskCost: {
    index: number;
    agent: number;
    code: number;
    long_context: number;
    math: number;
  };
  pricing: {
    uncachedInput: number;
    cachedInput: number;
    output: number;
    note?: string;
  };
  agentMeta: {
    cacheHitRatio: number;
  };
  tokens: {
    index: { output: number; reasoning: number; answer: number };
    byDim?: Record<string, { output: number; reasoning: number; answer: number }>;
  };
  fun: {
    score: number;
    correctCount: number;
    totalCount: number;
  };
  pelicanUrl?: string;
}

export interface CapabilityDataset {
  release: string;
  publishedAt: string;
  dimensions: Array<{ id: Exclude<CapabilityDim, 'total'>; label: string }>;
  models: CapabilityModel[];
}

export interface ServingPoint {
  concurrency: number;
  layout: string;
  shape: string;
  usdPerGpuHour: number;
  usdRange?: [number, number] | null;
  outputTpsPerGpu: number;
  p90Interactivity: number;
  ttftP90: number;
  cacheHitRatio: number | null;
  rounds: number;
}

export interface ServingCurve {
  id: string;
  modelId: string;
  model: string;
  org: string;
  hardwareTier: string;
  engine: string;
  mode: 'formal' | 'fast';
  specGroup: string;
  measuredDate: string;
  priceAsOf: string;
  points: ServingPoint[];
}

export interface SloRankingRow {
  curveId: string;
  modelId: string;
  model: string;
  org: string;
  hardwareTier: string;
  engine: string;
  mode: 'formal' | 'fast';
  specGroup: string;
  measuredDate: string;
  priceAsOf: string;
  point: ServingPoint;
}

export interface EngineSweepResult {
  engine: string;
  config: string;
  model: string;
  concurrency: number;
  metrics: {
    outputTps: number;
    ttftSeconds: number;
    requestDecodeTps: number;
    e2eSeconds: number;
  };
}

export interface EngineSweep {
  workload: { model: string; hardwareLabel: string; label: string };
  results: EngineSweepResult[];
}

export interface ServingDataset {
  publishedAt: string;
  hardwareTiers: Array<{ id: string; label: string; shortLabel: string }>;
  sloLevels: number[];
  specLabels: Record<string, string>;
  curves: ServingCurve[];
  engineSweep: EngineSweep;
}

export interface ArenaModel {
  rank: number;
  name: string;
  organization: string;
  license: string;
  rating: number;
  ratingLower: number;
  ratingUpper: number;
  votes: number;
}

export interface ArenaDataset {
  source: {
    name: string;
    url: string;
    datasetUrl: string;
    license: string;
    revision: string;
    publishedAt: string;
    retrievedAt: string;
  };
  models: ArenaModel[];
}
