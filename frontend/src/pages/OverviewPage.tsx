import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowRight,
  BarChart3,
  CircleDollarSign,
  Eye,
  Globe2,
  RefreshCw,
  ShieldAlert,
  Target,
  TrendingUp,
  UsersRound
} from "lucide-react";
import { api } from "../api";
import { countryName, customerTypeNameForCountry, formatNumber, formatPercent } from "../format";
import { useLanguage } from "../language";
import type { MarketScoreCountry, OverviewData } from "../types";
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
  KpiCard,
  LoadingBlock,
  ModeBadge,
  PageHeader,
  Panel
} from "../ui";

type GlobalTab = "overview" | "demand" | "coverage" | "opportunities" | "ranking";

interface Props {
  customerType: string;
  months: number;
  onSelectCountry: (country: string) => void;
  onOpenCustomers: (country: string) => void;
}

export default function OverviewPage({
  customerType,
  months,
  onSelectCountry,
  onOpenCustomers
}: Props) {
  const { language, tr } = useLanguage();
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [activeTab, setActiveTab] = useState<GlobalTab>("overview");
  const [evidencePanel, setEvidencePanel] = useState<{
    category: MarketEvidenceCategoryKey | null;
  } | null>(null);
  const [weights, setWeights] = useState({
    demand: 20,
    growth: 20,
    trade: 15,
    competition: 15,
    capability: 20,
    feasibility: 10
  });
  const [scoreCountries, setScoreCountries] = useState<MarketScoreCountry[]>([]);

  useEffect(() => {
    let active = true;
    setError("");
    api
      .overview(customerType, months)
      .then((result) => active && setData(result as OverviewData))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [tick, customerType, months]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      api
        .marketScores(weights)
        .then((result) => {
          const response = result as { countries: MarketScoreCountry[] };
          setScoreCountries(response.countries);
        })
        .catch(() => setScoreCountries([]));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [weights]);

  const activeCountries = useMemo(() => {
    if (!data) return [];
    return data.countries.map((country) => {
      const dynamic = scoreCountries.find(
        (score) => score.country_code === country.country.code
      );
      if (!dynamic) return country;
      return {
        ...country,
        score: dynamic.score,
        completeness: dynamic.completeness,
        score_components: dynamic.components.map((component) => ({
          key: component.key,
          label: component.label,
          value: component.value,
          weight: component.weight
        }))
      };
    });
  }, [data, scoreCountries]);
  const rankedCountries = useMemo(
    () => [...activeCountries].sort((a, b) => b.score - a.score),
    [activeCountries]
  );
  const recommended = rankedCountries[0];

  const marketTrendTotal = useMemo(() => {
    if (!data) return [];
    const years = [...new Set(data.market_history.map((item) => item.year))].sort();
    return years.map((year) => ({
      year,
      value: data.market_history
        .filter((item) => item.year === year)
        .reduce((total, item) => total + item.logistics_market_bn, 0)
    }));
  }, [data]);

  const totalMarketGrowth =
    marketTrendTotal.length > 1
      ? ((marketTrendTotal.at(-1)!.value / marketTrendTotal[0].value) - 1) * 100
      : 0;

  const marketWeightedGrowth = useMemo(() => {
    const total = activeCountries.reduce(
      (sum, item) => sum + item.metrics.logistics_market,
      0
    );
    return total
      ? activeCountries.reduce(
          (sum, item) =>
            sum + item.metrics.logistics_market * item.metrics.logistics_growth,
          0
        ) / total
      : 0;
  }, [activeCountries]);

  const fastestCountry = useMemo(
    () =>
      [...activeCountries].sort(
        (a, b) => b.metrics.logistics_growth - a.metrics.logistics_growth
      )[0],
    [activeCountries]
  );
  const largestCountry = useMemo(
    () =>
      [...activeCountries].sort(
        (a, b) => b.metrics.logistics_market - a.metrics.logistics_market
      )[0],
    [activeCountries]
  );
  const topRevenueCountry = useMemo(
    () =>
      [...activeCountries].sort((a, b) => b.metrics.revenue - a.metrics.revenue)[0],
    [activeCountries]
  );
  const highestRiskCountry = useMemo(
    () =>
      [...activeCountries].sort(
        (a, b) =>
          componentValue(a.score_components, "capability") -
          componentValue(b.score_components, "capability")
      )[0],
    [activeCountries]
  );

  const comparisonOption = useMemo(() => {
    if (!data || !recommended) return {};
    return {
      color: CHART_COLORS,
      grid: { top: 30, right: 22, bottom: 42, left: 50 },
      tooltip: {
        trigger: "item",
        backgroundColor: "#16181b",
        borderWidth: 0,
        textStyle: { color: "#fff", fontSize: 12 },
        formatter: (item: { data: [number, number, number, string, number] }) =>
          language === "zh"
            ? `<b>${item.data[3]}</b><br/>需求与增长 ${item.data[0].toFixed(1)} / 100<br/>能力匹配 ${item.data[1].toFixed(1)} / 100<br/>机会指数 ${item.data[2]} / 100<br/>数据完整度 ${item.data[4]}%`
            : `<b>${item.data[3]}</b><br/>Demand & growth ${item.data[0].toFixed(1)} / 100<br/>Capability fit ${item.data[1].toFixed(1)} / 100<br/>Opportunity score ${item.data[2]} / 100<br/>Data coverage ${item.data[4]}%`
      },
      xAxis: {
        name: tr("需求与增长潜力综合分", "Demand & growth score"),
        nameLocation: "middle",
        nameGap: 28,
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: { color: "#7a8089", fontSize: 11 }
      },
      yAxis: {
        name: tr("顺丰能力匹配度", "SF capability fit"),
        nameGap: 18,
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: { color: "#7a8089", fontSize: 11 }
      },
      series: [
        {
          type: "scatter",
          symbolSize: (value: number[]) => 26 + Math.min(42, value[2] * 0.35),
          data: activeCountries.map((item, index) => ({
            value: [
              (componentValue(item.score_components, "demand") +
                componentValue(item.score_components, "growth")) /
                2,
              componentValue(item.score_components, "capability"),
              item.score,
              countryName(item.country.code, language),
              item.completeness
            ],
            itemStyle: {
              color: CHART_COLORS[index],
              borderColor:
                item.country.code === recommended.country.code ? "#121315" : "#fff",
              borderWidth: item.country.code === recommended.country.code ? 3 : 2
            },
            label: {
              show: true,
              formatter: countryName(item.country.code, language),
              position: "right",
              distance: 7,
              color: "#343a40",
              fontWeight: 600,
              fontSize: 10,
              backgroundColor: "rgba(255,255,255,0.86)",
              padding: [2, 3],
              borderRadius: 2
            }
          })),
          labelLayout: {
            moveOverlap: "shiftY",
            hideOverlap: false
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "#aeb4ba", type: "dashed" },
            data: [{ xAxis: 50 }, { yAxis: 50 }]
          }
        }
      ]
    };
  }, [activeCountries, data, language, recommended, tr]);

  const trendOption = useMemo(() => {
    if (!data) return {};
    const years = [...new Set(data.market_history.map((item) => item.year))];
    return {
      color: [CHART_COLORS[0], CHART_COLORS[1], CHART_COLORS[2]],
      grid: { top: 34, right: 20, bottom: 30, left: 44 },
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
        data: years,
        boundaryGap: false,
        axisLabel: { color: "#7a8089", fontSize: 11 }
      },
      yAxis: {
        type: "value",
        name: "USD bn",
        splitLine: { lineStyle: { color: "#edf0f2" } }
      },
      series: ["SGP", "MYS", "VNM"].map((code) => ({
        name: countryName(code, language),
        type: "line",
        smooth: 0.3,
        symbolSize: 6,
        data: years.map(
          (year) =>
            data.market_history.find(
              (item) => item.country_code === code && item.year === year
            )?.logistics_market_bn ?? null
        )
      }))
    };
  }, [data, language]);

  const demandOption = useMemo(() => {
    if (!activeCountries.length) return {};
    return {
      color: [CHART_COLORS[1], CHART_COLORS[0]],
      grid: { top: 36, right: 25, bottom: 42, left: 56 },
      tooltip: { trigger: "axis" },
      legend: { top: 0, left: "center", itemWidth: 8, itemHeight: 8, itemGap: 14 },
      xAxis: {
        type: "category",
        data: activeCountries.map((item) =>
          countryName(item.country.code, language)
        ),
        axisLabel: { color: "#5f666e" }
      },
      yAxis: [
        {
          type: "value",
          name: tr("市场规模 USD bn", "Market size USD bn"),
          splitLine: { lineStyle: { color: "#edf0f2" } }
        },
        {
          type: "value",
          name: "%",
          splitLine: { show: false }
        }
      ],
      series: [
        {
          name: tr("物流市场", "Logistics market"),
          type: "bar",
          barWidth: 22,
          itemStyle: { borderRadius: [5, 5, 0, 0] },
          data: activeCountries.map((item) => item.metrics.logistics_market)
        },
        {
          name: tr("物流增长", "Logistics growth"),
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 7,
          data: activeCountries.map((item) => item.metrics.logistics_growth)
        }
      ]
    };
  }, [activeCountries, language, tr]);

  if (error) {
    return <ErrorBlock message={error} onRetry={() => setTick((value) => value + 1)} />;
  }
  if (!data || !recommended || !fastestCountry || !largestCountry || !topRevenueCountry || !highestRiskCountry) {
    return <LoadingBlock label={tr("正在汇总全球市场与经营表现", "Aggregating global market performance")} />;
  }

  const recommendedName = countryName(recommended.country.code, language);
  const fastestName = countryName(fastestCountry.country.code, language);
  const largestName = countryName(largestCountry.country.code, language);
  const revenueName = countryName(topRevenueCountry.country.code, language);
  const riskName = countryName(highestRiskCountry.country.code, language);
  const audienceName = customerTypeNameForCountry(customerType, "MYS", language)
    .replace(language === "zh" ? "马来西亚" : "Malaysia", "")
    .trim();
  const topIndustry = data.industry_mix[0];
  const audienceMix = data.audience_mix.map((item) => ({
    ...item,
    label: customerTypeLabel(item.customer_type, item.label, language)
  }));
  const feedbackTopics = data.feedback_topics.map((item) => ({
    ...item,
    label: topicLabel(item.topic, item.label, language)
  }));
  const topAudience = audienceMix[0];
  const topPain = feedbackTopics[0];
  const recommendationEvidence = [
    "EV-CALC-GLOBAL-RANKING",
    recommended.metric_evidence.logistics_market_bn,
    recommended.metric_evidence.logistics_growth,
    recommended.metric_evidence.competition_intensity
  ];
  const executiveEvidenceCategories: MarketEvidenceCategory[] = [
    {
      key: "conclusion",
      label: "核心结论",
      labelEn: "Executive conclusion",
      summary: "汇总当前三国样本、客群与周期下的核心判断及其引用依据。",
      summaryEn: "Core decisions for the current three-market sample, audience and period, with their cited evidence.",
      evidenceIds: dedupeEvidenceIds(
        data.summary.claims.flatMap((claim) => claim.evidence_ids)
      )
    },
    {
      key: "trend",
      label: "市场趋势",
      labelEn: "Market trend",
      summary: "三国物流与电商市场的规模、增长和年度趋势序列；不代表完整全球市场。",
      summaryEn: "Logistics and e-commerce scale, growth and annual trend across the three sampled markets, not the complete global market.",
      evidenceIds: dedupeEvidenceIds([
        "EV-CALC-GLOBAL-TREND",
        ...activeCountries.flatMap((item) => [
          item.metric_evidence.logistics_market_bn,
          item.metric_evidence.logistics_growth,
          item.metric_evidence.ecommerce_growth
        ])
      ])
    },
    {
      key: "priority",
      label: "优先市场",
      labelEn: "Priority market",
      summary: "国家机会评价模型及当前推荐市场的全部输入指标和权重计算结果。",
      summaryEn: "The country opportunity model and all input metrics and weighted results for the recommended market.",
      evidenceIds: dedupeEvidenceIds([
        ...recommendationEvidence,
        ...Object.values(recommended.metric_evidence)
      ])
    },
    {
      key: "gap",
      label: "需求缺口",
      labelEn: "Demand gap",
      summary: "基于三国模拟客户负面反馈的议题统计，仅作为待验证服务信号，不等同真实市场需求规模。",
      summaryEn: "Negative-feedback topic statistics from the three simulated markets. These are validation signals, not actual market demand.",
      evidenceIds: dedupeEvidenceIds([
        "EV-CALC-GLOBAL-VOC-SUMMARY",
        ...feedbackTopics.map((item) => item.evidence_id)
      ])
    },
    {
      key: "coverage",
      label: "顺丰布局",
      labelEn: "SF footprint",
      summary: "三国模拟客户样本的收入、订单和经营布局，不等同于顺丰真实市场覆盖。",
      summaryEn: "Revenue, orders and operating footprint of the simulated customer sample, not SF actual market coverage.",
      evidenceIds: dedupeEvidenceIds([
        "EV-CALC-GLOBAL-PORTFOLIO",
        ...activeCountries.flatMap((item) => [
          `EV-CALC-MARKET-PRESENCE-${item.country.code}`,
          item.sample_evidence_id
        ])
      ])
    },
    {
      key: "risk",
      label: "核心风险",
      labelEn: "Key risks",
      summary: "市场能力匹配、基础设施和经营可行性的相对约束，用于判断进一步验证重点。",
      summaryEn: "Relative constraints in capability fit, infrastructure and operating feasibility, prioritized for validation.",
      evidenceIds: dedupeEvidenceIds([
        "EV-CALC-GLOBAL-RANKING",
        "EV-SF-CAP-01",
        ...activeCountries.flatMap((item) => [
          item.metric_evidence.readiness,
          item.metric_evidence.competition_intensity
        ])
      ])
    }
  ];
  const executiveEvidenceCount = dedupeEvidenceIds(
    executiveEvidenceCategories.flatMap((item) => item.evidenceIds)
  ).length;

  const tabs: Array<[GlobalTab, string, string]> = [
    ["overview", "全球概览", "Global Overview"],
    ["demand", "市场需求与增长", "Market Demand & Growth"],
    ["coverage", "顺丰全球布局", "SF Global Coverage"],
    ["opportunities", "需求缺口与市场机会", "Market Opportunities"],
    ["ranking", "国家推荐与评价", "Country Prioritization"]
  ];

  return (
    <div className="page-stack page-enter">
      <PageHeader
        eyebrow="MARKET INSIGHT / EXECUTIVE INTELLIGENCE"
        title={tr("全球市场洞察 · 三国样本", "Market Insight · Three-Market Sample")}
        description={tr(
          "基于新加坡、马来西亚、越南三国样本判断市场优先级；不将三国数据表述为完整全球市场。",
          "Prioritize markets across Singapore, Malaysia and Vietnam. These three markets are not presented as complete global coverage."
        )}
        badges={
          <>
            <Badge tone="red" dot>{tr(`优先市场：${recommendedName}`, `Priority: ${recommendedName}`)}</Badge>
            <Badge tone="blue" dot>{tr(`客群：${audienceName} · ${months} 个月`, `Audience: ${audienceName} · ${months} months`)}</Badge>
            <Badge tone="amber" dot>{tr("经营与市场为模拟数据", "Operating and market data simulated")}</Badge>
            <Badge tone="green" dot>{tr("三国样本 · 宏观含公开来源", "Three-market sample · public macro sources")}</Badge>
          </>
        }
        action={
          <button className="button button-secondary" onClick={() => setTick((value) => value + 1)}>
            <RefreshCw size={15} /> {tr("刷新", "Refresh")}
          </button>
        }
      />

      <section className="executive-brief executive-brief-compact">
        <div className="executive-toolbar">
          <span>EXECUTIVE SUMMARY · {tr("三国样本", "THREE-MARKET SAMPLE")}</span>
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
              ? `${recommendedName}是当前权重下的优先增长市场，但应先验证“${topPain?.label ?? "客户痛点"}”能否转化为可付费服务。`
              : `${recommendedName} is the priority growth market under current weights, but the "${topPain?.label ?? "customer pain point"}" must first prove it can become a paid service.`}
          </h2>
          <p>
            {language === "zh"
              ? `三国物流市场合计 ${data.global_summary.market_total_bn.toFixed(1)} USD bn，${fastestName}增速最高（${formatPercent(fastestCountry.metrics.logistics_growth)}）；${recommendedName}的机会指数为 ${recommended.score.toFixed(1)}/100，优势来自增长、竞争空间与能力匹配的组合。`
              : `The three markets represent USD ${data.global_summary.market_total_bn.toFixed(1)}bn. ${fastestName} grows fastest at ${formatPercent(fastestCountry.metrics.logistics_growth)}; ${recommendedName} scores ${recommended.score.toFixed(1)}/100 based on growth, competitive headroom and capability fit.`}
          </p>
          <div className="executive-scope-note">
            {tr(
              "范围：新加坡、马来西亚、越南三国样本；经营和客户数据为模拟数据。",
              "Scope: Singapore, Malaysia and Vietnam sample only. Operating and customer data are simulated."
            )}
          </div>
        </div>
        <div className="executive-signals">
          <ExecutiveSignal
            icon={<TrendingUp size={16} />}
            label={tr("市场趋势", "Market trend")}
            value={formatPercent(marketWeightedGrowth)}
            copy={
              language === "zh"
                ? `三国加权物流增长；2022–2026 样本市场规模增长 ${totalMarketGrowth.toFixed(1)}%。`
                : `Weighted logistics growth in the three markets; sample market size rose ${totalMarketGrowth.toFixed(1)}% from 2022 to 2026.`
            }
            category="trend"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
          <ExecutiveSignal
            icon={<Target size={16} />}
            label={tr("优先市场", "Priority market")}
            value={recommendedName}
            copy={
              language === "zh"
                ? `相对机会 ${recommended.score.toFixed(1)}/100；增长 ${formatPercent(recommended.metrics.logistics_growth)}，不是单纯按市场规模排序。`
                : `Relative opportunity ${recommended.score.toFixed(1)}/100 with ${formatPercent(recommended.metrics.logistics_growth)} growth; not ranked by size alone.`
            }
            category="priority"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
          <ExecutiveSignal
            icon={<Globe2 size={16} />}
            label={tr("需求缺口", "Demand gap")}
            value={topPain ? `${topPain.share_pct}%` : tr("待验证", "Validate")}
            copy={
              topPain
                ? tr(
                    `「${topPain.label}」占负面方面提及 ${topPain.share_pct}%，作为服务需求验证信号。`,
                    `"${topPain.label}" represents ${topPain.share_pct}% of negative aspect mentions and serves as a service-validation signal.`
                  )
                : tr("当前筛选组合样本不足，未生成需求缺口结论。", "Insufficient sample to generate a demand-gap conclusion.")
            }
            category="gap"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
          <ExecutiveSignal
            icon={<UsersRound size={16} />}
            label={tr("顺丰布局（模拟样本）", "SF footprint (simulated)")}
            value={`${data.global_summary.customer_total}`}
            copy={
              language === "zh"
                ? `${data.global_summary.customer_total} 个模拟客户样本；${revenueName}收入贡献最高，不等同顺丰真实市场覆盖。`
                : `${data.global_summary.customer_total} simulated customer records; ${revenueName} contributes the most revenue. This is not SF actual coverage.`
            }
            category="coverage"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
          <ExecutiveSignal
            icon={<ShieldAlert size={16} />}
            label={tr("核心风险", "Key risk")}
            value={riskName}
            copy={
              language === "zh"
                ? `${riskName}当前能力匹配相对最弱（${componentValue(highestRiskCountry.score_components, "capability").toFixed(1)}/100），扩张前需验证本地履约与合作网络。`
                : `${riskName} has the weakest relative capability fit (${componentValue(highestRiskCountry.score_components, "capability").toFixed(1)}/100); validate local operations before scaling.`
            }
            category="risk"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
          <ExecutiveSignal
            icon={<ArrowRight size={16} />}
            label={tr("建议行动", "Recommended action")}
            value={tr(`验证${recommendedName}`, `Validate ${recommendedName}`)}
            copy={tr(
              `以${topIndustry ? industryLabel(topIndustry.industry, language) : "重点行业"}为试点，结合${topPain?.label ?? "服务缺口"}设计可测量实验。`,
              `Pilot with ${topIndustry ? industryLabel(topIndustry.industry, language) : "the priority industry"} and test a measurable offer around "${topPain?.label ?? "the service gap"}".`
            )}
            category="priority"
            onOpenCategory={(category) => setEvidencePanel({ category })}
          />
        </div>
      </section>

      <nav className="analysis-tabs" aria-label={tr("全球市场分析板块", "Global market analysis sections")}>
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
          <div className="grid-7-5">
            <AnalysisPanel
              title={tr("三国物流市场趋势", "Three-market logistics trend")}
              eyebrow="MARKET MOMENTUM"
              action={<ModeBadge mode="simulated" />}
              insight={tr(
                `三国物流市场合计规模持续扩张，${largestName}绝对规模最大；增长判断应同时观察增速与市场可服务性。`,
                `Aggregate logistics demand keeps expanding, with ${largestName} the largest absolute market; growth decisions should combine scale with serviceability.`
              )}
              definition={tr(
                "按国家年度演示物流市场规模的合计值，单位为十亿美元；覆盖 2022–2026 年。",
                "Annual simulated logistics market size summed across the three markets, in USD bn, from 2022 to 2026."
              )}
              methodology={tr(
                "直接读取 market_history 年度物流市场字段，按年份求和后绘图；不进行预测外推。",
                "Read annual logistics market values from market_history, sum by year and plot. No forecast extrapolation."
              )}
              source={tr(
                "公开行业方向校准后的模拟快照；3 个市场、5 个年度点，更新于 2026-11。",
                "Simulated snapshot calibrated to public industry direction; 3 markets, 5 annual points, updated 2026-11."
              )}
              dataMode="simulated"
              calculationEvidenceId="EV-CALC-GLOBAL-RANKING"
            >
              <Chart option={trendOption} height={315} />
            </AnalysisPanel>
            <Panel
              title={tr("全球决策优先级", "Global decision priorities")}
              eyebrow="DECISION ORDER"
              action={<Badge tone="red">{tr("结论先行", "Decision first")}</Badge>}
              evidenceTitle={tr("全球决策优先级", "Global decision priorities")}
              evidenceTitleEn="Global decision priorities"
              evidenceIds={recommendationEvidence}
            >
              <div className="decision-priority-list">
                <DecisionItem
                  index="01"
                  title={tr(`优先验证 ${recommendedName}`, `Validate ${recommendedName} first`)}
                  text={tr(
                    `增长 ${formatPercent(recommended.metrics.logistics_growth)}，机会指数 ${recommended.score.toFixed(1)}/100。`,
                    `${formatPercent(recommended.metrics.logistics_growth)} growth and a ${recommended.score.toFixed(1)}/100 opportunity score.`
                  )}
                />
                <DecisionItem
                  index="02"
                  title={tr(
                    `围绕「${topIndustry ? industryLabel(topIndustry.industry, language) : "重点行业"}」设计产品`,
                    `Design around "${topIndustry ? industryLabel(topIndustry.industry, language) : "priority industry"}"`
                  )}
                  text={tr(
                    `该行业在模拟客户样本中收入贡献最高，可与${topPain?.label ?? "核心痛点"}组合验证。`,
                    `This industry contributes the highest simulated revenue and should be tested against "${topPain?.label ?? "the lead pain point"}".`
                  )}
                />
                <DecisionItem
                  index="03"
                  title={tr("先做小规模可测实验", "Run a measurable pilot")}
                  text={tr(
                    "市场机会指数不代表可实现收入，需通过客户转化、复购和净贡献验证。",
                    "Opportunity scores are not realizable revenue; validate conversion, retention and net contribution."
                  )}
                />
              </div>
              <button
                className="button button-primary full-width"
                onClick={() => onSelectCountry(recommended.country.code)}
              >
                {tr(`进入${recommendedName}市场`, `Explore ${recommendedName}`)}
                <ArrowRight size={15} />
              </button>
            </Panel>
          </div>
        </div>
      )}

      {activeTab === "demand" && (
        <div className="analysis-tab-content">
          <AnalysisPanel
            title={tr("市场需求规模与增长对比", "Market size and growth comparison")}
            eyebrow="DEMAND × GROWTH"
            action={<Badge tone="amber">{tr("规模与增速分别判断", "Separate scale from growth")}</Badge>}
            insight={tr(
              `${fastestName}增速最高，${largestName}市场规模最大。机会排序同时使用规模与增长，避免把大市场自动视为高潜市场。`,
              `${fastestName} grows fastest while ${largestName} is the largest market. Prioritization combines both rather than treating size as potential.`
            )}
            definition={tr(
              "柱为物流市场年规模（USD bn），线为物流市场增长率；周期为 2026 年演示快照。",
              "Bars show annual logistics market size (USD bn); the line shows logistics market growth for the 2026 simulated snapshot."
            )}
            methodology={tr(
              "规模直接读取国家级指标；增长率为演示年度增长字段。机会评分对规模做 log1p 压缩，并以 60% 物流增长 + 40% 电商增长计算增长维度。",
              "Size comes directly from country metrics. Growth is the simulated annual field. Opportunity scoring applies log1p to size and uses 60% logistics growth + 40% e-commerce growth."
            )}
            source={tr(
              "物流规模与增长为模拟；GDP 与贸易开放度为 World Bank 2024 快照。",
              "Logistics size and growth are simulated; GDP and trade openness are World Bank 2024 snapshots."
            )}
            dataMode="simulated"
            calculationEvidenceId="EV-CALC-GLOBAL-RANKING"
            evidenceIds={activeCountries.flatMap((item) => [
              item.metric_evidence.logistics_market_bn,
              item.metric_evidence.logistics_growth,
              item.metric_evidence.ecommerce_growth
            ])}
          >
            <Chart option={demandOption} height={330} />
          </AnalysisPanel>
          <Panel
            title={tr("市场指标明细", "Market indicator detail")}
            eyebrow="COUNTRY COMPARISON"
            evidenceTitle={tr("市场指标明细", "Market indicator detail")}
            evidenceTitleEn="Market indicator detail"
            evidenceIds={activeCountries.flatMap((item) => [
              item.metric_evidence.logistics_market_bn,
              item.metric_evidence.logistics_growth,
              item.metric_evidence.ecommerce_growth
            ])}
          >
            <div className="table-wrap">
              <table className="insight-table">
                <thead>
                  <tr>
                    <th>{tr("市场", "Market")}</th>
                    <th>{tr("物流市场", "Logistics")}</th>
                    <th>{tr("物流增长", "Growth")}</th>
                    <th>{tr("电商增长", "E-commerce growth")}</th>
                    <th>{tr("机会指数", "Opportunity")}</th>
                  </tr>
                </thead>
                <tbody>
                  {activeCountries.map((item) => (
                    <tr key={item.country.code}>
                      <td><strong>{countryName(item.country.code, language)}</strong></td>
                      <td>${item.metrics.logistics_market.toFixed(1)} bn</td>
                      <td>{formatPercent(item.metrics.logistics_growth)}</td>
                      <td>{formatPercent(item.metrics.ecommerce_growth)}</td>
                      <td>{item.score.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {activeTab === "coverage" && (
        <div className="analysis-tab-content">
          <Panel
            title={tr("顺丰当前样本布局", "SF current sample coverage")}
            eyebrow="SF GLOBAL COVERAGE"
            action={<Badge tone="amber">{tr("模拟经营口径", "Simulated operating context")}</Badge>}
            evidenceTitle={tr("顺丰全球样本布局", "SF global sample coverage")}
            evidenceTitleEn="SF global sample coverage"
            evidenceIds={[
              "EV-CALC-GLOBAL-PORTFOLIO",
              ...activeCountries.map((item) => `EV-CALC-MARKET-PRESENCE-${item.country.code}`)
            ]}
          >
            <div className="coverage-metric-grid">
              <CoverageMetric label={tr("覆盖市场", "Markets")} value={`${data.global_summary.markets}`} unit={tr("个", "markets")} />
              <CoverageMetric label={tr("模拟客户", "Customers")} value={formatNumber(data.global_summary.customer_total)} unit={tr("个", "customers")} />
              <CoverageMetric label={tr("经营收入", "Revenue")} value={`$${data.global_summary.revenue_total_m.toFixed(1)}m`} unit={tr("近 12 个月", "last 12 months")} />
              <CoverageMetric label={tr("订单量", "Orders")} value={`${formatNumber(data.global_summary.orders_total_k, 1)}k`} unit={tr("模拟聚合", "simulated")} />
              <CoverageMetric label={tr("客户满意度", "Satisfaction")} value={`${data.global_summary.weighted_satisfaction.toFixed(2)}/5`} unit={tr("客户加权", "customer weighted")} />
            </div>
            <div className="table-wrap">
              <table className="insight-table">
                <thead>
                  <tr>
                    <th>{tr("市场", "Market")}</th>
                    <th>{tr("客户", "Customers")}</th>
                    <th>{tr("收入", "Revenue")}</th>
                    <th>{tr("订单", "Orders")}</th>
                    <th>{tr("满意度", "Satisfaction")}</th>
                  </tr>
                </thead>
                <tbody>
                  {activeCountries.map((item) => (
                    <tr key={item.country.code}>
                      <td><strong>{countryName(item.country.code, language)}</strong></td>
                      <td>{formatNumber(item.metrics.customers)}</td>
                      <td>${item.metrics.revenue.toFixed(1)}m</td>
                      <td>{formatNumber(item.metrics.orders, 1)}k</td>
                      <td>{item.metrics.satisfaction.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="analysis-inline-note">
              <strong>{tr("业务含义", "Business implication")}</strong>
              <span>
                {tr(
                  `当前样本在${revenueName}形成最高收入贡献，但“已有客户收入”不能替代市场机会判断；应继续验证未覆盖行业与客群。`,
                  `${revenueName} contributes the most current revenue, but existing revenue is not equivalent to market opportunity; validate uncovered industries and audiences.`
                )}
              </span>
            </div>
          </Panel>
        </div>
      )}

      {activeTab === "opportunities" && (
        <div className="analysis-tab-content">
          <div className="grid-7-5">
            <AnalysisPanel
              title={tr("国家机会矩阵", "Country opportunity matrix")}
              eyebrow="MARKET OPPORTUNITY"
              action={<Badge tone="blue">{tr("需求 × 能力", "Demand × capability")}</Badge>}
              insight={tr(
                `${recommendedName}位于当前组合的相对优先象限；矩阵用于排序验证顺序，不代表确定销售机会。`,
                `${recommendedName} sits in the relative priority quadrant. The matrix orders validation, not guaranteed sales opportunity.`
              )}
              definition={tr(
                "横轴为需求与增长潜力综合分，纵轴为顺丰能力匹配度；气泡大小为相对机会指数。",
                "X is combined demand and growth potential; Y is SF capability fit; bubble size is relative opportunity."
              )}
              methodology={tr(
                "六项国家指标 min-max 归一化后按当前权重计算机会指数；矩阵坐标取需求/增长均值与能力匹配分。",
                "Six country indicators are min-max normalized and weighted into the opportunity score. Matrix coordinates use average demand/growth and capability fit."
              )}
              source={tr(
                "宏观指标为公开快照与模拟估算混合；机会指数为程序计算结果。",
                "Macro indicators combine public snapshots and simulation; the opportunity score is calculated."
              )}
              dataMode="mixed"
              calculationEvidenceId="EV-CALC-GLOBAL-RANKING"
              evidenceIds={recommendationEvidence}
            >
              <Chart option={comparisonOption} height={330} />
            </AnalysisPanel>
            <Panel
              title={tr("需求缺口信号", "Demand-gap signals")}
              eyebrow="VOICE OF CUSTOMER"
              evidenceTitle={tr("需求缺口信号", "Demand-gap signals")}
              evidenceTitleEn="Demand-gap signals"
              evidenceIds={[
                "EV-CALC-GLOBAL-VOC-SUMMARY",
                ...feedbackTopics.map((topic) => topic.evidence_id ?? "")
              ]}
            >
              <div className="pain-signal-list">
                {feedbackTopics.length > 0 ? feedbackTopics.map((topic, index) => (
                  <article key={topic.topic}>
                    <span>0{index + 1}</span>
                    <div>
                      <strong>{topic.label}</strong>
                      <small>{tr(`负面方面提及 ${topic.count} 次 · 占前五 ${topic.share_pct}%`, `${topic.count} negative mentions · ${topic.share_pct}% of top-five`)}</small>
                    </div>
                  </article>
                )) : (
                  <div className="analysis-empty">{tr("当前筛选组合暂无反馈证据。", "No feedback evidence for the current filter combination.")}</div>
                )}
              </div>
            </Panel>
          </div>
          <div className="grid-6-6">
            <Panel
              title={tr("高贡献行业", "High-contribution industries")}
              eyebrow="INDUSTRY MIX"
              evidenceTitle={tr("高贡献行业", "High-contribution industries")}
              evidenceTitleEn="High-contribution industries"
              evidenceIds={["EV-CALC-GLOBAL-PORTFOLIO"]}
            >
              <div className="mix-bar-list">
                {data.industry_mix.slice(0, 5).map((item) => (
                  <div key={item.industry}>
                    <span>{item.industry}</span>
                    <i>
                      <b style={{ width: `${Math.max(5, item.revenue / Math.max(data.industry_mix[0]?.revenue ?? 1, 1) * 100)}%` }} />
                    </i>
                    <strong>${formatNumber(item.revenue / 1_000_000, 1)}m</strong>
                  </div>
                ))}
              </div>
              <div className="analysis-inline-note">
                <strong>{tr("机会解释", "Opportunity readout")}</strong>
                <span>{tr("行业排序基于当前模拟客户收入贡献，仅用于确定首批验证对象。", "Industry ranking uses current simulated revenue contribution and only prioritizes initial validation.")}</span>
              </div>
            </Panel>
            <Panel
              title={tr("建议验证顺序", "Suggested validation order")}
              eyebrow="ACTION SEQUENCE"
              evidenceTitle={tr("建议验证顺序", "Suggested validation order")}
              evidenceTitleEn="Suggested validation order"
              evidenceIds={["EV-CALC-GLOBAL-PORTFOLIO", "EV-CALC-GLOBAL-VOC-SUMMARY"]}
            >
              <div className="opportunity-step-list">
                <div><em>01</em><strong>{tr(`验证${recommendedName}`, `Validate ${recommendedName}`)}</strong><p>{tr("先确认增长和竞争判断在目标行业成立。", "Confirm growth and competitive assumptions in the target industry.")}</p></div>
                <div><em>02</em><strong>{tr("验证服务缺口", "Validate service gap")}</strong><p>{tr(`用${topPain?.label ?? "客户痛点"}相关原声测试付费意愿。`, `Test willingness to pay using "${topPain?.label ?? "customer pain"}"-related feedback.`)}</p></div>
                <div><em>03</em><strong>{tr("验证经济性", "Validate economics")}</strong><p>{tr("将转化率、贡献毛利和复购纳入试验门槛。", "Set pilot gates for conversion, contribution margin and retention.")}</p></div>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {activeTab === "ranking" && (
        <div className="analysis-tab-content">
          <Panel
            title={tr("国家机会评分权重", "Country opportunity weights")}
            eyebrow="DETERMINISTIC SCORE"
            evidenceTitle={tr("国家机会评分模型", "Country opportunity model")}
            evidenceTitleEn="Country opportunity model"
            evidenceIds={["EV-CALC-GLOBAL-RANKING"]}
            action={
              <button
                className="clear-filter"
                onClick={() =>
                  setWeights({
                    demand: 20,
                    growth: 20,
                    trade: 15,
                    competition: 15,
                    capability: 20,
                    feasibility: 10
                  })
                }
              >
                {tr("恢复默认", "Reset defaults")}
              </button>
            }
          >
            <div className="score-weight-grid">
              {[
                ["demand", "需求规模", "Demand"],
                ["growth", "增长潜力", "Growth"],
                ["trade", "贸易开放度", "Trade openness"],
                ["competition", "竞争空间", "Competition"],
                ["capability", "能力匹配", "Capability"],
                ["feasibility", "经营可行性", "Feasibility"]
              ].map(([key, zh, en]) => (
                <label key={key}>
                  <span>{language === "zh" ? zh : en}</span>
                  <strong>{weights[key as keyof typeof weights]}%</strong>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={1}
                    value={weights[key as keyof typeof weights]}
                    onChange={(event) =>
                      setWeights((current) => ({
                        ...current,
                        [key]: Number(event.target.value)
                      }))
                    }
                  />
                </label>
              ))}
            </div>
            <div className="score-weight-sum">
              {tr(
                "权重自动归一化；所有分项由国家指标确定性计算，LLM 不参与打分。",
                "Weights are normalized automatically. Components are deterministically calculated; the LLM does not assign scores."
              )}
            </div>
          </Panel>
          <div className="grid-7-5">
            <Panel
              title={tr("国家优先级排名", "Country priority ranking")}
              eyebrow="OPPORTUNITY RANKING"
              evidenceTitle={tr("国家优先级排名", "Country priority ranking")}
              evidenceTitleEn="Country priority ranking"
              evidenceIds={["EV-CALC-GLOBAL-RANKING"]}
            >
              <div className="country-ranking">
                {rankedCountries.map((item, index) => (
                  <button
                    key={item.country.code}
                    className={`country-rank-row ${item.country.code === recommended.country.code ? "recommended" : ""}`}
                    onClick={() => onSelectCountry(item.country.code)}
                  >
                    <span className="rank-index">0{index + 1}</span>
                    <span className="rank-main">
                      <strong>{countryName(item.country.code, language)}</strong>
                      <small>
                        {tr("增长", "Growth")} {formatPercent(item.metrics.logistics_growth)} ·{" "}
                        {tr("收入", "Revenue")} ${item.metrics.revenue.toFixed(1)}m
                      </small>
                    </span>
                    <span className="score-ring" style={{ "--score": item.score } as CSSProperties}>
                      {item.score}
                    </span>
                  </button>
                ))}
              </div>
            </Panel>
            <Panel
              title={tr("推荐理由拆解", "Recommendation drivers")}
              eyebrow="COMPONENT SCORES"
              evidenceTitle={tr("推荐理由拆解", "Recommendation drivers")}
              evidenceTitleEn="Recommendation drivers"
              evidenceIds={recommendationEvidence}
            >
              <div className="component-breakdown">
                {recommended.score_components.map((component) => (
                  <div key={component.key}>
                    <span>{componentLabel(component.key, component.label, language)}</span>
                    <i><b style={{ width: `${component.value}%` }} /></i>
                    <strong>{component.value.toFixed(1)}</strong>
                    <small>{component.weight.toFixed(1)}%</small>
                  </div>
                ))}
              </div>
              <div className="analysis-inline-note">
                <strong>{tr("边界", "Boundary")}</strong>
                <span>{tr("机会指数是三国相对排序，不是市场收入预测。", "The opportunity score is a relative ranking across three markets, not a revenue forecast.")}</span>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {activeTab === "ranking" && (
        <section className="action-brief">
          <div className="action-brief-head">
            <div>
              <span>FROM INSIGHT TO ACTION</span>
              <h2>{tr("商业机会与下一步行动", "Opportunities and next actions")}</h2>
            </div>
            <div className="panel-head-actions">
              <EvidencePanelButton
                title={tr("商业机会与下一步行动", "Opportunities and next actions")}
                titleEn="Opportunities and next actions"
                ids={dedupeEvidenceIds([
                  ...recommendationEvidence,
                  "EV-CALC-GLOBAL-PORTFOLIO",
                  "EV-CALC-GLOBAL-VOC-SUMMARY",
                  ...feedbackTopics.map((topic) => topic.evidence_id)
                ])}
                scope={tr("新加坡、马来西亚、越南三国样本", "Singapore, Malaysia and Vietnam sample")}
              />
              <button className="button button-primary" onClick={() => onOpenCustomers(recommended.country.code)}>
                {tr("进入客户洞察", "Open Customer Insight")} <ArrowRight size={15} />
              </button>
            </div>
          </div>
          <div className="action-grid">
            <ActionCard
              icon={<Target size={17} />}
              title={tr("优先市场", "Priority market")}
              value={recommendedName}
              text={tr(
                `机会指数 ${recommended.score.toFixed(1)}/100；增长 ${formatPercent(recommended.metrics.logistics_growth)}。`,
                `${recommended.score.toFixed(1)}/100 opportunity score with ${formatPercent(recommended.metrics.logistics_growth)} growth.`
              )}
            />
            <ActionCard
              icon={<BarChart3 size={17} />}
              title={tr("重点行业", "Priority industry")}
              value={topIndustry ? industryLabel(topIndustry.industry, language) : tr("待验证", "Validate")}
              text={tr("按当前模拟客户收入贡献选择首批验证行业。", "Use current simulated revenue contribution to select the first validation industry.")}
            />
            <ActionCard
              icon={<UsersRound size={17} />}
              title={tr("目标客群", "Target audience")}
              value={topAudience?.label ?? audienceName}
              text={tr(
                `${topAudience?.customers ?? data.global_summary.customer_total} 个模拟客户，收入贡献最高。`,
                `${topAudience?.customers ?? data.global_summary.customer_total} simulated customers with the highest revenue contribution.`
              )}
            />
            <ActionCard
              icon={<CircleDollarSign size={17} />}
              title={tr("差异化方向", "Differentiation")}
              value={topPain?.label ?? tr("服务确定性", "Service reliability")}
              text={tr(
                "围绕可验证的服务缺口设计产品，而非仅以低价竞争。",
                "Build around a verifiable service gap rather than competing on price alone."
              )}
            />
            <ActionCard
              icon={<ShieldAlert size={17} />}
              title={tr("进一步验证", "Validate next")}
              value={tr("付费意愿 / 转化 / 复购", "WTP / conversion / retention")}
              text={tr("用小规模实验验证客户价值、净贡献与履约可行性。", "Use a small pilot to validate customer value, contribution and fulfillment feasibility.")}
            />
            <ActionCard
              icon={<Globe2 size={17} />}
              title={tr("数据局限", "Limitations")}
              value={tr("三国 / 模拟经营", "3 markets / simulated operations")}
              text={tr("市场规模为情景估算；缺少同线路同条件价格与时效基准。", "Market size is scenario-based; comparable lane, price and transit benchmarks are limited.")}
            />
          </div>
        </section>
      )}

      <MarketEvidenceDrawer
        open={Boolean(evidencePanel)}
        categories={executiveEvidenceCategories}
        initialCategory={evidencePanel?.category ?? undefined}
        scopeLabel={tr("新加坡、马来西亚、越南三国样本", "Singapore, Malaysia and Vietnam sample")}
        onClose={() => setEvidencePanel(null)}
      />
    </div>
  );
}

function ExecutiveSignal({
  icon,
  label,
  value,
  copy,
  category,
  onOpenCategory
}: {
  icon: ReactNode;
  label: string;
  value: string;
  copy: string;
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
      <p>{copy}</p>
    </button>
  );
}

function DecisionItem({ index, title, text }: { index: string; title: string; text: string }) {
  return (
    <article className="decision-priority-item">
      <span>{index}</span>
      <div><strong>{title}</strong><p>{text}</p></div>
    </article>
  );
}

function CoverageMetric({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{unit}</small>
    </div>
  );
}

function ActionCard({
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

function componentValue(
  components: Array<{ key: string; value: number }>,
  key: string
) {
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
