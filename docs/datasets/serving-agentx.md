# 自部署吞吐与卡时费实测

数据源：[`public/data/serving.json`](../../public/data/serving.json)

## 算力环境档位

| 档位标识 | 展示名称 | 环境定位 |
| --- | --- | --- |
| `flagship` | 旗舰级 8 卡节点 | 单机 8 卡高带宽数据中心级算力环境 |
| `standard` | 标准级 8 卡节点 | 单机 8 卡主流企业级推理环境 |
| `cluster` | 多机分布式集群 | 多机分布式推理环境 |

## 实测概览

- **AgentX 实测曲线**：覆盖 16 个开放权重模型、28 条曲线、122 个实测并发点（截至 2026-12-03，含最新批次 ERNIE-5.5-Flash-Preview、Qwen3.8-Flash-Next、Amazon Ergo），支持按算力档位、引擎与 P90 交互速度 SLO 门槛横向对比卡时费、单卡吞吐与首字延迟。
- **多引擎同负载并发对比**：覆盖 DeepInfer、SGLang 与 vLLM 在 C1–C256 七档并发下的总吞吐、首 Token 延迟、单请求解码与端到端耗时对比。
