import { createContext, useContext, type ReactNode } from "react";

export type Language = "zh" | "en";

interface LanguageContextValue {
  language: Language;
  tr: (zh: string, en: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: "zh",
  tr: (zh) => zh
});

export function LanguageProvider({
  language,
  children
}: {
  language: Language;
  children: ReactNode;
}) {
  return (
    <LanguageContext.Provider
      value={{
        language,
        tr: (zh, en) => (language === "zh" ? zh : en)
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

