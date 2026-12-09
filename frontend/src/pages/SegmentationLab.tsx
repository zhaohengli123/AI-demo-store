import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Download,
  FlaskConical,
  LoaderCircle,
  Play
} from "lucide-react";
import { api } from "../api";
import { customerTypeNameForCountry, formatMoney, formatNumber, productName } from "../format";
import { useLanguage } from "../language";
import type { CustomerScope, SegmentationResult } from "../types";
import {
  Badge,
  CHART_COLORS,
  Chart,
  ErrorBlock,
  Panel
} from "../ui";

const FEATURE_OPTIONS = [
  ["price_sensitivity", "价格敏感度", "Price sensitivity"],
  ["speed_priority", "时效优先级", "Speed priority"],
  ["customs_priority", "清关优先级", "Customs priority"],
  ["repurchase_rate", "复购率", "Repurchase rate"],
  ["customer_satisfaction", "客户满意度", "Customer satisfaction"],
  ["wtp_standard", "标准产品支付意愿", "Standard-service WTP"],
  ["monthly_revenue", "月均收入", "Monthly revenue"],
  ["monthly_orders", "月均订单", "Monthly orders"],
  ["complaint_rate", "投诉率", "Complaint rate"],
  ["delay_rate", "延误率", "Delay rate"],
  ["price_importance", "价格重要性", "Price importance"],
  ["speed_importance", "时效重要性", "Speed importance"],
  ["customs_importance", "清关重要性", "Customs importance"],
  ["tracking_importance", "追踪重要性", "Tracking importance"],
  ["nps", "NPS", "NPS"],
  ["monthly_logistics_spend", "月度物流支出", "Monthly logistics spend"]
] as const;

const DEFAULT_FEATURES = FEATURE_OPTIONS.slice(0, 6).map((item) => item[0]);

