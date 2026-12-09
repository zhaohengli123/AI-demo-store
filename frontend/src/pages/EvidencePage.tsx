import { useEffect, useMemo, useState } from "react";
import { Database, Download, ExternalLink, Search, ShieldCheck } from "lucide-react";
import { api } from "../api";
import { countryName, customerTypeNameForCountry } from "../format";
import { useLanguage } from "../language";
import type { EvidenceData } from "../types";
import {
  Badge,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  ModeBadge,
  PageHeader,
  Panel
} from "../ui";

export default function EvidencePage({
  country,
  customerType,
  months,
  onEvidence
}: {
  country: string;
  customerType: string;
  months: number;
  onEvidence: (id: string) => void;
}) {
  const { language, tr } = useLanguage();
  const [data, setData] = useState<EvidenceData | null>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState("all");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .evidence(country, customerType, months, search, 300)
      .then((result) => active && setData(result as EvidenceData))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [country, customerType, months, search]);

  const filteredItems = useMemo(() => {
    if (!data) return [];
    return data.items.filter((item) => mode === "all" || item.data_type === mode);
  }, [data, mode]);

  const exportCsv = () => {
    const headers = [
      "evidence_id",
      "source_id",
      "title",
      "metric_key",
      "country_code",
      "period",
      "value_text",
      "unit",
      "data_type",
      "quality_status",
      "source_name",
      "institution"
    ];
    const lines = [
      headers.join(","),
      ...filteredItems.map((item) =>
        headers
          .map((key) => {
            const value = String((item as unknown as Record<string, unknown>)[key] ?? "");
            return `"${value.replace(/"/g, '""')}"`;
          })
          .join(",")
      )
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `sf_evidence_${country}_${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (error) return <ErrorBlock message={error} />;
  if (loading || !data) return <LoadingBlock label={tr("正在索引来源与证据快照", "Indexing sources and evidence snapshots")} />;

  return (
    <div className="page-stack page-enter">
      <PageHeader
        eyebrow="DATA & EVIDENCE"
        title={tr("数据资产与证据中心", "Data & Evidence Center")}
        description={tr(
          "把真实公开数据、模拟数据、分析结论和 AI 结果分开管理。每条证据都可回到来源、原始值或原文片段。",
          "Manage public data, simulated data, analytical conclusions and AI output separately. Every evidence item links back to its source, raw value or excerpt."
        )}
        badges={
          <>
            <Badge tone="green" dot>{data.sources.filter((item) => item.data_type === "real_public").length} {tr("个公开来源", "public sources")}</Badge>
            <Badge tone="amber" dot>{tr("模拟数据逐条标识", "Simulated data is labelled")}</Badge>
            <Badge tone="blue">{data.total} {tr("条可检索证据", "searchable evidence items")}</Badge>
            <Badge tone="purple" dot>{customerTypeNameForCountry(customerType, country, language)} · {months}{tr("个月", "m")}</Badge>
          </>
        }
        action={
          <button className="button button-secondary" onClick={exportCsv}>
            <Download size={15} /> {tr("导出当前证据 CSV", "Export evidence CSV")}
          </button>
        }
      />

      <div className="evidence-kpi-grid">
        <div><Database size={18} /><span>{tr("证据总量", "Total evidence")}</span><strong>{data.total}</strong></div>
        <div><ShieldCheck size={18} /><span>{tr("真实公开数据", "Public data")}</span><strong>{data.items.filter((item) => item.data_type === "real_public").length}</strong></div>
        <div><Database size={18} /><span>{tr("模拟演示数据", "Simulated data")}</span><strong>{data.items.filter((item) => item.data_type === "simulated").length}</strong></div>
        <div><Search size={18} /><span>{tr("当前筛选", "Current filter")}</span><strong>{filteredItems.length}</strong></div>
      </div>

      <Panel
        title={tr("证据检索", "Evidence search")}
        eyebrow="TRACEABLE SOURCE RECORDS"
        action={
          <div className="evidence-filters">
            <label className="search-field">
              <Search size={15} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={tr("搜索 Evidence ID、指标或原文", "Search Evidence ID, metric or excerpt")}
              />
            </label>
            <select value={mode} onChange={(event) => setMode(event.target.value)}>
              <option value="all">{tr("全部数据类型", "All data types")}</option>
              <option value="real_public">{tr("真实公开数据", "Public data")}</option>
              <option value="simulated">{tr("模拟演示数据", "Simulated data")}</option>
            </select>
          </div>
        }
      >
        {filteredItems.length ? (
          <div className="table-wrap evidence-table">
            <table>
              <thead>
                <tr>
                  <th>Evidence ID</th>
                  <th>{tr("名称 / 片段", "Name / excerpt")}</th>
                  <th>{tr("市场", "Market")}</th>
                  <th>{tr("周期", "Period")}</th>
                  <th>{tr("数据模式", "Data mode")}</th>
                  <th>{tr("质量", "Quality")}</th>
                  <th>{tr("来源", "Source")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.slice(0, 80).map((item) => (
                  <tr key={item.evidence_id} onClick={() => onEvidence(item.evidence_id)}>
                    <td><code>{item.evidence_id}</code></td>
                    <td>
                      <strong>{item.title}</strong>
                      <small className="truncate">{item.excerpt}</small>
                    </td>
                    <td>{item.country_code ? countryName(item.country_code, language) : tr("跨市场", "Cross-market")}</td>
                    <td>{item.period ?? "—"}</td>
                    <td><ModeBadge mode={item.data_type} /></td>
                    <td><Badge tone={item.quality_status === "valid" ? "green" : "amber"}>{item.quality_status === "valid" ? tr("有效", "Valid") : tr("部分有效", "Partial")}</Badge></td>
                    <td>{item.institution ?? item.source_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredItems.length > 80 && (
              <div className="table-truncation">{tr("当前显示前 80 条；缩小搜索范围可查看更精确结果。", "Showing the first 80 items. Narrow the search for a more precise result.")}</div>
            )}
          </div>
        ) : (
          <EmptyState title={tr("没有匹配证据", "No matching evidence")} description={tr("尝试清空搜索或切换数据类型。", "Clear the search or change the data type.")} />
        )}
      </Panel>

      <Panel title={tr("来源登记", "Source registry")} eyebrow="SOURCE REGISTRY">
        <div className="source-grid">
          {data.sources.map((source) => (
            <article key={source.source_id} className="source-card">
              <div className="source-card-top">
                <ModeBadge mode={source.data_type} />
                <span>{source.evidence_count} {tr("条证据", "evidence items")}</span>
              </div>
              <h3>{source.name}</h3>
              <p>{source.institution}</p>
              <div className="source-meta">
                <span>{tr("获取", "Retrieved")}: {source.accessed_at}</span>
                <Badge tone={source.status === "valid" ? "green" : "amber"}>
                  {source.status === "valid" ? tr("有效", "Valid") : tr("部分有效", "Partial")}
                </Badge>
              </div>
              {source.url ? (
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.data_type === "real_public" ? tr("打开官方来源", "Open official source") : tr("查看参考报告", "View reference report")} <ExternalLink size={12} />
                </a>
              ) : (
                <span className="simulated-source-note">{tr("内部模拟数据 · 无伪造链接", "Internal simulated data · no fabricated link")}</span>
              )}
            </article>
          ))}
        </div>
      </Panel>

      <div className="data-note-bar">
        <strong>{tr("治理规则", "Governance rules")}</strong>
        <span>{tr("模拟数据不得伪装为真实公开数据。", "Simulated data must never be disguised as public data.")}</span>
        <span>{tr("LLM 不得生成 Source ID。", "The LLM cannot invent Source IDs.")}</span>
        <span>{tr("事实型结论必须关联 Evidence ID。", "Every Fact claim must link to an Evidence ID.")}</span>
        <span>{tr("来源失效时保留异常提示。", "Broken sources remain visibly flagged.")}</span>
      </div>
    </div>
  );
}

