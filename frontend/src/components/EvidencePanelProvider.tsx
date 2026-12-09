import { useState, type ReactNode } from "react";
import MarketEvidenceDrawer, {
  dedupeEvidenceIds,
  type MarketEvidenceCategory
} from "./MarketEvidenceDrawer";
import {
  EvidencePanelContext,
  type EvidencePanelRequest
} from "../evidencePanelContext";

export default function EvidencePanelProvider({
  children,
  scopeLabel,
  pageLabel,
  pageLabelEn
}: {
  children: ReactNode;
  scopeLabel: string;
  pageLabel: string;
  pageLabelEn: string;
}) {
  const [request, setRequest] = useState<EvidencePanelRequest | null>(null);
  const category: MarketEvidenceCategory[] = request
    ? [
        {
          key: "conclusion",
          label: request.title,
          labelEn: request.titleEn,
          summary:
            "本节分析引用的原始数据、计算过程、来源与局限性。",
          summaryEn:
            "Raw data, calculations, sources and limitations cited by this analysis section.",
          evidenceIds: dedupeEvidenceIds(request.evidenceIds),
          contextLabel: `${pageLabel} / ${request.title}`,
          contextLabelEn: `${pageLabelEn} / ${request.titleEn}`
        }
      ]
    : [];

  return (
    <EvidencePanelContext.Provider
      value={{
        pageLabel,
        pageLabelEn,
        openEvidencePanel: setRequest
      }}
    >
      {children}
      <MarketEvidenceDrawer
        open={Boolean(request)}
        categories={category}
        initialCategory={request ? "conclusion" : undefined}
        scopeLabel={request?.scope ?? scopeLabel}
        onClose={() => setRequest(null)}
      />
    </EvidencePanelContext.Provider>
  );
}
