# SF Global Insight AI 数据字典（P0）

数据版本：`demo_v2.0_2026-12-07`  
数据截至：2026-11-30  
数据库：`backend/data/sf_global_insight.db`

## 1. 数据模式

- `real_public`：真实公开数据快照；
- `user_uploaded`：未来用户上传数据；
- `simulated`：使用固定随机种子生成的模拟数据；
- `computed`：由确定性程序计算；
- `ai_generated`：真实模型生成结果；
- `human_reviewed`：人工审核或修正结果。

模拟数据不得改变或覆盖公开数据来源。

## 2. 来源与证据

| 表 | 粒度 | 关键字段 |
|---|---|---|
| `source_registry` | 一个来源 | `source_id`、名称、数据类型、机构、URL、发布时间、获取时间、状态 |
| `evidence_items` | 一条可引用证据 | `evidence_id`、`source_id`、指标、国家、期间、数值、单位、定义、原文、数据模式、质量、审核状态 |

依赖链：`Source → Evidence → Claim → Strategy → Experiment`。

## 3. 市场与竞争

| 表 | 粒度 | 关键字段 |
|---|---|---|
| `market_metrics` | 国家 × 指标 | 指标值、单位、期间、数据模式、证据 ID |
| `market_history` | 国家 × 年份 | 电商 GMV、物流市场 |
| `competitors` | 竞品 | 定位、产品、目标客群、目标客户类型、公开事实、评价指标、证据 ID |
| `analysis_scores` | 国家 | 旧版固定评分快照；P0 动态评分由 `analytics.market_scores` 计算，不依赖该固定总分 |

动态机会评分由需求、增长、贸易开放度代理、竞争空间、能力匹配和经营可行性六项计算。权重总和自动归一化。

## 4. 客户经营

### `customers`

- `customer_id`：匿名客户主键；
- `country_code`：客户所属市场；
- `origin_country_code`：来源国家；
- `customer_type`：`local_seller`、`china_seller`、`individual`；
- `enterprise_origin`：`local`、`china`、`consumer`；
- `company_size`、`industry`、`business_scenario`、`customer_role`；
- `product_type`、`lane`、合作时长；
- `price_sensitivity`、`speed_priority`、`customs_priority`；
- `segment_label`：历史规则分层。

### `customer_monthly`

- 粒度：客户 × 月；
- 收入、订单、客单价；
- 复购率、投诉率、延误率、满意度；
- 数据模式和每月证据 ID。

## 5. 问卷与评价

### `survey_responses`

- 粒度：Respondent ID；
- 国家、客群、语言、时间、地区、角色、企业规模、业务场景；
- 月寄件量、月物流支出；
- 价格、时效、安全、清关、追踪的重要性与满意度；
- 标准产品支付意愿、NPS、偏好渠道；
- 原始开放回答、中文译文、数据模式、Evidence ID。

### `feedbacks`

- 粒度：Feedback / APP Review ID；
- 可空 `customer_id`；
- 国家、客群、语言、时间、星级、品牌、来源；
- 原文、译文、整体情感、严重度、竞品提及；
- 审核状态、分析方法、数据模式、Evidence ID。

### `feedback_aspects`

- 粒度：Feedback ID × 服务方面；
- 标准主题、服务环节、方面情感、需求标签、原文证据片段。

## 6. 分析与分群

| 表 | 粒度 | 关键字段 |
|---|---|---|
| `analysis_runs` | 一次分析 | `run_id`、国家、客群、周期、特征、K、PCA 维度、指标、结果 JSON、代码版本、状态 |
| `segment_results` | 一次分析 × 客户 | `run_id`、`customer_id`、`cluster_id`、PCA 坐标 |

K-means 参数、随机种子、成员、评价指标和 PCA 均来自实际模型运行；每次运行生成唯一 Run ID。

## 7. 策略与经济测算

P0 默认不持久化每次规则草稿，但响应中保存完整输入、候选和计算结果。后续 P1 扩展：

- `marketing_strategies`；
- `cost_configurations`；
- `business_impact_results`；
- `experiments`。

三类 P0 候选：

- 价格与优惠；
- 本土化营销；
- 市场开拓。

每个候选包含基准/方案转化率、实际成交价、变动成本、营销投入、固定投入、增量订单、增量收入、增量贡献、CAC、ROI 和盈亏平衡客户数。

## 8. AI 日志

`ai_runs` 保存：

- 任务类型与模式；
- 模型名称；
- 状态与耗时；
- 输入和输出 JSON；
- 执行时间。

API Key 不进入数据库和前端。

