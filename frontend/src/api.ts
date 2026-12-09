const BASE = import.meta.env.VITE_API_BASE ?? "";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers
    }
  });
  if (!response.ok) {
    let message = `请求失败（${response.status}）`;
    let code: string | undefined;
    try {
      const body = await response.json();
      const detail = body.detail;
      if (typeof detail === "string") {
        message = detail;
      } else if (detail && typeof detail === "object") {
        message = detail.message ?? message;
        code = detail.code;
      }
    } catch {
      // Keep the status-based fallback when the response is not JSON.
    }
    throw new ApiError(message, response.status, code);
  }
  return response.json() as Promise<T>;
}

export const api = {
  meta: () => request("/api/meta"),
  overview: (type: string, months: number) =>
    request(`/api/overview?customer_type=${type}&months=${months}`),
  marketScores: (weights: Record<string, number>) => {
    const params = new URLSearchParams(
      Object.fromEntries(Object.entries(weights).map(([key, value]) => [key, String(value)]))
    );
    return request(`/api/market/scores?${params.toString()}`);
  },
  market: (country: string, type: string, months: number) =>
    request(`/api/market?country=${country}&customer_type=${type}&months=${months}`),
  customers: (country: string, type: string, months: number) => {
    const params = new URLSearchParams({ country, months: String(months) });
    if (type !== "all") params.set("customer_type", type);
    return request(`/api/customers?${params.toString()}`);
  },
  feedback: (
    country: string,
    type?: string,
    topic?: string,
    sentiment?: string,
    months = 12
  ) => {
    const params = new URLSearchParams({ country, months: String(months), limit: "80" });
    if (type && type !== "all") params.set("customer_type", type);
    if (topic) params.set("topic", topic);
    if (sentiment) params.set("sentiment", sentiment);
    return request(`/api/feedback?${params.toString()}`);
  },
  evidence: (country: string, type: string, months: number, q?: string, limit = 200) => {
    const params = new URLSearchParams({
      months: String(months),
      limit: String(limit)
    });
    if (type !== "all") params.set("customer_type", type);
    if (country) params.set("country", country);
    if (q) params.set("q", q);
    return request(`/api/evidence?${params.toString()}`);
  },
  evidenceItem: (id: string) => request(`/api/evidence/${encodeURIComponent(id)}`),
  evidenceItems: (ids: string[]) =>
    request("/api/evidence/batch", {
      method: "POST",
      body: JSON.stringify({ ids })
    }),
  surveys: (country: string, type: string, months: number, limit = 100) => {
    const params = new URLSearchParams({
      country,
      months: String(months),
      limit: String(limit)
    });
    if (type !== "all") params.set("customer_type", type);
    return request(`/api/surveys?${params.toString()}`);
  },
  customerInsights: (country: string, type: string, months: number) => {
    const params = new URLSearchParams({ country, months: String(months) });
    if (type !== "all") params.set("customer_type", type);
    return request(`/api/customer-insights?${params.toString()}`);
  },
  runSegmentation: (payload: {
    country: string;
    customer_type: string;
    months: number;
    features: string[];
    k: number;
    pca_components: number;
    random_seed: number;
  }) =>
    request("/api/segmentation/run", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  strategyDraft: (country: string, type: string, language = "zh", months = 12, runId?: string | null) =>
    request(`/api/strategy/draft?country=${country}&customer_type=${type}&lang=${language}&months=${months}${runId ? `&run_id=${encodeURIComponent(runId)}` : ""}`),
  generateStrategy: (country: string, type: string, language = "zh", months = 12, runId?: string | null) =>
    request("/api/strategy/generate", {
      method: "POST",
      body: JSON.stringify({ country, customer_type: type, language, months, run_id: runId ?? null })
    }),
  strategyCandidates: (payload: {
    country: string;
    customer_type: string;
    months: number;
    baseline_conversion: number;
    discount_pct: number;
    marketing_budget: number;
    fixed_cost: number;
    unit_cost_ratio: number;
    run_id?: string | null;
  }) =>
    request("/api/strategy/candidates", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  analyzeFeedback: (text: string) =>
    request("/api/feedback/analyze", {
      method: "POST",
      body: JSON.stringify({ text })
    }),
  impact: (payload: Record<string, number>) =>
    request("/api/impact", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  resetDemo: () => request("/api/demo/reset", { method: "POST" })
};

