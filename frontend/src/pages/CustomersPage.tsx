import { useEffect, useMemo, useState } from "react";
import {
  Bot,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Database,
  MessageSquareText,
  RefreshCw,
  Sparkles
} from "lucide-react";
import { api, ApiError } from "../api";
import {
  countryName,
  customerTypeNameForCountry,
  formatMoney,
  formatNumber,
  formatPercent,
  languageNameLocalized,
  productName,
  sentimentNameLocalized,
  topicName
} from "../format";
import { useLanguage } from "../language";
import type {
  CustomerData,
  CustomerScope,
  CustomerType,
  FeedbackData,
  FeedbackItem
} from "../types";
import {
  Badge,
  CHART_COLORS,
  Chart,
  EmptyState,
  ErrorBlock,
  EvidenceSection,
  KpiCard,
  LoadingBlock,
  ModeBadge,
  PageHeader,
  Panel
} from "../ui";
import SegmentationLab from "./SegmentationLab";
import CustomerInsightsPanel from "./CustomerInsightsPanel";
import PersonaDeepDive from "../components/PersonaDeepDive";

type Tab = "analytics" | "segmentation" | "feedback" | "persona";

type LiveFeedbackResult = {
  language?: string;
  translation_zh?: string;
  overall_sentiment?: string;
  severity?: string;
  aspects?: Array<{
    topic: string;
    sentiment: string;
    need_label?: string;
    evidence_span?: string;
  }>;
  mode?: string;
  mode_label?: string;
  latency_ms?: number;
  model?: string;
};

const CUSTOMER_SEGMENTS = [
  { label: "高频高值", labelEn: "High-frequency, high-value", color: "#15171a" },
  { label: "核心贡献", labelEn: "Core contribution", color: "#d71920" },
  { label: "高潜成长", labelEn: "High-potential growth", color: "#2e8b83" },
  { label: "培育激活", labelEn: "Nurture and activation", color: "#e3a33b" }
] as const;

function typeDescription(
  type: CustomerScope,
  country: string,
  language: "zh" | "en"
) {
  const market = countryName(country, language);
  return {
    all:
      language === "zh"
        ? `${market}全部客户的组合视图`
        : `Portfolio view of all ${market} customers`,
    local_seller:
      language === "zh"
        ? "从事跨境采购、服务本地消费者"
        : `Cross-border sourcing for ${market} consumers`,
    china_seller:
      language === "zh"
        ? `中国卖方，面向${market}消费者履约`
        : `China-based seller fulfilling ${market} demand`,
    individual:
      language === "zh"
        ? `${market}个人跨境收寄件用户`
        : `${market} individual shipping customer`
  }[type];
}

