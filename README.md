# Benchmark

开放权重模型综合能力、任务成本与自部署推理性能评测站点。页面整合五类数据集：

- [综合能力与任务成本（2026-11-20 批次）](docs/datasets/capability-2026-11-20.md)：13 个开放权重模型的四维能力分（Agent、代码、长上下文、数学）、95% 置信区间、每题官方 API 标价成本、推理/答案 Token 拆分、社区趣味通过率与 13 件鹈鹕动画作品。
- [自部署吞吐与卡时费实测](docs/datasets/serving-agentx.md)：16 个开放权重模型在三档算力环境（旗舰级 8 卡节点、标准级 8 卡节点、多机分布式集群）下的 AgentX 曲线、按 P90 交互速度 SLO 筛选的实测卡时费排行，以及同负载多引擎并发对比。
- [Arena 文本偏好参照](docs/datasets/arena-text.md)：Arena 官方数据集的匿名人类偏好评分与 95% 置信区间，默认展示开放权重条目并支持切换闭源参照。

## 本地开发、构建与测试

```bash
npm install
npm run dev      # 本地开发预览
npm run build    # TypeScript 校验 + Vite 生产构建（输出 dist/）
npm test         # 数据模型、Pareto/SLO 选点、Arena 过滤与脱敏审计
```

## 技术栈与代码结构

前端基于 **Vite + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui（Radix UI）+ Chart.js + Lucide** 构建：

| 路径 | 职责 |
| --- | --- |
| `src/components/ui/` | shadcn/ui 标准基础组件（`Button`、`Card`、`Badge`、`Tabs`、`Select`、`Input`、`Table`、`Dialog`、`ScrollArea`、`ToggleGroup`、`Tooltip`） |
| `src/components/` | 复用业务组件（`ChartCanvas`、`ModelIdentity`、`MetricBar`、`FilterSelect`、`SearchInput`、`SegmentedToggle`、`SectionHeader`） |
| `src/lib/` | 强类型数据模型、Arena 分类逻辑、厂商图标规则与 Chart.js 暗夜画布插件 |
| `src/sections/` | 顶栏、首屏领奖台与指挥面板、6 大评测分区模块 |
| `public/data/` | 静态数据快照（`capability.json`、`serving.json`、`arena-text.json`） |
| `public/icons/`、`public/pelican/` | 模型厂商 SVG 图标（MIT 许可）与鹈鹕 WebP/MP4/交互 SVG 作品 |

## 部署

站点通过 Cloudflare Pages 发布至 [benchmark.dev-supranett.space](https://benchmark.dev-supranett.space)：

- **构建命令**：`npm run build`
- **构建输出目录**：`dist`
