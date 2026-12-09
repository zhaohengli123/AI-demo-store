export function formatMoney(value: number, compact = false): string {
  if (!Number.isFinite(value)) return "N/A";
  if (compact) {
    if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}m`;
    if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(0)}k`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(value);
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  }).format(value);
}

export function formatPercent(value: number, digits = 1, ratio = false): string {
  return `${(ratio ? value * 100 : value).toFixed(digits)}%`;
}

export function countryName(code: string, lang: "zh" | "en" = "zh"): string {
  return (
    {
      SGP: lang === "zh" ? "新加坡" : "Singapore",
      MYS: lang === "zh" ? "马来西亚" : "Malaysia",
      VNM: lang === "zh" ? "越南" : "Vietnam"
    }[code] ?? code
  );
}

export function customerTypeNameForCountry(
  code: string,
  country: string,
  lang: "zh" | "en" = "zh"
): string {
  const market = countryName(country, lang);
  if (lang === "en") {
    return {
      all: `All ${market} customers`,
      local_seller: `${market} local seller`,
      china_seller: `China seller serving ${market}`,
      individual: `${market} individual customer`
    }[code] ?? code;
  }
  return {
    all: `${market}全部客群`,
    local_seller: `${market}本地卖家`,
    china_seller: `中国出海${market}卖家`,
    individual: `${market}个人客户`
  }[code] ?? code;
}

export function sentimentName(value: string): string {
  return { positive: "正面", neutral: "中性", negative: "负面", review: "待审核" }[value] ?? value;
}

export function sentimentNameLocalized(value: string, lang: "zh" | "en"): string {
  if (lang === "zh") return sentimentName(value);
  return {
    positive: "Positive",
    neutral: "Neutral",
    negative: "Negative",
    review: "Needs review"
  }[value] ?? value;
}

export function languageName(value: string): string {
  return { en: "English", zh: "Chinese", ms: "Malay", vi: "Vietnamese" }[value] ?? value;
}

export function languageNameLocalized(value: string, lang: "zh" | "en"): string {
  if (lang === "en") return languageName(value);
  return { en: "英语", zh: "中文", ms: "马来语", vi: "越南语" }[value] ?? value;
}

export function topicName(value: string, lang: "zh" | "en" = "zh"): string {
  const zh: Record<string, string> = {
    price: "价格",
    delivery: "配送时效",
    clearance: "清关",
    tracking: "物流追踪",
    customer_service: "客户服务",
    pickup: "揽收",
    security: "运输安全",
    documentation: "单证",
    returns: "退件"
  };
  const en: Record<string, string> = {
    price: "Pricing",
    delivery: "Delivery",
    clearance: "Customs",
    tracking: "Tracking",
    customer_service: "Customer service",
    pickup: "Pickup",
    security: "Shipment security",
    documentation: "Documentation",
    returns: "Returns"
  };
  return (lang === "zh" ? zh : en)[value] ?? value;
}

export function productName(value: string, lang: "zh" | "en" = "zh"): string {
  const zh: Record<string, string> = {
    cross_border_express: "跨境快递",
    ecommerce_line: "跨境电商专线",
    bonded_fulfillment: "保税/履约服务",
    heavy_freight: "跨境重货"
  };
  const en: Record<string, string> = {
    cross_border_express: "Cross-border express",
    ecommerce_line: "Cross-border e-commerce line",
    bonded_fulfillment: "Bonded / fulfillment",
    heavy_freight: "Cross-border heavy freight"
  };
  return (lang === "zh" ? zh : en)[value] ?? value;
}

export function nowLabel(): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date());
}

