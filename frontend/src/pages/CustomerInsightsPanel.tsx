import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { useLanguage } from "../language";
import type { CustomerInsightsData, CustomerScope } from "../types";
import {
  Badge,
  CHART_COLORS,
  Chart,
  ErrorBlock,
  LoadingBlock,
  Panel
} from "../ui";

export default function CustomerInsightsPanel({
  country,
  customerType,
  months
}: {
  country: string;
  customerType: CustomerScope;
  months: number;
}) {
  const { language, tr } = useLanguage();
  const [data, setData] = useState<CustomerInsightsData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    api
      .customerInsights(country, customerType, months)
      .then((result) => active && setData(result as CustomerInsightsData))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [country, customerType, months]);

  const ipaOption = useMemo(() => {
    if (!data) return {};
    const satisfactionValues = data.dimensions.map((item) => item.satisfaction);
    const importanceValues = data.dimensions.map((item) => item.importance);
    const threshold = data.methodology.ipa_threshold;
    const round1 = (value: number) => Math.round(value * 10) / 10;
    const satisfactionMin = round1(
      Math.max(
        1,
        Math.floor(Math.min(threshold, ...satisfactionValues) * 10) / 10 - 0.1
      )
    );
    const satisfactionMax = round1(
      Math.min(
        5,
        Math.ceil(Math.max(threshold, ...satisfactionValues) * 10) / 10 + 0.1
      )
    );
    const importanceMin = round1(
      Math.max(
        1,
        Math.floor(Math.min(threshold, ...importanceValues) * 10) / 10 - 0.1
      )
    );
    const importanceMax = round1(
      Math.min(
        5,
        Math.ceil(Math.max(threshold, ...importanceValues) * 10) / 10 + 0.1
      )
    );
    return {
      color: CHART_COLORS,
      grid: { top: 24, right: 28, bottom: 50, left: 54 },
      tooltip: {
        trigger: "item",
        formatter: (item: { data: { name: string; value: number[] } }) =>
          `${item.data.name}<br/>${tr("重要性", "Importance")} ${item.data.value[1].toFixed(2)}<br/>${tr("满意度", "Satisfaction")} ${item.data.value[0].toFixed(2)}`
      },
      xAxis: {
        name: tr("满意度", "Satisfaction"),
        min: satisfactionMin,
        max: satisfactionMax,
        scale: true,
        nameLocation: "middle",
        nameGap: 30,
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: {
          color: "#7a8089",
          formatter: (value: number) => Number(value).toFixed(1)
        }
      },
      yAxis: {
        name: tr("重要性", "Importance"),
        min: importanceMin,
        max: importanceMax,
        scale: true,
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: {
          color: "#7a8089",
          formatter: (value: number) => Number(value).toFixed(1)
        }
      },
      series: [
        {
          type: "scatter",
          symbolSize: (value: number[]) => 12 + Math.sqrt(value[2] || 0) * 1.8,
          data: data.dimensions.map((item, index) => ({
            name: language === "zh" ? item.label : item.label_en,
            value: [item.satisfaction, item.importance, item.negative_rate_pct],
            itemStyle: {
              color: CHART_COLORS[index],
              opacity: 0.88,
              borderColor: "#fff",
              borderWidth: 2
            }
          })),
          emphasis: { scale: 1.12 },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "#aeb4ba", type: "dashed" },
            data: [
              { xAxis: data.methodology.ipa_threshold },
              { yAxis: data.methodology.ipa_threshold }
            ]
          }
        }
      ]
    };
  }, [data, language, tr]);

  const bubbleOption = useMemo(() => {
    if (!data) return {};
    const denominator = Math.max(
      data.dimensions.reduce((sum, item) => sum + item.topic_mentions, 0),
      1
    );
    const mentionRates = data.dimensions.map(
      (item) => (item.topic_mentions / denominator) * 100
    );
    const negativeShares = data.dimensions.map((item) => item.negative_rate_pct);
    const mentionMax = Math.min(
      100,
      Math.ceil((Math.max(20, ...mentionRates) * 1.25) / 10) * 10
    );
    const negativeMax = Math.min(
      100,
      Math.ceil((Math.max(40, ...negativeShares) * 1.2) / 10) * 10
    );
    return {
      color: CHART_COLORS,
      grid: { top: 24, right: 28, bottom: 50, left: 58 },
      tooltip: {
        trigger: "item",
        formatter: (item: { data: { name: string; value: number[] } }) =>
          `${item.data.name}<br/>${tr("主题提及率", "Topic mention rate")} ${item.data.value[1].toFixed(1)}%<br/>${tr("负面占比", "Negative share")} ${item.data.value[0].toFixed(1)}%<br/>${tr("提及次数", "Mentions")} ${item.data.value[2]}`
      },
      xAxis: {
        name: tr("负面占比", "Negative share"),
        min: 0,
        max: negativeMax,
        scale: true,
        nameLocation: "middle",
        nameGap: 30,
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: { color: "#7a8089", formatter: "{value}%" }
      },
      yAxis: {
        name: tr("主题提及率", "Mention rate"),
        min: 0,
        max: mentionMax,
        scale: true,
        splitLine: { lineStyle: { color: "#edf0f2" } },
        axisLabel: { color: "#7a8089", formatter: "{value}%" }
      },
      series: [
        {
          type: "scatter",
          symbolSize: (value: number[]) => 12 + Math.sqrt(value[2] || 0) * 1.6,
          data: data.dimensions.map((item, index) => ({
            name: language === "zh" ? item.label : item.label_en,
            value: [
              item.negative_rate_pct,
              item.topic_mentions / denominator * 100,
              item.topic_mentions
            ],
            itemStyle: {
              color: CHART_COLORS[index % CHART_COLORS.length],
              opacity: 0.86,
              borderColor: "#fff",
              borderWidth: 2
            }
          })),
          emphasis: { scale: 1.12 }
        }
      ]
    };
  }, [data, language, tr]);

  if (error) return <ErrorBlock message={error} />;
  if (!data) {
    return <LoadingBlock label={tr("正在融合问卷重要性与客户声音", "Combining survey importance and customer voice")} />;
  }

  return (
    <div className="page-stack customer-insights-section">
      <div className="customer-ipa-grid">
        <Panel
          title={tr("IPA 重要性－满意度分析", "IPA importance–satisfaction analysis")}
          eyebrow={`${data.survey_sample} SURVEY RESPONSES`}
          action={<Badge tone="blue">{tr("阈值 3.5", "Threshold 3.5")}</Badge>}
          evidenceTitle={tr("IPA 重要性－满意度分析证据", "IPA analysis evidence")}
          evidenceTitleEn="IPA analysis evidence"
          evidenceIds={data.evidence_ids}
          evidenceScope={tr("融合问卷重要性、满意度与客户声音", "Fused survey importance, satisfaction and customer voice")}
        >
          <Chart option={ipaOption} height={330} />
          <div className="chart-legend-grid">
            {data.dimensions.map((item, index) => (
              <div key={item.key}>
                <i style={{ backgroundColor: CHART_COLORS[index] }} />
                <span>{language === "zh" ? item.label : item.label_en}</span>
                <small>
                  {tr("满意度", "Sat.")} {item.satisfaction.toFixed(2)}
                  {" · "}
                  {tr("重要性", "Imp.")} {item.importance.toFixed(2)}
                </small>
              </div>
            ))}
          </div>
          <div className="chart-footnote">
            {tr(
              "右上为保持优势，左上为优先改善；气泡大小反映负面主题提及率。",
              "Top-right indicates strengths to maintain; top-left indicates priority improvement. Bubble size reflects negative topic mention rate."
            )}
          </div>
        </Panel>
        <Panel
          title={tr("融合痛点优先级", "Fused pain-point priority")}
          eyebrow={`${data.feedback_sample} APP REVIEWS`}
          className="pain-priority-panel"
          action={<Badge tone="amber">{tr("覆盖度 90%", "90% coverage")}</Badge>}
          evidenceTitle={tr("融合痛点优先级证据", "Fused pain-point evidence")}
          evidenceTitleEn="Fused pain-point evidence"
          evidenceIds={data.evidence_ids}
          evidenceScope={tr("问卷维度、反馈主题与痛点权重", "Survey dimensions, feedback topics and pain-point weights")}
        >
          <div className="pain-priority-list">
            {data.dimensions.map((item) => (
              <div key={item.key}>
                <span className="pain-rank">0{item.rank}</span>
                <div>
                  <strong>{language === "zh" ? item.label : item.label_en}</strong>
                  <small>
                    {tr("重要性", "Importance")} {item.importance.toFixed(2)} ·{" "}
                    {tr("满意度", "Satisfaction")} {item.satisfaction.toFixed(2)} ·{" "}
                    {tr("负面率", "Negative rate")} {item.negative_rate_pct}%
                  </small>
                  <div className="pain-bar">
                    <span style={{ width: `${item.pain_score}%` }} />
                  </div>
                </div>
                <strong>{item.pain_score}</strong>
              </div>
            ))}
          </div>
          <div className="method-note">
            <strong>{tr("计算口径", "Method")}</strong>
            <p>{tr(data.methodology.note, "Customer-value impact is missing and excluded. The remaining indicators cover 90% of the weighted method.")}</p>
          </div>
        </Panel>
      </div>
      <Panel
        title={tr("VOC 主题气泡", "VOC topic bubble")}
        eyebrow="NEGATIVE SHARE × MENTION RATE"
        evidenceTitle={tr("VOC 主题气泡证据", "VOC topic bubble evidence")}
        evidenceTitleEn="VOC topic bubble evidence"
        evidenceIds={data.evidence_ids}
        evidenceScope={tr("主题提及、负面占比与样本量", "Topic mentions, negative share and sample size")}
      >
        <Chart option={bubbleOption} height={300} />
        <div className="chart-legend-grid">
          {data.dimensions.map((item, index) => {
            const denominator = Math.max(
              data.dimensions.reduce((sum, row) => sum + row.topic_mentions, 0),
              1
            );
            return (
              <div key={item.key}>
                <i style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
                <span>{language === "zh" ? item.label : item.label_en}</span>
                <small>
                  {tr("提及率", "Mention")} {(item.topic_mentions / denominator * 100).toFixed(1)}%
                  {" · "}
                  {tr("负面", "Negative")} {item.negative_rate_pct}%
                </small>
              </div>
            );
          })}
        </div>
        <div className="chart-footnote">
          {tr(
            "横轴为负面占比，纵轴为主题提及率，气泡面积为提及次数；点击趋势和原文可从客户声音页下钻。",
            "X-axis is negative share, Y-axis is topic mention rate and bubble size is mention count. Drill into source reviews from Voice of Customer."
          )}
        </div>
      </Panel>
    </div>
  );
}

