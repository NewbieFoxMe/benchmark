# 自部署吞吐与卡时费实测

数据源：[`public/data/serving.json`](../../public/data/serving.json)

## 实测概览

- **覆盖规模**：16 个开放权重模型、16 条同口径单机 8 卡实测曲线、91 个实测并发点（截至 2026-12-03，含最新批次 ERNIE-5.5-Flash-Preview、Qwen3.8-Flash-Next、Amazon Ergo）。
- **核心指标**：在统一硬件口径下横向对比不同并发与 P90 交互速度对应的单卡卡时费、单卡输出吞吐与首字延迟（TTFT P90），排行榜取 P90 ≥ 30 tok/s 达标最优实测点。
