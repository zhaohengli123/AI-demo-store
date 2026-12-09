export type PageKey =
  | "overview"
  | "market"
  | "customers"
  | "strategy"
  | "evidence"
  | "impact";

export type CustomerType = "local_seller" | "china_seller" | "individual";
export type CustomerScope = CustomerType | "all";

export interface Filters {
  country: string;
  customerType: CustomerScope;
  months: 3 | 6 | 12;
  language: "zh" | "en";
}

export interface Meta {
  product: string;
  data_version: string;
  as_of: string;
  countries: Array<{ code: string; zh: string; en: string }>;
  customerTypes: Array<{ code: CustomerType; zh: string; en: string }>;
  coverage: { customers: number; feedback: number; surveys?: number; sources: number };
  ai: { configured: boolean; model: string | null };
}

export interface EvidenceRef {
  evidence_id: string;
  source_id?: string;
  country_code?: string | null;
  metric_key?: string | null;
  title: string;
  excerpt: string;
  data_type: string;
  quality_status?: string;
  source_name?: string;
  institution?: string;
  source_url?: string | null;
  unit?: string | null;
  value_text?: string | null;
  period?: string | null;
  definition?: string | null;
  review_status?: string;
  locator?: string | null;
  accessed_at?: string | null;
  published_at?: string | null;
  source_status?: string | null;
  code_key?: "analytics" | "segmentation" | "data-generation" | string;
  methodology?: {
    formula: string;
    steps: string[];
    parameters: Record<string, unknown>;
    coverage_pct?: number;
  };
  related_records?: Array<Record<string, unknown>>;
  feedback?: FeedbackItem;
}

export interface OverviewData {
  countries: Array<{
    country: { code: string; zh: string; en: string };
    score: number;
    completeness: number;
    score_components: Array<{ key: string; label: string; value: number; weight: number }>;
    metrics: Record<string, number>;
    metric_evidence: Record<string, string>;
    sample_evidence_id: string | null;
  }>;
  recommended_country: string;
  global_summary: {
    markets: number;
    market_total_bn: number;
    revenue_total_m: number;
    orders_total_k: number;
    weighted_satisfaction: number;
    weighted_ecommerce_growth: number;
    customer_total: number;
    top_score: number;
    top_completeness: number;
  };
  filter_context: {
    customer_type: CustomerScope;
    customer_type_label: string;
    months: number;
    period_start: string;
    period_label: string;
  };
  summary: {
    mode: string;
    title: string;
    claims: Array<{
      id: string;
      type: "Fact" | "Inference" | "Hypothesis";
      text: string;
      evidence_ids: string[];
    }>;
  };
  market_history: Array<{
    country_code: string;
    year: number;
    ecommerce_gmv_bn: number;
    logistics_market_bn: number;
  }>;
  feedback_snapshot: { positive_pct: number; negative_pct: number; total: number };
  industry_mix: Array<{
    industry: string;
    customers: number;
    revenue: number;
    orders: number;
  }>;
  audience_mix: Array<{
    customer_type: CustomerType;
    label: string;
    customers: number;
    revenue: number;
    orders: number;
    repurchase: number;
  }>;
  feedback_topics: Array<{
    topic: string;
    label: string;
    count: number;
    share_pct: number;
    evidence_id?: string;
    sample_excerpt?: string;
  }>;
  data_notes: string[];
  as_of: string;
  data_version: string;
}

export interface MarketData {
  country: { code: string; zh: string; en: string };
  score: number;
  completeness: number;
  components: Array<{
    key: string;
    label: string;
    value: number;
    weight: number;
    raw: string;
    evidence_ids?: string[];
  }>;
  metrics: Array<{
    metric_key: string;
    metric_zh: string;
    metric_en: string;
    value: number;
    unit: string;
    period: string;
    data_type: string;
    quality_status: string;
    evidence_id: string;
  }>;
  history: Array<{
    year: number;
    ecommerce_gmv_bn: number;
    logistics_market_bn: number;
  }>;
  operations: {
    revenue_m: number;
    orders_k: number;
    delay_rate_pct: number;
    satisfaction: number;
  };
  segment_opportunity: {
    customers: number;
    revenue: number;
    orders: number;
    repurchase: number;
    complaint_rate: number;
    delay_rate: number;
    satisfaction: number;
    price_sensitivity: number;
    speed_priority: number;
    customs_priority: number;
    revenue_share_pct: number;
    revenue_growth_pct: number;
    has_data: boolean;
    customer_type: CustomerScope;
    label: string;
  };
  filter_context: {
    customer_type: CustomerScope;
    customer_type_label: string;
    months: number;
    period_start: string;
    period_label: string;
  };
  opportunity_scope: "country_level";
  tam_sam_som: {
    tam: { value: number; unit: string; definition: string };
    sam: { value: number; unit: string; definition: string };
    som: { value: number; unit: string; definition: string };
    assumptions: string[];
  };
  competitors: Competitor[];
  competitive_readout: {
    mode: string;
    facts: string[];
    inference: string;
    risk: string;
    evidence_ids: string[];
  };
  feedback_topics: Array<{
    topic: string;
    label: string;
    n: number;
    share_pct: number;
    evidence_id?: string;
    sample_excerpt?: string;
  }>;
  industry_mix: Array<{
    industry: string;
    customers: number;
    revenue: number;
    orders: number;
  }>;
  product_mix: Array<{
    product_type: string;
    label: string;
    customers: number;
    revenue: number;
  }>;
  customer_type_mix: Array<{
    customer_type: CustomerType;
    label: string;
    customers: number;
    revenue: number;
    orders: number;
    repurchase: number;
    satisfaction: number;
  }>;
  data_notes: string[];
}

