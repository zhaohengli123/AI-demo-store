# SF Global Insight AI

面向顺丰国际市场团队的证据驱动增长决策 MVP。

产品按新版 PRD 收敛为三个核心页面，并打通以下业务闭环：

`市场洞察 → 客户洞察 → 营销建议 → 证据核验`

一级导航仅包括：

- Market Insight｜市场洞察
- Customer Insight｜客户洞察
- Marketing Strategy｜营销建议

数据中心通过全局证据抽屉和客户页入口进入，不再占用一级导航。

## 快速启动

项目依赖和演示数据库已经准备好。在本目录运行：

```bash
./start.sh
```

脚本会自动选择可用端口，并以终端显示的地址为准。

如果 8000 端口已被占用，可临时指定端口：

```bash
APP_PORT=8001 ./start.sh
```

## 当前内置数据

- 3 个市场：新加坡、马来西亚、越南；
- 300 个匿名客户实体；
- 3,600 条客户月度经营记录；
- 3,000 条中文、英文、马来语、越南语 APP 评价；
- 2,400 份三国客户问卷；
- 6,000 条方面级情感标签；
- 4 个马来西亚竞品；
- 12 个来源登记；
- 9,044 条可检索证据；
- 固定数据版本：`demo_v2.0_2026-12-07`。

客户实体额外包含价格敏感度、时效优先级、清关优先级及差异化产品偏好，用于支撑客群级筛选。

GDP 与贸易占 GDP 比重为 World Bank 2024 年公开数据快照。客户、经营、反馈、物流市场规模、竞品评分均为明确标注的模拟演示数据。

## P0 已实现

- 市场机会评分由六项国家指标确定性计算，支持权重调整和实时重排；
- K-means 使用 Scikit-learn 真实执行，支持 K 与特征调整；
- PCA 散点、解释方差、Silhouette、Davies-Bouldin、Calinski-Harabasz、最小群体及随机种子 ARI；
- Analysis Run ID、成员数据 CSV 和实际 Python 代码下载；
- 问卷重要性/满意度与 VOC 主题融合，计算 IPA 和痛点优先级；
- 价格优惠、本土化营销、市场开拓三类策略候选及逐项利润、CAC、ROI；
- A/B Test 两组比例样本量由程序公式计算；
- 全局证据抽屉包括 Evidence、Methodology、Code、Audit Log；
- 客户、问卷和评价原始数据按当前筛选导出。

## 真实 AI 配置

未配置 API Key 时，策略页显示“规则草稿（非 AI）”，反馈页显示“预置结构化分析”。系统不会把这两种结果伪装成实时 AI。

要启用实时 AI：

1. 复制环境变量模板：

   ```bash
   cp .env.example .env
   ```

2. 在 `.env` 中配置：

   ```dotenv
   LLM_API_KEY=your-key
   LLM_BASE_URL=https://api.openai.com/v1
   LLM_MODEL=gpt-4.1-mini
   ```

3. 重启后端。

实时策略生成使用 OpenAI-compatible Chat Completions API，模型结果必须通过字段与 Evidence ID 校验才会返回前端。密钥只从后端环境变量读取。

可将预置反馈重新用真实模型分析并缓存：

```bash
.venv/bin/python backend/scripts/enrich_feedback_llm.py --batch-size 20 --concurrency 2
```

只先验证 20 条：

```bash
.venv/bin/python backend/scripts/enrich_feedback_llm.py --limit 20
```

脚本失败时保留原有标签，不产生伪造成功状态。

## 开发模式

前端需要 Node.js：

```bash
./dev.sh
```

开发地址为 [http://127.0.0.1:5173](http://127.0.0.1:5173)。

单独构建前端：

```bash
cd frontend
pnpm build
```

## 测试

```bash
.venv/bin/python -m pytest
```

当前覆盖：

- 数据规模与来源数量；
- 三国总览与 Claim 证据有效性；
- 市场评分权重重算；
- 市场空间大小关系与竞品标识；
- 三类客户规模与匿名证据；
- K-means、PCA、Run ID、成员数据及代码下载；
- IPA 与融合痛点；
- 三类策略候选和商业测算；
- 多语言反馈主题、情感和原文证据；
- 规则策略与非 AI 标签；
- 全球总览聚合指标与国家切换；
- 中英文页面标题、筛选、图表和业务标签切换；
- ROI 公式复现；
- API 主页面、缺失证据与无 Key 时 AI 失败处理。

## 项目结构

```text
backend/
  app/                  FastAPI、确定性分析、LLM 适配器
  data/                 固定 SQLite 演示数据库
  scripts/              数据生成与可选批量 AI 分析
  tests/                API 与分析测试
frontend/
  src/pages/            三个核心页面及聚类、洞察组件
  src/ui.tsx            共享组件
  src/styles.css        完整 B 端设计系统
  dist/                 可直接由 FastAPI 托管的构建产物
outputs/
  终面演示指南          现场展示流程与边界说明
```

## 主要接口

- `GET /api/meta`
- `GET /api/overview`
- `GET /api/market/scores`
- `GET /api/market?country=MYS`
- `GET /api/customers?country=MYS&customer_type=local_seller`
- `GET /api/feedback?country=MYS&customer_type=local_seller`
- `GET /api/surveys?country=MYS`
- `GET /api/customer-insights?country=MYS`
- `POST /api/segmentation/run`
- `GET /api/segmentation/runs/{run_id}/code`
- `GET /api/segmentation/runs/{run_id}/data`
- `GET /api/export/{customers|surveys|reviews}`
- `GET /api/evidence?country=MYS`
- `GET /api/evidence/{evidence_id}`
- `GET /api/strategy/draft`
- `POST /api/strategy/generate`
- `POST /api/strategy/candidates`
- `POST /api/feedback/analyze`
- `POST /api/impact`

## 已知边界

- 自动数据采集、CRM 接入、登录权限和复杂 RAG 不在本版范围内；
- 实时 AI 需要用户自己的 API Key 与可用网络；
- 当前预置反馈由规则辅助结构化生成，页面明确标识，不冒充模型分析；
- 竞品价格、时效、覆盖和口碑指数为演示基准，不能作为正式市场排名；
- TAM/SAM/SOM 为带假设的情景测算；
- 商业价值所有结果均为模拟预测。
- 当前未配置 LLM API Key，因此反馈结果为明确标注的离线规则结构化样本；实时单条 ABSA 与策略生成需配置 Key。
- 全球热力地图、完整 SF Coverage、层次聚类及上传字段映射属于 P1。

如页面异常，先确认 FastAPI 正在运行，再检查浏览器控制台与终端输出。

