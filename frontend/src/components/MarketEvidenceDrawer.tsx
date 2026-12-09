import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Code2,
  Database,
  ExternalLink,
  LoaderCircle,
  X
} from "lucide-react";
import { api } from "../api";
import { countryName } from "../format";
import { useLanguage } from "../language";
import type { EvidenceRef } from "../types";
import { Badge, ModeBadge } from "../ui";

export type MarketEvidenceCategoryKey =
  | "conclusion"
  | "trend"
  | "priority"
  | "gap"
  | "coverage"
  | "risk";

export interface MarketEvidenceCategory {
  key: MarketEvidenceCategoryKey;
  label: string;
  labelEn: string;
  summary: string;
  summaryEn: string;
  evidenceIds: string[];
  contextLabel?: string;
  contextLabelEn?: string;
}

export function dedupeEvidenceIds(ids: Array<string | null | undefined>): string[] {
  return [...new Set(ids.filter((id): id is string => Boolean(id)))];
}

export default function MarketEvidenceDrawer({
  open,
  categories,
  initialCategory,
  scopeLabel,
  onClose
}: {
  open: boolean;
  categories: MarketEvidenceCategory[];
  initialCategory?: MarketEvidenceCategoryKey;
  scopeLabel: string;
  onClose: () => void;
}) {
  const { language, tr } = useLanguage();
  const [activeCategory, setActiveCategory] =
    useState<MarketEvidenceCategoryKey | null>(initialCategory ?? null);
  const [items, setItems] = useState<Record<string, EvidenceRef>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const allIds = useMemo(
    () => dedupeEvidenceIds(categories.flatMap((category) => category.evidenceIds)),
    [categories]
  );
  const idsKey = allIds.join("|");

  useEffect(() => {
    if (open) setActiveCategory(initialCategory ?? null);
  }, [initialCategory, open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  useEffect(() => {
    setExpandedId(null);
    bodyRef.current?.scrollTo({ top: 0 });
  }, [activeCategory, scopeLabel]);

  useEffect(() => {
    if (!open || !allIds.length) {
      setLoading(false);
      return;
    }
    let active = true;
    setError("");
    setLoading(true);
    api
      .evidenceItems(allIds)
      .then((result) => {
        if (!active) return;
        const response = result as { items: EvidenceRef[] };
        setItems(
          Object.fromEntries(
            response.items.map((item) => [item.evidence_id, item])
          )
        );
      })
      .catch(async (err) => {
        // Older local runtimes may not expose the batch endpoint yet.
        const results = await Promise.allSettled(
          allIds.map((id) => api.evidenceItem(id))
        );
        if (!active) return;
        const fallbackItems = results
          .filter(
            (result): result is PromiseFulfilledResult<unknown> =>
              result.status === "fulfilled"
          )
          .map((result) => result.value as EvidenceRef);
        if (fallbackItems.length) {
          setItems(
            Object.fromEntries(
              fallbackItems.map((item) => [item.evidence_id, item])
            )
          );
        } else {
          setError((err as Error).message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, idsKey, reloadKey]);

  const category = activeCategory
    ? categories.find((item) => item.key === activeCategory)
    : undefined;
  const categoryLabel = category
    ? language === "zh"
      ? category.label
      : category.labelEn
    : "";
  const categoryHeading =
    /(?:证据|evidence)\s*$/i.test(categoryLabel)
      ? categoryLabel
      : language === "zh"
        ? `${categoryLabel}证据`
        : `${categoryLabel} evidence`;
  const categoryEvidence = category
    ? dedupeEvidenceIds(category.evidenceIds)
        .map((id) => items[id])
        .filter((item): item is EvidenceRef => Boolean(item))
    : [];

  const usageCategories = (evidenceId: string) =>
    categories.filter((item) => item.evidenceIds.includes(evidenceId));

  if (!open) return null;

  return (
    <div
      className="drawer-layer"
      role="dialog"
      aria-modal="true"
      aria-label={tr("市场分析证据", "Market evidence")}
    >
      <button
        className="drawer-scrim"
        onClick={onClose}
        aria-label={tr("关闭证据", "Close evidence")}
      />
      <aside className="evidence-drawer market-evidence-drawer">
        <div className="drawer-head">
          {category ? (
            <div className="market-evidence-page-title">
              {categories.length > 1 && (
                <button
                  className="icon-button"
                  onClick={() => {
                    setActiveCategory(null);
                    setExpandedId(null);
                  }}
                  aria-label={tr("返回分类", "Back to categories")}
                >
                  <ArrowLeft size={17} />
                </button>
              )}
              <div>
                <div className="eyebrow">EVIDENCE CATEGORY</div>
                <h2>{categoryHeading}</h2>
                <p className="market-evidence-context">
                  {language === "zh"
                    ? category.contextLabel ?? "市场洞察 / Executive Summary"
                    : category.contextLabelEn ?? "Market Insight / Executive Summary"}{" "}
                  ·{" "}
                  {dedupeEvidenceIds(category.evidenceIds).length}{" "}
                  {tr("条证据", "evidence items")}
                </p>
              </div>
            </div>
          ) : (
            <div>
              <div className="eyebrow">EXECUTIVE EVIDENCE</div>
              <h2>{tr("分析证据中心", "Analysis evidence center")}</h2>
              <p className="market-evidence-context">Market Insight / Executive Summary</p>
              <p className="market-evidence-scope">
                {scopeLabel} · {allIds.length} {tr("条去重证据", "unique evidence items")}
              </p>
            </div>
          )}
          <button className="icon-button" onClick={onClose} aria-label={tr("关闭", "Close")}>
            <X size={18} />
          </button>
        </div>

        {!category && (
          <div className="market-evidence-tabs" role="tablist">
            {categories.map((item) => (
              <button
                key={item.key}
                role="tab"
                aria-selected={activeCategory === item.key}
                className={activeCategory === item.key ? "active" : ""}
                onClick={() => setActiveCategory(item.key)}
              >
                <span>{language === "zh" ? item.label : item.labelEn}</span>
                <small>{dedupeEvidenceIds(item.evidenceIds).length}</small>
              </button>
            ))}
          </div>
        )}

        {category && (
        <div
          key={activeCategory}
          ref={bodyRef}
          className="drawer-body market-evidence-body market-evidence-page"
        >
          <div className="market-evidence-category-intro">
            <strong>{tr("证据明细", "Evidence detail")}</strong>
            <p>{language === "zh" ? category.summary : category.summaryEn}</p>
          </div>

          {error ? (
            <div className="market-evidence-error">
              <strong>{tr("证据加载失败", "Failed to load evidence")}</strong>
              <p>{error}</p>
              <button
                className="button button-secondary"
                onClick={() => setReloadKey((value) => value + 1)}
              >
                {tr("重新加载", "Retry")}
              </button>
            </div>
          ) : loading && !categoryEvidence.length ? (
            <div className="drawer-loading">
              <LoaderCircle className="spin" size={18} />
              {tr("正在加载引用证据", "Loading cited evidence")}
            </div>
          ) : categoryEvidence.length ? (
            <div className="market-evidence-list">
              {categoryEvidence.map((item) => {
                const expanded = expandedId === item.evidence_id;
                const uses = usageCategories(item.evidence_id);
                return (
                  <article
                    key={item.evidence_id}
                    className={`market-evidence-item ${expanded ? "expanded" : ""}`}
                  >
                    <button
                      className="market-evidence-summary"
                      aria-expanded={expanded}
                      onClick={() =>
                        setExpandedId(expanded ? null : item.evidence_id)
                      }
                    >
                      <div className="market-evidence-icon">
                        <Database size={15} />
                      </div>
                      <div className="market-evidence-copy">
                        <strong>{businessEvidenceName(item, language)}</strong>
                        <p className="market-evidence-prompt">
                          {businessEvidencePrompt(item, language)}
                        </p>
                        <div className="market-evidence-meta">
                          <span>{item.institution ?? item.source_name ?? tr("内部数据", "Internal data")}</span>
                          <span>{item.period ?? item.published_at ?? tr("时间未标注", "Period not specified")}</span>
                          <ModeBadge mode={item.data_type} />
                        </div>
                        {uses.length > 1 && (
                          <div className="market-evidence-uses">
                            {tr("同时用于", "Also used in")}:
                            {uses.map((use) => language === "zh" ? use.label : use.labelEn).join("、")}
                          </div>
                        )}
                      </div>
                      {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>

                    {expanded && (
                      <div className="market-evidence-detail">
                        <dl>
                          <div>
                            <dt>{tr("原始值", "Raw value")}</dt>
                            <dd>{item.value_text ? `${item.value_text} ${item.unit ?? ""}` : tr("见原始片段", "See excerpt")}</dd>
                          </div>
                          <div>
                            <dt>{tr("统计周期", "Period")}</dt>
                            <dd>{item.period ?? "—"}</dd>
                          </div>
                          <div>
                            <dt>{tr("统计口径", "Definition")}</dt>
                            <dd>{item.definition ?? "—"}</dd>
                          </div>
                          <div>
                            <dt>Source ID</dt>
                            <dd>{item.source_id ?? "—"}</dd>
                          </div>
                          <div>
                            <dt>{tr("计算公式", "Formula")}</dt>
                            <dd>{item.methodology?.formula ?? tr("原始公开数据，无二次计算。", "Public source value; no secondary calculation.")}</dd>
                          </div>
                          <div>
                            <dt>{tr("数据局限", "Limitations")}</dt>
                            <dd>{evidenceLimitation(item, language)}</dd>
                          </div>
                        </dl>

                        <div className="market-evidence-raw">
                          <span>{tr("原始数据 / 证据片段", "Raw data / evidence excerpt")}</span>
                          <p>{item.excerpt || tr("无原始片段", "No excerpt available")}</p>
                        </div>

                        {item.methodology?.steps?.length ? (
                          <div className="market-evidence-steps">
                            <span>{tr("计算过程", "Calculation steps")}</span>
                            <ol>
                              {item.methodology.steps.map((step) => (
                                <li key={step}>{step}</li>
                              ))}
                            </ol>
                          </div>
                        ) : null}

                        {item.related_records?.length ? (
                          <details className="market-evidence-records">
                            <summary>
                              {tr("查看原始数据与中间结果", "View raw data and intermediate results")}
                              <span>{item.related_records.length}</span>
                            </summary>
                            <pre>{JSON.stringify(item.related_records.slice(0, 20), null, 2)}</pre>
                          </details>
                        ) : null}

                        <div className="market-evidence-actions">
                          {item.source_url && item.data_type !== "simulated" && (
                            <a
                              className="button button-primary"
                              href={item.source_url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {tr("打开原始来源", "Open original source")}
                              <ExternalLink size={13} />
                            </a>
                          )}
                          <a
                            className="button button-secondary"
                            href={`/api/code/${item.code_key ?? "analytics"}`}
                            download
                          >
                            <Code2 size={13} />
                            {tr("查看实际分析代码", "View analysis code")}
                          </a>
                        </div>
                        <div className="market-evidence-trace">
                          <Badge>{tr("后台追溯标识", "Trace ID")}</Badge>
                          <code>{item.evidence_id}</code>
                          <span>Source ID · {item.source_id ?? "N/A"}</span>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="market-evidence-empty">
              {tr("当前分类暂无可用证据。", "No evidence is available for this category.")}
            </div>
          )}
        </div>
        )}
      </aside>
    </div>
  );
}

function businessEvidenceName(item: EvidenceRef, language: "zh" | "en") {
  const market = item.country_code
    ? countryName(item.country_code, language)
    : language === "zh"
      ? "三国样本"
      : "Three-market sample";
  const names: Record<string, { zh: string; en: string }> = {
    logistics_market_bn: { zh: `${market}物流市场规模`, en: `${market} logistics market size` },
    logistics_growth: { zh: `${market}物流市场增长率`, en: `${market} logistics market growth` },
    ecommerce_gmv_bn: { zh: `${market}电商市场规模`, en: `${market} e-commerce market size` },
    ecommerce_growth: { zh: `${market}电商市场增长率`, en: `${market} e-commerce market growth` },
    cross_border_bn: { zh: `${market}跨境贸易物流规模`, en: `${market} cross-border trade logistics size` },
    gdp_usd: { zh: `${market}国内生产总值`, en: `${market} GDP` },
    trade_pct_gdp: { zh: `${market}贸易开放度`, en: `${market} trade openness` },
    competition_intensity: { zh: `${market}市场竞争强度`, en: `${market} competition intensity` },
    readiness: { zh: `${market}物流基础设施水平`, en: `${market} logistics infrastructure` },
    satisfaction: { zh: `${market}客户满意度`, en: `${market} customer satisfaction` },
    sf_revenue_m_usd: { zh: `${market}模拟经营收入`, en: `${market} simulated operating revenue` },
    sf_orders_k: { zh: `${market}模拟订单量`, en: `${market} simulated order volume` },
    customers: { zh: `${market}模拟客户数量`, en: `${market} simulated customer count` },
    capability_scope: { zh: "顺丰国际公开服务能力范围", en: "SF International public capability scope" },
    country_opportunity_score: { zh: `${market}国家机会评价模型`, en: `${market} opportunity model` },
    tam_sam_som: { zh: `${market} TAM / SAM / SOM 情景测算`, en: `${market} TAM / SAM / SOM model` },
    sf_market_presence: { zh: `${market}模拟客户经营布局`, en: `${market} simulated customer footprint` },
    global_country_ranking: { zh: "三国市场优先级评价模型", en: "Three-market priority model" },
    global_voc_summary: { zh: "三国客户负面反馈主题统计", en: "Three-market negative-feedback topic summary" },
    market_voc_summary: { zh: `${market}客户负面反馈主题统计`, en: `${market} negative-feedback topic summary` },
    global_portfolio: { zh: "三国模拟客户组合汇总", en: "Three-market simulated customer portfolio" },
    global_market_trend: { zh: "三国物流市场趋势序列", en: "Three-market logistics trend series" },
    voice_of_customer: { zh: `${market}客户原始反馈`, en: `${market} original customer feedback` },
    customer_monthly_revenue: { zh: `${market}客户月度经营记录`, en: `${market} customer monthly operating record` }
  };
  return item.metric_key && names[item.metric_key]
    ? names[item.metric_key][language]
    : item.title;
}

function businessEvidencePrompt(item: EvidenceRef, language: "zh" | "en") {
  const prompts: Record<string, { zh: string; en: string }> = {
    country_opportunity_score: {
      zh: "查看国家综合评分、权重与排名计算过程",
      en: "View the country score, weights and ranking calculation"
    },
    global_country_ranking: {
      zh: "查看三国综合评分、权重与排名计算过程",
      en: "View three-market scores, weights and ranking calculation"
    },
    logistics_market_bn: {
      zh: "查看市场规模及统计口径",
      en: "View market size and statistical definition"
    },
    logistics_growth: {
      zh: "查看物流增长数据及来源",
      en: "View logistics growth data and source"
    },
    ecommerce_growth: {
      zh: "查看电商增长数据及来源",
      en: "View e-commerce growth data and source"
    },
    competition_intensity: {
      zh: "查看竞争强度评价依据",
      en: "View the competition-intensity basis"
    },
    global_voc_summary: {
      zh: "查看负面反馈主题计数与占比口径",
      en: "View negative-feedback topic counts and share methodology"
    },
    market_voc_summary: {
      zh: "查看本市场负面反馈主题计数与占比口径",
      en: "View market-level negative-feedback counts and share methodology"
    },
    global_portfolio: {
      zh: "查看模拟客户组合的收入、订单与覆盖口径",
      en: "View simulated customer portfolio revenue, orders and coverage"
    },
    sf_market_presence: {
      zh: "查看模拟客户经营布局与聚合口径",
      en: "View simulated customer footprint and aggregation method"
    },
    global_market_trend: {
      zh: "查看三国年度市场趋势序列",
      en: "View the three-market annual trend series"
    },
    capability_scope: {
      zh: "查看顺丰国际公开服务范围",
      en: "View SF International public service scope"
    }
  };
  return item.metric_key && prompts[item.metric_key]
    ? prompts[item.metric_key][language]
    : language === "zh"
      ? "查看原始数据、来源与计算说明"
      : "View raw data, source and methodology";
}

function evidenceLimitation(item: EvidenceRef, language: "zh" | "en") {
  if (item.data_type === "real_public") {
    return language === "zh"
      ? "仅为来源发布时的公开快照，不代表当前最新月度变化或完整市场情况。"
      : "Public snapshot at publication time; it does not represent the latest monthly changes or the complete market.";
  }
  if (item.data_type === "simulated") {
    return language === "zh"
      ? "模拟数据，仅用于演示分析链路，不代表顺丰真实经营结果、真实覆盖率或官方市场数据。"
      : "Simulated data for demonstrating the analysis workflow; not SF actual results, actual coverage or official market data.";
  }
  if (item.data_type === "mixed") {
    return language === "zh"
      ? "公开事实与模拟评分混合，模拟部分不能作为正式市场排名或经营承诺。"
      : "Public facts are mixed with simulated scores; simulated values are not formal rankings or commitments.";
  }
  return language === "zh"
    ? "结果为程序计算结果，受输入数据质量、权重和情景参数影响，不等同于已实现收入或完整市场结论。"
    : "Calculated result subject to input quality, weights and scenario assumptions; not realized revenue or a complete market conclusion.";
}