export interface MarketScoreCountry {
  country_code: string;
  score: number;
  completeness: number;
  components: Array<{
    key: string;
    label: string;
    value: number;
    weight: number;
    raw_value: number;
    raw: string;
    evidence_ids: string[];
  }>;
}

export interface Competitor {
  competitor_id: string;
  name: string;
  positioning: string;
  service_scope: string;
  product_types: string;
  price_index: number;
  transit_index: number;
  coverage_index: number;
  reputation_index: number;
  target_customer: string;
    target_customer_types: string;
    relevant: boolean;
  advantage: string;
  public_fact: string;
  data_type: string;
  evidence_id: string;
  source_url?: string;
}

export interface CustomerData {
  country: { code: string; zh: string; en: string };
    selected_customer_type: CustomerScope;
  summary: {
    customers: number;
    revenue: number;
    orders: number;
    repurchase: number;
    complaint_rate: number;
    delay_rate: number;
    satisfaction: number;
    price_sensitivity: number;
    speed_priority: number;
    customs_priority: number;
    revenue_growth: number;
    wtp_standard: number;
    price_importance: number;
    speed_importance: number;
    customs_importance: number;
    tracking_importance: number;
    nps: number;
  };
  type_comparison: Array<{
    customer_type: CustomerScope;
    label: string;
    customers: number;
    revenue: number;
    orders: number;
    repurchase: number;
    satisfaction: number;
  }>;
  segments: Array<{
    segment_label: string;
    customers: number;
    revenue: number;
    orders: number;
    repurchase: number;
  }>;
  trend: Array<{
    month: string;
    revenue: number;
    orders: number;
    satisfaction: number;
  }>;
  product_mix: Array<{
    product_type: string;
    label: string;
    customers: number;
    revenue: number;
  }>;
  feedback_signals: Array<{
    customer_type: CustomerScope;
    topic: string;
    sentiment: string;
    need_label: string;
    n: number;
  }>;
  persona: {
    customer_type: CustomerScope;
    name: string;
    description: string;
    needs: string[];
    products: string[];
    strategy: string;
    growth: string;
    potential_label: string;
    sample_customers: number;
    sample_evidence: string;
    feedback_signals: CustomerData["feedback_signals"];
  };
  filter_context: {
    customer_type: CustomerScope;
    customer_type_label: string;
    months: number;
    period_start: string;
    period_label: string;
  };
  data_notes: string[];
}

export interface FeedbackAspect {
  aspect_id: number;
  feedback_id: string;
  topic: string;
  service_stage: string;
  sentiment: "positive" | "neutral" | "negative";
  need_label: string;
  evidence_span: string;
}

export interface FeedbackItem {
  feedback_id: string;
  customer_id: string | null;
  country_code: string;
  customer_type: CustomerType;
  feedback_at: string;
  language: string;
  raw_text: string;
  translated_text: string;
  overall_sentiment: string;
  severity: string;
  competitor_mention: string | null;
  review_status: string;
  analysis_method: string;
  evidence_id: string;
  aspects: FeedbackAspect[];
}

export interface FeedbackData {
  summary: {
    total: number;
    positive: number;
    neutral: number;
    negative: number;
    pending_review: number;
  };
  topics: Array<{
    topic: string;
    label: string;
    positive: number;
    neutral: number;
    negative: number;
    total: number;
  }>;
  languages: Array<{ language: string; count: number }>;
  trend: Array<{
    month: string;
    positive: number;
    negative: number;
    total: number;
  }>;
  needs: Array<{ topic?: string; label: string; count: number }>;
  competitor_mentions: Array<{ name: string; count: number }>;
  items: FeedbackItem[];
  analysis_mode: string;
  analysis_label: string;
  data_notes: string[];
}

export interface Claim {
  claim_id?: string;
  id?: string;
  type: "Fact" | "Inference" | "Hypothesis";
  text: string;
  evidence_ids: string[];
  method?: string;
  validation_status?: string;
}

export interface StrategyDraft {
  mode: "rule" | "live_ai";
  mode_label: string;
  generated_at: string;
  headline: string;
  executive_summary: string;
  stp: { segmentation: string; targeting: string; positioning: string };
  four_p: { product: string; price: string; place: string; promotion: string };
  localized_copy: { en: string; ms: string };
  channels: Array<{ channel: string; share: number; purpose: string }>;
  budget: {
    "6_month_usd": number;
    allocation: Array<{ item: string; amount: number }>;
  };
  kpis: Array<{ name: string; target: string; method: string }>;
  ab_test: {
    hypothesis: string;
    control: string;
    variant: string;
    metric: string;
    minimum_duration: string;
    baseline_rate?: number;
    target_rate?: number;
    alpha?: number;
    power?: number;
    sample_size_per_group?: number;
    total_sample_size?: number;
  };
  risks: string[];
  claims: Claim[];
  candidate_analysis?: StrategyCandidateAnalysis;
  evidence: EvidenceRef[];
  model?: string;
  latency_ms?: number;
  disclaimer: string;
}

