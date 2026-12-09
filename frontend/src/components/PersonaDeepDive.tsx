import type { CustomerData, CustomerScope, FeedbackData } from "../types";
import {
  customerTypeNameForCountry,
  formatMoney,
  formatNumber,
  formatPercent,
  productName,
  topicName
} from "../format";
import { useLanguage } from "../language";
import { Badge, Panel } from "../ui";

type PersonaDisplay = {
  name: string;
  description: string;
  needs: string[];
  products: string[];
  strategy: string;
  potentialLabel: string;
};

export default function PersonaDeepDive({
  customerType,
  data,
  feedback,
  persona
}: {
  customerType: CustomerScope;
  data: CustomerData;
  feedback: FeedbackData | null;
  persona: PersonaDisplay;
}) {
  const { language, tr } = useLanguage();
  const selected =
    data.type_comparison.find((item) => item.customer_type === customerType) ??
    data.type_comparison[0];
  const totalRevenue = data.type_comparison.reduce(
    (sum, item) => sum + item.revenue,
    0
  );
  const totalCustomers = data.type_comparison.reduce(
    (sum, item) => sum + item.customers,
    0
  );
  const revenueShare = selected && totalRevenue
    ? selected.revenue / totalRevenue
    : 0;
  const customerShare = selected && totalCustomers
    ? selected.customers / totalCustomers
    : 0;
  const averageOrderValue = selected && selected.orders
    ? selected.revenue / selected.orders
    : 0;
  const averageCustomerValue = selected && selected.customers
    ? selected.revenue / selected.customers
    : 0;
  const monthlyFrequency = selected && selected.customers
    ? selected.orders / selected.customers / Math.max(data.filter_context.months, 1)
    : 0;
  const topProduct = data.product_mix[0];
  const topSegment = data.segments[0];
  const totalSegmentRevenue = data.segments.reduce(
    (sum, item) => sum + item.revenue,
    0
  );
  const topSegmentShare = topSegment && totalSegmentRevenue
    ? topSegment.revenue / totalSegmentRevenue
    : 0;
  const painSignals = [...data.feedback_signals].sort((a, b) => b.n - a.n);
  const topPain = painSignals[0];
  const secondPain = painSignals[1];
  const displayedPainMentions = painSignals.reduce((sum, item) => sum + item.n, 0);
  const recentMonths = data.trend.slice(-3);
  const priorMonths = data.trend.slice(-6, -3);
  const recentRevenue = recentMonths.reduce((sum, item) => sum + item.revenue, 0);
  const priorRevenue = priorMonths.reduce((sum, item) => sum + item.revenue, 0);
  const revenueMomentum = priorRevenue
    ? (recentRevenue / priorRevenue - 1) * 100
    : 0;
  const rankedTypes = [...data.type_comparison].sort(
    (a, b) => b.revenue - a.revenue
  );
  const revenueRank =
    rankedTypes.findIndex((item) => item.customer_type === customerType) + 1;
  const customerLabel = customerTypeNameForCountry(
    customerType,
    data.country.code,
    language
  );
  const greatestNeed = persona.needs.slice(0, 3).join("、");
  const priorityNeed = topPain
    ? topicName(topPain.topic, language)
    : persona.needs[0] ?? tr("待验证需求", "Need to validate");
  const secondNeed = secondPain
    ? topicName(secondPain.topic, language)
    : persona.needs[1] ?? "";
  const valueLeader = revenueRank === 1;

  const summary = tr(
    `${persona.name}是当前${customerLabel}分析中的${valueLeader ? "核心收入客群" : "重要补充客群"}。该群体${data.summary.speed_priority >= 4.2 ? "对履约时效高度敏感" : "更关注综合服务价值"}，${data.summary.customs_priority >= 4.2 ? "清关可预测性是主要决策因素" : "清关需求相对基础"}，当前最需要验证的服务问题是「${priorityNeed}」。`,
    `${persona.name} is a ${valueLeader ? "core revenue segment" : "meaningful complementary segment"} in the ${customerLabel} view. The group is ${data.summary.speed_priority >= 4.2 ? "highly sensitive to fulfillment speed" : "more focused on overall service value"}, while ${data.summary.customs_priority >= 4.2 ? "customs predictability is a major decision factor" : "customs requirements are relatively basic"}. The priority service issue to validate is "${priorityNeed}".`
  );

  const profileConclusion = tr(
    `${persona.description} 当前样本包含 ${formatNumber(selected?.customers ?? data.summary.customers)} 位客户，占三类客群的 ${formatPercent(customerShare, 1, true)}，收入占比为 ${formatPercent(revenueShare, 1, true)}。价格敏感度 ${data.summary.price_sensitivity.toFixed(2)}/5、时效需求 ${data.summary.speed_priority.toFixed(2)}/5、清关需求 ${data.summary.customs_priority.toFixed(2)}/5，说明该群体${data.summary.speed_priority >= data.summary.price_sensitivity ? "更重视履约确定性而非单纯低价" : "对价格与成本更敏感"}。`,
    `${persona.description} The current sample contains ${formatNumber(selected?.customers ?? data.summary.customers)} customers, ${formatPercent(customerShare, 1, true)} of the three audience groups and ${formatPercent(revenueShare, 1, true)} of revenue. Price sensitivity is ${data.summary.price_sensitivity.toFixed(2)}/5, speed priority ${data.summary.speed_priority.toFixed(2)}/5 and customs priority ${data.summary.customs_priority.toFixed(2)}/5, indicating the group values ${data.summary.speed_priority >= data.summary.price_sensitivity ? "fulfillment certainty over lowest price" : "price and cost efficiency"}.`
  );

  const behaviorConclusion = tr(
    `该客群月均寄递约 ${monthlyFrequency.toFixed(1)} 单，平均订单价值 ${formatMoney(averageOrderValue)}，近三个月收入较此前三个月${revenueMomentum >= 0 ? "增长" : "下降"} ${Math.abs(revenueMomentum).toFixed(1)}%。主要使用${topProduct ? productName(topProduct.product_type, language) : "待验证产品"}，其中「${topSegment ? segmentLabel(topSegment.segment_label, language) : "核心客户"}」贡献该客群 ${formatPercent(topSegmentShare, 1, true)} 的收入，经营呈现${topSegmentShare >= 0.7 ? "较高收入集中度" : "相对分散的收入结构"}。`,
    `The segment places about ${monthlyFrequency.toFixed(1)} orders per month with an average order value of ${formatMoney(averageOrderValue)}. Revenue in the latest three months is ${Math.abs(revenueMomentum).toFixed(1)}% ${revenueMomentum >= 0 ? "higher" : "lower"} than the prior three months. The lead product is ${topProduct ? productName(topProduct.product_type, language) : "to be validated"}, while "${topSegment ? segmentLabel(topSegment.segment_label, language) : "Core customers"}" contributes ${formatPercent(topSegmentShare, 1, true)} of segment revenue, indicating ${topSegmentShare >= 0.7 ? "high revenue concentration" : "a more diversified revenue base"}.`
  );

  const needsConclusion = tr(
    `客户的核心诉求集中在${greatestNeed || "基础履约服务"}。当前最集中的负面信号是「${priorityNeed}」${topPain ? `，共出现 ${topPain.n} 次，占已展示痛点样本的 ${formatPercent(topPain.n / Math.max(displayedPainMentions, 1), 1, true)}` : ""}${secondNeed ? `；其次是「${secondNeed}」` : ""}。因此需要优先处理${data.summary.customs_priority >= 4.2 ? "清关确定性和资料透明度" : "费用透明与稳定履约"}，而不是继续增加泛化权益。`,
    `Core needs center on ${greatestNeed || "basic fulfillment services"}. The leading negative signal is "${priorityNeed}"${topPain ? `, with ${topPain.n} mentions and ${formatPercent(topPain.n / Math.max(displayedPainMentions, 1), 1, true)} of displayed pain-point samples` : ""}${secondNeed ? `; "${secondNeed}" follows` : ""}. The priority is therefore ${data.summary.customs_priority >= 4.2 ? "customs certainty and documentation transparency" : "fee transparency and reliable fulfillment"}, rather than adding broad generic benefits.`
  );

  const peerRevenuePerCustomer = data.type_comparison
    .filter((item) => item.customer_type !== customerType)
    .map((item) => item.revenue / Math.max(item.customers, 1));
  const peerAverage = peerRevenuePerCustomer.length
    ? peerRevenuePerCustomer.reduce((sum, value) => sum + value, 0) /
      peerRevenuePerCustomer.length
    : 0;
  const businessConclusion = tr(
    `该客群贡献 ${formatPercent(revenueShare, 1, true)} 的总收入，单客户收入约 ${formatMoney(averageCustomerValue, true)}，${peerAverage ? `相当于另外两类客群平均水平的 ${(averageCustomerValue / peerAverage * 100).toFixed(0)}%` : "暂无同业对比"}。复购率 ${data.summary.repurchase.toFixed(1)}%、满意度 ${data.summary.satisfaction.toFixed(2)}/5，商业价值${revenueShare >= 0.4 ? "较高，应作为核心经营对象" : "仍有提升空间，应优先验证增量场景"}；${data.summary.repurchase >= 65 ? "复购基础较好" : "留存仍需加强"}。`,
    `The segment contributes ${formatPercent(revenueShare, 1, true)} of total revenue and about ${formatMoney(averageCustomerValue, true)} per customer, ${peerAverage ? `${(averageCustomerValue / peerAverage * 100).toFixed(0)}% of the average for the other two groups` : "with no peer comparison available"}. Repurchase is ${data.summary.repurchase.toFixed(1)}% and satisfaction is ${data.summary.satisfaction.toFixed(2)}/5. Business value is therefore ${revenueShare >= 0.4 ? "high and should be treated as a core segment" : "still expandable and should be validated through incremental use cases"}; ${data.summary.repurchase >= 65 ? "the retention base is relatively strong" : "retention still needs improvement"}.`
  );

  const competitorNote = feedback?.competitor_mentions.length
    ? tr(
        `竞争反馈中 ${feedback.competitor_mentions[0].name} 被提及最多（${feedback.competitor_mentions[0].count} 次），可作为差异化信息验证的参照。`,
        `${feedback.competitor_mentions[0].name} is the most mentioned competitor (${feedback.competitor_mentions[0].count} mentions) and can serve as a reference for differentiation testing.`
      )
    : "";
  const opportunityConclusion = tr(
    `建议以${topProduct ? productName(topProduct.product_type, language) : "核心产品"}为承载，围绕「${priorityNeed}」设计一项可量化实验，并以${data.summary.price_sensitivity >= 4.2 ? "费用透明和分层报价" : "时效承诺与异常处理"}作为主要价值主张。实验同时观察转化、复购和贡献毛利，验证通过后再扩大投入。${competitorNote}`,
    `Use ${topProduct ? productName(topProduct.product_type, language) : "the lead product"} as the carrier and design one measurable pilot around "${priorityNeed}". Position the offer around ${data.summary.price_sensitivity >= 4.2 ? "fee transparency and tiered pricing" : "transit commitments and exception handling"}. Track conversion, repurchase and contribution margin together before scaling. ${competitorNote}`
  );

  return (
    <Panel
      title={tr("重点客群深度分析", "Key Segment Deep Dive")}
      eyebrow="QUALITATIVE SEGMENT READOUT"
      className="qualitative-deep-panel"
      evidenceTitle={tr("重点客群深度分析证据", "Key segment deep-dive evidence")}
      evidenceTitleEn="Key segment deep-dive evidence"
      evidenceIds={data.persona.sample_evidence ? [data.persona.sample_evidence] : []}
      evidenceScope={tr("当前客群经营、产品、反馈与客群对比数据", "Operating, product, feedback and peer comparison data for the selected segment")}
    >
      <div className="qual-summary">
        <div>
          <Badge tone="red" dot>{customerLabel}</Badge>
          <span>{tr("综合定性结论", "Overall qualitative conclusion")}</span>
          <h3>{summary}</h3>
        </div>
        <div className="qual-metric-row">
          <div><span>{tr("客户", "Customers")}</span><strong>{formatNumber(selected?.customers ?? data.summary.customers)}</strong></div>
          <div><span>{tr("收入贡献", "Revenue share")}</span><strong>{formatPercent(revenueShare, 1, true)}</strong></div>
          <div><span>{tr("单客户收入", "Revenue / customer")}</span><strong>{formatMoney(averageCustomerValue, true)}</strong></div>
          <div><span>{tr("复购率", "Repurchase")}</span><strong>{data.summary.repurchase.toFixed(1)}%</strong></div>
        </div>
      </div>
      <div className="qual-analysis-grid">
        <QualSection index="01" title={tr("客群特征分析", "Customer Profile")} text={profileConclusion} />
        <QualSection index="02" title={tr("消费行为分析", "Behavioral Analysis")} text={behaviorConclusion} />
        <QualSection index="03" title={tr("需求与痛点分析", "Needs & Pain Points")} text={needsConclusion} />
        <QualSection index="04" title={tr("商业价值分析", "Business Value")} text={businessConclusion} />
        <QualSection index="05" title={tr("营销机会分析", "Marketing Opportunities")} text={opportunityConclusion} wide />
      </div>
    </Panel>
  );
}

function QualSection({
  index,
  title,
  text,
  wide = false
}: {
  index: string;
  title: string;
  text: string;
  wide?: boolean;
}) {
  return (
    <article className={`qual-section ${wide ? "qual-section-wide" : ""}`}>
      <em>{index}</em>
      <div>
        <h4>{title}</h4>
        <p>{text}</p>
      </div>
    </article>
  );
}

function segmentLabel(value: string, language: "zh" | "en") {
  if (language === "zh") return value;
  return {
    高频高值: "High-frequency, high-value",
    核心贡献: "Core contribution",
    高潜成长: "High-potential growth",
    培育激活: "Nurture and activation"
  }[value] ?? value;
}
