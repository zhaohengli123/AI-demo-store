import { useEffect, useMemo, useState } from "react";
import { Calculator, CircleAlert, Info, RefreshCw } from "lucide-react";
import { api } from "../api";
import { formatMoney, formatNumber, formatPercent } from "../format";
import { useLanguage } from "../language";
import type { ImpactData } from "../types";
import {
  Badge,
  CHART_COLORS,
  Chart,
  ErrorBlock,
  KpiCard,
  LoadingBlock,
  PageHeader,
  Panel
} from "../ui";

const DEFAULTS: Record<string, number> = {
  users: 18,
  hours_saved: 7,
  hourly_cost: 38,
  opportunities: 420,
  conversion_lift: 0.045,
  revenue_per_customer: 8600,
  margin_rate: 0.22,
  existing_customers: 120,
  churn_reduction: 0.018,
  marketing_spend: 120000,
  ai_cost: 36000
};

const CONTROL_META = [
  { key: "users", label: "使用人数", min: 3, max: 80, step: 1, unit: "人" },
  { key: "hours_saved", label: "人均每月节省时间", min: 1, max: 30, step: 1, unit: "小时" },
  { key: "hourly_cost", label: "单位人力成本", min: 10, max: 200, step: 1, unit: "USD/小时" },
  { key: "opportunities", label: "有效商机数量", min: 100, max: 2000, step: 10, unit: "个" },
  { key: "conversion_lift", label: "转化率提升", min: 0.005, max: 0.12, step: 0.005, unit: "percent" },
  { key: "revenue_per_customer", label: "客户平均收入", min: 1000, max: 30000, step: 500, unit: "USD" },
  { key: "margin_rate", label: "贡献利润率", min: 0.08, max: 0.5, step: 0.01, unit: "percent" },
  { key: "existing_customers", label: "存量客户数", min: 20, max: 500, step: 5, unit: "个" },
  { key: "churn_reduction", label: "流失率降幅", min: 0.002, max: 0.08, step: 0.002, unit: "percent" },
  { key: "marketing_spend", label: "营销投入", min: 20000, max: 500000, step: 5000, unit: "USD" },
  { key: "ai_cost", label: "AI 产品总成本", min: 5000, max: 150000, step: 1000, unit: "USD" }
];

const CONTROL_LABELS_EN: Record<string, string> = {
  users: "Active users",
  hours_saved: "Monthly hours saved per user",
  hourly_cost: "Labor cost per hour",
  opportunities: "Qualified opportunities",
  conversion_lift: "Conversion lift",
  revenue_per_customer: "Average revenue per customer",
  margin_rate: "Contribution margin",
  existing_customers: "Existing customers",
  churn_reduction: "Churn reduction",
  marketing_spend: "Marketing spend",
  ai_cost: "Total AI cost"
};

function controlLabel(key: string, fallback: string, tr: (zh: string, en: string) => string) {
  return tr(fallback, CONTROL_LABELS_EN[key] ?? fallback);
}

function controlUnit(key: string, fallback: string, language: "zh" | "en") {
  if (language === "zh") return fallback;
  return {
    users: "people",
    hours_saved: "hours",
    hourly_cost: "USD/hour",
    opportunities: "opportunities",
    revenue_per_customer: "USD",
    existing_customers: "customers",
    marketing_spend: "USD",
    ai_cost: "USD"
  }[key] ?? fallback;
}

function languageScenario(
  key: "conservative" | "base" | "optimistic",
  fallback: string,
  tr: (zh: string, en: string) => string
) {
  return tr(fallback, {
    conservative: "Conservative",
    base: "Base",
    optimistic: "Optimistic"
  }[key]);
}

