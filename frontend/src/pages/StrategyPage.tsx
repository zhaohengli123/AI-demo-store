import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Check,
  Clipboard,
  Download,
  Edit3,
  LoaderCircle,
  Save,
  Sparkles,
  X
} from "lucide-react";
import { api, ApiError } from "../api";
import {
  countryName,
  customerTypeNameForCountry,
  formatMoney,
  formatPercent,
  nowLabel
} from "../format";
import { useLanguage } from "../language";
import type {
  CustomerType,
  StrategyCandidate,
  StrategyCandidateAnalysis,
  StrategyDraft
} from "../types";
import {
  Badge,
  CHART_COLORS,
  Chart,
  ErrorBlock,
  EvidencePanelButton,
  LoadingBlock,
  ModeBadge,
  PageHeader,
  Panel
} from "../ui";

export default function StrategyPage({
  country,
  customerType,
  months,
  analysisRunId,
  onCustomerTypeChange,
  aiConfigured,
  aiModel,
  
}: {
  country: string;
  customerType: CustomerType;
  months: number;
  analysisRunId: string | null;
  onCustomerTypeChange: (type: CustomerType) => void;
  aiConfigured: boolean;
  aiModel: string | null;
}) {
  const { language, tr } = useLanguage();
  const [draft, setDraft] = useState<StrategyDraft | null>(null);
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [editing, setEditing] = useState(false);
  const [summary, setSummary] = useState("");
  const [toast, setToast] = useState("");
  const [saved, setSaved] = useState(false);
  const requestSequence = useRef(0);
  const candidateSequence = useRef(0);
  const [candidateAnalysis, setCandidateAnalysis] =
    useState<StrategyCandidateAnalysis | null>(null);
  const [candidateInputs, setCandidateInputs] = useState({
    baseline_conversion: 0.1,
    discount_pct: 0.08,
    marketing_budget: 10000,
    fixed_cost: 3000,
    unit_cost_ratio: 0.66
  });

  const loadDraft = () => {
    const sequence = ++requestSequence.current;
    setError("");
    setGenerationError("");
    setGenerating(false);
    setDraft(null);
    api
      .strategyDraft(country, customerType, language, months, analysisRunId)
      .then((result) => {
        if (sequence !== requestSequence.current) return;
        const next = result as StrategyDraft;
        setDraft(next);
        setCandidateAnalysis(next.candidate_analysis ?? null);
        setSummary(next.executive_summary);
      })
      .catch((err) => {
        if (sequence === requestSequence.current) setError(err.message);
      });
  };

  useEffect(() => {
    loadDraft();
    return () => {
      requestSequence.current += 1;
    };
  }, [country, customerType, language, months, analysisRunId]);

  useEffect(() => {
    if (!draft) return;
    const sequence = ++candidateSequence.current;
    const timer = window.setTimeout(() => {
      api
        .strategyCandidates({
          country,
          customer_type: customerType,
          months,
          run_id: analysisRunId,
          ...candidateInputs
        })
        .then((result) => {
          if (sequence === candidateSequence.current) {
            setCandidateAnalysis(result as StrategyCandidateAnalysis);
          }
        })
        .catch(() => {
          if (sequence === candidateSequence.current) {
            setCandidateAnalysis(null);
          }
        });
    }, 260);
    return () => window.clearTimeout(timer);
  }, [country, customerType, months, candidateInputs, draft?.mode]);

  const candidateOption = useMemo(() => {
    if (!candidateAnalysis) return {};
    return {
      color: [CHART_COLORS[1], CHART_COLORS[0]],
      grid: { top: 32, right: 46, bottom: 28, left: 48 },
      tooltip: { trigger: "axis" },
      legend: {
        top: 0,
        left: "center",
        itemWidth: 8,
        itemHeight: 8,
        itemGap: 12,
        textStyle: { fontSize: 10 }
      },
      xAxis: {
        type: "category",
        data: candidateAnalysis.candidates.map((item) =>
          language === "zh" ? item.name : item.name_en
        ),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dfe3e7" } },
        axisLabel: { color: "#5e656d", fontSize: 9 }
      },
      yAxis: [
        {
          type: "value",
          name: tr("增量贡献", "Incremental profit"),
          splitLine: { lineStyle: { color: "#edf0f2" } },
          axisLabel: {
            color: "#7a8089",
            formatter: (value: number) => `${(value / 1000).toFixed(0)}k`
          }
        },
        {
          type: "value",
          name: "ROI",
          splitLine: { show: false },
          axisLabel: {
            color: "#7a8089",
            formatter: (value: number) => `${(value * 100).toFixed(0)}%`
          }
        }
      ],
      series: [
        {
          name: tr("增量贡献利润", "Incremental profit"),
          type: "bar",
          barWidth: 26,
          itemStyle: { borderRadius: [4, 4, 0, 0] },
          data: candidateAnalysis.candidates.map((item) => item.incremental_contribution)
        },
        {
          name: "ROI",
          type: "line",
          yAxisIndex: 1,
          symbolSize: 7,
          data: candidateAnalysis.candidates.map((item) => item.roi ?? 0)
        }
      ]
    };
  }, [candidateAnalysis, language, tr]);

  const generateLive = async () => {
    const sequence = ++requestSequence.current;
    setGenerating(true);
    setGenerationError("");
    try {
      const result = (await api.generateStrategy(country, customerType, language, months, analysisRunId)) as StrategyDraft;
      if (sequence !== requestSequence.current) return;
      setDraft(result);
      setCandidateAnalysis(result.candidate_analysis ?? null);
      setSummary(result.executive_summary);
      setToast(tr("实时 AI 策略已生成并通过结构校验", "Live AI strategy generated and validated"));
    } catch (err) {
      if (sequence !== requestSequence.current) return;
      setGenerationError(
        err instanceof ApiError
          ? `${err.message}${err.code ? ` · ${err.code}` : ""}`
          : (err as Error).message
      );
    } finally {
      if (sequence === requestSequence.current) setGenerating(false);
    }
  };

  const saveStrategy = () => {
    if (!draft) return;
    localStorage.setItem(
      `sf-strategy-${country}-${customerType}`,
      JSON.stringify({ ...draft, executive_summary: summary, saved_at: nowLabel() })
    );
    setSaved(true);
    setToast(tr("策略草稿已保存到本机浏览器", "Strategy draft saved in this browser"));
  };

  const copyStrategy = async () => {
    if (!draft) return;
    const markdown = strategyToMarkdown({ ...draft, executive_summary: summary }, language);
    await navigator.clipboard.writeText(markdown);
    setToast(tr("策略简报已复制为 Markdown", "Strategy brief copied as Markdown"));
  };

  const downloadStrategy = () => {
    if (!draft) return;
    const markdown = strategyToMarkdown({ ...draft, executive_summary: summary }, language);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `SF_${country}_${customerType}_strategy.md`;
    link.click();
    URL.revokeObjectURL(url);
    setToast(tr("Markdown 策略文件已下载", "Markdown strategy file downloaded"));
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (error) return <ErrorBlock message={error} onRetry={loadDraft} />;
  if (!draft) return <LoadingBlock label={tr("正在组装客户画像、反馈和证据上下文", "Assembling persona, feedback and evidence context")} />;
  const claimEvidenceIds = draft.claims.flatMap((claim) => claim.evidence_ids);
  const strategyEvidenceIds = draft.evidence.map((item) => item.evidence_id);
  const candidateEvidenceIds =
    (candidateAnalysis ?? draft.candidate_analysis)?.candidates.flatMap(
      (candidate) => candidate.evidence_ids
    ) ?? [];
  const recommendedCandidates =
    (candidateAnalysis ?? draft.candidate_analysis)?.candidates.filter(
      (candidate) => candidate.status === "recommended"
    ) ?? [];

  return (
    <div className="page-stack page-enter">
      <PageHeader
        eyebrow="MARKETING STRATEGY / 03"
        title={tr("营销建议", "Marketing Strategy")}
        description={tr("以当前市场和客群为上下文，把客户痛点转为 STP、4P、预算、KPI 与实验方案。", "Turn the selected market and customer pain points into STP, 4P, budget, KPIs and an experiment plan.")}
        badges={
          <>
            <ModeBadge mode={draft.mode} />
            <Badge tone="amber" dot>{tr("经营与反馈为模拟数据", "Operations and feedback are simulated")}</Badge>
            <Badge tone="blue" dot>{months}{tr("个月", " months")}</Badge>
            {analysisRunId && <Badge tone="purple" dot>Run ID {analysisRunId.slice(-8)}</Badge>}
            <Badge tone={aiConfigured ? "green" : "neutral"} dot>
              {aiConfigured ? tr(`实时模型：${aiModel}`, `Live model: ${aiModel}`) : tr("实时 AI 未配置", "Live AI not configured")}
            </Badge>
          </>
        }
      />

      <Panel className="strategy-context-strip">
        <div className="context-cell">
          <span>{tr("目标市场", "Target market")}</span>
          <strong>{countryName(country, language)}</strong>
        </div>
        <div className="context-cell">
          <span>{tr("营销目标", "Marketing objective")}</span>
          <strong>{tr("提升新客转化与复购", "Improve acquisition and repurchase")}</strong>
        </div>
        <div className="context-cell">
          <span>{tr("数据窗口", "Data window")}</span>
          <strong>{months}{tr(" 个月", " months")}</strong>
        </div>
        <label className="context-select">
          <span>{tr("目标客群", "Target audience")}</span>
          <select
            value={customerType}
            onChange={(event) => onCustomerTypeChange(event.target.value as CustomerType)}
          >
            <option value="local_seller">{customerTypeNameForCountry("local_seller", country, language)}</option>
            <option value="china_seller">{customerTypeNameForCountry("china_seller", country, language)}</option>
            <option value="individual">{customerTypeNameForCountry("individual", country, language)}</option>
          </select>
        </label>
        <div className="context-actions">
          <button
            className="button button-primary"
            onClick={generateLive}
            disabled={!aiConfigured || generating}
            title={!aiConfigured ? tr("在 .env 配置 LLM_API_KEY 后启用", "Configure LLM_API_KEY in .env to enable") : tr("调用后端大模型生成策略", "Call the backend model to generate a strategy")}
          >
            {generating ? <LoaderCircle className="spin" size={15} /> : <Sparkles size={15} />}
            {generating ? tr("实时生成中…", "Generating…") : tr("运行实时 AI", "Run live AI")}
          </button>
          <button className="button button-secondary" onClick={loadDraft} disabled={generating}>
            {tr("恢复规则草稿", "Restore rule draft")}
          </button>
        </div>
      </Panel>

      {!aiConfigured && (
        <div className="honesty-banner">
          <Bot size={18} />
          <div>
            <strong>{tr("当前展示的是规则草稿，不是实时 AI 输出", "Current output is a rule draft, not live AI")}</strong>
            <p>{tr("在项目根目录 `.env` 中配置 `LLM_API_KEY`、`LLM_BASE_URL` 与 `LLM_MODEL` 后重启后端，即可启用实时生成和证据校验。", "Configure LLM_API_KEY, LLM_BASE_URL and LLM_MODEL in .env, then restart the backend to enable live generation and evidence validation.")}</p>
          </div>
        </div>
      )}

      {generationError && (
        <div className="inline-error-banner">
          <strong>{tr("实时 AI 调用失败", "Live AI request failed")}</strong>
          <span>{generationError}</span>
          <button className="text-link" onClick={generateLive} disabled={generating}>{tr("重试", "Retry")}</button>
        </div>
      )}

      <div className="strategy-title-row">
        <div>
          <div className="eyebrow">RECOMMENDED GO-TO-MARKET</div>
          <h2>{draft.headline}</h2>
          <p>{draft.disclaimer}</p>
        </div>
        <div className="strategy-actions">
          <EvidencePanelButton
            title={tr("推荐市场进入策略证据", "Recommended go-to-market evidence")}
            titleEn="Recommended go-to-market evidence"
            ids={strategyEvidenceIds.length ? strategyEvidenceIds : claimEvidenceIds}
            scope={tr("当前市场、客群、客户经营与反馈上下文", "Current market, audience, customer operations and feedback context")}
          />
          <button className="button button-secondary" onClick={saveStrategy}>
            {saved ? <Check size={15} /> : <Save size={15} />}
            {saved ? tr("已保存", "Saved") : tr("保存草稿", "Save draft")}
          </button>
          <button className="button button-secondary" onClick={copyStrategy}>
            <Clipboard size={15} /> {tr("复制", "Copy")}
          </button>
          <button className="button button-secondary" onClick={downloadStrategy}>
            <Download size={15} /> {tr("导出", "Export")}
          </button>
        </div>
      </div>

      <Panel
        title={tr("执行摘要", "Executive summary")}
        eyebrow="EXECUTIVE SUMMARY"
        evidenceTitle={tr("执行摘要证据", "Executive-summary evidence")}
        evidenceTitleEn="Executive-summary evidence"
        evidenceIds={claimEvidenceIds}
        evidenceScope={tr("执行摘要引用的客户经营与反馈证据", "Customer operations and feedback evidence cited by the summary")}
        action={
          <button className="text-link" onClick={() => setEditing((value) => !value)}>
            {editing ? <><X size={13} /> {tr("完成编辑", "Done")}</> : <><Edit3 size={13} /> {tr("编辑", "Edit")}</>}
          </button>
        }
      >
        {editing ? (
          <textarea
            className="strategy-summary-editor"
            value={summary}
            onChange={(event) => {
              setSummary(event.target.value);
              setSaved(false);
            }}
            rows={5}
          />
        ) : (
          <p className="strategy-summary">{summary}</p>
        )}
      </Panel>

      <Panel
        title={tr("三类策略候选与经济测算", "Three strategy candidates and economics")}
        eyebrow="PRICING · LOCALIZATION · EXPANSION"
        evidenceTitle={tr("策略候选与经济测算证据", "Strategy-candidate evidence")}
        evidenceTitleEn="Strategy-candidate evidence"
        evidenceIds={candidateEvidenceIds}
        evidenceScope={tr("候选策略的客户样本、反馈与模拟经济参数", "Customer sample, feedback and simulated economics for each candidate")}
        action={
          <Badge tone="amber">
            {tr("模拟假设 · 非已实现收益", "Simulated assumptions · not realized")}
          </Badge>
        }
      >
        <div className="strategy-econ-controls">
          <label>
            <span>{tr("基准转化率", "Baseline conversion")}</span>
            <strong>{formatPercent(candidateInputs.baseline_conversion, 1, true)}</strong>
            <input
              type="range"
              min={0.02}
              max={0.3}
              step={0.005}
              value={candidateInputs.baseline_conversion}
              onChange={(event) =>
                setCandidateInputs((current) => ({
                  ...current,
                  baseline_conversion: Number(event.target.value)
                }))
              }
            />
          </label>
          <label>
            <span>{tr("优惠比例", "Discount")}</span>
            <strong>{formatPercent(candidateInputs.discount_pct, 1, true)}</strong>
            <input
              type="range"
              min={0}
              max={0.25}
              step={0.005}
              value={candidateInputs.discount_pct}
              onChange={(event) =>
                setCandidateInputs((current) => ({
                  ...current,
                  discount_pct: Number(event.target.value)
                }))
              }
            />
          </label>
          <label>
            <span>{tr("营销预算", "Marketing budget")}</span>
            <strong>{formatMoney(candidateInputs.marketing_budget)}</strong>
            <input
              type="range"
              min={0}
              max={120000}
              step={5000}
              value={candidateInputs.marketing_budget}
              onChange={(event) =>
                setCandidateInputs((current) => ({
                  ...current,
                  marketing_budget: Number(event.target.value)
                }))
              }
            />
          </label>
          <label>
            <span>{tr("固定投入", "Fixed cost")}</span>
            <strong>{formatMoney(candidateInputs.fixed_cost)}</strong>
            <input
              type="range"
              min={0}
              max={60000}
              step={1000}
              value={candidateInputs.fixed_cost}
              onChange={(event) =>
                setCandidateInputs((current) => ({
                  ...current,
                  fixed_cost: Number(event.target.value)
                }))
              }
            />
          </label>
          <label>
            <span>{tr("变动成本率", "Variable cost ratio")}</span>
            <strong>{formatPercent(candidateInputs.unit_cost_ratio, 1, true)}</strong>
            <input
              type="range"
              min={0.4}
              max={0.9}
              step={0.01}
              value={candidateInputs.unit_cost_ratio}
              onChange={(event) =>
                setCandidateInputs((current) => ({
                  ...current,
                  unit_cost_ratio: Number(event.target.value)
                }))
              }
            />
          </label>
        </div>

        {candidateAnalysis ? (
          <>
            <div className="grid-6-6 strategy-econ-grid">
              <Chart option={candidateOption} height={280} />
              <div className="candidate-list">
                {candidateAnalysis.candidates.map((candidate) => (
                  <article
                    key={candidate.candidate_id}
                    className={`candidate-card candidate-${candidate.status}`}
                  >
                    <div className="candidate-card-head">
                      <Badge
                        tone={
                          candidate.status === "recommended"
                            ? "green"
                            : candidate.status === "break_even"
                              ? "amber"
                              : "red"
                        }
                      >
                        {candidate.status === "recommended"
                          ? tr("推荐", "Recommended")
                          : candidate.status === "break_even"
                            ? tr("接近盈亏平衡", "Near break-even")
                            : tr("当前不推荐", "Not recommended")}
                      </Badge>
                      <strong>
                        {language === "zh" ? candidate.name : candidate.name_en}
                      </strong>
                      <span>{tr("转化", "Conversion")} {formatPercent(candidate.p0, 1, true)} → {formatPercent(candidate.p1, 1, true)}</span>
                    </div>
                    <p>{candidate.action}</p>
                    <div className="candidate-metrics">
                      <div><span>{tr("增量订单", "Incremental orders")}</span><strong>{candidate.incremental_orders}</strong></div>
                      <div><span>{tr("增量贡献", "Incremental contribution")}</span><strong>{formatMoney(candidate.incremental_contribution)}</strong></div>
                      <div><span>ROI</span><strong>{candidate.roi === null ? "N/A" : formatPercent(candidate.roi, 1, true)}</strong></div>
                      <div><span>CAC</span><strong>{candidate.cac === null ? "N/A" : formatMoney(candidate.cac)}</strong></div>
                    </div>
                    <div className="candidate-risk">{candidate.risk}</div>
                  </article>
                ))}
              </div>
            </div>
            <div className="data-note-bar">
              <strong>{tr("计算口径", "Methodology")}</strong>
              <span>{candidateAnalysis.disclaimer}</span>
              <span>{tr("成交价已扣除优惠，营销投入与固定投入分别列示。", "Discount is already reflected in transaction price; marketing and fixed investment are shown separately.")}</span>
            </div>
          </>
        ) : (
          <LoadingBlock label={tr("正在测算策略候选", "Calculating strategy candidates")} />
        )}
      </Panel>

      {recommendedCandidates.map((candidate, index) => {
        const story = buildStrategyStory(candidate, draft, language);
        return (
          <Panel
            key={candidate.candidate_id}
            title={tr(
              `推荐策略 0${index + 1} · ${candidate.name}`,
              `Recommended strategy 0${index + 1} · ${candidate.name_en}`
            )}
            eyebrow="RECOMMENDED STRATEGY / QUALITATIVE DETAIL"
            className="recommended-strategy-panel"
            action={<Badge tone="green">{tr("推荐", "Recommended")}</Badge>}
            evidenceTitle={tr(`${candidate.name}策略证据`, `${candidate.name_en} strategy evidence`)}
            evidenceTitleEn={`${candidate.name_en} strategy evidence`}
            evidenceIds={candidate.evidence_ids}
            evidenceScope={tr("该推荐策略对应的客户、经营与反馈证据", "Customer, operating and feedback evidence for this recommended strategy")}
          >
            <div className="recommended-strategy-lead">
              <span>{tr("策略判断", "Strategic readout")}</span>
              <p>{story.rationale}</p>
            </div>
            <div className="recommended-strategy-grid">
              <article><span>{tr("目标客户", "Target customers")}</span><p>{story.target}</p></article>
              <article><span>{tr("核心定位", "Core positioning")}</span><p>{story.positioning}</p></article>
              <article><span>{tr("产品与价格动作", "Product and pricing")}</span><p>{story.offer}</p></article>
              <article><span>{tr("渠道与传播", "Channel and communication")}</span><p>{story.channels}</p></article>
            </div>
            {candidate.candidate_id === "localized" && (
              <div className="recommended-copy-strip">
                <div><span>EN</span><p>{draft.localized_copy.en}</p></div>
                <div><span>BM</span><p>{draft.localized_copy.ms}</p></div>
              </div>
            )}
            <div className="recommended-strategy-boundary">
              <strong>{tr("执行边界", "Execution boundary")}</strong>
              <p>{story.risk}</p>
            </div>
          </Panel>
        );
      })}

      <Panel
        title={tr("推荐策略 A/B Test 设计", "A/B test for recommended strategies")}
        eyebrow="VALIDATE BEFORE SCALE"
        className="recommended-ab-panel"
        evidenceTitle={tr("推荐策略 A/B Test 证据", "Recommended strategy A/B test evidence")}
        evidenceTitleEn="Recommended strategy A/B test evidence"
        evidenceIds={recommendedCandidates.flatMap((candidate) => candidate.evidence_ids)}
        evidenceScope={tr("推荐策略假设、客户样本与验证指标", "Recommended-strategy hypotheses, customer sample and validation metrics")}
      >
        <div className="recommended-ab-hypothesis">
          <span>{tr("核心待验证假设", "Core hypothesis")}</span>
          <p>{draft.ab_test.hypothesis}</p>
        </div>
        <div className="recommended-ab-compare">
          <article>
            <span>CONTROL</span>
            <strong>{tr("对照组", "Control")}</strong>
            <p>{draft.ab_test.control}</p>
          </article>
          <article className="variant">
            <span>VARIANT</span>
            <strong>{tr("实验组", "Variant")}</strong>
            <p>{draft.ab_test.variant}</p>
          </article>
        </div>
        <div className="recommended-ab-meta">
          <div><span>{tr("核心指标", "Primary metric")}</span><strong>{draft.ab_test.metric}</strong></div>
          <div><span>{tr("最短实验周期", "Minimum duration")}</span><strong>{draft.ab_test.minimum_duration}</strong></div>
          {draft.ab_test.sample_size_per_group && (
            <div><span>{tr("每组样本", "Sample per group")}</span><strong>{draft.ab_test.sample_size_per_group}</strong></div>
          )}
        </div>
        <div className="recommended-ab-guardrails">
          <strong>{tr("同时观察", "Guardrails")}</strong>
          <span>{draft.kpis.slice(0, 3).map((kpi) => kpi.name).join(" · ")}</span>
        </div>
      </Panel>


      {toast && <div className="toast"><Check size={15} /> {toast}</div>}
    </div>
  );
}

function buildStrategyStory(
  candidate: StrategyCandidate,
  draft: StrategyDraft,
  language: "zh" | "en"
) {
  const isZh = language === "zh";
  const topChannels = draft.channels
    .slice(0, 2)
    .map((channel) =>
      isZh
        ? `${channel.channel}：${channel.purpose}`
        : `${channel.channel}: ${channel.purpose}`
    )
    .join("；");
  const risk = [candidate.risk, draft.risks[0]].filter(Boolean).join(isZh ? "；" : "; ");

  if (candidate.candidate_id === "localized") {
    return {
      rationale: isZh
        ? `该策略不依赖单纯降价，而是以“${draft.stp.positioning}”建立清晰差异化。它更适合先改善目标客户对服务确定性和价值表达的理解，再验证转化与复购是否同步提升。`
        : `This strategy avoids competing on discounts alone and uses "${draft.stp.positioning}" to establish a clear differentiation. It should first improve target-customer understanding of service certainty and value, then test conversion and repurchase together.`,
      target: draft.stp.targeting,
      positioning: draft.stp.positioning,
      offer: isZh
        ? `${draft.four_p.product}。价格上采用${draft.four_p.price}`
        : `${draft.four_p.product}. Pricing approach: ${draft.four_p.price}`,
      channels: topChannels,
      risk
    };
  }

  if (candidate.candidate_id === "expansion") {
    return {
      rationale: isZh
        ? `该策略通过行业社群、平台商家和合作伙伴扩大高质量触达，重点是找到具有相似物流需求的客户集群，而不是单纯扩大曝光量。`
        : `This strategy expands high-quality reach through industry communities, marketplace sellers and partners. The focus is finding customer clusters with similar logistics needs rather than simply increasing exposure.`,
      target: draft.stp.segmentation,
      positioning: draft.stp.positioning,
      offer: isZh
        ? `以${draft.four_p.product}承接核心场景，并通过${draft.four_p.price}控制获客质量。`
        : `Use ${draft.four_p.product} for the core use case while ${draft.four_p.price} protects acquisition quality.`,
      channels: topChannels,
      risk
    };
  }

  return {
    rationale: isZh
      ? `该策略以价格和权益调整改善转化，但必须验证优惠是否带来净增量贡献，而不是仅发生原价订单的转移。`
      : `This strategy improves conversion through pricing and incentives, but must prove incremental contribution rather than merely shifting existing full-price orders.`,
    target: draft.stp.targeting,
    positioning: draft.stp.positioning,
    offer: isZh
      ? `${draft.four_p.product}；${draft.four_p.price}`
      : `${draft.four_p.product}; ${draft.four_p.price}`,
    channels: topChannels,
    risk
  };
}

function strategyToMarkdown(strategy: StrategyDraft, language: "zh" | "en"): string {
  const labels = language === "zh"
    ? {
        mode: "生成模式", time: "生成时间", model: "模型", summary: "执行摘要",
        segment: "细分", target: "目标", position: "定位", local: "本土化传播",
        kpi: "KPI", assumption: "假设", metric: "指标", risks: "风险",
        evidence: "证据", noCitation: "无引用"
      }
    : {
        mode: "Mode", time: "Generated at", model: "Model", summary: "Executive summary",
        segment: "Segmentation", target: "Targeting", position: "Positioning", local: "Localized creative",
        kpi: "KPI", assumption: "Hypothesis", metric: "Metric", risks: "Risks",
        evidence: "Evidence", noCitation: "no citation"
      };
  return `# ${strategy.headline}

- ${labels.mode}: ${strategy.mode_label}
- ${labels.time}: ${strategy.generated_at}
${strategy.model ? `- ${labels.model}: ${strategy.model}\n` : ""}
## ${labels.summary}
${strategy.executive_summary}

## STP
- ${labels.segment}: ${strategy.stp.segmentation}
- ${labels.target}: ${strategy.stp.targeting}
- ${labels.position}: ${strategy.stp.positioning}

## 4P
- Product：${strategy.four_p.product}
- Price：${strategy.four_p.price}
- Place：${strategy.four_p.place}
- Promotion：${strategy.four_p.promotion}

## ${labels.local}
- EN：${strategy.localized_copy.en}
- BM：${strategy.localized_copy.ms}

## ${labels.kpi}
${strategy.kpis.map((item) => `- ${item.name}：${item.target}（${item.method}）`).join("\n")}

## A/B Test
- ${labels.assumption}: ${strategy.ab_test.hypothesis}
- Control：${strategy.ab_test.control}
- Variant：${strategy.ab_test.variant}
- ${labels.metric}: ${strategy.ab_test.metric}

## ${labels.risks}
${strategy.risks.map((item) => `- ${item}`).join("\n")}

## ${labels.evidence}
${strategy.claims.map((claim) => `- [${claim.type}] ${claim.text} · ${claim.evidence_ids.join(", ") || labels.noCitation}`).join("\n")}

> ${strategy.disclaimer}`;
}

