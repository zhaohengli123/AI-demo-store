import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import {
  ChevronDown,
  CircleDot,
  Globe2,
  Languages,
  Radar,
  RotateCcw,
  Sparkles,
  UsersRound
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { api } from "./api";
import { LanguageProvider, useLanguage } from "./language";
import OverviewPage from "./pages/OverviewPage";
import MarketPage from "./pages/MarketPage";
import CustomersPage from "./pages/CustomersPage";
import StrategyPage from "./pages/StrategyPage";
import EvidencePage from "./pages/EvidencePage";
import ImpactPage from "./pages/ImpactPage";
import EvidenceDrawerPanel from "./components/EvidenceDrawer";
import EvidencePanelProvider from "./components/EvidencePanelProvider";
import type {
  CustomerScope,
  CustomerType,
  Filters,
  Meta,
  PageKey
} from "./types";
import { ErrorBlock, LoadingBlock } from "./ui";

const NAV_ITEMS: Array<{
  key: PageKey;
  zh: string;
  en: string;
  number: string;
  icon: LucideIcon;
}> = [
  { key: "overview", zh: "市场洞察", en: "Market Insight", number: "01", icon: Radar },
  { key: "customers", zh: "客户洞察", en: "Customer Insight", number: "02", icon: UsersRound },
  { key: "strategy", zh: "营销建议", en: "Marketing Strategy", number: "03", icon: Sparkles }
];

const PAGE_TITLES: Record<PageKey, { zh: string; en: string }> = {
  overview: { zh: "市场洞察 · 全球", en: "Market Insight · Global" },
  market: { zh: "市场洞察", en: "Market Insight" },
  customers: { zh: "客户洞察", en: "Customer Insight" },
  strategy: { zh: "营销建议", en: "Marketing Strategy" },
  evidence: { zh: "数据资产与证据", en: "Data & Evidence" },
  impact: { zh: "商业价值评估", en: "Business Impact" }
};

export default function App() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaError, setMetaError] = useState("");
  const [page, setPage] = useState<PageKey>("overview");
  const [lastCountry, setLastCountry] = useState("MYS");
  const [lastCustomerType, setLastCustomerType] = useState<CustomerType>("local_seller");
  const [filters, setFilters] = useState<Filters>({
    country: "ALL",
    customerType: "local_seller",
    months: 12,
    language: "zh"
  });
  const [evidenceId, setEvidenceId] = useState<string | null>(null);
  const [analysisRunId, setAnalysisRunId] = useState<string | null>(null);

  useEffect(() => {
    api
      .meta()
      .then((result) => setMeta(result as Meta))
      .catch((err) => setMetaError(err.message));
  }, []);

  useEffect(() => {
    setAnalysisRunId(null);
  }, [filters.country, filters.customerType, filters.months]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setEvidenceId(null);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const navigate = (next: PageKey) => {
    if (next === "overview") {
      setFilters((current) => ({ ...current, country: "ALL" }));
    } else {
      setFilters((current) => ({
        ...current,
        country: current.country === "ALL" ? lastCountry : current.country,
        customerType:
          next === "strategy" && current.customerType === "all"
            ? lastCustomerType
            : current.customerType
      }));
    }
    setPage(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const selectCountry = (country: string) => {
    setLastCountry(country);
    setFilters((current) => ({ ...current, country }));
    navigate("market");
  };

  const openCustomersForCountry = (country: string) => {
    setLastCountry(country);
    setFilters((current) => ({ ...current, country }));
    setPage("customers");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const changeCustomerType = (customerType: CustomerScope) => {
    if (customerType !== "all") setLastCustomerType(customerType);
    setFilters((current) => ({ ...current, customerType }));
  };

  const changeCountry = (country: string) => {
    if (country !== "ALL") setLastCountry(country);
    setFilters((current) => ({ ...current, country }));
    if (country === "ALL") {
      setPage("overview");
    } else if (page === "overview") {
      setPage("market");
    }
  };

  if (metaError) {
    return (
      <div className="boot-error">
        <ErrorBlock message={`${metaError}。请确认 FastAPI 已在 127.0.0.1:8000 启动。`} />
      </div>
    );
  }
  if (!meta) {
    return (
      <div className="boot-loader">
        <div className="brand-mark">SF</div>
        <LoadingBlock label="正在启动 SF Global Insight AI" />
      </div>
    );
  }

  return (
    <LanguageProvider language={filters.language}>
      <AppShell
        meta={meta}
        page={page}
        filters={filters}
        setFilters={setFilters}
        navigate={navigate}
        selectCountry={selectCountry}
        openCustomersForCountry={openCustomersForCountry}
        changeCustomerType={changeCustomerType}
        changeCountry={changeCountry}
        evidenceId={evidenceId}
        setEvidenceId={setEvidenceId}
        analysisRunId={analysisRunId}
        setAnalysisRunId={setAnalysisRunId}
      />
    </LanguageProvider>
  );
}

function AppShell({
  meta,
  page,
  filters,
  setFilters,
  navigate,
  selectCountry,
  openCustomersForCountry,
  changeCustomerType,
  changeCountry,
  evidenceId,
  setEvidenceId,
  analysisRunId,
  setAnalysisRunId
}: {
  meta: Meta;
  page: PageKey;
  filters: Filters;
  setFilters: Dispatch<SetStateAction<Filters>>;
  navigate: (page: PageKey) => void;
  selectCountry: (country: string) => void;
  openCustomersForCountry: (country: string) => void;
  changeCustomerType: (type: CustomerScope) => void;
  changeCountry: (country: string) => void;
  evidenceId: string | null;
  setEvidenceId: (id: string | null) => void;
  analysisRunId: string | null;
  setAnalysisRunId: (id: string | null) => void;
}) {
  const { language, tr } = useLanguage();
  const analysisCountry = filters.country === "ALL" ? "MYS" : filters.country;
  const marketView = page === "overview" || page === "market";
  const scopeCountry =
    filters.country === "ALL"
      ? tr("全球三国样本", "Three-market sample")
      : meta.countries.find((item) => item.code === filters.country)?.[language] ??
        filters.country;
  const scopeAudience =
    filters.customerType === "all"
      ? tr("全部客群", "All customers")
      : filters.customerType === "local_seller"
        ? tr("本地卖家", "Local sellers")
        : filters.customerType === "china_seller"
          ? tr("中国出海卖家", "China sellers")
          : tr("个人客户", "Individuals");
  const evidenceScope = `${scopeCountry} · ${scopeAudience} · ${filters.months}${tr("个月", " months")}`;
  const evidencePageLabel =
    page === "overview"
      ? tr("全球市场洞察", "Global Market Insight")
      : page === "market"
        ? tr("国家市场洞察", "Country Market Insight")
        : page === "customers"
          ? tr("客户洞察", "Customer Insight")
          : page === "strategy"
            ? tr("营销建议", "Marketing Strategy")
            : page === "evidence"
              ? tr("数据资产与证据中心", "Data & Evidence Center")
              : tr("商业价值测算", "Business Impact");
  const evidencePageLabelEn =
    page === "overview"
      ? "Global Market Insight"
      : page === "market"
        ? "Country Market Insight"
        : page === "customers"
          ? "Customer Insight"
          : page === "strategy"
            ? "Marketing Strategy"
            : page === "evidence"
              ? "Data & Evidence Center"
              : "Business Impact";

  return (
    <div className={`app-shell ${language === "en" ? "lang-en" : "lang-zh"}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">SF</div>
          <div>
            <strong>Global Insight</strong>
            <span>AI DECISION INTELLIGENCE</span>
          </div>
        </div>

        <div className="workspace-label">{tr("智能分析工作台", "INTELLIGENCE WORKSPACE")}</div>
        <nav className="side-nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isMarketNav = item.key === "overview";
            return (
              <button
                key={item.key}
                className={
                  (isMarketNav && marketView) || (!isMarketNav && page === item.key)
                    ? "active"
                    : ""
                }
                onClick={() =>
                  isMarketNav
                    ? navigate(filters.country === "ALL" ? "overview" : "market")
                    : navigate(item.key)
                }
              >
                <Icon size={17} />
                <span>
                  <strong>{language === "zh" ? item.zh : item.en}</strong>
                  <small>{language === "zh" ? item.en : item.zh}</small>
                </span>
                <em>{item.number}</em>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-divider" />
        <div className="data-status-card">
          <div className="data-status-title">
            <CircleDot size={13} />
            {tr("数据运行状态", "Data status")}
          </div>
          <div className="status-row">
            <span>{tr("数据版本", "Dataset")}</span>
            <strong>{meta.data_version}</strong>
          </div>
          <div className="status-row">
            <span>{tr("样本规模", "Coverage")}</span>
            <strong>{meta.coverage.customers} {tr("客户", "customers")} · {meta.coverage.feedback} {tr("反馈", "feedback")}</strong>
          </div>
          <div className="status-row">
            <span>{tr("实时 AI", "Live AI")}</span>
            <strong className={meta.ai.configured ? "status-live" : "status-offline"}>
              {meta.ai.configured ? tr("已连接", "Connected") : tr("未配置", "Not configured")}
            </strong>
          </div>
          <button
            className="demo-reset-button"
            onClick={async () => {
              if (!window.confirm(tr(
                "恢复固定演示数据会清除当前本机生成或修改的数据。是否继续？",
                "Restoring demo data will remove locally generated or modified data. Continue?"
              ))) return;
              await api.resetDemo();
              window.location.reload();
            }}
          >
            <RotateCcw size={11} /> {tr("恢复演示数据", "Reset demo data")}
          </button>
        </div>
        <div className="sidebar-footer">
          <span>SF INTERNATIONAL</span>
          <span>DEMO v2.0</span>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <Globe2 size={15} />
            <span>SF Global Insight</span>
            <em>/</em>
            <strong>{language === "zh" ? PAGE_TITLES[page].zh : PAGE_TITLES[page].en}</strong>
          </div>

          <div className="global-filters">
            <label className="filter-control">
              <span>{tr("市场", "Market")}</span>
              <select
                value={filters.country}
                onChange={(event) => changeCountry(event.target.value)}
              >
                <option value="ALL">{tr("全球市场（3国）", "Global (3 markets)")}</option>
                {meta.countries.map((item) => (
                  <option key={item.code} value={item.code}>
                    {language === "zh" ? item.zh : item.en}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} />
            </label>
            {!marketView && (
              <label className="filter-control wide">
              <span>{tr("客群", "Audience")}</span>
              <select
                value={filters.customerType}
                onChange={(event) =>
                  changeCustomerType(event.target.value as CustomerScope)
                }
              >
                {page !== "strategy" && <option value="all">{tr("全部客群", "All customers")}</option>}
                <option value="local_seller">{tr("本地卖家", "Local sellers")}</option>
                <option value="china_seller">{tr("中国出海卖家", "China sellers")}</option>
                <option value="individual">{tr("个人客户", "Individuals")}</option>
              </select>
              <ChevronDown size={13} />
            </label>
            )}
            {!marketView && (
              <label className="filter-control">
              <span>{tr("周期", "Period")}</span>
              <select
                value={filters.months}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    months: Number(event.target.value) as 3 | 6 | 12
                  }))
                }
              >
                <option value={3}>{tr("近 3 个月", "Last 3 months")}</option>
                <option value={6}>{tr("近 6 个月", "Last 6 months")}</option>
                <option value={12}>{tr("近 12 个月", "Last 12 months")}</option>
              </select>
              <ChevronDown size={13} />
            </label>
            )}
            <button
              className="language-toggle"
              onClick={() =>
                setFilters((current) => ({
                  ...current,
                  language: current.language === "zh" ? "en" : "zh"
                }))
              }
              title={tr("切换界面语言", "Switch interface language")}
            >
              <Languages size={15} />
              {language === "zh" ? "中 / EN" : "EN / 中"}
            </button>
            <div className="as-of">
              <span className="live-dot" />
              {tr("数据截至", "As of")} {meta.as_of}
            </div>
          </div>
        </header>

        <EvidencePanelProvider
          scopeLabel={evidenceScope}
          pageLabel={evidencePageLabel}
          pageLabelEn={evidencePageLabelEn}
        >
          <main className="main-content">
          {page === "overview" && (
            <OverviewPage
              customerType="all"
              months={12}
              onSelectCountry={selectCountry}
              onOpenCustomers={openCustomersForCountry}
            />
          )}
          {page === "market" && (
            <MarketPage
              country={analysisCountry}
              customerType="all"
              months={12}
              onNext={() => navigate("customers")}
            />
          )}
          {page === "customers" && (
            <CustomersPage
              country={analysisCountry}
              customerType={filters.customerType as CustomerScope}
              months={filters.months}
              onTypeChange={(customerType) =>
                changeCustomerType(customerType)
              }
              onOpenDataCenter={() => navigate("evidence")}
              onRunChange={setAnalysisRunId}
              aiConfigured={meta.ai.configured}
            />
          )}
          {page === "strategy" && (
            <StrategyPage
              country={analysisCountry}
              customerType={filters.customerType as CustomerType}
              months={filters.months}
              analysisRunId={analysisRunId}
              onCustomerTypeChange={(customerType) =>
                changeCustomerType(customerType)
              }
              aiConfigured={meta.ai.configured}
              aiModel={meta.ai.model}
            />
          )}
          {page === "evidence" && (
            <EvidencePage
              country={analysisCountry}
              customerType={filters.customerType}
              months={filters.months}
              onEvidence={setEvidenceId}
            />
          )}
          {page === "impact" && <ImpactPage />}
          </main>
        </EvidencePanelProvider>
      </div>

      <EvidenceDrawerPanel evidenceId={evidenceId} onClose={() => setEvidenceId(null)} />
    </div>
  );
}