export default function CustomersPage({
  country,
  customerType,
  months,
  onTypeChange,
  onOpenDataCenter,
  onRunChange,
  aiConfigured
}: {
  country: string;
  customerType: CustomerScope;
  months: number;
  onTypeChange: (type: CustomerScope) => void;
  onOpenDataCenter: () => void;
  onRunChange: (runId: string | null) => void;
  aiConfigured: boolean;
}) {
  const { language, tr } = useLanguage();
  const [tab, setTab] = useState<Tab>("analytics");
  const [customers, setCustomers] = useState<CustomerData | null>(null);
  const [feedback, setFeedback] = useState<FeedbackData | null>(null);
  const [topic, setTopic] = useState<string | undefined>();
  const [sentiment, setSentiment] = useState<string | undefined>();
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [loadingFeedback, setLoadingFeedback] = useState(true);
  const [error, setError] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  const [liveText, setLiveText] = useState(
    "Delivery was fast, but the shipping fee was too expensive for small orders."
  );
  const [liveResult, setLiveResult] = useState<LiveFeedbackResult | null>(null);
  const [liveError, setLiveError] = useState("");
  const [liveLoading, setLiveLoading] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingCustomers(true);
    setError("");
    api
      .customers(country, customerType, months)
      .then((result) => active && setCustomers(result as CustomerData))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoadingCustomers(false));
    return () => {
      active = false;
    };
  }, [country, customerType, months]);

  useEffect(() => {
    let active = true;
    setLoadingFeedback(true);
    setFeedbackError("");
    api
      .feedback(country, customerType, topic, sentiment, months)
      .then((result) => active && setFeedback(result as FeedbackData))
      .catch((err) => active && setFeedbackError(err.message))
      .finally(() => active && setLoadingFeedback(false));
    return () => {
      active = false;
    };
  }, [country, customerType, topic, sentiment, months]);

  useEffect(() => {
    setTopic(undefined);
    setSentiment(undefined);
  }, [country, customerType]);

  const revenueOption = useMemo(() => {
    if (!customers) return {};
    return {
      color: [CHART_COLORS[0], CHART_COLORS[1]],
      grid: { top: 34, right: 42, bottom: 72, left: 48 },
      tooltip: { trigger: "axis" },
      legend: { top: 0, left: "center", itemWidth: 8, itemHeight: 8, itemGap: 16, textStyle: { fontSize: 11 } },
      xAxis: {
        type: "category",
        name: tr("月份", "Month"),
        nameLocation: "middle",
        nameGap: 58,
        nameTextStyle: { color: "#5e656d", fontSize: 10, fontWeight: 600 },
        data: customers.trend.map((item) => item.month),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dfe3e7" } },
        axisLabel: {
          interval: 0,
          color: "#7a8089",
          fontSize: 10,
          rotate: 35,
          margin: 12
        }
      },
      yAxis: [
        { type: "value", name: "USD m", splitLine: { lineStyle: { color: "#edf0f2" } } },
        { type: "value", name: tr("满意度", "Satisfaction"), min: 3.5, max: 5, splitLine: { show: false } }
      ],
      series: [
        {
          name: tr("收入", "Revenue"),
          type: "bar",
          barWidth: 16,
          itemStyle: { borderRadius: [4, 4, 0, 0] },
          data: customers.trend.map((item) => (item.revenue / 1_000_000).toFixed(2))
        },
        {
          name: tr("满意度", "Satisfaction"),
          type: "line",
          yAxisIndex: 1,
          smooth: 0.3,
          symbolSize: 5,
          data: customers.trend.map((item) => item.satisfaction)
        }
      ]
    };
  }, [customers, language, tr]);

  const segmentOption = useMemo(() => {
    if (!customers) return {};
    const segmentRows = CUSTOMER_SEGMENTS.map((segment) => {
      const row = customers.segments.find(
        (item) => item.segment_label === segment.label
      );
      return {
        ...segment,
        name: language === "zh" ? segment.label : segment.labelEn,
        customers: row?.customers ?? 0,
        revenue: row?.revenue ?? 0,
        orders: row?.orders ?? 0
      };
    });
    return {
      tooltip: {
        trigger: "item",
        formatter: (item: {
          name: string;
          value: number;
          percent: number;
          data: { customers: number; orders: number };
        }) =>
          `${item.name}<br/>${tr("收入", "Revenue")} ${formatMoney(item.value, true)} (${item.percent.toFixed(1)}%)<br/>${tr("客户", "Customers")} ${formatNumber(item.data.customers)} · ${tr("订单", "Orders")} ${formatNumber(item.data.orders)}`
      },
      legend: {
        orient: "vertical",
        right: 0,
        top: "middle",
        width: "44%",
        itemWidth: 9,
        itemHeight: 9,
        textStyle: { fontSize: 10, color: "#5e656d" },
        formatter: (name: string) => {
          const row = segmentRows.find((item) => item.name === name);
          const text = `${name} ${row?.customers ?? 0}`;
          return text.length > 14 ? `${text.slice(0, 13)}…` : text;
        }
      },
      series: [
        {
          type: "pie",
          radius: ["52%", "72%"],
          center: ["35%", "52%"],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: "#fff", borderWidth: 3 },
          label: { show: false },
          data: segmentRows.map((item) => ({
            name: item.name,
            value: item.revenue,
            customers: item.customers,
            orders: item.orders,
            itemStyle: { color: item.color }
          }))
        }
      ]
    };
  }, [customers, language, tr]);

  const productOption = useMemo(() => {
    if (!customers) return {};
    return {
      color: CHART_COLORS,
      grid: { top: 12, right: 22, bottom: 26, left: 106 },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      xAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: { color: "#7a8089", formatter: (value: number) => `${value / 1000000}m` }
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: customers.product_mix.map((item) => productName(item.product_type, language)),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#4a5057" }
      },
      series: [
        {
          type: "bar",
          barWidth: 14,
          itemStyle: { borderRadius: 7 },
          data: customers.product_mix.map((item) => item.revenue)
        }
      ]
    };
  }, [customers, language]);

  const topicOption = useMemo(() => {
    if (!feedback) return {};
    return {
      color: [CHART_COLORS[2], CHART_COLORS[3], CHART_COLORS[0]],
      grid: { top: 36, right: 18, bottom: 28, left: 76 },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 0, right: 0, itemWidth: 8, itemHeight: 8, itemGap: 16, textStyle: { fontSize: 11 } },
      xAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: { color: "#7a8089" }
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: feedback.topics.map((item) => topicName(item.topic, language)),
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: "#444b52", fontWeight: 500 }
      },
      series: [
        { name: tr("正面", "Positive"), type: "bar", stack: "sentiment", data: feedback.topics.map((item) => item.positive) },
        { name: tr("中性", "Neutral"), type: "bar", stack: "sentiment", data: feedback.topics.map((item) => item.neutral) },
        { name: tr("负面", "Negative"), type: "bar", stack: "sentiment", data: feedback.topics.map((item) => item.negative) }
      ]
    };
  }, [feedback, language, tr]);

  const feedbackTrendOption = useMemo(() => {
    if (!feedback) return {};
    return {
      color: [CHART_COLORS[2], CHART_COLORS[0]],
      grid: { top: 30, right: 18, bottom: 28, left: 38 },
      tooltip: { trigger: "axis" },
      legend: { top: 0, left: "center", itemWidth: 8, itemHeight: 8, itemGap: 14, textStyle: { fontSize: 11 } },
      xAxis: {
        type: "category",
        data: feedback.trend.map((item) => item.month.slice(5)),
        axisLabel: { color: "#7a8089" },
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dfe3e7" } }
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: { color: "#7a8089" }
      },
      series: [
        {
          name: tr("正面", "Positive"),
          type: "line",
          smooth: 0.3,
          symbolSize: 5,
          data: feedback.trend.map((item) => item.positive)
        },
        {
          name: tr("负面", "Negative"),
          type: "line",
          smooth: 0.3,
          symbolSize: 5,
          data: feedback.trend.map((item) => item.negative)
        }
      ]
    };
  }, [feedback, tr]);

  const languageOption = useMemo(() => {
    if (!feedback) return {};
    return {
      color: CHART_COLORS,
      tooltip: { trigger: "item", formatter: "{b}<br/>{c} 条（{d}%）" },
      legend: {
        bottom: 0,
        left: "center",
        type: "scroll",
        width: "90%",
        itemWidth: 8,
        itemHeight: 8,
        itemGap: 10,
        textStyle: { fontSize: 10 },
        formatter: (name: string) => name.length > 12 ? `${name.slice(0, 11)}…` : name
      },
      series: [
        {
          type: "pie",
          radius: ["50%", "70%"],
          center: ["50%", "44%"],
          label: { show: false },
          itemStyle: { borderColor: "#fff", borderWidth: 3 },
          data: feedback.languages.map((item) => ({
            name: languageNameLocalized(item.language, language),
            value: item.count
          }))
        }
      ]
    };
  }, [feedback, language]);

  const handleTopicClick = (params: unknown) => {
    const event = params as { dataIndex?: number };
    if (event.dataIndex === undefined || !feedback) return;
    const next = feedback.topics[event.dataIndex]?.topic;
    setTopic(next === topic ? undefined : next);
  };

  const runLiveAnalysis = async () => {
    setLiveLoading(true);
    setLiveError("");
    setLiveResult(null);
    try {
      const result = await api.analyzeFeedback(liveText);
      setLiveResult(result as LiveFeedbackResult);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? `${err.message}${err.code ? `（${err.code}）` : ""}`
          : (err as Error).message;
      setLiveError(message);
    } finally {
      setLiveLoading(false);
    }
  };

  if (error) return <ErrorBlock message={error} />;
  if (loadingCustomers || !customers) {
    return <LoadingBlock label={tr("正在聚合客户经营、反馈与画像", "Aggregating customer operations, feedback and personas")} />;
  }
  const customerEvidenceIds = customers.persona.sample_evidence
    ? [customers.persona.sample_evidence]
    : [];
  const feedbackEvidenceIds = feedback?.items.map((item) => item.evidence_id).filter(Boolean) ?? [];
  const liveEvidenceIds = collectEvidenceIds(liveResult);

  return (
    <div className="page-stack page-enter">
      <PageHeader
        eyebrow="CUSTOMER INSIGHT / 02"
        title={tr(
          `${countryName(country)} · 客户洞察`,
          `${countryName(country, "en")} · Customer Insight`
        )}
        description={tr(
          "结合经营指标与多语言反馈识别优先客群。三类客户共用一套数据语境，但不复用同一种营销逻辑。",
          "Combine operating metrics and multilingual feedback to identify priority segments without forcing one marketing playbook onto every customer type."
        )}
        badges={
          <>
            <Badge tone="amber" dot>{tr("客户经营为模拟数据", "Customer operations are simulated")}</Badge>
            <Badge tone="purple" dot>{tr("反馈结构化结果可下钻", "Feedback analysis is traceable")}</Badge>
            <Badge tone="blue" dot>{customerTypeNameForCountry(customerType, country, language)} · {months}{tr("个月", "m")}</Badge>
            <Badge tone={aiConfigured ? "green" : "neutral"} dot>
              {aiConfigured ? tr("实时 AI 已配置", "Live AI configured") : tr("实时 AI 未配置", "Live AI not configured")}
            </Badge>
          </>
        }
        action={
          <button className="button button-secondary" onClick={onOpenDataCenter}>
            <Database size={15} /> {tr("数据与证据", "Data & Evidence")}
          </button>
        }
      />

      {customers.summary.customers === 0 && (
        <div className="honesty-banner">
          <CircleAlert size={18} />
          <div>
            <strong>{tr("暂无数据", "No data")}</strong>
            <p>{tr("当前国家、客群与周期组合没有可用客户样本，系统不会沿用其他客群数据。", "No customer sample exists for this market, audience and period combination. Other audience data is not reused.")}</p>
          </div>
        </div>
      )}

      <div className="section-tabs">
        <button className={tab === "analytics" ? "active" : ""} onClick={() => setTab("analytics")}>
          {tr("客户经营", "Customer analytics")}
        </button>
        <button className={tab === "segmentation" ? "active" : ""} onClick={() => setTab("segmentation")}>
          {tr("聚类工作台", "Segmentation Lab")}
        </button>
        <button className={tab === "feedback" ? "active" : ""} onClick={() => setTab("feedback")}>
          {tr("客户声音", "Voice of Customer")}
        </button>
        <button className={tab === "persona" ? "active" : ""} onClick={() => setTab("persona")}>
          {tr("综合洞察", "Customer Insights")}
        </button>
      </div>

      {tab === "analytics" && (
        <>
          <EvidenceSection
            title={tr("客户经营关键指标证据", "Customer analytics KPI evidence")}
            titleEn="Customer analytics KPI evidence"
            ids={customerEvidenceIds}
            scope={tr("当前国家、客群与周期下的模拟客户经营记录", "Simulated customer records for the current market, audience and period")}
          >
          <div className="kpi-grid six">
            <KpiCard
              label={tr("客户实体", "Customer entities")}
              value={formatNumber(customers.summary.customers)}
              note={tr("当前筛选客群", "Current audience")}
            />
            <KpiCard
              label={tr("12 个月收入", "12-month revenue")}
              value={formatMoney(customers.summary.revenue, true)}
              note={tr("客户月度聚合", "Customer monthly aggregate")}
              tone="red"
            />
            <KpiCard label={tr("订单量", "Orders")} value={formatNumber(customers.summary.orders)} note={tr("模拟订单", "Simulated orders")} />
            <KpiCard label={tr("平均复购率", "Repurchase rate")} value={`${customers.summary.repurchase.toFixed(1)}`} unit="%" />
            <KpiCard label={tr("平均满意度", "Satisfaction")} value={`${customers.summary.satisfaction.toFixed(2)}`} unit="/ 5" />
            <KpiCard
              label={tr("平均投诉率", "Complaint rate")}
              value={`${customers.summary.complaint_rate.toFixed(2)}`}
              unit="%"
              note={`${tr("延误率", "Delay rate")} ${customers.summary.delay_rate}%`}
            />
          </div>
          </EvidenceSection>

          <div className="grid-8-4">
            <Panel
              title={tr("收入与满意度趋势", "Revenue and satisfaction")}
              eyebrow="LAST 12 MONTHS"
              evidenceTitle={tr("收入与满意度趋势证据", "Revenue and satisfaction evidence")}
              evidenceTitleEn="Revenue and satisfaction evidence"
              evidenceIds={customerEvidenceIds}
              evidenceScope={tr("当前筛选客群的月度经营记录", "Monthly operating records for the current audience")}
            >
              <Chart option={revenueOption} height={310} />
            </Panel>
            <Panel
              title={tr("客群收入贡献", "Segment revenue contribution")}
              eyebrow="RFM / RULES"
              evidenceTitle={tr("客群收入贡献证据", "Segment revenue evidence")}
              evidenceTitleEn="Segment revenue evidence"
              evidenceIds={customerEvidenceIds}
              evidenceScope={tr("客群分层与收入贡献计算", "Audience segmentation and revenue contribution")}
            >
              <Chart option={segmentOption} height={270} />
              <div className="formula-line">{tr("分层方法：收入、订单频率与趋势规则组合", "Segmentation: revenue, order frequency and trend rules")}</div>
              <div className="segment-definition-grid">
                {CUSTOMER_SEGMENTS.map((segment) => (
                  <article key={segment.label}>
                    <i style={{ backgroundColor: segment.color }} />
                    <div>
                      <strong>{language === "zh" ? segment.label : segment.labelEn}</strong>
                      <p>
                        {language === "zh"
                          ? {
                              高频高值: "12个月收入 ≥ $210k 且订单 ≥ 1,000，收入和频次均高。",
                              核心贡献: "12个月收入 ≥ $105k，但订单频次未达到高频门槛。",
                              高潜成长: "收入未达核心门槛，但末月订单较首月增长超过 12%。",
                              培育激活: "收入和订单增长均未达到高值或成长门槛。"
                            }[segment.label]
                          : {
                              高频高值: "12-month revenue ≥ $210k and ≥ 1,000 orders: high value and frequency.",
                              核心贡献: "12-month revenue ≥ $105k, but order frequency is below the high-frequency threshold.",
                              高潜成长: "Revenue is below the core threshold, but latest-month orders grew over 12% from the first month.",
                              培育激活: "Neither the revenue nor order-growth threshold is met; requires further nurturing."
                            }[segment.label]}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </Panel>
          </div>

          <div className="grid-5-7">
            <Panel
              title={tr("客户类型对比", "Audience comparison")}
              eyebrow="TYPE COMPARISON"
              evidenceTitle={tr("客户类型对比证据", "Audience comparison evidence")}
              evidenceTitleEn="Audience comparison evidence"
              evidenceIds={customerEvidenceIds}
              evidenceScope={tr("三类客群的经营指标聚合", "Operating metric aggregation across audiences")}
            >
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{tr("客户类型", "Audience")}</th>
                      <th>{tr("收入", "Revenue")}</th>
                      <th>{tr("复购", "Repurchase")}</th>
                      <th>{tr("满意", "Satisfaction")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.type_comparison.map((item) => (
                      <tr
                        key={item.customer_type}
                        className={item.customer_type === customerType ? "selected-row" : ""}
                        onClick={() => onTypeChange(item.customer_type)}
                      >
                        <td>
                          <strong>{customerTypeNameForCountry(item.customer_type, country, language)}</strong>
                          <small>{item.customers} {tr("个匿名客户", "anonymous customers")}</small>
                        </td>
                        <td>{formatMoney(item.revenue, true)}</td>
                        <td>{item.repurchase.toFixed(1)}%</td>
                        <td>{item.satisfaction.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
            <Panel
              title={tr("产品使用偏好", "Product mix")}
              eyebrow="PRODUCT MIX"
              evidenceTitle={tr("产品使用偏好证据", "Product preference evidence")}
              evidenceTitleEn="Product preference evidence"
              evidenceIds={customerEvidenceIds}
              evidenceScope={tr("当前客群的产品使用与收入记录", "Product usage and revenue records for the current audience")}
            >
              <Chart option={productOption} height={255} />
            </Panel>
          </div>

          <div className="data-note-bar">
            <strong>{tr("数据边界", "Data boundaries")}</strong>
            {customers.data_notes.map((note, index) => (
              <span key={note}>
                {language === "zh"
                  ? note
                  : [
                      "Customer operating data is generated from a fixed simulation seed.",
                      "Customer segmentation uses explainable RFM and rule-based logic, not K-means.",
                      "Customer IDs are anonymized and personal customer identities are not displayed."
                    ][index] ?? note}
              </span>
            ))}
          </div>
        </>
      )}

      {tab === "segmentation" && (
        <SegmentationLab
          country={country}
          customerType={customerType}
          months={months}
          onRunComplete={onRunChange}
        />
      )}

      {tab === "feedback" && (
        <>
          {feedbackError ? (
            <ErrorBlock message={feedbackError} />
          ) : loadingFeedback || !feedback ? (
            <LoadingBlock label={tr("正在加载多语言反馈与 ABSA 标签", "Loading multilingual feedback and aspect sentiment")} />
          ) : (
            <>
              <EvidenceSection
                title={tr("客户声音关键指标证据", "Voice-of-customer KPI evidence")}
                titleEn="Voice-of-customer KPI evidence"
                ids={feedbackEvidenceIds}
                scope={tr("当前筛选反馈样本及 ABSA 标签", "Current feedback sample and ABSA labels")}
              >
              <div className="kpi-grid five">
                <KpiCard
                  label={tr("反馈样本", "Feedback sample")}
                  value={formatNumber(feedback.summary.total)}
                  note={customerTypeNameForCountry(customerType, country, language)}
                />
                <KpiCard
                  label={tr("负面反馈", "Negative feedback")}
                  value={formatNumber(feedback.summary.negative)}
                  unit={`/ ${feedback.summary.total}`}
                  tone="red"
                  note={`${((feedback.summary.negative / Math.max(feedback.summary.total, 1)) * 100).toFixed(1)}%`}
                />
                <KpiCard label={tr("正面反馈", "Positive feedback")} value={formatNumber(feedback.summary.positive)} note={tr("整条反馈情感", "Overall sentiment")} />
                <KpiCard
                  label={tr("方面级标签", "Aspect labels")}
                  value={formatNumber(feedback.topics.reduce((sum, item) => sum + item.total, 0))}
                  note={tr("同一条可含多个方面", "Multiple aspects per review")}
                />
                <KpiCard
                  label={tr("待人工审核", "Pending review")}
                  value={formatNumber(feedback.summary.pending_review)}
                  note={tr("不进入正式事实结论", "Excluded from formal facts")}
                />
              </div>
              </EvidenceSection>

              <div className="grid-7-5">
                <Panel
                  title={tr("主题 × 情感", "Topic × sentiment")}
                  eyebrow="ASPECT-BASED SENTIMENT"
                  action={
                    topic ? (
                      <button className="clear-filter" onClick={() => setTopic(undefined)}>
                        {tr("清除筛选", "Clear filter")}
                      </button>
                    ) : (
                      <Badge tone="blue">{tr("点击条形筛选原文", "Click a bar to filter reviews")}</Badge>
                    )
                  }
                  evidenceTitle={tr("主题与情感证据", "Topic and sentiment evidence")}
                  evidenceTitleEn="Topic and sentiment evidence"
                  evidenceIds={feedbackEvidenceIds}
                  evidenceScope={tr("反馈原文与方面级情感标签", "Source reviews and aspect-level sentiment labels")}
                >
                  <Chart
                    option={topicOption}
                    height={315}
                    onEvents={{ click: handleTopicClick }}
                  />
                </Panel>
                <Panel
                  title={tr("反馈趋势", "Feedback trend")}
                  eyebrow="POSITIVE VS NEGATIVE"
                  evidenceTitle={tr("反馈趋势证据", "Feedback-trend evidence")}
                  evidenceTitleEn="Feedback-trend evidence"
                  evidenceIds={feedbackEvidenceIds}
                  evidenceScope={tr("当前反馈样本的月度情感聚合", "Monthly sentiment aggregation of the current sample")}
                >
                  <Chart option={feedbackTrendOption} height={315} />
                </Panel>
              </div>

              <div className="grid-4-4-4">
                <Panel
                  title={tr("语言分布", "Language mix")}
                  eyebrow="MULTILINGUAL"
                  evidenceTitle={tr("语言分布证据", "Language-mix evidence")}
                  evidenceTitleEn="Language-mix evidence"
                  evidenceIds={feedbackEvidenceIds}
                  evidenceScope={tr("当前反馈样本的语言字段", "Language fields in the current feedback sample")}
                >
                  <Chart option={languageOption} height={230} />
                </Panel>
                <Panel
                  title={tr("高频客户需求", "Top customer needs")}
                  eyebrow="NEED LABELS"
                  evidenceTitle={tr("高频客户需求证据", "Customer-needs evidence")}
                  evidenceTitleEn="Customer-needs evidence"
                  evidenceIds={feedbackEvidenceIds}
                  evidenceScope={tr("反馈需求标签与提及次数", "Feedback need labels and mention counts")}
                >
                  <div className="need-list">
                    {feedback.needs.map((need, index) => (
                      <div key={need.label}>
                        <span className="need-index">0{index + 1}</span>
                        <span>{language === "zh" ? need.label : topicName(need.topic ?? "", "en")}</span>
                        <strong>{need.count}</strong>
                      </div>
                    ))}
                  </div>
                </Panel>
                <Panel
                  title={tr("竞争品牌提及", "Competitor mentions")}
                  eyebrow="COMPETITOR SIGNALS"
                  evidenceTitle={tr("竞争品牌提及证据", "Competitor-mention evidence")}
                  evidenceTitleEn="Competitor-mention evidence"
                  evidenceIds={feedbackEvidenceIds}
                  evidenceScope={tr("反馈原文中的竞争品牌提及", "Competitor mentions in source reviews")}
                >
                  {feedback.competitor_mentions.length ? (
                    <div className="mention-list">
                      {feedback.competitor_mentions.map((item) => (
                        <div key={item.name}>
                          <span>{item.name}</span>
                          <strong>{item.count}</strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState title={tr("暂无竞品提及", "No competitor mentions")} description={tr("当前筛选样本中未提取到竞品名称。", "No competitor names were extracted from the current filtered sample.")} />
                  )}
                </Panel>
              </div>

              <Panel
                title={
                  topic
                    ? tr(`“${topicName(topic)}” 反馈明细（${feedback.summary.total}）`, `${topicName(topic, "en")} feedback details (${feedback.summary.total})`)
                    : tr(`客户原始反馈（${feedback.summary.total}）`, `Original customer feedback (${feedback.summary.total})`)
                }
                eyebrow="RAW VOICE OF CUSTOMER"
                className={`collapse-panel feedback-source-panel ${feedbackOpen ? "open" : "collapsed"}`}
                action={
                  <>
                    <ModeBadge mode={feedback.analysis_mode} />
                    <button
                      type="button"
                      className="collapse-toggle"
                      aria-expanded={feedbackOpen}
                      onClick={() => setFeedbackOpen((value) => !value)}
                    >
                      {feedbackOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      {feedbackOpen ? tr("收起反馈", "Collapse feedback") : tr("展开反馈", "Show feedback")}
                    </button>
                  </>
                }
                evidenceTitle={tr("客户原始反馈证据", "Raw customer-feedback evidence")}
                evidenceTitleEn="Raw customer-feedback evidence"
                evidenceIds={feedbackEvidenceIds}
                evidenceScope={tr("当前筛选条件下的原始反馈记录", "Raw feedback records under the current filters")}
              >
                {feedbackOpen && (
                  <>
                    <div className="feedback-list">
                      {feedback.items.slice(0, 12).map((item) => (
                        <FeedbackCard key={item.feedback_id} item={item} />
                      ))}
                    </div>
                    {!feedback.items.length && (
                      <EmptyState title={tr("没有匹配反馈", "No matching feedback")} description={tr("调整客群或清除主题筛选后重试。", "Adjust the audience or clear the topic filter.")} />
                    )}
                  </>
                )}
              </Panel>

              <Panel
                title={tr("实时 AI ABSA 验证", "Live AI ABSA check")}
                eyebrow="LIVE MODEL CHECK"
                action={
                  <Badge tone={aiConfigured ? "green" : "amber"} dot>
                    {aiConfigured ? tr("已配置模型", "Model configured") : tr("需要后端 API Key", "Backend API key required")}
                  </Badge>
                }
                evidenceTitle={tr("实时 AI ABSA 分析证据", "Live AI ABSA evidence")}
                evidenceTitleEn="Live AI ABSA evidence"
                evidenceIds={liveEvidenceIds}
                evidenceScope={tr("本次实时 AI 返回结果引用的证据", "Evidence cited by the current live AI response")}
              >
                <div className="ai-check-layout">
                  <div>
                    <textarea
                      value={liveText}
                      onChange={(event) => setLiveText(event.target.value)}
                      rows={5}
                      aria-label={tr("待分析反馈", "Feedback to analyze")}
                    />
                    <div className="inline-actions">
                      <button
                        className="button button-primary"
                        onClick={runLiveAnalysis}
                        disabled={liveLoading}
                      >
                        {liveLoading ? <RefreshCw className="spin" size={15} /> : <Sparkles size={15} />}
                        {liveLoading ? tr("模型分析中…", "Analyzing…") : tr("调用实时 AI 分析", "Run live AI analysis")}
                      </button>
                      {!aiConfigured && <span className="muted-small">{tr("未配置时不会返回伪造 AI 结果", "No fabricated AI result is returned without configuration")}</span>}
                    </div>
                  </div>
                  <div className="ai-result-box">
                    {liveResult ? (
                      <div className="ai-conclusion">
                        <div className="ai-conclusion-head">
                          <div>
                            <span>{tr("整条反馈结论", "Overall conclusion")}</span>
                            <strong className={`sentiment-${liveResult.overall_sentiment ?? "neutral"}`}>
                              {sentimentNameLocalized(liveResult.overall_sentiment ?? "neutral", language)}
                            </strong>
                          </div>
                          <div>
                            <span>{tr("严重程度", "Severity")}</span>
                            <strong>{severityName(liveResult.severity, language)}</strong>
                          </div>
                        </div>
                        <div className="ai-result-meta">
                          <Badge tone="blue">
                            {languageNameLocalized(liveResult.language ?? "unknown", language)}
                          </Badge>
                          <Badge tone={liveResult.mode === "live_ai" ? "green" : "neutral"} dot>
                            {liveResult.mode_label ?? tr("实时 AI", "Live AI")}
                          </Badge>
                          {liveResult.model && <span>{liveResult.model}</span>}
                          {typeof liveResult.latency_ms === "number" && (
                            <span>{tr(`耗时 ${(liveResult.latency_ms / 1000).toFixed(1)} 秒`, `${(liveResult.latency_ms / 1000).toFixed(1)}s latency`)}</span>
                          )}
                        </div>
                        {liveResult.translation_zh && (
                          <div className="ai-translation">
                            <span>{tr("中文理解", "Chinese interpretation")}</span>
                            <p>{liveResult.translation_zh}</p>
                          </div>
                        )}
                        <div className="ai-aspect-results">
                          <div className="ai-result-section-title">
                            {tr("方面级判断", "Aspect-level results")}
                          </div>
                          {(liveResult.aspects ?? []).map((aspect, index) => (
                            <article
                              key={`${aspect.topic}-${index}`}
                              className={`ai-aspect-result sentiment-${aspect.sentiment}`}
                            >
                              <div>
                                <strong>{topicName(aspect.topic, language)}</strong>
                                <Badge
                                  tone={
                                    aspect.sentiment === "negative"
                                      ? "red"
                                      : aspect.sentiment === "positive"
                                        ? "green"
                                        : "amber"
                                  }
                                >
                                  {sentimentNameLocalized(aspect.sentiment, language)}
                                </Badge>
                              </div>
                              {aspect.need_label && (
                                <p>
                                  <span>{tr("客户需求", "Customer need")}</span>
                                  {readableNeedLabel(aspect.need_label)}
                                </p>
                              )}
                              {aspect.evidence_span && (
                                <blockquote>“{aspect.evidence_span}”</blockquote>
                              )}
                            </article>
                          ))}
                          {!liveResult.aspects?.length && (
                            <p className="ai-no-aspects">
                              {tr("模型未识别到明确业务方面。", "No clear business aspect was identified.")}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : liveError ? (
                      <div className="inline-error">
                        <CircleAlert size={16} />
                        <span>{liveError}</span>
                      </div>
                    ) : (
                      <div className="ai-placeholder">
                        <Bot size={24} />
                        <span>{tr("实时结果将在此显示，并标明模型与耗时。", "Live results will show the model and latency here.")}</span>
                      </div>
                    )}
                  </div>
                </div>
              </Panel>

              <div className="data-note-bar">
                <strong>{tr("分析边界", "Analysis boundaries")}</strong>
                {feedback.data_notes.map((note, index) => (
                  <span key={note}>
                    {language === "zh"
                      ? note
                      : [
                          "Current results come from fixed demo data and prepared rule-assisted structure, not live AI.",
                          "Live AI analysis requires configuring LLM_API_KEY in the backend.",
                          "The 600 reviews include mixed sentiment, anonymous samples and pending-review cases."
                        ][index] ?? note}
                  </span>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {tab === "persona" && (
        <>
          <CustomerInsightsPanel
            country={country}
            customerType={customerType}
            months={months}
          />
          <PersonaView
            customerType={customerType}
            data={customers}
            feedback={feedback}
            onTypeChange={onTypeChange}
          />
        </>
      )}
    </div>
  );
}

function FeedbackCard({
  item
}: {
  item: FeedbackItem;
}) {
  const { language, tr } = useLanguage();
  const tone =
    item.overall_sentiment === "negative"
      ? "red"
      : item.overall_sentiment === "positive"
        ? "green"
        : "amber";
  return (
    <article className="feedback-card">
      <div className="feedback-card-top">
        <div>
          <Badge tone={tone}>{sentimentNameLocalized(item.overall_sentiment, language)}</Badge>
          <Badge>{languageNameLocalized(item.language, language)}</Badge>
          <span className="feedback-id">{item.feedback_id}</span>
        </div>
      </div>
      <p className="raw-feedback">{item.raw_text}</p>
      {item.language !== "zh" && <p className="translated-feedback">{item.translated_text}</p>}
      <div className="aspect-row">
        {item.aspects.map((aspect) => (
          <span key={aspect.aspect_id} className={`aspect aspect-${aspect.sentiment}`}>
            {topicName(aspect.topic, language)} · {sentimentNameLocalized(aspect.sentiment, language)}
          </span>
        ))}
        {item.review_status === "pending" && <Badge tone="amber">{tr("待人工审核", "Pending review")}</Badge>}
      </div>
    </article>
  );
}

function collectEvidenceIds(value: unknown): string[] {
  const found = new Set<string>();
  const visit = (node: unknown) => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!node || typeof node !== "object") return;
    for (const [key, child] of Object.entries(node)) {
      if (key === "evidence_id" && typeof child === "string" && child.startsWith("EV-")) {
        found.add(child);
      } else if (key === "evidence_ids" && Array.isArray(child)) {
        child.forEach((id) => {
          if (typeof id === "string" && id.startsWith("EV-")) found.add(id);
        });
      } else {
        visit(child);
      }
    }
  };
  visit(value);
  return [...found];
}

function severityName(value: string | undefined, language: "zh" | "en") {
  if (language === "zh") {
    return {
      low: "低",
      medium: "中",
      high: "高"
    }[value ?? ""] ?? "未标注";
  }
  return {
    low: "Low",
    medium: "Medium",
    high: "High"
  }[value ?? ""] ?? "Not specified";
}

function readableNeedLabel(value: string) {
  return value.replaceAll("_", " ").replace(/\s+/g, " ").trim();
}

function PersonaView({
  customerType,
  data,
  feedback,
  onTypeChange
}: {
  customerType: CustomerScope;
  data: CustomerData;
  feedback: FeedbackData | null;
  onTypeChange: (type: CustomerScope) => void;
}) {
  const { language, tr } = useLanguage();
  const personaNames: Record<CustomerScope, { zh: { name: string; tag: string }; en: { name: string; tag: string } }> = {
    all: {
      zh: { name: "全部客户", tag: "全量观察" },
      en: { name: "All customers", tag: "Full portfolio" }
    },
    local_seller: {
      zh: { name: "本地补货成长型卖家", tag: "优先重点客群" },
      en: { name: "Local restocking growth seller", tag: "Priority segment" }
    },
    china_seller: {
      zh: { name: "平台履约型出海卖家", tag: "规模扩张客群" },
      en: { name: "Platform fulfillment seller", tag: "Scale segment" }
    },
    individual: {
      zh: { name: "价格敏感跨境个人用户", tag: "品牌触达客群" },
      en: { name: "Price-sensitive individual", tag: "Brand reach segment" }
    }
  };
  const localPersona = {
    all: {
      name: "All customers",
      description: "A portfolio view of customer value, needs and feedback. Segment by business identity and demand profile before targeting.",
      needs: ["Price and cost", "Delivery reliability", "Customs visibility", "Tracking"],
      products: ["Cross-border e-commerce line", "Cross-border express", "Fulfillment"],
      strategy: "Compare commercial identities and value before selecting a priority audience."
    },
    local_seller: {
      name: "Local restocking growth seller",
      description: "A local seller that sources across borders and needs reliable replenishment with predictable customs and delivery.",
      needs: ["Predictable customs", "Peak-season reliability", "Transparent pricing", "End-to-end tracking"],
      products: ["Cross-border e-commerce line", "Customs support", "Targeted delivery"],
      strategy: "Differentiate through stable replenishment and customs visibility rather than competing on the lowest price."
    },
    china_seller: {
      name: "Platform fulfillment seller",
      description: "A seller serving Malaysian consumers and prioritizing last-mile experience, returns and platform service levels.",
      needs: ["Last-mile experience", "Easy returns", "Timely tracking", "Platform reliability"],
      products: ["Cross-border e-commerce line", "Returns", "Tracking API"],
      strategy: "Use end-to-end visibility and consumer experience as the growth wedge."
    },
    individual: {
      name: "Price-sensitive individual",
      description: "An individual shipping customer who prioritizes transparent pricing, convenience and basic support.",
      needs: ["Transparent pricing", "Easy booking", "Basic tracking", "Clear after-sales"],
      products: ["Standard express", "Weekend delivery", "Online support"],
      strategy: "Reduce decision friction with simple price bundles and transparent charges."
    }
  }[customerType];
  const activePersona =
    language === "zh"
      ? {
          name: data.persona.name,
          description: data.persona.description,
          needs: data.persona.needs,
          products: data.persona.products,
          strategy: data.persona.strategy,
          potentialLabel: data.persona.potential_label
        }
      : {
          ...localPersona,
          potentialLabel: personaNames[customerType].en.tag
        };
  return (
    <>
      <EvidenceSection
        title={tr("客群画像卡证据", "Customer-persona evidence")}
        titleEn="Customer-persona evidence"
        ids={data.persona.sample_evidence ? [data.persona.sample_evidence] : []}
        scope={tr("当前客群画像对应的模拟客户与反馈样本", "Simulated customer and feedback sample for the current persona")}
      >
      <div className="persona-selector-grid">
        {data.type_comparison.map((item, index) => (
          <button
            key={item.customer_type}
            className={`persona-mini ${customerType === item.customer_type ? "active" : ""}`}
            onClick={() => onTypeChange(item.customer_type)}
          >
            <div className="persona-number">0{index + 1}</div>
            <Badge tone={index === 0 ? "red" : "blue"}>{personaNames[item.customer_type][language].tag}</Badge>
            <h3>{personaNames[item.customer_type][language].name}</h3>
            <p>{typeDescription(item.customer_type, data.country.code, language)}</p>
            <div className="persona-mini-stats">
              <span><strong>{formatMoney(item.revenue, true)}</strong>{tr("收入贡献", "Revenue")}</span>
              <span><strong>{item.repurchase.toFixed(1)}%</strong>{tr("复购", "Repurchase")}</span>
              <span><strong>{item.satisfaction.toFixed(2)}</strong>{tr("满意度", "Satisfaction")}</span>
            </div>
          </button>
        ))}
      </div>
      </EvidenceSection>

      <div className="grid-7-5">
        <Panel
          title={activePersona.name}
          eyebrow="EVIDENCE-BACKED PERSONA"
          evidenceTitle={tr(`${activePersona.name}画像证据`, `${activePersona.name} persona evidence`)}
          evidenceTitleEn={`${activePersona.name} persona evidence`}
          evidenceIds={data.persona.sample_evidence ? [data.persona.sample_evidence] : []}
          evidenceScope={tr("画像需求、产品与策略对应的模拟客户记录", "Simulated customer records supporting persona needs, products and strategy")}
        >
          <div className="persona-hero">
            <div>
              <Badge tone="red">{activePersona.potentialLabel}</Badge>
              <p className="persona-description">{activePersona.description}</p>
            </div>
            <div className="persona-score">
              <strong>{data.persona.growth}</strong>
              <span>{tr("增长潜力", "Growth potential")}</span>
            </div>
          </div>
          <div className="persona-detail-grid">
            <div>
              <h4>{tr("核心需求", "Core needs")}</h4>
              <div className="tag-cloud">
                {activePersona.needs.map((need) => <span key={need}>{need}</span>)}
              </div>
            </div>
            <div>
              <h4>{tr("推荐产品", "Recommended products")}</h4>
              <div className="tag-cloud product">
                {activePersona.products.map((product) => <span key={product}>{product}</span>)}
              </div>
            </div>
          </div>
          <div className="strategy-callout">
            <MessageSquareText size={18} />
            <div>
              <strong>{tr("策略含义", "Strategy implication")}</strong>
              <p>{activePersona.strategy}</p>
            </div>
          </div>
        </Panel>
        <Panel
          title={tr("画像信号", "Persona signals")}
          eyebrow="CUSTOMER + VOC"
          evidenceTitle={tr("画像信号证据", "Persona-signal evidence")}
          evidenceTitleEn="Persona-signal evidence"
          evidenceIds={data.persona.sample_evidence ? [data.persona.sample_evidence] : []}
          evidenceScope={tr("客群客户与反馈信号聚合", "Customer and feedback signal aggregation for the persona")}
        >
          <div className="persona-metrics">
            <div><span>{tr("客户样本", "Customers")}</span><strong>{data.persona.sample_customers}</strong></div>
            <div><span>{tr("收入贡献", "Revenue")}</span><strong>{formatMoney(data.summary.revenue, true)}</strong></div>
            <div><span>{tr("平均复购率", "Repurchase")}</span><strong>{data.summary.repurchase.toFixed(1)}%</strong></div>
            <div><span>{tr("平均满意度", "Satisfaction")}</span><strong>{data.summary.satisfaction.toFixed(2)}</strong></div>
          </div>
          <div className="persona-trait-grid">
            <div><span>{tr("价格敏感度", "Price sensitivity")}</span><strong>{data.summary.price_sensitivity.toFixed(2)} / 5</strong></div>
            <div><span>{tr("时效需求", "Speed priority")}</span><strong>{data.summary.speed_priority.toFixed(2)} / 5</strong></div>
            <div><span>{tr("清关需求", "Customs priority")}</span><strong>{data.summary.customs_priority.toFixed(2)} / 5</strong></div>
          </div>
          <div className="persona-warning">
            <CircleAlert size={15} />
            {tr("画像来自模拟客户与反馈，仅用于验证产品分析链路。", "Personas use simulated customers and feedback to validate the product workflow.")}
          </div>
        </Panel>
      </div>
      <PersonaDeepDive
        customerType={customerType}
        data={data}
        feedback={feedback}
        persona={activePersona}
      />
    </>
  );
}

type PersonaDisplay = {
  name: string;
  description: string;
  needs: string[];
  products: string[];
  strategy: string;
  potentialLabel: string;
};

function LegacyPersonaDeepDive({
  customerType,
  data,
  feedback,
  persona
}: {
  customerType: CustomerScope;
  data: CustomerData;
  feedback: FeedbackData | null;
  persona: PersonaDisplay;
}) {
  const { language, tr } = useLanguage();
  const selected = data.type_comparison.find(
    (item) => item.customer_type === customerType
  ) ?? data.type_comparison[0];
  const totalRevenue = data.type_comparison.reduce(
    (sum, item) => sum + item.revenue,
    0
  );
  const totalCustomers = data.type_comparison.reduce(
    (sum, item) => sum + item.customers,
    0
  );
  const revenueShare = selected && totalRevenue
    ? selected.revenue / totalRevenue
    : 0;
  const averageOrderValue = selected && selected.orders
    ? selected.revenue / selected.orders
    : 0;
  const averageCustomerValue = selected && selected.customers
    ? selected.revenue / selected.customers
    : 0;
  const monthlyOrderFrequency = selected && selected.customers
    ? selected.orders / selected.customers / Math.max(data.filter_context.months, 1)
    : 0;
  const topProduct = data.product_mix[0];
  const topSegment = data.segments[0];
  const totalSegmentRevenue = data.segments.reduce(
    (sum, item) => sum + item.revenue,
    0
  );
  const topSegmentShare = topSegment && totalSegmentRevenue
    ? topSegment.revenue / totalSegmentRevenue
    : 0;
  const painSignals = [...data.feedback_signals].sort((a, b) => b.n - a.n);
  const topPain = painSignals[0];
  const totalPainMentions = painSignals.reduce((sum, item) => sum + item.n, 0);
  const recentMonths = data.trend.slice(-3);
  const priorMonths = data.trend.slice(-6, -3);
  const recentRevenue = recentMonths.reduce((sum, item) => sum + item.revenue, 0);
  const priorRevenue = priorMonths.reduce((sum, item) => sum + item.revenue, 0);
  const recentMomentum = priorRevenue
    ? ((recentRevenue / priorRevenue) - 1) * 100
    : 0;
  const customerLabel = customerTypeNameForCountry(
    customerType,
    data.country.code,
    language
  );

  const behaviorOption = useMemo(() => ({
    color: [CHART_COLORS[0], CHART_COLORS[1]],
    grid: { top: 38, right: 48, bottom: 58, left: 52 },
    tooltip: { trigger: "axis" },
    legend: {
      top: 0,
      left: "center",
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 18,
      textStyle: { fontSize: 11 }
    },
    xAxis: {
      type: "category",
      data: data.trend.map((item) => item.month),
      axisLabel: {
        color: "#7a8089",
        fontSize: 9,
        rotate: 35,
        interval: 0
      },
      axisTick: { show: false },
      axisLine: { lineStyle: { color: "#dfe3e7" } }
    },
    yAxis: [
      {
        type: "value",
        name: "USD m",
        splitLine: { lineStyle: { color: "#edf0f2" } }
      },
      {
        type: "value",
        name: tr("订单量", "Orders"),
        splitLine: { show: false }
      }
    ],
    series: [
      {
        name: tr("月度收入", "Monthly revenue"),
        type: "bar",
        barWidth: 18,
        itemStyle: { borderRadius: [4, 4, 0, 0] },
        data: data.trend.map((item) => (item.revenue / 1_000_000).toFixed(2))
      },
      {
        name: tr("月度订单", "Monthly orders"),
        type: "line",
        yAxisIndex: 1,
        smooth: 0.3,
        symbolSize: 6,
        data: data.trend.map((item) => item.orders)
      }
    ]
  }), [data, tr]);

  const painOption = useMemo(() => ({
    color: [CHART_COLORS[0]],
    grid: { top: 16, right: 38, bottom: 24, left: 118 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
    xAxis: {
      type: "value",
      splitLine: { lineStyle: { color: "#edf0f2" } },
      axisLabel: { color: "#7a8089" }
    },
    yAxis: {
      type: "category",
      inverse: true,
      data: painSignals.map((item) => item.need_label),
      axisLabel: {
        color: "#4d545b",
        fontSize: 10,
        width: 108,
        overflow: "truncate"
      },
      axisTick: { show: false },
      axisLine: { show: false }
    },
    series: [
      {
        type: "bar",
        barWidth: 15,
        itemStyle: { borderRadius: 7 },
        data: painSignals.map((item) => item.n),
        label: { show: true, position: "right", color: "#343a40" }
      }
    ]
  }), [painSignals]);

  const profileTraits = [
    data.summary.price_sensitivity >= 4.2
      ? tr("价格敏感度较高，费用透明和分层报价会直接影响决策。", "High price sensitivity; fee transparency and tiered pricing strongly affect decisions.")
      : tr("价格敏感度相对温和，可更多比较服务稳定性与综合价值。", "Price sensitivity is moderate; service reliability and overall value matter more."),
    data.summary.speed_priority >= 4.2
      ? tr("时效优先级高，对承诺送达时间和异常通知尤其敏感。", "High speed priority, with particular sensitivity to promised transit time and exception alerts.")
      : tr("时效是重要因素，但并非唯一决策条件。", "Transit time matters, but it is not the sole decision factor."),
    data.summary.customs_priority >= 4.2
      ? tr("清关可预测性突出，适合以清关辅导和节点可视化建立差异。", "Customs predictability is prominent; pre-clearance support and milestone visibility can differentiate.")
      : tr("清关需求相对基础，可优先聚焦稳定履约与价格透明度。", "Customs needs are relatively basic; prioritize reliable fulfillment and price transparency.")
  ];

  const marketingMoves = [
    {
      label: tr("首要验证主题", "First validation theme"),
      value: topPain?.need_label ?? tr("待补充反馈样本", "Awaiting feedback"),
      body: tr(
        `围绕「${topPain?.need_label ?? "核心服务需求"}」设计可测量的客户访谈或小规模实验。`,
        `Design a measurable interview or pilot around "${topPain?.need_label ?? "the core service need"}".`
      )
    },
    {
      label: tr("产品切入", "Product wedge"),
      value: topProduct ? productName(topProduct.product_type, language) : tr("待验证", "Validate"),
      body: tr(
        `${topSegment?.segment_label ?? "核心客户"}贡献主要收入，应先围绕其高频场景组合主产品与增值服务。`,
        `${topSegment?.segment_label ?? "Core customers"} drive most revenue; bundle the lead product with value-added services around their frequent use cases.`
      )
    },
    {
      label: tr("价值证明", "Value proof"),
      value: data.summary.price_sensitivity >= 4.2 ? tr("费用透明", "Fee transparency") : tr("履约确定性", "Fulfillment certainty"),
      body: tr(
        "用费用预览、时效承诺和异常处理结果证明价值，而不是仅比较挂牌价格。",
        "Prove value through fee previews, transit commitments and exception handling rather than headline price alone."
      )
    },
    {
      label: tr("增长验证", "Growth validation"),
      value: tr("转化 / 复购 / 贡献毛利", "Conversion / repurchase / margin"),
      body: tr(
        `当前复购率为 ${data.summary.repurchase.toFixed(1)}%，实验需同时观察增量转化、留存和贡献毛利。`,
        `Current repurchase is ${data.summary.repurchase.toFixed(1)}%; the pilot should track incremental conversion, retention and contribution margin together.`
      )
    }
  ];

  return (
    <section className="persona-deep-dive">
      <div className="persona-deep-heading">
        <div>
          <div className="eyebrow">KEY SEGMENT DEEP DIVE</div>
          <h2>{tr("重点客群深度分析", "Key Segment Deep Dive")}</h2>
          <p>
            {tr(
              `当前分析对象：${persona.name}。以下五个部分随重点客群卡片选择同步更新。`,
              `Current segment: ${persona.name}. All five sections update with the selected customer card.`
            )}
          </p>
        </div>
        <Badge tone="red" dot>{customerLabel}</Badge>
      </div>

      <Panel
        title={tr("客群特征分析", "Customer Profile")}
        eyebrow="DEEP DIVE / 01"
        evidenceTitle={tr("重点客群特征证据", "Customer profile evidence")}
        evidenceTitleEn="Customer profile evidence"
        evidenceIds={data.persona.sample_evidence ? [data.persona.sample_evidence] : []}
        evidenceScope={tr("当前选中客群的客户、收入与需求特征", "Customer, revenue and demand characteristics for the selected segment")}
      >
        <div className="deep-metric-grid">
          <DeepMetric label={tr("客户数", "Customers")} value={formatNumber(selected?.customers ?? data.summary.customers)} />
          <DeepMetric label={tr("12个月收入", "12-month revenue")} value={formatMoney(selected?.revenue ?? data.summary.revenue, true)} tone="red" />
          <DeepMetric label={tr("客户数占比", "Customer share")} value={formatPercent((selected?.customers ?? 0) / Math.max(totalCustomers, 1), 1, true)} />
          <DeepMetric label={tr("收入贡献", "Revenue share")} value={formatPercent(revenueShare, 1, true)} />
          <DeepMetric label={tr("平均客单价", "Average order value")} value={formatMoney(averageOrderValue)} />
          <DeepMetric label={tr("月均寄递频次", "Monthly shipping frequency")} value={`${monthlyOrderFrequency.toFixed(1)} ${tr("单", "orders")}`} />
        </div>
        <div className="deep-traits">
          {profileTraits.map((trait) => <p key={trait}>{trait}</p>)}
        </div>
      </Panel>

      <Panel
        title={tr("消费行为分析", "Behavioral Analysis")}
        eyebrow="DEEP DIVE / 02"
        evidenceTitle={tr("重点客群消费行为证据", "Behavioral evidence")}
        evidenceTitleEn="Behavioral evidence"
        evidenceIds={data.persona.sample_evidence ? [data.persona.sample_evidence] : []}
        evidenceScope={tr("月度收入、订单、产品和客户分层", "Monthly revenue, orders, products and customer segments")}
      >
        <Chart option={behaviorOption} height={340} />
        <div className="deep-summary-row">
          <DeepSummary
            label={tr("近三个月收入动能", "Recent 3-month momentum")}
            value={formatPercent(recentMomentum, 1)}
            body={tr("与之前三个月相比，用于判断经营趋势。", "Compared with the previous three months to assess recent momentum.")}
          />
          <DeepSummary
            label={tr("主要产品", "Lead product")}
            value={topProduct ? productName(topProduct.product_type, language) : tr("暂无", "N/A")}
            body={topProduct ? tr(`${topProduct.customers} 位客户使用。`, `${topProduct.customers} customers use this product.`) : tr("暂无产品数据。", "No product data.")}
          />
          <DeepSummary
            label={tr("主要客户分层", "Lead segment")}
            value={topSegment ? segmentName(topSegment.segment_label, language) : tr("暂无", "N/A")}
            body={tr(`贡献该客群 ${formatPercent(topSegmentShare, 1, true)} 的收入。`, `Contributes ${formatPercent(topSegmentShare, 1, true)} of revenue in this audience.`)}
          />
        </div>
      </Panel>

      <Panel
        title={tr("需求与痛点分析", "Needs & Pain Points")}
        eyebrow="DEEP DIVE / 03"
        evidenceTitle={tr("重点客群需求与痛点证据", "Needs and pain-point evidence")}
        evidenceTitleEn="Needs and pain-point evidence"
        evidenceIds={data.persona.sample_evidence ? [data.persona.sample_evidence] : []}
        evidenceScope={tr("当前客群反馈中的负面需求主题", "Negative need topics in feedback for the selected segment")}
      >
        {painSignals.length ? <Chart option={painOption} height={255} /> : (
          <EmptyState title={tr("暂无痛点反馈", "No pain-point feedback")} description={tr("当前筛选组合未识别到负面反馈主题。", "No negative feedback topic was identified for the current filter.")} />
        )}
        <div className="deep-needs-grid">
          <div className="deep-need-panel">
            <span>{tr("核心诉求", "Core needs")}</span>
            <div className="tag-cloud">
              {persona.needs.map((need) => <span key={need}>{need}</span>)}
            </div>
          </div>
          <div className="deep-need-panel">
            <span>{tr("负面信号解读", "Pain-point readout")}</span>
            <p>
              {topPain
                ? tr(
                    `「${topPain.need_label}」是当前最集中的负面信号，共出现 ${topPain.n} 次，占已展示痛点样本的 ${formatPercent(topPain.n / Math.max(totalPainMentions, 1), 1, true)}。`,
                    `"${topPain.need_label}" is the leading negative signal with ${topPain.n} mentions, representing ${formatPercent(topPain.n / Math.max(totalPainMentions, 1), 1, true)} of displayed pain-point samples.`
                  )
                : tr("当前筛选组合暂无可用痛点信号。", "No usable pain-point signal for the current filter.")}
            </p>
          </div>
        </div>
      </Panel>

      <Panel
        title={tr("商业价值分析", "Business Value")}
        eyebrow="DEEP DIVE / 04"
        evidenceTitle={tr("重点客群商业价值证据", "Business-value evidence")}
        evidenceTitleEn="Business-value evidence"
        evidenceIds={data.persona.sample_evidence ? [data.persona.sample_evidence] : []}
        evidenceScope={tr("客户收入、订单、复购和满意度对比", "Customer revenue, orders, repurchase and satisfaction comparison")}
      >
        <div className="deep-value-grid">
          <DeepMetric label={tr("平均单客户收入", "Revenue per customer")} value={formatMoney(averageCustomerValue, true)} tone="red" />
          <DeepMetric label={tr("平均订单价值", "Average order value")} value={formatMoney(averageOrderValue)} />
          <DeepMetric label={tr("复购率", "Repurchase rate")} value={formatPercent(selected?.repurchase ?? data.summary.repurchase)} />
          <DeepMetric label={tr("满意度", "Satisfaction")} value={`${(selected?.satisfaction ?? data.summary.satisfaction).toFixed(2)} / 5`} />
        </div>
        <div className="table-wrap">
          <table className="deep-comparison-table">
            <thead>
              <tr>
                <th>{tr("客群", "Segment")}</th>
                <th>{tr("客户数", "Customers")}</th>
                <th>{tr("收入", "Revenue")}</th>
                <th>{tr("单客户收入", "Revenue / customer")}</th>
                <th>{tr("单客户订单", "Orders / customer")}</th>
                <th>{tr("复购率", "Repurchase")}</th>
                <th>{tr("满意度", "Satisfaction")}</th>
              </tr>
            </thead>
            <tbody>
              {data.type_comparison.map((item) => (
                <tr
                  key={item.customer_type}
                  className={item.customer_type === customerType ? "selected-row" : ""}
                >
                  <td><strong>{customerTypeNameForCountry(item.customer_type, data.country.code, language)}</strong></td>
                  <td>{formatNumber(item.customers)}</td>
                  <td>{formatMoney(item.revenue, true)}</td>
                  <td>{formatMoney(item.revenue / Math.max(item.customers, 1), true)}</td>
                  <td>{formatNumber(item.orders / Math.max(item.customers, 1), 1)}</td>
                  <td>{formatPercent(item.repurchase)}</td>
                  <td>{item.satisfaction.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel
        title={tr("营销机会分析", "Marketing Opportunities")}
        eyebrow="DEEP DIVE / 05"
        evidenceTitle={tr("重点客群营销机会证据", "Marketing-opportunity evidence")}
        evidenceTitleEn="Marketing-opportunity evidence"
        evidenceIds={data.persona.sample_evidence ? [data.persona.sample_evidence] : []}
        evidenceScope={tr("客户画像、需求、产品偏好与经营表现", "Persona, needs, product preference and operating performance")}
      >
        <div className="deep-opportunity-grid">
          {marketingMoves.map((move, index) => (
            <article key={move.label}>
              <em>0{index + 1}</em>
              <span>{move.label}</span>
              <strong>{move.value}</strong>
              <p>{move.body}</p>
            </article>
          ))}
        </div>
        {feedback?.competitor_mentions.length ? (
          <div className="deep-competitor-note">
            <strong>{tr("竞争环境提示", "Competitive signal")}</strong>
            <span>
              {tr(
                `当前反馈提及最多的竞争品牌是 ${feedback.competitor_mentions[0].name}（${feedback.competitor_mentions[0].count} 次），可作为差异化信息验证对象。`,
                `The most mentioned competitor is ${feedback.competitor_mentions[0].name} (${feedback.competitor_mentions[0].count} mentions), useful for validating differentiation.`
              )}
            </span>
          </div>
        ) : null}
        <div className="deep-action-note">
          <strong>{tr("推荐下一步", "Recommended next step")}</strong>
          <p>{persona.strategy}</p>
        </div>
      </Panel>
    </section>
  );
}

function DeepMetric({
  label,
  value,
  tone = "default"
}: {
  label: string;
  value: string;
  tone?: "default" | "red";
}) {
  return (
    <article className={`deep-metric ${tone === "red" ? "deep-metric-red" : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function DeepSummary({
  label,
  value,
  body
}: {
  label: string;
  value: string;
  body: string;
}) {
  return (
    <article className="deep-summary-card">
      <span>{label}</span>
      <strong>{value}</strong>
      <p>{body}</p>
    </article>
  );
}

function segmentName(value: string, language: "zh" | "en") {
  if (language === "zh") return value;
  return {
    高频高值: "High-frequency, high-value",
    核心贡献: "Core contribution",
    高潜成长: "High-potential growth",
    培育激活: "Nurture and activation"
  }[value] ?? value;
}