export default function SegmentationLab({
  country,
  customerType,
  months,
  onRunComplete
}: {
  country: string;
  customerType: CustomerScope;
  months: number;
  onRunComplete: (runId: string) => void;
}) {
  const { language, tr } = useLanguage();
  const [features, setFeatures] = useState<string[]>([...DEFAULT_FEATURES]);
  const [k, setK] = useState(4);
  const [pcaComponents] = useState<2 | 3>(2);
  const [result, setResult] = useState<SegmentationResult | null>(null);
  const [surveys, setSurveys] = useState<Array<Record<string, unknown>>>([]);
  const [surveyTotal, setSurveyTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [surveyOpen, setSurveyOpen] = useState(false);
  const exportParams = () => {
    const params = new URLSearchParams({ country, months: String(months) });
    if (customerType !== "all") params.set("customer_type", customerType);
    return params.toString();
  };

  const runAnalysis = async () => {
    setLoading(true);
    setError("");
    try {
      const [segmentationResult, surveyResult] = await Promise.all([
        api.runSegmentation({
          country,
          customer_type: customerType,
          months,
          features,
          k,
          pca_components: pcaComponents,
          random_seed: 42
        }),
        api.surveys(country, customerType, months, 8)
      ]);
      setResult(segmentationResult as SegmentationResult);
      onRunComplete((segmentationResult as SegmentationResult).run_id);
      const surveyData = surveyResult as {
        total: number;
        items: Array<Record<string, unknown>>;
      };
      setSurveys(surveyData.items);
      setSurveyTotal(surveyData.total);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runAnalysis();
  }, [country, customerType, months]);

  const scatterOption = useMemo(() => {
    if (!result) return {};
    return {
      color: CHART_COLORS,
      grid: { top: 38, right: 28, bottom: 52, left: 60 },
      tooltip: {
        trigger: "item",
        formatter: (item: {
          data: { name: string; value: number[]; revenue: number; clusterName: string };
        }) =>
          `${item.data.name} · ${item.data.clusterName}<br/>PC1 ${item.data.value[0].toFixed(2)}<br/>PC2 ${item.data.value[1].toFixed(2)}<br/>${tr("收入", "Revenue")} ${formatMoney(item.data.revenue, true)}`
      },
      legend: { show: false },
      xAxis: {
        name: `PC1 ${(result.pca_explained_variance[0] * 100).toFixed(1)}%`,
        nameLocation: "middle",
        nameGap: 30,
        splitLine: { lineStyle: { color: "#edf0f2" } },
      axisLabel: { color: "#7a8089", fontSize: 11.5 }
      },
      yAxis: {
        name: `PC2 ${(result.pca_explained_variance[1] * 100).toFixed(1)}%`,
        nameGap: 10,
        nameTextStyle: { color: "#7a8089", fontSize: 12.5 },
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: { color: "#7a8089", fontSize: 11.5 }
      },
      series: result.profiles.map((profile) => ({
        name: language === "zh" ? profile.name : profile.name_en,
        type: "scatter",
        symbolSize: 11,
        data: result.points
          .filter((point) => point.cluster_id === profile.cluster_id)
          .map((point) => ({
            name: point.customer_id,
            value: [point.pca_x, point.pca_y],
            revenue: point.revenue,
            clusterName: language === "zh" ? profile.name : profile.name_en
          }))
      }))
    };
  }, [language, result, tr]);

  const sizeOption = useMemo(() => {
    if (!result) return {};
    return {
      color: CHART_COLORS,
      grid: { top: 12, right: 55, bottom: 22, left: 145 },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      xAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: { color: "#7a8089" }
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: result.profiles.map((profile) =>
          language === "zh" ? profile.name : profile.name_en
        ),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: "#454b52", fontSize: 11.5 }
      },
      series: [
        {
          type: "bar",
          barWidth: 22,
          itemStyle: { borderRadius: 7 },
          data: result.profiles.map((profile) => profile.size),
          label: { show: true, position: "right", fontSize: 10 }
        }
      ]
    };
  }, [language, result]);

  if (error) return <ErrorBlock message={error} onRetry={() => void runAnalysis()} />;

  return (
    <div className="segmentation-layout">
      <div className="segmentation-intro">
        <div>
          <div className="eyebrow">CUSTOMER SEGMENTATION &amp; PROFILING</div>
          <h2>{tr("聚类工作台", "Segmentation Lab")}</h2>
          <p>
            {tr(
              "基于客户行为、需求和价值特征运行聚类，按每个群体的实际特征自动命名，并形成可执行的客户画像。",
              "Cluster customers by behavior, needs and value, generate evidence-based segment names, and translate the results into actionable customer profiles."
            )}
          </p>
        </div>
      </div>

      <Panel
        title={tr("聚类参数", "Clustering inputs")}
        eyebrow="K-MEANS + PCA"
        className="segmentation-inputs"
      >
        <div className="segmentation-inputs-top">
          <div className="segmentation-controls">
            <label>
              <span>{tr("聚类数量 K", "Clusters K")}</span>
              <select value={k} onChange={(event) => setK(Number(event.target.value))}>
                {[2, 3, 4, 5, 6, 7, 8].map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </label>
            <div className="segmentation-static-control">
              <span>{tr("PCA 可视化", "PCA visualization")}</span>
              <strong>2D</strong>
            </div>
          </div>
          <button
            className="button button-primary"
            disabled={loading || features.length < 2}
            onClick={() => void runAnalysis()}
          >
            {loading ? <LoaderCircle className="spin" size={15} /> : <Play size={15} />}
            {loading ? tr("正在执行聚类", "Running clustering") : tr("运行分析", "Run analysis")}
          </button>
        </div>
        <div className="feature-selector">
          <div className="block-label">{tr("聚类特征", "Features")}</div>
          {FEATURE_OPTIONS.map(([code, zh, en]) => (
            <label key={code}>
              <input
                type="checkbox"
                checked={features.includes(code)}
                onChange={(event) =>
                  setFeatures((current) =>
                    event.target.checked
                      ? [...current, code]
                      : current.filter((feature) => feature !== code)
                  )
                }
              />
              <span>{language === "zh" ? zh : en}</span>
            </label>
          ))}
        </div>
        <div className="segmentation-data-note">
          <FlaskConical size={14} />
          {tr(
            `国家：${country} · 客群：${customerTypeNameForCountry(customerType, country, language)} · 周期：${months} 个月`,
            `Market: ${country} · Audience: ${customerTypeNameForCountry(customerType, country, language)} · Period: ${months} months`
          )}
        </div>
      </Panel>

      <div className="segmentation-main">
        {loading || !result ? (
          <div className="analysis-loading">
            <LoaderCircle className="spin" size={22} />
            {tr("正在生成样本矩阵并运行 K-means / PCA", "Building the feature matrix and running K-means / PCA")}
          </div>
        ) : (
          <>
            <div className="analysis-header">
              <div>
                <div className="eyebrow">ANALYSIS RUN</div>
                <strong>{result.run_id}</strong>
                <span>
                  {result.sample_size} {tr("位客户", "customers")} · K={result.k} ·
                  {" "}{tr("特征数", "features")} {result.features.length}
                </span>
              </div>
              <div className="analysis-actions">
                <a className="button button-secondary" href={`/api/segmentation/runs/${result.run_id}/data`} download>
                  <Download size={14} /> {tr("下载成员数据", "Download members")}
                </a>
                <a className="button button-secondary" href={`/api/segmentation/runs/${result.run_id}/code`} download>
                  <Code2 size={14} /> {tr("查看实际代码", "Download source code")}
                </a>
              </div>
            </div>

            <div className="segmentation-kpis">
              <div><span>Silhouette</span><strong>{result.metrics.silhouette?.toFixed(3) ?? "N/A"}</strong></div>
              <div><span>Davies-Bouldin</span><strong>{result.metrics.davies_bouldin?.toFixed(3) ?? "N/A"}</strong></div>
              <div><span>Calinski-Harabasz</span><strong>{result.metrics.calinski_harabasz?.toFixed(1) ?? "N/A"}</strong></div>
              <div><span>{tr("最小群体", "Min cluster")}</span><strong>{result.metrics.min_cluster_size}</strong></div>
              <div><span>{tr("种子一致性 ARI", "Seed agreement ARI")}</span><strong>{result.metrics.seed_agreement_mean.toFixed(3)}</strong></div>
              <div><span>PCA</span><strong>{(result.pca_cumulative_variance * 100).toFixed(1)}%</strong></div>
            </div>

            <div className="segmentation-visual-grid">
              <Panel
                title={tr("PCA 分群散点", "PCA cluster map")}
                eyebrow={`PCA ${result.pca_components}D`}
                className="segmentation-scatter-panel"
                evidenceTitle={tr("PCA 分群散点证据", "PCA cluster-map evidence")}
                evidenceTitleEn="PCA cluster-map evidence"
                evidenceIds={result.profiles.flatMap((profile) => profile.evidence_ids)}
                evidenceScope={tr("聚类运行成员、原始特征与分群结果", "Cluster members, raw features and segmentation output")}
                action={
                  <div className="cluster-legend-inline">
                    {result.profiles.map((profile, index) => (
                      <span key={profile.cluster_id}>
                        <i style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
                        {language === "zh" ? profile.name : profile.name_en}
                      </span>
                    ))}
                  </div>
                }
              >
                <Chart option={scatterOption} height={420} />
              </Panel>
              <Panel
                title={tr("群体规模", "Cluster size")}
                eyebrow="MEMBERSHIP"
                className="segmentation-size-panel"
                evidenceTitle={tr("群体规模证据", "Cluster-size evidence")}
                evidenceTitleEn="Cluster-size evidence"
                evidenceIds={result.profiles.flatMap((profile) => profile.evidence_ids)}
                evidenceScope={tr("各群体成员与规模统计", "Cluster membership and size calculation")}
              >
                <Chart option={sizeOption} height={330} />
                <div className="formula-line">
                  {tr("仅展示二维投影，不代表完整特征空间。", "The chart is a 2D projection, not the full feature space.")}
                </div>
              </Panel>
            </div>

            <Panel
              title={tr("客户分群与画像分析", "Customer Segmentation & Profiling")}
              eyebrow="CUSTOMER PROFILES"
              evidenceTitle={tr("客户分群与画像分析证据", "Customer segmentation and profiling evidence")}
              evidenceTitleEn="Customer segmentation and profiling evidence"
              evidenceIds={result.profiles.flatMap((profile) => profile.evidence_ids)}
              evidenceScope={tr("各群体客户原始记录与画像聚合", "Raw customer records and profile aggregates")}
            >
              <div className="cluster-profile-grid">
                {result.profiles.map((profile, index) => (
                  <article key={profile.cluster_id} className="cluster-profile-card">
                    <div className="cluster-profile-head">
                      <Badge tone={index === 0 ? "red" : "blue"}>
                        {tr(`客群 0${profile.cluster_id + 1}`, `Segment 0${profile.cluster_id + 1}`)}
                      </Badge>
                      <strong>{language === "zh" ? profile.name : profile.name_en}</strong>
                      <span>{profile.size} {tr("位客户", "customers")} · {profile.share_pct}%</span>
                    </div>
                    <div className="cluster-metrics">
                      <div><span>{tr("收入贡献", "Revenue")}</span><strong>{formatMoney(profile.revenue, true)}</strong></div>
                      <div><span>{tr("月均订单", "Monthly orders")}</span><strong>{formatNumber(profile.monthly_orders, 1)}</strong></div>
                      <div><span>{tr("复购率", "Repurchase")}</span><strong>{profile.repurchase_rate.toFixed(1)}%</strong></div>
                      <div><span>{tr("满意度", "Satisfaction")}</span><strong>{profile.satisfaction.toFixed(2)}</strong></div>
                      <div><span>{tr("支付意愿", "WTP")}</span><strong>{profile.wtp_standard ? formatMoney(profile.wtp_standard) : "N/A"}</strong></div>
                      <div><span>{tr("主要产品", "Top product")}</span><strong>{productName(profile.top_product ?? "", language)}</strong></div>
                    </div>
                    <div className="cluster-profile-basis">
                      <span>{tr("命名依据", "Naming basis")}</span>
                      {profile.naming_basis.slice(0, 3).map((basis) => (
                        <em
                          key={basis.feature}
                          className={basis.direction === "high" ? "basis-high" : "basis-low"}
                        >
                          {language === "zh" ? basis.label : basis.label_en}
                          {" "}
                          {basis.z_score > 0 ? "+" : ""}
                          {basis.z_score.toFixed(2)}σ
                        </em>
                      ))}
                    </div>
                    <div className="cluster-profile-analysis">
                      <div>
                        <span>{tr("客户特点", "Customer traits")}</span>
                        <p>{profile.profile_analysis.traits[language]}</p>
                      </div>
                      <div>
                        <span>{tr("需求痛点", "Pain points")}</span>
                        <p>{profile.profile_analysis.pain_points[language]}</p>
                      </div>
                      <div>
                        <span>{tr("消费频率", "Purchase frequency")}</span>
                        <p>{profile.profile_analysis.frequency[language]}</p>
                      </div>
                      <div>
                        <span>{tr("消费场景", "Use scenario")}</span>
                        <p>{profile.profile_analysis.scenario[language]}</p>
                      </div>
                      <div className="analysis-wide">
                        <span>{tr("商业启示", "Business implication")}</span>
                        <p>{profile.profile_analysis.business_implication[language]}</p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </Panel>

            <Panel
              title={tr(`原始问卷样本（${surveyTotal}）`, `Raw survey sample (${surveyTotal})`)}
              eyebrow={`${surveyTotal} RESPONSES`}
              className={`collapse-panel survey-panel ${surveyOpen ? "open" : "collapsed"}`}
              evidenceTitle={tr("原始问卷样本证据", "Raw survey evidence")}
              evidenceTitleEn="Raw survey evidence"
              evidenceIds={result.profiles.flatMap((profile) => profile.evidence_ids)}
              evidenceScope={tr("当前聚类样本对应的客户记录与问卷导出", "Customer records and survey exports for this clustering sample")}
              action={
                <button
                  type="button"
                  className="collapse-toggle"
                  aria-expanded={surveyOpen}
                  onClick={() => setSurveyOpen((value) => !value)}
                >
                  {surveyOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  {surveyOpen ? tr("收起", "Collapse") : tr("展开样本", "Show sample")}
                </button>
              }
            >
              {surveyOpen && (
                <>
                  <div className="analysis-actions survey-export-actions">
                    <a className="button button-secondary" href={`/api/export/surveys?${exportParams()}`} download>
                      <Download size={13} /> {tr("问卷 CSV", "Survey CSV")}
                    </a>
                    <a className="button button-secondary" href={`/api/export/reviews?${exportParams()}`} download>
                      <Download size={13} /> {tr("评价 CSV", "Reviews CSV")}
                    </a>
                    <a className="button button-secondary" href={`/api/export/customers?${exportParams()}`} download>
                      <Download size={13} /> {tr("经营数据 CSV", "Operations CSV")}
                    </a>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>ID</th><th>{tr("客群", "Audience")}</th><th>{tr("语言", "Language")}</th>
                          <th>{tr("价格重要性", "Price importance")}</th>
                          <th>{tr("时效重要性", "Speed importance")}</th>
                          <th>{tr("开放回答", "Open answer")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {surveys.map((survey) => (
                          <tr key={String(survey.respondent_id)}>
                            <td><code>{String(survey.respondent_id)}</code></td>
                            <td>{customerTypeNameForCountry(String(survey.customer_type), country, language)}</td>
                            <td>{String(survey.language)}</td>
                            <td>{Number(survey.price_importance).toFixed(2)}</td>
                            <td>{Number(survey.speed_importance).toFixed(2)}</td>
                            <td>{language === "zh" ? String(survey.translated_text) : String(survey.open_text)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}

