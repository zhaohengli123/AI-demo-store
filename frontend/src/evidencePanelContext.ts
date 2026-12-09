import { createContext, useContext } from "react";

export interface EvidencePanelRequest {
  title: string;
  titleEn: string;
  evidenceIds: string[];
  scope?: string;
}

export interface EvidencePanelContextValue {
  pageLabel: string;
  pageLabelEn: string;
  openEvidencePanel: (request: EvidencePanelRequest) => void;
}

export const EvidencePanelContext =
  createContext<EvidencePanelContextValue | null>(null);

export function useEvidencePanel() {
  const value = useContext(EvidencePanelContext);
  if (!value) {
    throw new Error("EvidencePanelProvider is missing");
  }
  return value;
}
