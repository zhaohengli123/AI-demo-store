import type { ReactNode } from "react";
import ReactECharts from "echarts-for-react";
import {
  AlertTriangle,
  ArrowUpRight,
  Database,
  Eye,
  Info,
  LoaderCircle
} from "lucide-react";
import type { Claim, EvidenceRef } from "./types";
import { useLanguage } from "./language";
import { useEvidencePanel } from "./evidencePanelContext";

export const CHART_COLORS = ["#d71920", "#244c66", "#2e8b83", "#e3a33b", "#6b7a8f", "#9b6b8f"];

export function Panel({
  children,
  className = "",
  title,
  eyebrow,
  action,
  evidenceTitle,
  evidenceTitleEn,
  evidenceIds,
  evidenceScope
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  eyebrow?: string;
  action?: ReactNode;
  evidenceTitle?: string;
  evidenceTitleEn?: string;
  evidenceIds?: Array<string | null | undefined>;
  evidenceScope?: string;
}) {
  const ids = [...new Set((evidenceIds ?? []).filter((id): id is string => Boolean(id)))];
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <div className="panel-head">
          <div>
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            {title && <h2>{title}</h2>}
          </div>
          <div className="panel-head-actions">
            {action}
            {ids.length > 0 && (
              <EvidencePanelButton
                title={evidenceTitle ?? title ?? "Analysis"}
                titleEn={evidenceTitleEn ?? evidenceTitle ?? title ?? "Analysis"}
                ids={ids}
                scope={evidenceScope}
              />
            )}
          </div>
        </div>
      )}
      {children}
    </section>
  );
}

export function Badge({
  children,
  tone = "neutral",
  dot = false
}: {
  children: ReactNode;
  tone?: "neutral" | "red" | "green" | "amber" | "blue" | "purple";
  dot?: boolean;
}) {
  return (
    <span className={`badge badge-${tone}`}>
      {dot && <i className="badge-dot" />}
      {children}
    </span>
  );
}

export function ModeBadge({ mode }: { mode?: string | null }) {
  const { tr } = useLanguage();
  const value = mode ?? "";
  if (["real_public", "user_uploaded", "human_reviewed"].includes(value)) {
    return <Badge tone="green" dot>{tr("真实公开数据", "Public data")}</Badge>;
  }
  if (["simulated", "mixed"].includes(value)) {
    return <Badge tone="amber" dot>{value === "mixed" ? tr("事实 + 模拟", "Fact + simulated") : tr("模拟演示数据", "Simulated data")}</Badge>;
  }
  if (value === "live_ai") return <Badge tone="red" dot>{tr("实时 AI", "Live AI")}</Badge>;
  if (value === "rule") return <Badge tone="blue" dot>{tr("规则生成", "Rule-based")}</Badge>;
  if (value === "prepared_rule_assisted") return <Badge tone="purple" dot>{tr("预置结构化分析", "Prepared analysis")}</Badge>;
  if (value === "calculated") return <Badge tone="purple" dot>{tr("程序计算结果", "Calculated")}</Badge>;
  return <Badge>{value || tr("未标注", "Unlabeled")}</Badge>;
}

