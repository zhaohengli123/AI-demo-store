import { useEffect, useState } from "react";
import {
  BookOpen,
  Code2,
  Database,
  ExternalLink,
  FileClock,
  LoaderCircle,
  X
} from "lucide-react";
import { api } from "../api";
import {
  countryName,
  languageNameLocalized,
  sentimentNameLocalized
} from "../format";
import { useLanguage } from "../language";
import type { EvidenceRef } from "../types";
import { Badge, ModeBadge } from "../ui";

type EvidenceTab = "evidence" | "methodology" | "code" | "audit";

export default function EvidenceDrawer({
  evidenceId,
  onClose
}: {
  evidenceId: string | null;
  onClose: () => void;
}) {
  const { language, tr } = useLanguage();
  const [item, setItem] = useState<EvidenceRef | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<EvidenceTab>("evidence");
  const [code, setCode] = useState("");
  const [codeLoading, setCodeLoading] = useState(false);

  useEffect(() => {
    if (!evidenceId) {
      setItem(null);
      setError("");
      return;
    }
    let active = true;
    setItem(null);
    setError("");
    setTab("evidence");
    setCode("");
    api
      .evidenceItem(evidenceId)
      .then((result) => active && setItem(result as EvidenceRef))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [evidenceId]);

  const codeName =
    item?.code_key ??
    (item?.data_type === "simulated" || item?.data_type === "mixed"
      ? "data-generation"
      : "analytics");

  useEffect(() => {
    if (tab !== "code" || !item || code) return;
    let active = true;
    setCodeLoading(true);
    fetch(`/api/code/${codeName}`)
      .then((response) => response.text())
      .then((text) => active && setCode(text))
      .catch(() => active && setCode(tr("代码加载失败。", "Failed to load code.")))
      .finally(() => active && setCodeLoading(false));
    return () => {
      active = false;
    };
  }, [tab, item, codeName, code, tr]);

  if (!evidenceId) return null;

  return (
    <div className="drawer-layer" role="dialog" aria-modal="true" aria-label={tr("证据详情", "Evidence details")}>
      <button className="drawer-scrim" onClick={onClose} aria-label={tr("关闭证据", "Close evidence")} />
      <aside className="evidence-drawer">
        <div className="drawer-head">
          <div>
            <div className="eyebrow">EVIDENCE DETAIL</div>
            <h2>{tr("证据与溯源", "Evidence & provenance")}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label={tr("关闭", "Close")}>
            <X size={18} />
          </button>
        </div>
        {error ? (
          <div className="drawer-error">{error}</div>
        ) : !item ? (
          <div className="drawer-loading">
            <LoaderCircle className="spin" size={20} /> {tr("正在加载证据", "Loading evidence")}
          </div>
        ) : (
          <>
            <div className="drawer-tabs" role="tablist">
              {([
                ["evidence", Database, tr("证据", "Evidence")],
                ["methodology", BookOpen, tr("方法", "Methodology")],
                ["code", Code2, tr("代码", "Code")],
                ["audit", FileClock, tr("审计", "Audit log")]
              ] as const).map(([key, Icon, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={tab === key}
                  className={tab === key ? "active" : ""}
                  onClick={() => setTab(key)}
                >
                  <Icon size={13} /> {label}
                </button>
              ))}
            </div>
            <div className="drawer-body">
              <div className="drawer-mode-row">
                <ModeBadge mode={item.data_type} />
                <Badge tone={item.quality_status === "valid" ? "green" : "amber"}>
                  {item.quality_status === "valid" ? tr("质量有效", "Valid") : tr("部分有效", "Partially valid")}
                </Badge>
                <Badge tone={item.review_status === "approved" ? "green" : "amber"}>
                  {item.review_status === "approved" ? tr("已审核", "Reviewed") : tr("待审核", "Pending review")}
                </Badge>
              </div>
              <h3>{item.title}</h3>
              <div className="evidence-code">{item.evidence_id}</div>

              {tab === "evidence" && (
                <>
                  <dl className="evidence-details">
                    <div><dt>Source ID</dt><dd>{item.source_id ?? "—"}</dd></div>
                    <div><dt>{tr("来源机构", "Institution")}</dt><dd>{item.institution ?? item.source_name ?? "—"}</dd></div>
                    <div><dt>{tr("数据类型", "Data type")}</dt><dd><ModeBadge mode={item.data_type} /></dd></div>
                    <div><dt>{tr("市场", "Market")}</dt><dd>{item.country_code ? countryName(item.country_code, language) : tr("跨市场", "Cross-market")}</dd></div>
                    <div><dt>{tr("统计周期", "Period")}</dt><dd>{item.period ?? "—"}</dd></div>
                    <div><dt>{tr("来源更新时间", "Source updated")}</dt><dd>{item.published_at ?? item.accessed_at ?? "—"}</dd></div>
                    <div><dt>{tr("原始值", "Raw value")}</dt><dd>{item.value_text ? `${item.value_text} ${item.unit ?? ""}` : tr("见原文片段", "See excerpt")}</dd></div>
                    <div><dt>{tr("指标定义", "Definition")}</dt><dd>{item.definition ?? "—"}</dd></div>
                  </dl>
                  <div className="raw-evidence-block">
                    <div className="block-label">{tr("原始片段 / VALUE", "SOURCE EXCERPT / VALUE")}</div>
                    <blockquote>{item.excerpt}</blockquote>
                  </div>
                  {item.feedback && (
                    <div className="raw-evidence-block">
                      <div className="block-label">{tr("客户原始反馈", "ORIGINAL CUSTOMER FEEDBACK")}</div>
                      <p className="drawer-feedback">{item.feedback.raw_text}</p>
                      <p className="drawer-translation">{item.feedback.translated_text}</p>
                      <div className="aspect-row">
                        {item.feedback.aspects?.map((aspect) => (
                          <span key={aspect.aspect_id} className={`aspect aspect-${aspect.sentiment}`}>
                            {aspect.service_stage} · {sentimentNameLocalized(aspect.sentiment, language)}
                          </span>
                        ))}
                      </div>
                      <div className="feedback-meta-row">
                        <span>{item.feedback.feedback_id}</span>
                        <span>{languageNameLocalized(item.feedback.language, language)}</span>
                        <span>{item.feedback.customer_id ?? tr("匿名样本", "Anonymous sample")}</span>
                      </div>
                    </div>
                  )}
                  {item.related_records && item.related_records.length > 0 && (
                    <div className="raw-evidence-block">
                      <div className="block-label">{tr("原始数据 / 中间结果", "RAW DATA / INTERMEDIATE RESULT")}</div>
                      <div className="table-wrap evidence-record-table">
                        <table>
                          <thead>
                            <tr>
                              {Object.keys(item.related_records[0]).slice(0, 7).map((key) => (
                                <th key={key}>{key}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {item.related_records.slice(0, 12).map((record, index) => (
                              <tr key={index}>
                                {Object.keys(item.related_records?.[0] ?? {}).slice(0, 7).map((key) => (
                                  <td key={key}>{formatRelatedValue(record[key])}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                  {item.source_url && ["real_public", "mixed"].includes(item.data_type) ? (
                    <a className="button button-primary full-width" href={item.source_url} target="_blank" rel="noreferrer">
                      {tr("打开原始公开来源", "Open public source")} <ExternalLink size={13} />
                    </a>
                  ) : (
                    <div className="no-link-note">
                      {item.data_type === "simulated"
                        ? tr("模拟数据不提供伪造来源链接，生成代码可在 Code 页查看。", "Simulated data does not use fabricated source links. Generation code is available under Code.")
                        : item.data_type === "calculated"
                          ? tr("该结果为程序确定性计算，无外部网页；公式、参数、中间结果与实际代码可在 Method 与 Code 页核验。", "This is a deterministic calculation. Review formula, parameters, intermediate values and actual code under Method and Code.")
                          : tr("此记录不提供可验证的外部链接。", "No verifiable external link is available.")}
                    </div>
                  )}
                </>
              )}

              {tab === "methodology" && (
                <div className="drawer-method">
                  <div><span>{tr("数据模式", "Data mode")}</span><strong>{item.data_type}</strong></div>
                  <div><span>{tr("指标字段", "Metric key")}</span><strong>{item.metric_key ?? "N/A"}</strong></div>
                  <div><span>{tr("定义", "Definition")}</span><p>{item.definition ?? tr("原始记录未附加计算定义。", "No derived calculation definition is attached to this raw record.")}</p></div>
                  <div><span>{tr("计算公式", "Formula")}</span><p>{item.methodology?.formula ?? tr("原始公开数据，无二次计算。", "Public source value; no secondary calculation.")}</p></div>
                  <div>
                    <span>{tr("计算过程", "Calculation steps")}</span>
                    <ol className="method-steps">
                      {(item.methodology?.steps ?? [tr("读取原始记录并进行字段完整性校验。", "Read the raw record and validate field completeness.")]).map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                  <div>
                    <span>{tr("关键参数", "Parameters")}</span>
                    <pre className="method-json">{JSON.stringify(item.methodology?.parameters ?? {}, null, 2)}</pre>
                  </div>
                  <div><span>{tr("质量状态", "Quality status")}</span><strong>{item.quality_status ?? "N/A"}</strong></div>
                  <div><span>{tr("适用范围", "Scope")}</span><p>{item.country_code ?? tr("跨市场", "Cross-market")} · {item.period ?? "N/A"} · {item.locator ?? "N/A"}</p></div>
                  <div className="method-warning">
                    {tr("方法页展示公式、步骤和参数；Code 页提供实际执行代码。公开来源可回到原网页核验。", "This tab shows formula, steps and parameters. The Code tab contains the executed source. Public records link back to the original source.")}
                  </div>
                </div>
              )}

              {tab === "code" && (
                <div>
                  <div className="code-toolbar">
                    <span>{codeName}.py</span>
                    <a className="button button-secondary" href={`/api/code/${codeName}`} download>
                      {tr("下载代码", "Download code")}
                    </a>
                  </div>
                  {codeLoading ? (
                    <div className="drawer-loading"><LoaderCircle className="spin" size={18} /> {tr("加载代码", "Loading code")}</div>
                  ) : (
                    <pre className="code-viewer">{code}</pre>
                  )}
                </div>
              )}

              {tab === "audit" && (
                <div className="audit-list">
                  <div><span>Evidence ID</span><strong>{item.evidence_id}</strong></div>
                  <div><span>Source ID</span><strong>{item.source_id ?? "N/A"}</strong></div>
                  <div><span>{tr("数据版本", "Data version")}</span><strong>demo_v2.0_2026-12-07</strong></div>
                  <div><span>{tr("获取时间", "Retrieved")}</span><strong>{item.accessed_at ?? "2026-12-07"}</strong></div>
                  <div><span>{tr("审核状态", "Review status")}</span><strong>{item.review_status ?? "N/A"}</strong></div>
                  <div><span>{tr("数据模式", "Data mode")}</span><strong>{item.data_type}</strong></div>
                  <div><span>{tr("代码工件", "Code artifact")}</span><strong>{codeName}.py</strong></div>
                  <div><span>{tr("来源状态", "Source status")}</span><strong>{item.source_status ?? "N/A"}</strong></div>
                </div>
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

function formatRelatedValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