export interface StrategyCandidate {
  candidate_id: "pricing" | "localized" | "expansion";
  name: string;
  name_en: string;
  objective: string;
  target_n: number;
  p0: number;
  p1: number;
  price: number;
  unit_cost: number;
  marketing_delta: number;
  fixed_delta: number;
  action: string;
  risk: string;
  baseline_orders: number;
  solution_orders: number;
  incremental_orders: number;
  baseline_revenue: number;
  solution_revenue: number;
  incremental_revenue: number;
  incremental_contribution: number;
  incremental_customers: number;
  roi: number | null;
  cac: number | null;
  break_even_customers: number | null;
  status: "recommended" | "break_even" | "not_recommended";
  evidence_ids: string[];
}

export interface StrategyCandidateAnalysis {
  inputs: {
    customers: number;
    average_order_value: number;
    unit_cost: number;
    baseline_conversion: number;
    discount_pct: number;
    marketing_budget: number;
    fixed_cost: number;
  };
  candidates: StrategyCandidate[];
  recommended_candidate_id: string | null;
  disclaimer: string;
}

export interface ImpactData {
  inputs: Record<string, number>;
  outputs: {
    productivity_value: number;
    new_customers: number;
    incremental_revenue: number;
    incremental_profit: number;
    retained_customers: number;
    retained_revenue: number;
    attributable_profit: number;
    cac: number;
    roi: number;
  };
  scenarios: Record<
    string,
    { label: string; incremental_profit: number; roi: number; cac: number }
  >;
  formula_version: string;
  disclaimer: string;
}

export interface EvidenceData {
  total: number;
  items: EvidenceRef[];
  sources: Array<{
    source_id: string;
    name: string;
    data_type: string;
    institution: string;
    url: string | null;
    published_at: string | null;
    accessed_at: string;
    status: string;
    evidence_count: number;
  }>;
  filter_context?: {
    country: string | null;
    customer_type: string | null;
    months: number;
    period_start: string;
  };
}

export interface SegmentationResult {
  run_id: string;
  method: string;
  country: string;
  customer_type: string;
  customer_type_label: string;
  months: number;
  period_start: string;
  sample_size: number;
  features: string[];
  feature_labels: Record<string, string>;
  k: number;
  random_seed: number;
  pca_components: number;
  pca_explained_variance: number[];
  pca_cumulative_variance: number;
  metrics: {
    inertia: number;
    silhouette: number | null;
    davies_bouldin: number | null;
    calinski_harabasz: number | null;
    min_cluster_size: number;
    seed_agreement_mean: number;
  };
  profiles: Array<{
    cluster_id: number;
    name: string;
    name_en: string;
    size: number;
    share_pct: number;
    revenue: number;
    monthly_revenue: number;
    monthly_orders: number;
    repurchase_rate: number;
    complaint_rate: number;
    satisfaction: number;
    wtp_standard: number | null;
    top_product: string | null;
    top_industry: string | null;
    feature_means: Record<string, number>;
    feature_zscores: Record<string, number>;
    naming_basis: Array<{
      feature: string;
      label: string;
      label_en: string;
      direction: "high" | "low";
      z_score: number;
      value: number;
    }>;
    profile_analysis: {
      traits: { zh: string; en: string };
      pain_points: { zh: string; en: string };
      frequency: { zh: string; en: string };
      scenario: { zh: string; en: string };
      business_implication: { zh: string; en: string };
    };
    customer_types: Partial<Record<CustomerScope, number>>;
    evidence_ids: string[];
  }>;
  points: Array<{
    customer_id: string;
    cluster_id: number;
    cluster_name: string;
    pca_x: number;
    pca_y: number;
    revenue: number;
    customer_type: CustomerScope;
    [feature: string]: string | number;
  }>;
  code_version: string;
  created_at: string;
  limitations: string[];
}

export interface CustomerInsightsData {
  dimensions: Array<{
    key: string;
    label: string;
    label_en: string;
    importance: number;
    satisfaction: number;
    importance_score: number;
    gap_score: number;
    negative_mentions: number;
    topic_mentions: number;
    negative_rate_pct: number;
    trend_pct: number;
    customer_value_impact: number | null;
    pain_score: number;
    quadrant: "priority_improve" | "keep_strength" | "lower_priority";
    rank: number;
  }>;
  survey_sample: number;
  feedback_sample: number;
  evidence_ids: string[];
  methodology: {
    ipa_threshold: number;
    pain_weights: Record<string, number>;
    value_impact_status: string;
    trend_status: string;
    effective_coverage: number;
    note: string;
  };
}

