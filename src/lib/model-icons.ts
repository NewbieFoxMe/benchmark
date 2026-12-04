export type IconDarkMode = 'none' | 'invert' | 'invert-hue' | 'brighten';

export interface ModelIconMeta {
  url: string;
  darkMode: IconDarkMode;
}

const ICON_RULES: Array<[RegExp, string, IconDarkMode]> = [
  [/deepseek/i, '/icons/deepseek.svg', 'none'],
  [/kimi|moonshot/i, '/icons/kimi.svg', 'invert-hue'],
  [/\bglm\b|glm-|z\.ai|zhipu/i, '/icons/zai.svg', 'invert'],
  [/\bling\b|ling-|inclusionai/i, '/icons/ling.svg', 'brighten'],
  [/minimax/i, '/icons/minimax.svg', 'none'],
  [/mimo|xiaomi/i, '/icons/mimo.svg', 'invert'],
  [/mistral/i, '/icons/mistral.svg', 'none'],
  [/\bstep[-\s]|stepfun/i, '/icons/stepfun.svg', 'none'],
  [/qwen|alibaba/i, '/icons/qwen.svg', 'brighten'],
  [/\bhy\d|hunyuan|tencent/i, '/icons/hunyuan.svg', 'none'],
  [/ernie|wenxin|baidu/i, '/icons/wenxin.svg', 'none'],
  [/ergo|amazon|nova|aws/i, '/icons/aws.svg', 'invert-hue'],
  [/inkling|thinking\s*machines/i, '/icons/thinkingmachines.svg', 'invert-hue'],
  [/gemma/i, '/icons/gemma.svg', 'none'],
  [/gemini|google/i, '/icons/gemini.svg', 'none'],
  [/claude|anthropic/i, '/icons/claude.svg', 'none'],
  [/gpt|o[134]-|openai|chatgpt/i, '/icons/openai.svg', 'invert'],
  [/llama|meta/i, '/icons/meta.svg', 'none'],
  [/grok|xai/i, '/icons/grok.svg', 'invert'],
  [/doubao|seed|bytedance/i, '/icons/doubao.svg', 'none'],
  [/command|cohere/i, '/icons/cohere.svg', 'none'],
];

export function modelIconMeta(name = '', org = ''): ModelIconMeta | null {
  const text = `${name} ${org}`;
  for (const [pattern, url, darkMode] of ICON_RULES) {
    if (pattern.test(text)) return { url, darkMode };
  }
  return null;
}

export function modelIconUrl(name = '', org = ''): string | null {
  return modelIconMeta(name, org)?.url ?? null;
}
