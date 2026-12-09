import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CircleDollarSign,
  Eye,
  Globe2,
  ShieldAlert,
  Target,
  TrendingUp,
  UsersRound
} from "lucide-react";
import { api } from "../api";
import { countryName, formatNumber, formatPercent } from "../format";
import { useLanguage } from "../language";
import type { MarketData } from "../types";
import MarketEvidenceDrawer, {
  dedupeEvidenceIds,
  type MarketEvidenceCategory,
  type MarketEvidenceCategoryKey
} from "../components/MarketEvidenceDrawer";
import {
  AnalysisPanel,
  Badge,
  CHART_COLORS,
  Chart,
  ErrorBlock,
  EvidencePanelButton,
  EvidenceSection,
  KpiCard,
  LoadingBlock,
  ModeBadge,
  PageHeader,
  Panel
} from "../ui";

type CountryTab =
  | "overview"
  | "size"
  | "trade"
  | "presence"
  | "opportunities";

export default function MarketPage({
  country,
  customerType,
  months,
  onNext
}: {
  country: string;
  customerType: string;
  months: number;
  onNext: () => void;
}) {
  const { language, tr } = useLanguage();
  const [data, setData] = useState<MarketData | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [activeTab, setActiveTab] = useState<CountryTab>("overview");
  const [evidencePanel, setEvidencePanel] = useState<{
    category: MarketEvidenceCategoryKey | null;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    api
      .market(country, customerType, months)
      .then((result) => active && setData(result as MarketData))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [country, customerType, months, tick]);

  const trendOption = useMemo(() => {
    if (!data) return {};
    return {
      color: [CHART_COLORS[1], CHART_COLORS[2]],
      grid: { top: 34, right: 18, bottom: 32, left: 48 },
      tooltip: { trigger: "axis" },
      legend: {
        top: 0,
        left: "center",
        itemWidth: 8,
        itemHeight: 8,
        itemGap: 16,
        textStyle: { fontSize: 11 }
      },
      xAxis: {
        type: "category",
        data: data.history.map((item) => item.year),
        boundaryGap: false,
        axisLabel: { color: "#7a8089" },
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dfe3e7" } }
      },
      yAxis: {
        type: "value",
        name: "USD bn",
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: { color: "#7a8089" }
      },
      series: [
        {
          name: tr("电商 GMV", "E-commerce GMV"),
          type: "line",
          smooth: 0.28,
          symbolSize: 6,
          areaStyle: { opacity: 0.08 },
          data: data.history.map((item) => item.ecommerce_gmv_bn)
        },
        {
          name: tr("跨境物流市场", "Cross-border logistics"),
          type: "line",
          smooth: 0.28,
          symbolSize: 6,
          data: data.history.map((item) => item.logistics_market_bn)
        }
      ]
    };
  }, [data, tr]);

  const scoreOption = useMemo(() => {
    if (!data) return {};
    return {
      color: [CHART_COLORS[0]],
      grid: { top: 8, right: 30, bottom: 12, left: 92 },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      xAxis: {
        type: "value",
        max: 100,
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: { color: "#7a8089" }
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: data.components.map((item) => componentLabel(item.key, item.label, language)),
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: "#444b52", fontWeight: 500 }
      },
      series: [
        {
          type: "bar",
          barWidth: 13,
          showBackground: true,
          backgroundStyle: { color: "#f0f2f4", borderRadius: 7 },
          itemStyle: { borderRadius: 7 },
          label: { show: true, position: "right", color: "#343a40", fontWeight: 600 },
          data: data.components.map((item) => item.value)
        }
      ]
    };
  }, [data, language]);

  if (error) return <ErrorBlock message={error} onRetry={() => setTick((x) => x + 1)} />;
  if (!data) return <LoadingBlock label={tr("正在加载市场与经营分析", "Loading market intelligence")} />;

  const metricMap = Object.fromEntries(data.metrics.map((item) => [item.metric_key, item]));
  const segment = data.segment_opportunity;
  const topIndustry = data.industry_mix[0];
  const customerTypeMix = data.customer_type_mix.map((item) => ({
    ...item,
    label: customerTypeLabel(item.customer_type, item.label, language)
  }));
  const feedbackTopics = data.feedback_topics.map((item) => ({
    ...item,
    label: topicLabel(item.topic, item.label, language)
  }));
  const topAudience = customerTypeMix[0];
  const topProduct = data.product_mix[0];
  const topPain = feedbackTopics[0];
  const components = data.components.map((item) => ({
    ...item,
    label: componentLabel(item.key, item.label, language)
  }));
  const strongestComponent = [...components].sort((a, b) => b.value - a.value)[0];
  const riskComponent = [...components]
    .filter((item) => ["capability", "feasibility", "competition"].includes(item.key))
    .sort((a, b) => a.value - b.value)[0] ?? strongestComponent;
  const readiness = metricMap.readiness?.value ?? 0;
  const maturity =
    readiness >= 82
      ? tr("成熟市场", "Mature market")
      : readiness >= 68
        ? tr("加速完善", "Scaling-infrastructure market")
        : tr("早期增长", "Early-stage market");
  const countryLabel = countryName(data.country.code, language);
  const calculationEvidenceId = `EV-CALC-COUNTRY-SCORE-${data.country.code}`;
  const presenceEvidenceId = `EV-CALC-MARKET-PRESENCE-${data.country.code}`;
  const sizeEvidenceId = `EV-CALC-MARKET-SIZE-${data.country.code}`;
  const vocEvidenceId = `EV-CALC-MARKET-VOC-SUMMARY-${data.country.code}`;
  const executiveEvidenceCategories: MarketEvidenceCategory[] = [
    {
      key: "conclusion",
      label: "核心结论",
      labelEn: "Executive conclusion",
      summary: `汇总${countryLabel}当前市场、客户与经营结论及其直接引用依据。`,
      summaryEn: `Current market, customer and operating conclusions for ${countryLabel}, with direct evidence.`,
      evidenceIds: dedupeEvidenceIds([
        calculationEvidenceId,
        metricMap.logistics_market_bn?.evidence_id,
        metricMap.logistics_growth?.evidence_id,
        topPain?.evidence_id
      ])
    },
    {
      key: "trend",
      label: "市场趋势",
      labelEn: "Market trend",
      summary: `${countryLabel}市场规模、物流增长、电商增长及宏观贸易趋势。`,
      summaryEn: `Market size, logistics growth, e-commerce growth and macro trade trend for ${countryLabel}.`,
      evidenceIds: dedupeEvidenceIds([
        metricMap.logistics_market_bn?.evidence_id,
        metricMap.logistics_growth?.evidence_id,
        metricMap.ecommerce_gmv_bn?.evidence_id,
        metricMap.ecommerce_growth?.evidence_id,
        metricMap.trade_pct_gdp?.evidence_id
      ])
    },
    {
      key: "priority",
      label: "优先市场",
      labelEn: "Priority market",
      summary: `${countryLabel}机会指数、六项输入指标、标准分、权重和中间计算过程。`,
      summaryEn: `${countryLabel} opportunity score with all six inputs, normalized scores, weights and intermediate calculations.`,
      evidenceIds: dedupeEvidenceIds([
        calculationEvidenceId,
        ...components.flatMap((component) => component.evidence_ids ?? [])
      ])
    },
    {
      key: "gap",
      label: "需求缺口",
      labelEn: "Demand gap",
      summary: `${countryLabel}模拟客户负面反馈主题统计。该结果表示服务验证信号，不等同于真实市场需求规模。`,
      summaryEn: `Negative-feedback topic summary for simulated customers in ${countryLabel}. These are validation signals, not actual market demand.`,
      evidenceIds: dedupeEvidenceIds([
        vocEvidenceId,
        ...feedbackTopics.map((topic) => topic.evidence_id)
      ])
    },
    {
      key: "coverage",
      label: "顺丰布局",
      labelEn: "SF footprint",
      summary: `${countryLabel}模拟客户样本的收入、订单、复购和客户类型布局，不代表顺丰真实覆盖率。`,
      summaryEn: `Revenue, orders, retention and customer-type footprint in the ${countryLabel} simulated sample, not SF actual coverage.`,
      evidenceIds: [presenceEvidenceId]
    },
    {
      key: "risk",
      label: "核心风险",
      labelEn: "Key risks",
      summary: `${countryLabel}能力匹配、基础设施、竞争强度和经营可行性的相对约束。`,
      summaryEn: `Relative constraints in capability fit, infrastructure, competition and operating feasibility for ${countryLabel}.`,
      evidenceIds: dedupeEvidenceIds([
        calculationEvidenceId,
        "EV-SF-CAP-01",
        metricMap.readiness?.evidence_id,
        metricMap.competition_intensity?.evidence_id
      ])
    }
  ];
  const executiveEvidenceCount = dedupeEvidenceIds(
    executiveEvidenceCategories.flatMap((item) => item.evidenceIds)
  ).length;

  const tabs: Array<[CountryTab, string, string]> = [
    ["overview", "国家概览", "Country Overview"],
    ["size", "市场规模与增长", "Market Size & Growth"],
    ["trade", "贸易与产业结构", "Trade & Industry"],
    ["presence", "顺丰业务布局", "SF Market Presence"],
    ["opportunities", "市场机会与风险", "Opportunities & Risks"]
  ];

  return (
    <div className="page-stack page-enter">
      <PageHeader
        eyebrow="MARKET INSIGHT / COUNTRY INTELLIGENCE"
        title={tr(`${countryLabel} · 市场洞察`, `${countryLabel} · Market Insight`)}
        description={tr(
          "先判断市场成熟度、增长与产业结构，再拆解顺丰业务位置、机会和风险。",
          "Assess maturity, growth and industry structure first, then examine SF's position, opportunities and risks."
        )}
        badges={
          <>
            <Badge tone={readiness >= 68 ? "green" : "amber"} dot>{maturity}</Badge>
            <Badge tone="blue" dot>{tr(`机会指数 ${data.score.toFixed(1)}/100`, `Opportunity ${data.score.toFixed(1)}/100`)}</Badge>
            <Badge tone="amber" dot>{tr("市场规模为情景估算", "Market size is scenario-based")}</Badge>
          </>
        }
        action={
          <button className="button button-primary" onClick={onNext}>
            {tr("查看客户信号", "Explore customer signals")} <ArrowRight size={15} />
          </button>
        }
      />

      <section className="executive-brief country-executive executive-brief-compact">
        <div className="executive-toolbar">
          <span>EXECUTIVE SUMMARY · {countryLabel}</span>
          <button
            className="executive-evidence-trigger"
            onClick={() => setEvidencePanel({ category: null })}
          >
            <Eye size={14} />
            {tr("查看分析证据", "View evidence")}
            <small>{executiveEvidenceCount}</small>
          </button>
        </div>
        <div className="executive-lead">
          <h2>
            {language === "zh"
              ? `${countryLabel}处于“${maturity}”阶段，建议先验证“${topPain?.label ?? "客户反馈"}”对${topIndustry ? industryLabel(topIndustry.industry, language) : "重点行业"}的商业价值。`
              : `${countryLabel} is a ${maturity.toLowerCase()}. Validate how "${topPain?.label ?? "customer feedback"}" affects ${topIndustry ? industryLabel(topIndustry.industry, language) : "the priority industry"}.`}
          </h2>
          <p>
            {language === "zh"
              ? `物流市场 ${data.tam_sam_som.tam.value.toFixed(1)} USD bn、增长 ${formatPercent(metricMap.logistics_growth?.value ?? 0)}；机会指数 ${data.score.toFixed(1)}/100，主要拉动项为「${strongestComponent.label}」，需重点核验「${riskComponent.label}」相关约束。`
              : `The logistics market is USD ${data.tam_sam_som.tam.value.toFixed(1)}bn, growing ${formatPercent(metricMap.logistics_growth?.value ?? 0)}. The opportunity score is ${data.score.toFixed(1)}/100; "${strongestComponent.label}" is the strongest driver, while constraints related to "${riskComponent.label}" require validation.`}
          </p>
          <div className="executive-scope-note">
            {tr(
              "范围：当前国家、模拟经营与多语言反馈；客户数量不代表顺丰真实覆盖率。",
              "Scope: current market, simulated operations and multilingual feedback. Customer counts are not actual SF coverage."
            )}
          </div>
        </div>
        <div className="executive-signals">
          <CountrySignal
            icon={<TrendingUp size={16} />}
            label={tr("发展现状", "Market status")}
            value={maturity}
            text={tr(
              `基础设施 ${readiness.toFixed(0)}/100；物流增长 ${formatPercent(metricMap.logistics_growth?.value ?? 0)}，电商增长 ${formatPercent(metricMap.ecommerce_growth?.value ?? 0)}。`,
              `Infrastructure ${readiness.toFixed(0)}/100; logistics growth ${formatPercent(metricMap.logistics_growth?.value ?? 0)} and e-commerce growth ${formatPercent(metricMap.ecommerce_growth?.value ?? 0)}.`
            )}
            category="trend"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
          <CountrySignal
            icon={<Building2 size={16} />}
            label={tr("贸易基础", "Trade base")}
            value={formatPercent(metricMap.trade_pct_gdp?.value ?? 0)}
            text={tr(
              `贸易额占 GDP ${formatPercent(metricMap.trade_pct_gdp?.value ?? 0)}，反映跨境履约需求基础。`,
              `Trade represents ${formatPercent(metricMap.trade_pct_gdp?.value ?? 0)} of GDP, indicating the underlying cross-border fulfillment demand.`
            )}
            category="trend"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
          <CountrySignal
            icon={<UsersRound size={16} />}
            label={tr("顺丰布局（模拟样本）", "SF footprint (simulated)")}
            value={`${segment.customers}`}
            text={tr(
              `${segment.customers} 个模拟客户，收入 ${(segment.revenue / 1_000_000).toFixed(1)} USD m；不代表顺丰真实覆盖率。`,
              `${segment.customers} simulated customers with USD ${(segment.revenue / 1_000_000).toFixed(1)}m revenue. This is not SF actual coverage.`
            )}
            category="coverage"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
          <CountrySignal
            icon={<CircleDollarSign size={16} />}
            label={tr("需求缺口信号", "Demand-gap signal")}
            value={topPain?.label ?? tr("待验证", "Validate")}
            text={tr(
              `负面反馈信号集中在「${topPain?.label ?? "待验证"}」，需通过客户访谈验证真实需求。`,
              `Negative-feedback signals concentrate on "${topPain?.label ?? "validation"}", requiring customer research to verify demand.`
            )}
            category="gap"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
          <CountrySignal
            icon={<ShieldAlert size={16} />}
            label={tr("主要风险", "Key risk")}
            value={riskComponent.label}
            text={tr(
              `相对评分仅 ${riskComponent.value.toFixed(1)}/100；需结合本地履约、服务承诺与投资回报进一步验证。`,
              `Relative score is only ${riskComponent.value.toFixed(1)}/100; validate local operations, service commitments and ROI before scaling.`
            )}
            category="risk"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
          <CountrySignal
            icon={<ArrowRight size={16} />}
            label={tr("建议行动", "Recommended action")}
            value={tr(`验证${countryLabel}`, `Validate ${countryLabel}`)}
            text={tr(
              `以${topIndustry ? industryLabel(topIndustry.industry, language) : "重点行业"}为试点，围绕${topPain?.label ?? "服务信号"}设计可测量实验。`,
              `Pilot with ${topIndustry ? industryLabel(topIndustry.industry, language) : "the priority industry"} and test a measurable offer around "${topPain?.label ?? "the service signal"}".`
            )}
            category="priority"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
        </div>
      </section>

      <nav className="analysis-tabs" aria-label={tr("国家市场分析板块", "Country market analysis sections")}>
        {tabs.map(([key, zh, en], index) => (
          <button
            key={key}
            className={activeTab === key ? "active" : ""}
            onClick={() => setActiveTab(key)}
          >
            <em>0{index + 1}</em>
            <span>{language === "zh" ? zh : en}</span>
          </button>
        ))}
      </nav>

      {activeTab === "overview" && (
        <div className="analysis-tab-content">
          <EvidenceSection
            title={tr(`${countryLabel}市场核心指标`, `${countryLabel} market KPIs`)}
            titleEn={`${countryLabel} market KPIs`}
            ids={dedupeEvidenceIds([
              calculationEvidenceId,
              metricMap.logistics_market_bn?.evidence_id,
              metricMap.logistics_growth?.evidence_id,
              metricMap.readiness?.evidence_id
            ])}
            scope={tr(`${countryLabel}市场指标`, `${countryLabel} market metrics`)}
          >
            <div className="kpi-grid four">
              <KpiCard
                label={tr("市场机会指数", "Market opportunity")}
                value={data.score.toFixed(1)}
                unit="/ 100"
                note={tr("三国相对指数，不随客群变化", "Relative across three markets; audience-invariant")}
                tone="red"
                definition={tr("六项国家级指标的加权相对指数。", "Weighted relative index of six country indicators.")}
                methodology={tr("跨国 min-max 归一化后按权重求和。", "Min-max normalized across markets, then weighted.")}
                source={tr("程序计算结果；底层含公开与模拟指标。", "Calculated; inputs include public and simulated indicators.")}
              />
              <KpiCard
                label={tr("物流市场规模", "Logistics market")}
                value={data.tam_sam_som.tam.value.toFixed(1)}
                unit="USD bn"
                note={tr("2026 演示市场快照", "2026 simulated market snapshot")}
                definition={tr("跨境物流与履约相关支出规模。", "Spend on cross-border logistics and fulfillment.")}
                methodology={tr("演示市场指标直接读取，无二次推算。", "Read directly from the simulated market metric.")}
                source={tr("模拟市场估算，按公开行业方向校准。", "Simulated market estimate calibrated to public industry direction.")}
              />
              <KpiCard
                label={tr("物流市场增长", "Logistics growth")}
                value={(metricMap.logistics_growth?.value ?? 0).toFixed(1)}
                unit="%"
                note={tr("模拟年度增长率", "Simulated annual growth")}
                definition={tr("物流市场相较上一年的增长率。", "Year-over-year logistics market growth.")}
                methodology={tr("演示增长字段；不进行预测外推。", "Simulated growth field; no forecast extrapolation.")}
                source={tr("模拟市场快照，更新于 2026-11。", "Simulated market snapshot updated 2026-11.")}
              />
              <KpiCard
                label={tr("基础设施成熟度", "Infrastructure readiness")}
                value={readiness.toFixed(0)}
                unit="/ 100"
                note={tr("0–100 演示评分", "0–100 simulated score")}
                definition={tr("用于比较市场运营基础的演示成熟度指数。", "Simulated market-operations maturity index for comparison.")}
                methodology={tr("读取国家 readiness 指标并用于能力与可行性评分。", "Read the readiness indicator and use it in capability and feasibility scores.")}
                source={tr("模拟评分；不替代官方物流绩效指数。", "Simulated score; not a substitute for an official logistics index.")}
              />
            </div>
          </EvidenceSection>
          <div className="grid-7-5">
            <AnalysisPanel
              title={tr("市场规模趋势", "Market size trend")}
              eyebrow="MARKET MOMENTUM"
              action={<ModeBadge mode="simulated" />}
              insight={tr(
                `电商与物流市场呈持续增长轨迹；${countryLabel}的增长应结合基础设施成熟度与客户服务缺口共同判断。`,
                `E-commerce and logistics markets show continued growth. ${countryLabel}'s opportunity should be assessed with infrastructure maturity and customer service gaps.`
              )}
              definition={tr("年度电商 GMV 与跨境物流市场规模，单位 USD bn，覆盖 2022–2026。", "Annual e-commerce GMV and cross-border logistics market size in USD bn, 2022–2026.")}
              methodology={tr("直接读取年度模拟历史序列并绘图；没有使用 LLM 生成。", "Read the annual simulated history series directly and plot; no LLM generation.")}
              source={tr("电商与物流规模均为明确标注的模拟数据。", "E-commerce and logistics size are explicitly simulated.")}
              dataMode="simulated"
              evidenceIds={[metricMap.logistics_market_bn?.evidence_id, metricMap.ecommerce_gmv_bn?.evidence_id]}
            >
              <Chart option={trendOption} height={315} />
            </AnalysisPanel>
            <AnalysisPanel
              title={tr("机会指数构成", "Opportunity score drivers")}
              eyebrow="DETERMINISTIC SCORE"
              insight={tr(
                `当前主要拉动力为「${strongestComponent.label}」；「${riskComponent.label}」是进入策略需要重点核验和缓解的约束。`,
                `"${strongestComponent.label}" is the strongest driver, while "${riskComponent.label}" is the main constraint to validate and mitigate.`
              )}
              definition={tr("六项标准化分项与权重共同构成 0–100 相对机会指数。", "Six normalized components and their weights form the 0–100 relative opportunity score.")}
              methodology={tr("需求与贸易使用 log 压缩，竞争取反向，三国 min-max 后加权。", "Demand and trade use log compression, competition is reversed, then all are min-max normalized across three markets and weighted.")}
              source={tr("程序计算结果，底层输入为国家宏观与模拟物流指标。", "Calculated from public macro and simulated logistics indicators.")}
              dataMode="calculated"
              calculationEvidenceId={calculationEvidenceId}
              evidenceIds={components.flatMap((item) => item.evidence_ids ?? [])}
            >
              <Chart option={scoreOption} height={248} />
              <div className="assumption-list compact">
                {components.map((item) => (
                  <div key={item.key}>
                    <span>{componentLabel(item.key, item.label, language)} · {tr("权重", "Weight")} {item.weight}%</span>
                    <strong>{scoreRaw(item, metricMap, language)}</strong>
                  </div>
                ))}
              </div>
            </AnalysisPanel>
          </div>
        </div>
      )}

      {activeTab === "size" && (
        <div className="analysis-tab-content">
          <AnalysisPanel
            title={tr("TAM / SAM / SOM 情景测算", "TAM / SAM / SOM scenario")}
            eyebrow="TRANSPARENT MARKET SIZE"
            action={<Badge tone="amber">{tr("情景值，非精确预测", "Scenario, not point forecast")}</Badge>}
            insight={tr(
              `从 ${data.tam_sam_som.tam.value.toFixed(1)} USD bn 的市场盘子出发，按可服务比例与 18 个月份额假设形成 ${data.tam_sam_som.som.value.toFixed(2)} USD bn 的 SOM 情景。`,
              `Starting from a USD ${data.tam_sam_som.tam.value.toFixed(1)}bn market, serviceable scope and an 18-month share assumption produce a USD ${data.tam_sam_som.som.value.toFixed(2)}bn SOM scenario.`
            )}
            definition={tr("TAM 为相关物流支出；SAM 为可服务产品与客群；SOM 为 18 个月可争取份额。", "TAM is relevant logistics spend; SAM is serviceable products and audiences; SOM is the 18-month obtainable share.")}
            methodology={tr("SAM = TAM × 52%；SOM = SAM × 6.2%。参数均可追溯。", "SAM = TAM × 52%; SOM = SAM × 6.2%. All parameters are traceable.")}
            source={tr("TAM 为模拟市场估算；52% 与 6.2% 为明确标注的演示假设。", "TAM is simulated; 52% and 6.2% are explicit demo assumptions.")}
            dataMode="calculated"
            calculationEvidenceId={sizeEvidenceId}
            evidenceIds={[metricMap.logistics_market_bn?.evidence_id]}
          >
            <div className="market-size-grid">
              {(["tam", "sam", "som"] as const).map((key) => (
                <article key={key} className={`market-size-card size-${key}`}>
                  <div className="size-code">{key.toUpperCase()}</div>
                  <div className="size-value">
                    {formatNumber(data.tam_sam_som[key].value, 2)}
                    <small>USD bn</small>
                  </div>
                  <p>{marketSizeDefinition(key, language)}</p>
                </article>
              ))}
              <div className="assumption-box">
                <div className="assumption-title">
                  <CircleDollarSign size={16} /> {tr("参数假设", "Assumptions")}
                </div>
                <span>{tr("服务范围比例 52%（模拟）", "Serviceable scope 52% (simulated)")}</span>
                <span>{tr("18 个月可争取份额 6.2%（模拟）", "18-month obtainable share 6.2% (simulated)")}</span>
                <span>{tr("市场规模未由 LLM 生成", "Market size is not LLM-generated")}</span>
              </div>
            </div>
          </AnalysisPanel>
          <EvidenceSection
            title={tr("TAM / SAM / SOM 指标", "TAM / SAM / SOM metrics")}
            titleEn="TAM / SAM / SOM metrics"
            ids={dedupeEvidenceIds([sizeEvidenceId, metricMap.logistics_growth?.evidence_id])}
            scope={tr(`${countryLabel}情景测算`, `${countryLabel} scenario model`)}
          >
            <div className="kpi-grid four">
              <KpiCard
                label="TAM"
                value={data.tam_sam_som.tam.value.toFixed(2)}
                unit="USD bn"
                note={tr("模拟物流支出", "Simulated logistics spend")}
                definition={tr("跨境物流与履约相关支出。", "Cross-border logistics and fulfillment spend.")}
                methodology={tr("读取模拟市场指标。", "Read the simulated market metric.")}
                source={tr("情景估算。", "Scenario estimate.")}
              />
              <KpiCard
                label="SAM"
                value={data.tam_sam_som.sam.value.toFixed(2)}
                unit="USD bn"
                note={tr("按 52% 可服务率", "52% serviceable rate")}
                definition={tr("可服务产品与客群对应的市场规模。", "Market size for serviceable products and audiences.")}
                methodology={tr("TAM × 52%。", "TAM × 52%.")}
                source={tr("参数为模拟假设。", "Parameter is a simulated assumption.")}
              />
              <KpiCard
                label="SOM"
                value={data.tam_sam_som.som.value.toFixed(2)}
                unit="USD bn"
                note={tr("18 个月情景", "18-month scenario")}
                definition={tr("18 个月内可争取的 SAM 份额。", "Obtainable SAM share within 18 months.")}
                methodology={tr("SAM × 6.2%。", "SAM × 6.2%.")}
                source={tr("份额为模拟假设。", "Share is a simulated assumption.")}
              />
              <KpiCard
                label={tr("物流市场增长", "Logistics growth")}
                value={(metricMap.logistics_growth?.value ?? 0).toFixed(1)}
                unit="%"
                note={tr("模拟年度增长", "Simulated annual growth")}
                definition={tr("物流市场同比增速。", "Year-over-year logistics market growth.")}
                methodology={tr("直接读取增长指标。", "Read growth indicator directly.")}
                source={tr("模拟数据。", "Simulated data.")}
              />
            </div>
          </EvidenceSection>
        </div>
      )}

      {activeTab === "trade" && (
        <div className="analysis-tab-content">
          <div className="grid-6-6">
            <AnalysisPanel
              title={tr("贸易开放度与宏观基础", "Trade openness and macro base")}
              eyebrow="TRADE STRUCTURE"
              insight={tr(
                `贸易额占 GDP ${formatPercent(metricMap.trade_pct_gdp?.value ?? 0)}，显示该市场对外贸与跨境履约具有较高依赖度。`,
                `Trade represents ${formatPercent(metricMap.trade_pct_gdp?.value ?? 0)} of GDP, indicating strong dependence on external trade and cross-border fulfillment.`
              )}
              definition={tr("GDP 为 World Bank 2024 现价美元；贸易开放度为贸易额占 GDP 比重。", "GDP is World Bank 2024 current USD; trade openness is trade as a share of GDP.")}
              methodology={tr("公开宏观数据直接使用；贸易机会评分额外采用 log1p(GDP × 贸易占 GDP) 后跨国归一化。", "Public macro values are used directly; trade opportunity uses log1p(GDP × trade share) and cross-market normalization.")}
              source={tr("World Bank 2024 公开快照，访问于 2026-12-06。", "World Bank 2024 public snapshot accessed 2026-12-06.")}
              dataMode="real_public"
              evidenceIds={[metricMap.gdp_usd?.evidence_id, metricMap.trade_pct_gdp?.evidence_id]}
            >
              <div className="macro-fact-grid">
                <MacroFact label="GDP" value={`${formatNumber((metricMap.gdp_usd?.value ?? 0) / 1_000_000_000, 1)}`} unit="USD bn" />
                <MacroFact label={tr("贸易占 GDP", "Trade / GDP")} value={formatPercent(metricMap.trade_pct_gdp?.value ?? 0)} unit={tr("开放度", "openness")} />
                <MacroFact label={tr("电商 GMV", "E-commerce GMV")} value={`${(metricMap.ecommerce_gmv_bn?.value ?? 0).toFixed(1)}`} unit="USD bn" />
                <MacroFact label={tr("电商增长", "E-commerce growth")} value={formatPercent(metricMap.ecommerce_growth?.value ?? 0)} unit={tr("模拟", "simulated")} />
              </div>
            </AnalysisPanel>
            <Panel
              title={tr("产业结构与收入贡献", "Industry structure and revenue")}
              eyebrow="INDUSTRY MIX"
              evidenceTitle={tr("产业结构与收入贡献证据", "Industry structure evidence")}
              evidenceTitleEn="Industry structure evidence"
              evidenceIds={[presenceEvidenceId, metricMap.gdp_usd?.evidence_id]}
              evidenceScope={tr(`${countryLabel}模拟客户经营样本`, `${countryLabel} simulated customer operations`)}
            >
              <div className="mix-bar-list large">
                {data.industry_mix.map((item) => (
                  <div key={item.industry}>
                    <span>{industryLabel(item.industry, language)}</span>
                    <i>
                      <b style={{ width: `${Math.max(5, item.revenue / Math.max(data.industry_mix[0]?.revenue ?? 1, 1) * 100)}%` }} />
                    </i>
                    <strong>${formatNumber(item.revenue / 1_000_000, 1)}m</strong>
                    <small>{item.customers} {tr("客户", "customers")}</small>
                  </div>
                ))}
              </div>
              <div className="analysis-inline-note">
                <strong>{tr("商业解读", "Business readout")}</strong>
                <span>{tr(
                  `${industryLabel(topIndustry?.industry ?? "", language) || "重点行业"}收入贡献最高，但行业收入是当前样本结果，不等于未覆盖市场的潜在需求。`,
                  `${industryLabel(topIndustry?.industry ?? "", language) || "The priority industry"} contributes the most revenue, but current sample revenue is not equivalent to unserved market demand.`
                )}</span>
              </div>
            </Panel>
          </div>
          <Panel
            title={tr("产品使用结构", "Product usage mix")}
            eyebrow="PRODUCT MIX"
            evidenceTitle={tr("产品使用结构证据", "Product usage evidence")}
            evidenceTitleEn="Product usage evidence"
            evidenceIds={[presenceEvidenceId]}
            evidenceScope={tr(`${countryLabel}模拟客户经营样本`, `${countryLabel} simulated customer operations`)}
          >
            <div className="product-mix-grid">
              {data.product_mix.map((item) => (
                <article key={item.product_type}>
                  <strong>{productLabel(item.product_type, item.label, language)}</strong>
                  <span>${formatNumber(item.revenue / 1_000_000, 1)}m</span>
                  <small>{item.customers} {tr("客户使用", "customer users")}</small>
                </article>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {activeTab === "presence" && (
        <div className="analysis-tab-content">
          <div className="analysis-section-intro">
            <div>
              <span>BUSINESS READOUT</span>
              <strong>{tr("经营布局判断", "Coverage readout")}</strong>
            </div>
            <p>{tr(
              `当前样本以${topAudience?.label ?? "全部客户"}为主，${topProduct ? productLabel(topProduct.product_type, topProduct.label, language) : "主力产品"}贡献最高收入；应将其作为首批组合设计依据，再验证增量需求。`,
              `${topAudience?.label ?? "All customers"} dominate the current sample and ${topProduct ? productLabel(topProduct.product_type, topProduct.label, language) : "the leading product"} contributes the most revenue. Use this as the initial offer basis, then validate incremental demand.`
            )}</p>
            <EvidencePanelButton
              title={tr("经营布局判断", "Coverage readout")}
              titleEn="Coverage readout"
              ids={[presenceEvidenceId]}
              scope={tr(`${countryLabel}模拟客户经营样本`, `${countryLabel} simulated customer operations`)}
            />
          </div>
          <EvidenceSection
            title={tr("经营布局关键指标", "Operating footprint metrics")}
            titleEn="Operating footprint metrics"
            ids={dedupeEvidenceIds([presenceEvidenceId, metricMap.satisfaction?.evidence_id])}
            scope={tr(`${countryLabel}模拟客户经营样本`, `${countryLabel} simulated customer operations`)}
          >
          <div className="kpi-grid five">
            <KpiCard
              label={tr("模拟客户", "Simulated customers")}
              value={formatNumber(segment.customers)}
              note={tr("当前市场客户实体", "Current market customer entities")}
              definition={tr("当前国家最近 12 个月有经营记录的客户数。", "Customers with operating records in the last 12 months.")}
              methodology={tr("COUNT(DISTINCT customer_id)。", "COUNT(DISTINCT customer_id).")}
              source={tr("模拟经营数据。", "Simulated operating data.")}
            />
            <KpiCard
              label={tr("样本收入", "Sample revenue")}
              value={`$${(segment.revenue / 1_000_000).toFixed(1)}m`}
              note={tr("最近 12 个月", "Last 12 months")}
              definition={tr("模拟客户月度收入合计。", "Sum of simulated monthly customer revenue.")}
              methodology={tr("SUM(customer_monthly.revenue_usd)。", "SUM(customer_monthly.revenue_usd).")}
              source={tr("模拟经营数据。", "Simulated operating data.")}
            />
            <KpiCard
              label={tr("订单量", "Orders")}
              value={formatNumber(segment.orders)}
              note={tr("模拟订单聚合", "Simulated order aggregation")}
              definition={tr("模拟客户月度订单合计。", "Sum of simulated monthly orders.")}
              methodology={tr("SUM(customer_monthly.orders)。", "SUM(customer_monthly.orders).")}
              source={tr("模拟经营数据。", "Simulated operating data.")}
            />
            <KpiCard
              label={tr("平均复购率", "Repurchase rate")}
              value={segment.repurchase.toFixed(1)}
              unit="%"
              note={tr("客户经营均值", "Customer average")}
              definition={tr("客户月度复购率的平均值。", "Average monthly customer repurchase rate.")}
              methodology={tr("AVG(customer_monthly.repurchase_rate)。", "AVG(customer_monthly.repurchase_rate).")}
              source={tr("模拟经营数据。", "Simulated operating data.")}
            />
            <KpiCard
              label={tr("平均满意度", "Satisfaction")}
              value={segment.satisfaction.toFixed(2)}
              unit="/ 5"
              note={tr("客户经营均值", "Customer average")}
              definition={tr("模拟客户月度满意度的平均值。", "Average simulated monthly customer satisfaction.")}
              methodology={tr("AVG(customer_monthly.satisfaction)。", "AVG(customer_monthly.satisfaction).")}
              source={tr("模拟经营数据。", "Simulated operating data.")}
            />
          </div>
          </EvidenceSection>
          <div className="grid-7-5">
            <Panel
              title={tr("客户类型经营结构", "Customer-type operating mix")}
              eyebrow="AUDIENCE MIX"
              evidenceTitle={tr("客户类型经营结构证据", "Customer-type operating evidence")}
              evidenceTitleEn="Customer-type operating evidence"
              evidenceIds={[presenceEvidenceId]}
              evidenceScope={tr(`${countryLabel}模拟客户经营样本`, `${countryLabel} simulated customer operations`)}
            >
              <div className="table-wrap">
                <table className="insight-table">
                  <thead>
                    <tr>
                      <th>{tr("客户类型", "Customer type")}</th>
                      <th>{tr("客户", "Customers")}</th>
                      <th>{tr("收入", "Revenue")}</th>
                      <th>{tr("订单", "Orders")}</th>
                      <th>{tr("复购", "Repurchase")}</th>
                      <th>{tr("满意度", "Satisfaction")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customerTypeMix.map((item) => (
                      <tr key={item.customer_type}>
                        <td><strong>{item.label}</strong></td>
                        <td>{item.customers}</td>
                        <td>${formatNumber(item.revenue / 1_000_000, 1)}m</td>
                        <td>{formatNumber(item.orders)}</td>
                        <td>{item.repurchase}%</td>
                        <td>{item.satisfaction.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
            <Panel
              title={tr("产品使用结构", "Product mix")}
              eyebrow="SERVICE PORTFOLIO"
              evidenceTitle={tr("产品使用结构证据", "Product mix evidence")}
              evidenceTitleEn="Product mix evidence"
              evidenceIds={[presenceEvidenceId]}
              evidenceScope={tr(`${countryLabel}模拟客户经营样本`, `${countryLabel} simulated customer operations`)}
            >
              <div className="product-mix-grid compact">
                {data.product_mix.map((item) => (
                  <article key={item.product_type}>
                    <strong>{productLabel(item.product_type, item.label, language)}</strong>
                    <span>${formatNumber(item.revenue / 1_000_000, 1)}m</span>
                    <small>{item.customers} {tr("客户", "customers")}</small>
                  </article>
                ))}
              </div>
              <div className="analysis-inline-note">
                <strong>{tr("经营含义", "Operating readout")}</strong>
                <span>{tr(
                  `${topProduct ? productLabel(topProduct.product_type, topProduct.label, language) : "主力产品"}收入贡献最高，可作为首批组合设计的核心。`,
                  `${topProduct ? productLabel(topProduct.product_type, topProduct.label, language) : "The leading product"} contributes the most revenue and should anchor the initial offer.`
                )}</span>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {activeTab === "opportunities" && (
        <div className="analysis-tab-content">
          <div className="grid-6-6">
            <Panel
              title={tr("客户声音中的机会", "Opportunities in customer voice")}
              eyebrow="VOICE OF CUSTOMER"
              evidenceTitle={tr("客户声音机会证据", "Customer voice opportunity evidence")}
              evidenceTitleEn="Customer voice opportunity evidence"
              evidenceIds={dedupeEvidenceIds([vocEvidenceId, ...feedbackTopics.map((topic) => topic.evidence_id)])}
              evidenceScope={tr(`${countryLabel}模拟多语言反馈`, `${countryLabel} simulated multilingual feedback`)}
            >
              <div className="pain-signal-list">
                {feedbackTopics.length ? feedbackTopics.map((topic, index) => (
                  <article key={topic.topic}>
                    <span>0{index + 1}</span>
                    <div>
                      <strong>{topic.label}</strong>
                      <small>{tr(`${topic.n} 条负面方面提及 · 占前 ${topic.share_pct}%`, `${topic.n} negative aspect mentions · ${topic.share_pct}% of displayed topics`)}</small>
                    </div>
                  </article>
                )) : <div className="analysis-empty">{tr("当前筛选组合暂无反馈证据。", "No feedback evidence for this filter.")}</div>}
              </div>
            </Panel>
            <Panel
              title={tr("机会与风险判断", "Opportunity and risk readout")}
              eyebrow="DECISION READOUT"
              evidenceTitle={tr("机会与风险判断证据", "Opportunity and risk evidence")}
              evidenceTitleEn="Opportunity and risk evidence"
              evidenceIds={dedupeEvidenceIds([
                calculationEvidenceId,
                presenceEvidenceId,
                vocEvidenceId,
                ...feedbackTopics.map((topic) => topic.evidence_id)
              ])}
              evidenceScope={tr(`${countryLabel}市场、经营与反馈`, `${countryLabel} market, operations and feedback`)}
            >
              <div className="risk-opportunity-grid">
                <article className="opportunity">
                  <Target size={18} />
                  <div>
                    <strong>{tr("机会", "Opportunity")}</strong>
                    <p>{tr(
                      `${topIndustry ? industryLabel(topIndustry.industry, language) : "重点行业"}存在收入基础，${topPain?.label ?? "服务缺口"}可作为差异化切入口。`,
                      `${topIndustry ? industryLabel(topIndustry.industry, language) : "The priority industry"} has a revenue base; "${topPain?.label ?? "the service gap"}" can anchor differentiation.`
                    )}</p>
                  </div>
                </article>
                <article className="risk">
                  <ShieldAlert size={18} />
                  <div>
                    <strong>{tr("风险", "Risk")}</strong>
                    <p>{tr(
                      `「${topPain?.label ?? "服务缺口"}」仍是当前反馈中最集中的负向主题，需要通过服务承诺与运营改善验证。`,
                      `"${topPain?.label ?? "the service gap"}" remains the most concentrated negative theme and must be validated through service commitments and operational improvements.`
                    )}</p>
                  </div>
                </article>
                <article className="hypothesis">
                  <BarChart3 size={18} />
                  <div>
                    <strong>{tr("待验证", "Validate")}</strong>
                    <p>{tr("客户是否愿意为更稳定的时效、清关可视化与异常通知支付溢价。", "Whether customers will pay a premium for more reliable transit, customs visibility and proactive exception alerts.")}</p>
                  </div>
                </article>
              </div>
            </Panel>
          </div>
        </div>
      )}

      <section className="action-brief">
        <div className="action-brief-head">
          <div>
            <span>FROM MARKET TO CUSTOMER</span>
            <h2>{tr(`${countryLabel}：商业机会与行动建议`, `${countryLabel}: opportunities and actions`)}</h2>
            <p>{tr(
              "市场结论、数据与客户证据将随当前国家一并传递到客户洞察。",
              "Market conclusions, data and evidence context follow the current country into Customer Insight."
            )}</p>
          </div>
          <div className="panel-head-actions">
            <EvidencePanelButton
              title={tr("商业机会与行动建议", "Opportunities and actions")}
              titleEn="Opportunities and actions"
              ids={dedupeEvidenceIds([
                calculationEvidenceId,
                presenceEvidenceId,
                vocEvidenceId,
                ...feedbackTopics.map((topic) => topic.evidence_id)
              ])}
              scope={tr(`${countryLabel}市场、经营与反馈`, `${countryLabel} market, operations and feedback`)}
            />
            <button className="button button-primary" onClick={onNext}>
              {tr("进入客户洞察", "Open Customer Insight")} <ArrowRight size={15} />
            </button>
          </div>
        </div>
        <div className="action-grid">
          <CountryAction icon={<Target size={17} />} title={tr("优先机会", "Priority opportunity")} value={topPain?.label ?? tr("待验证", "Validate")} text={tr("优先验证客户是否愿意为该项服务改善付费。", "Validate whether customers will pay for this service improvement.")} />
          <CountryAction icon={<Building2 size={17} />} title={tr("重点行业", "Priority industry")} value={topIndustry ? industryLabel(topIndustry.industry, language) : tr("暂无", "N/A")} text={tr("从当前收入贡献领先行业启动首批试点。", "Start the first pilot with the industry contributing the most current revenue.")} />
          <CountryAction icon={<UsersRound size={17} />} title={tr("目标客群", "Target audience")} value={topAudience?.label ?? tr("暂无", "N/A")} text={tr("按经营规模和复购表现继续细分，而非只按国籍划分。", "Segment further by operating scale and retention, not nationality alone.")} />
          <CountryAction icon={<CircleDollarSign size={17} />} title={tr("差异化方向", "Differentiation")} value={topPain?.label ?? tr("服务确定性", "Service reliability")} text={tr("把服务缺口转成可量化的时效、费用透明和异常处理承诺。", "Translate the service gap into measurable transit, pricing transparency and exception commitments.")} />
          <CountryAction icon={<Globe2 size={17} />} title={tr("待验证问题", "Validation question")} value={tr("付费意愿", "Willingness to pay")} text={tr("实验需回答增量转化、贡献毛利与复购是否同时成立。", "The pilot must prove incremental conversion, contribution margin and retention together.")} />
          <CountryAction icon={<ShieldAlert size={17} />} title={tr("局限与风险", "Limitations")} value={riskComponent.label} text={tr("市场规模与客户经营均为明确标注的模拟数据，仍需使用真实客户访谈和运营数据验证。", "Market size and customer operations are explicitly simulated and still require validation with real customer research and operating data.")} />
        </div>
      </section>

      <MarketEvidenceDrawer
        open={Boolean(evidencePanel)}
        categories={executiveEvidenceCategories}
        initialCategory={evidencePanel?.category ?? undefined}
        scopeLabel={countryLabel}
        onClose={() => setEvidencePanel(null)}
      />
    </div>
  );
}

function CountrySignal({
  icon,
  label,
  value,
  text,
  category,
  onOpenCategory
}: {
  icon: ReactNode;
  label: string;
  value: string;
  text: string;
  category: MarketEvidenceCategoryKey;
  onOpenCategory: (category: MarketEvidenceCategoryKey) => void;
}) {
  return (
    <button
      type="button"
      className="executive-signal-card executive-signal-button"
      onClick={() => onOpenCategory(category)}
    >
      <div className="signal-label">
        {icon}
        <span>{label}</span>
        <Eye size={12} className="signal-eye" />
      </div>
      <strong>{value}</strong>
      <p>{text}</p>
    </button>
  );
}

function MacroFact({ label, value, unit }: { label: string; value: string; unit: string }) {
  return <div><span>{label}</span><strong>{value}</strong><small>{unit}</small></div>;
}

function CountryAction({
  icon,
  title,
  value,
  text
}: {
  icon: ReactNode;
  title: string;
  value: string;
  text: string;
}) {
  return (
    <article className="action-card">
      <div>{icon}<span>{title}</span></div>
      <strong>{value}</strong>
      <p>{text}</p>
    </article>
  );
}

function componentValue(components: MarketData["components"], key: string) {
  return components.find((item) => item.key === key)?.value ?? 0;
}

function componentLabel(key: string, fallback: string, language: "zh" | "en") {
  if (language === "zh") return fallback;
  return {
    demand: "Demand size",
    growth: "Growth potential",
    trade: "Trade opportunity",
    competition: "Competitive headroom",
    capability: "Capability fit",
    feasibility: "Operating feasibility"
  }[key] ?? fallback;
}

function scoreRaw(
  item: MarketData["components"][number],
  metricMap: Record<string, MarketData["metrics"][number]>,
  language: "zh" | "en"
) {
  if (language === "zh") return item.raw;
  return {
    demand: `Logistics market USD ${metricMap.logistics_market_bn?.value.toFixed(1)}bn`,
    growth: `Logistics growth ${metricMap.logistics_growth?.value.toFixed(1)}%`,
    trade: `Trade share of GDP ${metricMap.trade_pct_gdp?.value.toFixed(1)}%`,
    competition: `Competition intensity ${metricMap.competition_intensity?.value.toFixed(0)}/100`,
    capability: "International network and scenario fit (simulated coverage proxy)",
    feasibility: `Infrastructure ${metricMap.readiness?.value.toFixed(0)}/100`
  }[item.key] ?? item.raw;
}

function marketSizeDefinition(key: "tam" | "sam" | "som", language: "zh" | "en") {
  if (language === "zh") {
    return {
      tam: "跨境物流与履约相关支出（演示估算）",
      sam: "可服务的产品与客群（按 52% 可服务率假设）",
      som: "18 个月内可争取份额（按 SAM 的 6.2% 假设）"
    }[key];
  }
  return {
    tam: "Cross-border logistics and fulfillment spend (simulated)",
    sam: "Serviceable products and customers (52% assumption)",
    som: "Obtainable share in 18 months (6.2% of SAM assumption)"
  }[key];
}

function industryLabel(code: string, language: "zh" | "en") {
  if (language === "zh") {
    return {
      ecommerce: "电商零售",
      brand_export: "品牌出海",
      distribution: "贸易分销",
      electronics: "消费电子",
      fashion: "服饰时尚",
      personal: "个人寄递"
    }[code] ?? code;
  }
  return {
    ecommerce: "E-commerce retail",
    brand_export: "Brand export",
    distribution: "Trade & distribution",
    electronics: "Consumer electronics",
    fashion: "Fashion & apparel",
    personal: "Personal shipping"
  }[code] ?? code;
}

function productLabel(code: string, fallback: string, language: "zh" | "en") {
  if (language === "zh") return fallback;
  return {
    cross_border_express: "Cross-border express",
    ecommerce_line: "E-commerce line",
    bonded_fulfillment: "Bonded fulfillment",
    heavy_freight: "Cross-border heavy freight"
  }[code] ?? fallback;
}

function topicLabel(code: string, fallback: string, language: "zh" | "en") {
  if (language === "zh") return fallback;
  return {
    price: "Pricing",
    delivery: "Delivery reliability",
    clearance: "Customs",
    tracking: "Tracking",
    customer_service: "Customer service",
    pickup: "Pickup",
    security: "Shipment security",
    documentation: "Documentation",
    returns: "Returns"
  }[code] ?? fallback;
}

function customerTypeLabel(code: string, fallback: string, language: "zh" | "en") {
  if (language === "zh") return fallback;
  return {
    local_seller: "Malaysia local seller",
    china_seller: "China cross-border seller",
    individual: "Malaysia individual"
  }[code] ?? fallback;
}