export default function ImpactPage() {
  const { language, tr } = useLanguage();
  const [inputs, setInputs] = useState(DEFAULTS);
  const [data, setData] = useState<ImpactData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [scenario, setScenario] = useState<"conservative" | "base" | "optimistic">("base");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const timer = window.setTimeout(() => {
      api
        .impact(inputs)
        .then((result) => active && setData(result as ImpactData))
        .catch((err) => active && setError(err.message))
        .finally(() => active && setLoading(false));
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [inputs]);

  const currentScenario = data?.scenarios[scenario];
  const scenarioOption = useMemo(() => {
    if (!data) return {};
    const rows = Object.values(data.scenarios);
    return {
      color: [CHART_COLORS[1], CHART_COLORS[0]],
      grid: { top: 34, right: 48, bottom: 36, left: 52 },
      tooltip: { trigger: "axis" },
      legend: { top: 0, left: "center", itemWidth: 8, itemHeight: 8, itemGap: 16, textStyle: { fontSize: 11 } },
      xAxis: {
        type: "category",
        data: rows.map((item) => item.label),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dfe3e7" } },
        axisLabel: { color: "#5e656d", fontWeight: 500 }
      },
      yAxis: [
        {
          type: "value",
          name: tr("利润 USD", "Profit USD"),
          splitLine: { lineStyle: { color: "#edf0f2" } },
          axisLabel: { color: "#7a8089", formatter: (value: number) => `${(value / 1000).toFixed(0)}k` }
        },
        {
          type: "value",
          name: "ROI",
          axisLabel: { color: "#7a8089", formatter: (value: number) => `${(value * 100).toFixed(0)}%` },
          splitLine: { show: false }
        }
      ],
      series: [
        {
          name: tr("增量贡献利润", "Contribution profit"),
          type: "bar",
          barWidth: 32,
          itemStyle: { borderRadius: [4, 4, 0, 0] },
          data: rows.map((item) => item.incremental_profit),
          label: {
            show: true,
            position: "top",
            fontSize: 10,
            formatter: (item: { value: number }) => `$${(item.value / 1000).toFixed(0)}k`
          }
        },
        {
          name: "ROI",
          type: "line",
          yAxisIndex: 1,
          symbolSize: 8,
          data: rows.map((item) => item.roi)
        }
      ]
    };
  }, [data, tr]);

  if (error) return <ErrorBlock message={error} />;
  if (!data || !currentScenario) return <LoadingBlock label={tr("正在计算价值情景与敏感性", "Calculating value scenarios and sensitivity")} />;

  return (
    <div className="page-stack page-enter">
      <PageHeader
        eyebrow="BUSINESS IMPACT / 06"
        title={tr("商业价值测算", "Business Impact")}
        description={tr(
          "把增长假设和 AI 产品成本放进同一个可调整的 ROI 框架，并明确区分潜在利润与现金节省。",
          "Put growth assumptions and AI costs into one adjustable ROI framework while separating forecast profit from cash savings."
        )}
        badges={
          <>
            <Badge tone="amber" dot>{tr("模拟预测，非已实现收益", "Forecast, not realized benefit")}</Badge>
            <Badge tone="blue" dot>{tr("计算公式可复现", "Reproducible formulas")}</Badge>
            <Badge tone="neutral">{tr("情景版本", "Scenario version")} {data.formula_version}</Badge>
          </>
        }
      />

      <div className="impact-layout">
        <Panel
          title={tr("情景参数", "Scenario inputs")}
          eyebrow="ASSUMPTION CONTROLS"
          className="impact-controls"
          action={
            <button className="text-link" onClick={() => setInputs(DEFAULTS)}>
              <RefreshCw size={13} /> {tr("重置", "Reset")}
            </button>
          }
        >
          <div className="control-list">
            {CONTROL_META.map((meta) => {
              const value = inputs[meta.key];
              return (
                <label className="range-control" key={meta.key}>
                  <span>
                    <strong>{controlLabel(meta.key, meta.label, tr)}</strong>
                    <em>
                      {meta.unit === "percent"
                        ? formatPercent(value, 1, true)
                        : meta.unit === "USD"
                          ? formatMoney(value)
                          : `${formatNumber(value)} ${controlUnit(meta.key, meta.unit, language)}`}
                    </em>
                  </span>
                  <input
                    type="range"
                    min={meta.min}
                    max={meta.max}
                    step={meta.step}
                    value={value}
                    onChange={(event) =>
                      setInputs((current) => ({
                        ...current,
                        [meta.key]: Number(event.target.value)
                      }))
                    }
                  />
                </label>
              );
            })}
          </div>
        </Panel>

        <div className="impact-results">
          <div className="scenario-tabs">
            {(["conservative", "base", "optimistic"] as const).map((key) => (
              <button
                key={key}
                className={scenario === key ? "active" : ""}
                onClick={() => setScenario(key)}
              >
                {languageScenario(key, data.scenarios[key].label, tr)}
              </button>
            ))}
            {loading && <span className="scenario-loading"><RefreshCw className="spin" size={13} /> {tr("重算", "Recalculating")}</span>}
          </div>
          <div className="kpi-grid four">
            <KpiCard
              label={tr("增量贡献利润", "Incremental contribution profit")}
              value={formatMoney(currentScenario.incremental_profit, true)}
              note={tr("可归因假设利润", "Attributable forecast profit")}
              tone="red"
            />
            <KpiCard
              label="ROI"
              value={formatPercent(currentScenario.roi, 1, true)}
              note={`${tr("AI 成本", "AI cost")} ${formatMoney(inputs.ai_cost)}`}
            />
            <KpiCard
              label={tr("新增付费客户", "New paying customers")}
              value={formatNumber(data.outputs.new_customers)}
              note={`${tr("转化提升", "Conversion lift")} ${formatPercent(inputs.conversion_lift, 1, true)}`}
            />
            <KpiCard
              label="CAC"
              value={formatMoney(currentScenario.cac)}
              note={tr("模拟精准获客成本", "Simulated acquisition cost")}
            />
          </div>

          <Panel
            title={tr("三情景对比", "Scenario comparison")}
            eyebrow="CONSERVATIVE · BASE · OPTIMISTIC"
            action={<Badge tone="amber">{tr("模拟结果", "Simulated result")}</Badge>}
          >
            <Chart option={scenarioOption} height={320} />
          </Panel>
        </div>
      </div>

      <div className="grid-4-4-4">
        <Panel title={tr("人力产能价值", "Capacity value")} eyebrow="CAPACITY, NOT CASH">
          <div className="value-breakdown">
            <strong>{formatMoney(data.outputs.productivity_value)}</strong>
            <p>{inputs.users} {tr("人", "people")} × {inputs.hours_saved} {tr("小时/月", "hours/month")} × ${inputs.hourly_cost}/{tr("小时", "hour")} × 12</p>
            <Badge tone="blue">{tr("不直接计为现金节省", "Not counted as cash savings")}</Badge>
          </div>
        </Panel>
        <Panel title={tr("增量收入", "Incremental revenue")} eyebrow="NEW CUSTOMER GROWTH">
          <div className="value-breakdown">
            <strong>{formatMoney(data.outputs.incremental_revenue)}</strong>
            <p>{formatNumber(data.outputs.new_customers)} {tr("个新增客户", "new customers")} × {formatMoney(inputs.revenue_per_customer)} {tr("平均收入", "average revenue")}</p>
            <Badge tone="amber">{tr("转化提升为假设", "Conversion lift is an assumption")}</Badge>
          </div>
        </Panel>
        <Panel title={tr("客户留存价值", "Retention value")} eyebrow="CHURN REDUCTION">
          <div className="value-breakdown">
            <strong>{formatMoney(data.outputs.retained_revenue)}</strong>
            <p>{formatNumber(data.outputs.retained_customers)} {tr("个挽回客户", "retained customers")} × {formatMoney(inputs.revenue_per_customer)} {tr("平均收入", "average revenue")}</p>
            <Badge tone="amber">{tr("流失降幅为假设", "Churn reduction is an assumption")}</Badge>
          </div>
        </Panel>
      </div>

      <Panel
        title={tr("公式与口径", "Formulas and definitions")}
        eyebrow="REPRODUCIBLE CALCULATION"
        action={<Calculator size={17} />}
      >
        <div className="formula-grid">
          <div>
            <span>{tr("人力产能价值", "Capacity value")}</span>
            <code>{tr("使用人数 × 人均节省时间 × 单位人力成本", "Users × time saved × hourly cost")}</code>
          </div>
          <div>
            <span>{tr("增量贡献利润", "Incremental contribution profit")}</span>
            <code>{tr("有效商机 × 转化提升 × 客户平均收入 × 贡献利润率", "Opportunities × conversion lift × customer revenue × margin")}</code>
          </div>
          <div>
            <span>{tr("客户留存价值", "Retention value")}</span>
            <code>{tr("存量客户 × 流失率降幅 × 客户平均收入 × 贡献利润率", "Existing customers × churn reduction × customer revenue × margin")}</code>
          </div>
          <div>
            <span>ROI</span>
            <code>{tr("（可归因增量贡献利润 − AI 总成本）÷ AI 总成本", "(Attributable contribution profit − total AI cost) ÷ total AI cost")}</code>
          </div>
        </div>
      </Panel>

      <div className="honesty-banner impact">
        <Info size={18} />
        <div>
          <strong>{tr(data.disclaimer, "Simulated forecast. This does not represent realized business benefit. Capacity value and cash-cost savings are calculated separately.")}</strong>
          <p>{tr("产能释放不作为现金成本节省参与 ROI 重复计算。客户增长与留存收益均依赖尚未验证的转化和流失假设。", "Capacity release is excluded from cash-cost ROI to avoid double counting. Customer growth and retention depend on assumptions that have not yet been validated.")}</p>
        </div>
        <CircleAlert size={18} />
      </div>
    </div>
  );
}