export function KpiCard({
  label,
  value,
  unit,
  change,
  note,
  tone = "default",
  source,
  definition,
  methodology
}: {
  label: string;
  value: string;
  unit?: string;
  change?: string;
  note?: string;
  tone?: "default" | "red";
  source?: string;
  definition?: string;
  methodology?: string;
}) {
  const { tr } = useLanguage();
  return (
    <article className={`kpi-card ${tone === "red" ? "kpi-red" : ""}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">
        {value}
        {unit && <small>{unit}</small>}
      </div>
      <div className="kpi-foot">
        <span>{change ?? note ?? " "}</span>
      </div>
      {(source || definition || methodology) && (
        <details className="kpi-explainer">
          <summary><Info size={12} /> {tr("指标说明", "Metric notes")}</summary>
          <dl>
            {definition && <><dt>{tr("定义", "Definition")}</dt><dd>{definition}</dd></>}
            {methodology && <><dt>{tr("计算", "Method")}</dt><dd>{methodology}</dd></>}
            {source && <><dt>{tr("来源", "Source")}</dt><dd>{source}</dd></>}
          </dl>
        </details>
      )}
    </article>
  );
}

export function AnalysisPanel({
  children,
  className = "",
  title,
  eyebrow,
  action,
  insight,
  definition,
  methodology,
  source,
  dataMode,
  evidenceIds = [],
  calculationEvidenceId,
}: {
  children: ReactNode;
  className?: string;
  title: string;
  eyebrow: string;
  action?: ReactNode;
  insight: string;
  definition: string;
  methodology: string;
  source: string;
  dataMode?: string;
  evidenceIds?: Array<string | null | undefined>;
  calculationEvidenceId?: string;
}) {
  const { tr } = useLanguage();
  const ids = [
    ...(calculationEvidenceId ? [calculationEvidenceId] : []),
    ...evidenceIds.filter((id): id is string => Boolean(id))
  ];
  return (
    <Panel
      title={title}
      eyebrow={eyebrow}
      action={action}
      evidenceTitle={title}
      evidenceTitleEn={title}
      evidenceIds={ids}
      evidenceScope={source}
      className={`analysis-panel ${className}`}
    >
      <div className="analysis-insight">
        <span>{tr("商业解读", "Business readout")}</span>
        <p>{insight}</p>
      </div>
      {children}
      <div className="analysis-standards">
        <div>
          <strong>{tr("指标定义", "Metric definition")}</strong>
          <p>{definition}</p>
        </div>
        <div>
          <strong>{tr("计算逻辑", "Methodology")}</strong>
          <p>{methodology}</p>
        </div>
        <div>
          <strong>{tr("数据来源", "Data source")}</strong>
          <p>{source}</p>
          {dataMode && <ModeBadge mode={dataMode} />}
        </div>
      </div>
    </Panel>
  );
}

export function EvidencePanelButton({
  title,
  titleEn,
  ids,
  scope
}: {
  title: string;
  titleEn: string;
  ids: string[];
  scope?: string;
}) {
  const { tr } = useLanguage();
  const { openEvidencePanel } = useEvidencePanel();
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  if (!uniqueIds.length) return null;
  return (
    <button
      type="button"
      className="panel-evidence-tab"
      onClick={() =>
        openEvidencePanel({
          title,
          titleEn,
          evidenceIds: uniqueIds,
          scope
        })
      }
    >
      <Eye size={13} />
      <span>{tr("查看证据", "Evidence")}</span>
      <small>{uniqueIds.length}</small>
    </button>
  );
}

export function EvidenceSection({
  title,
  titleEn,
  ids,
  scope,
  children,
  className = ""
}: {
  title: string;
  titleEn: string;
  ids: string[];
  scope?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`evidence-section ${className}`}>
      <div className="evidence-section-toolbar">
        <EvidencePanelButton
          title={title}
          titleEn={titleEn}
          ids={ids}
          scope={scope}
        />
      </div>
      {children}
    </section>
  );
}

export function Chart({
  option,
  height = 300,
  onEvents
}: {
  option: Record<string, unknown>;
  height?: number;
  onEvents?: Record<string, (...args: unknown[]) => void>;
}) {
  return (
    <ReactECharts
      option={{ animationDuration: 420, ...option }}
      style={{ height }}
      notMerge
      onEvents={onEvents}
    />
  );
}

export function ClaimCard({ claim }: { claim: Claim }) {
  const tone = claim.type === "Fact" ? "green" : claim.type === "Inference" ? "blue" : "amber";
  return (
    <article className="claim-card">
      <Badge tone={tone}>{claim.type}</Badge>
      <p>{claim.text}</p>
    </article>
  );
}

export function LoadingBlock({ label = "正在加载分析数据" }: { label?: string }) {
  return (
    <div className="loading-block">
      <LoaderCircle className="spin" size={21} />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBlock({
  message,
  onRetry
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { tr } = useLanguage();
  return (
    <div className="error-block">
      <AlertTriangle size={20} />
      <div>
        <strong>{tr("数据加载失败", "Failed to load data")}</strong>
        <p>{message}</p>
      </div>
      {onRetry && <button className="button button-secondary" onClick={onRetry}>{tr("重试", "Retry")}</button>}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  badges,
  action
}: {
  eyebrow: string;
  title: string;
  description: string;
  badges?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
        {badges && <div className="header-badges">{badges}</div>}
      </div>
      {action}
    </header>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><Database size={20} /></div>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

export function Delta({ value, inverse = false }: { value: number; inverse?: boolean }) {
  const positive = inverse ? value <= 0 : value >= 0;
  return (
    <span className={positive ? "delta-positive" : "delta-negative"}>
      {value >= 0 ? "+" : ""}
      {value.toFixed(1)}%
    </span>
  );
}

export function InlineSource({
  item,
  onOpen
}: {
  item?: Pick<EvidenceRef, "evidence_id" | "data_type">;
  onOpen: (id: string) => void;
}) {
  if (!item) return null;
  return (
    <button className="inline-source" onClick={() => onOpen(item.evidence_id)}>
      <span className="source-dot" />
      来源
      <ArrowUpRight size={12} />
    </button>
  );
}

