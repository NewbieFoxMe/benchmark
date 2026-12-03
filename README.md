# Benchmark

开放权重模型综合能力、任务成本与自部署推理性能评测站点。页面整合五类数据集：

- [综合能力与任务成本（2026-11-20 批次）](docs/datasets/capability-2026-11-20.md)：13 个开放权重模型的四维能力分（Agent、代码、长上下文、数学）、95% Bootstrap 置信区间、每题官方 API 标价成本、推理/答案 Token 拆分、24 道社区检测题与 13 件鹈鹕 SVG 作品。
- [自部署吞吐与卡时费实测](docs/datasets/serving-agentx.md)：16 个开放权重模型在三档算力环境（旗舰级 8 卡节点、标准级 8 卡节点、多机分布式集群）下的 AgentX 曲线、按 P90 交互速度 SLO 筛选的实测卡时费排行，以及同负载多引擎并发对比。
- [Arena 文本偏好参照](docs/datasets/arena-text.md)：Arena 官方数据集的匿名人类偏好评分与 95% 置信区间，默认展示开放权重条目并支持切换闭源参照。

## 本地预览与测试

```bash
python3 -m http.server 8000 -d public
npm test
```

打开 `http://localhost:8000` 即可预览。`npm test` 校验数据结构、Pareto 前沿与 SLO 选点逻辑、Arena 过滤规则及硬件信息脱敏审计。

## 代码结构

| 路径 | 职责 |
| --- | --- |
| `public/index.html` | 页面结构与 6 个评测分区 |
| `public/styles.css`、`public/components.css` | 布局、高密度表格、标签与响应式样式 |
| `public/data-model.js`、`public/dom.js`、`public/chart-kit.js` | 数据校验、Pareto 前沿、SLO 选点、暗夜图表主题与画布厂商图标渲染 |
| `public/main.js`、`public/hero.js` | 并行加载数据、冠军领奖台、焦点双视图与滚动导航 |
| `public/capability.js`、`public/economics.js` | 综合能力榜、雷达对比、成本前沿与 Token 构成 |
| `public/serving.js`、`public/sweep.js` | AgentX 曲线、SLO 排行与多引擎并发对比 |
| `public/fun.js`、`public/pelican/` | 24 题社区检测矩阵与同步 MP4 / 交互 SVG 鹈鹕画廊 |
| `public/icons/` | 模型厂商 SVG 图标（MIT 许可） |
| `public/arena-data.js`、`public/arena.js` | Arena 许可分类、图表与榜单 |
| `public/data/` | `capability.json`、`serving.json`、`arena-text.json` |

## 部署

站点通过 Cloudflare Pages 发布至 [benchmark.dev-supranett.space](https://benchmark.dev-supranett.space)，构建命令留空，输出目录为 `public`。图表采用本地打包的 [Chart.js 4.6.1](https://www.chartjs.org/)（MIT 许可，见 `public/vendor/`）。
