const ICON_RULES: Array<[RegExp, string]> = [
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

export function modelIconUrl(name = '', org = ''): string | null {
  const text = `${name} ${org}`;
  for (const [pattern, url] of ICON_RULES) {
    if (pattern.test(text)) return url;
  }
  return null;
}
