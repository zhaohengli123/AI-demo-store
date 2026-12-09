from __future__ import annotations

import math
import csv
import io
from statistics import NormalDist
from typing import Any

from .db import get_db


COUNTRY_NAMES = {
    "SGP": {"zh": "新加坡", "en": "Singapore"},
    "MYS": {"zh": "马来西亚", "en": "Malaysia"},
    "VNM": {"zh": "越南", "en": "Vietnam"},
}

CUSTOMER_TYPE_NAMES = {
    "local_seller": {"zh": "马来西亚本地卖家", "en": "Malaysia local seller"},
    "china_seller": {"zh": "中国出海马来西亚卖家", "en": "China cross-border seller"},
    "individual": {"zh": "马来西亚个人客户", "en": "Malaysia individual"},
}

PRODUCT_NAMES = {
    "cross_border_express": "跨境快递",
    "ecommerce_line": "跨境电商专线",
    "bonded_fulfillment": "保税/履约服务",
    "heavy_freight": "跨境重货",
}

TOPIC_NAMES = {
    "price": "价格",
    "delivery": "配送时效",
    "clearance": "清关",
    "tracking": "物流追踪",
    "customer_service": "客户服务",
    "pickup": "揽收",
    "security": "运输安全",
    "documentation": "单证",
    "returns": "退件",
}

AUDIENCE_NAMES = {
    "all": "全部客群",
    "local_seller": "本地卖家",
    "china_seller": "中国出海卖家",
    "individual": "个人客户",
}

LATEST_MONTH = "2026-11"
DEFAULT_WEIGHTS = {
    "demand": 20.0,
    "growth": 20.0,
    "trade": 15.0,
    "competition": 15.0,
    "capability": 20.0,
    "feasibility": 10.0,
}


def period_start(months: int) -> str:
    if months not in {3, 6, 12}:
        raise ValueError("months must be 3, 6 or 12")
    year, month = map(int, LATEST_MONTH.split("-"))
    total = year * 12 + (month - 1) - (months - 1)
    return f"{total // 12:04d}-{total % 12 + 1:02d}"


def period_label(months: int) -> str:
    return {3: "最近 3 个月", 6: "最近 6 个月", 12: "最近 12 个月"}[months]


def audience_hypothesis(customer_type: str) -> str:
    return {
        "all": "全体客户的价值结构、服务需求与反馈主题存在差异，应先完成一级客群和需求分层再制定策略。",
        "local_seller": "本地卖家的稳定补货与清关可视化组合可能提升复购，需通过增长实验验证。",
        "china_seller": "中国出海卖家的末端体验与退件可视化组合可能提升留存，需通过增长实验验证。",
        "individual": "面向个人客户的透明价格套餐与基础追踪可能提升转化，需通过增长实验验证。",
    }[customer_type]


def revenue_growth(values: list[float | int]) -> float:
    numeric = [float(value) for value in values if value is not None]
    if len(numeric) < 2:
        return 0.0
    midpoint = max(1, len(numeric) // 2)
    first = sum(numeric[:midpoint]) / midpoint
    second_values = numeric[midpoint:] or numeric[-1:]
    second = sum(second_values) / len(second_values)
    if first <= 0:
        return 0.0
    return round((second / first - 1) * 100, 1)


def _normalize_map(values: dict[str, float]) -> dict[str, float]:
    low = min(values.values())
    high = max(values.values())
    if math.isclose(low, high):
        return {key: 50.0 for key in values}
    return {
        key: round((value - low) / (high - low) * 100, 1)
        for key, value in values.items()
    }


def market_scores(weights: dict[str, float] | None = None) -> list[dict]:
    requested = {**DEFAULT_WEIGHTS, **(weights or {})}
    total_weight = sum(max(value, 0) for value in requested.values())
    if total_weight <= 0:
        raise ValueError("Weight sum must be greater than zero")
    normalized_weights = {
        key: max(value, 0) / total_weight for key, value in requested.items()
    }
    with get_db() as conn:
        all_metrics: dict[str, dict[str, dict]] = {}
        for code in COUNTRY_NAMES:
            rows = _many(
                conn,
                "SELECT * FROM market_metrics WHERE country_code = ?",
                (code,),
            )
            all_metrics[code] = {row["metric_key"]: row for row in rows}

    raw_dimensions = {
        "demand": {
            code: math.log1p(metrics["logistics_market_bn"]["value"])
            for code, metrics in all_metrics.items()
        },
        "growth": {
            code: (
                metrics["logistics_growth"]["value"] * 0.6
                + metrics["ecommerce_growth"]["value"] * 0.4
            )
            for code, metrics in all_metrics.items()
        },
        "trade": {
            code: math.log1p(
                metrics["gdp_usd"]["value"]
                * metrics["trade_pct_gdp"]["value"]
                / 100
            )
            for code, metrics in all_metrics.items()
        },
        "competition": {
            code: -metrics["competition_intensity"]["value"]
            for code, metrics in all_metrics.items()
        },
        "capability": {
            code: metrics["readiness"]["value"]
            for code, metrics in all_metrics.items()
        },
        "feasibility": {
            code: (
                metrics["readiness"]["value"] * 0.65
                + (100 - metrics["competition_intensity"]["value"]) * 0.35
            )
            for code, metrics in all_metrics.items()
        },
    }
    normalized = {
        dimension: _normalize_map(values)
        for dimension, values in raw_dimensions.items()
    }
    labels = {
        "demand": "市场需求规模",
        "growth": "增长潜力",
        "trade": "贸易开放度（代理）",
        "competition": "竞争进入空间",
        "capability": "顺丰能力匹配度",
        "feasibility": "经营及合规可行性",
    }
    output = []
    for code, metrics in all_metrics.items():
        components = [
            {
                "key": dimension,
                "label": labels[dimension],
                "value": normalized[dimension][code],
                "weight": round(normalized_weights[dimension] * 100, 1),
                "raw_value": round(raw_dimensions[dimension][code], 4),
                "raw": {
                    "demand": f"物流市场 USD {metrics['logistics_market_bn']['value']:.1f}bn",
                    "growth": f"物流增长 {metrics['logistics_growth']['value']:.1f}% · 电商增长 {metrics['ecommerce_growth']['value']:.1f}%",
                    "trade": f"贸易额占 GDP {metrics['trade_pct_gdp']['value']:.1f}%",
                    "competition": f"竞争强度 {metrics['competition_intensity']['value']:.0f}/100",
                    "capability": "国际寄递与跨境物流能力匹配（演示覆盖代理）",
                    "feasibility": f"基础设施 {metrics['readiness']['value']:.0f}/100",
                }[dimension],
                "evidence_ids": (
                    ["EV-SF-CAP-01", metrics["readiness"]["evidence_id"]]
                    if dimension == "capability"
                    else
                    [
                    metrics[key]["evidence_id"]
                    for key in (
                        ["logistics_market_bn", "ecommerce_gmv_bn"]
                        if dimension == "demand"
                        else ["logistics_growth", "ecommerce_growth"]
                        if dimension == "growth"
                        else ["gdp_usd", "trade_pct_gdp"]
                        if dimension == "trade"
                        else ["competition_intensity"]
                        if dimension == "competition"
                        else ["readiness"]
                    )
                    ]
                ),
            }
            for dimension in labels
        ]
        total = round(
            sum(
                normalized[dimension][code] * normalized_weights[dimension]
                for dimension in labels
            ),
            1,
        )
        output.append(
            {
                "country_code": code,
                "score": total,
                "completeness": 100,
                "components": components,
            }
        )
    return output


def two_proportion_sample_size(
    p0: float, p1: float, alpha: float = 0.05, power: float = 0.8
) -> int:
    if not (0 < p0 < 1 and 0 < p1 < 1) or p0 == p1:
        raise ValueError("Invalid conversion rates")
    normal = NormalDist()
    p_bar = (p0 + p1) / 2
    z_alpha = normal.inv_cdf(1 - alpha / 2)
    z_beta = normal.inv_cdf(power)
    numerator = (
        z_alpha * math.sqrt(2 * p_bar * (1 - p_bar))
        + z_beta * math.sqrt(p0 * (1 - p0) + p1 * (1 - p1))
    ) ** 2
    return math.ceil(numerator / ((p1 - p0) ** 2))


def _one(conn, sql: str, params: tuple[Any, ...] = ()) -> dict:
    row = conn.execute(sql, params).fetchone()
    return dict(row) if row else {}


def _many(conn, sql: str, params: tuple[Any, ...] = ()) -> list[dict]:
    return [dict(row) for row in conn.execute(sql, params).fetchall()]


def _calculated_evidence(evidence_id: str) -> dict | None:
    """Return provenance for derived indicators that have no raw evidence row."""
    common = {
        "source_id": "SRC-CALC-MARKET",
        "source_name": "SF Global Insight AI 计算引擎",
        "institution": "SF Global Insight AI",
        "source_url": None,
        "data_type": "calculated",
        "quality_status": "valid",
        "review_status": "approved",
        "period": "2026-11",
        "accessed_at": "2026-12-07",
        "published_at": None,
        "locator": "backend/app/analytics.py",
        "code_key": "analytics",
    }
    if evidence_id == "EV-CALC-GLOBAL-RANKING":
        scores = sorted(market_scores(), key=lambda item: item["score"], reverse=True)
        rows = [
            {
                "rank": index + 1,
                "country_code": item["country_code"],
                "country": COUNTRY_NAMES[item["country_code"]]["zh"],
                "score": item["score"],
                "normalized_components": {
                    component["key"]: component["value"]
                    for component in item["components"]
                },
                "weights_pct": {
                    component["key"]: component["weight"]
                    for component in item["components"]
                },
            }
            for index, item in enumerate(scores)
        ]
        return {
            **common,
            "evidence_id": evidence_id,
            "title": "三国市场优先级综合评分",
            "metric_key": "global_country_ranking",
            "country_code": None,
            "value_text": " > ".join(row["country"] for row in rows),
            "unit": "rank",
            "definition": "对三国六项市场指标做跨市场归一化，再按用户权重加权得到相对机会指数。",
            "excerpt": "；".join(
                f"{row['country']} {row['score']:.1f}/100（第 {row['rank']}）"
                for row in rows
            ),
            "methodology": {
                "formula": "Score = Σ(normalized_component_i × weight_i)，其中 min-max 归一化范围为当前三国。",
                "steps": [
                    "读取物流规模、物流与电商增长、GDP、贸易占 GDP、竞争强度和基础设施指标。",
                    "需求规模与贸易额采用 log1p 压缩规模差异，竞争强度取反向值。",
                    "六项指标在三国范围内做 min-max 归一化到 0–100。",
                    "按当前权重归一化后加权求和，并按得分降序排名。",
                ],
                "parameters": {"default_weights_pct": DEFAULT_WEIGHTS},
                "coverage_pct": 100,
            },
            "related_records": rows,
        }

    if evidence_id.startswith("EV-CALC-COUNTRY-SCORE-"):
        code = evidence_id.removeprefix("EV-CALC-COUNTRY-SCORE-")
        if code not in COUNTRY_NAMES:
            return None
        rows = {item["country_code"]: item for item in market_scores()}
        item = rows[code]
        weighted = [
            {
                "component": component["label"],
                "key": component["key"],
                "normalized_value": component["value"],
                "weight_pct": component["weight"],
                "weighted_contribution": round(
                    component["value"] * component["weight"] / 100, 2
                ),
                "raw": component["raw"],
                "evidence_ids": component["evidence_ids"],
            }
            for component in item["components"]
        ]
        return {
            **common,
            "evidence_id": evidence_id,
            "title": f"{COUNTRY_NAMES[code]['zh']}市场机会相对指数",
            "metric_key": "country_opportunity_score",
            "country_code": code,
            "value_text": f"{item['score']:.1f}",
            "unit": "/100",
            "definition": "用于三国相对优先级判断的加权综合指数，不代表绝对市场规模或可获取收入。",
            "excerpt": " = ".join(
                [
                    f"综合得分 {item['score']:.1f}",
                    " + ".join(
                        f"{row['normalized_value']:.1f}×{row['weight_pct']:.1f}%"
                        for row in weighted
                    ),
                ]
            ),
            "methodology": {
                "formula": "Score = Σ(min-max normalized raw dimension × normalized user weight)。",
                "steps": [
                    "读取六项国家级市场指标并保留原始字段。",
                    "需求规模使用 log1p、增长使用 60% 物流增长 + 40% 电商增长、贸易使用 log1p(GDP × 贸易占 GDP)。",
                    "竞争进入空间使用 100 的竞争强度反向值；可行性使用 65% 基础设施 + 35% 竞争空间。",
                    "在三国范围内 min-max 归一化，并按当前权重加权求和。",
                ],
                "parameters": {
                    "normalization_scope": "SGP/MYS/VNM",
                    "default_weights_pct": DEFAULT_WEIGHTS,
                },
                "coverage_pct": 100,
            },
            "related_records": weighted,
        }

    if evidence_id.startswith("EV-CALC-MARKET-SIZE-"):
        code = evidence_id.removeprefix("EV-CALC-MARKET-SIZE-")
        if code not in COUNTRY_NAMES:
            return None
        with get_db() as conn:
            metric = _one(
                conn,
                """
                SELECT * FROM market_metrics
                WHERE country_code=? AND metric_key='logistics_market_bn'
                """,
                (code,),
            )
        if not metric:
            return None
        tam = float(metric["value"])
        sam_rate = 0.52
        som_share = 0.062
        sam = round(tam * sam_rate, 2)
        som = round(sam * som_share, 2)
        return {
            **common,
            "evidence_id": evidence_id,
            "title": f"{COUNTRY_NAMES[code]['zh']} TAM / SAM / SOM 情景测算",
            "metric_key": "tam_sam_som",
            "country_code": code,
            "value_text": f"TAM {tam:.2f} / SAM {sam:.2f} / SOM {som:.2f}",
            "unit": "USD bn",
            "definition": "基于演示物流市场规模的透明情景估算，不是公开报告原值或确定销售目标。",
            "excerpt": f"TAM={tam:.2f}；SAM={tam:.2f}×52%={sam:.2f}；SOM={sam:.2f}×6.2%={som:.2f} USD bn。",
            "methodology": {
                "formula": "SAM = TAM × 52%；SOM = SAM × 6.2%。",
                "steps": [
                    "从市场指标表读取 TAM 演示值。",
                    "以 52% 的可服务产品与客群比例计算 SAM。",
                    "以 18 个月内可争取 SAM 的 6.2% 计算 SOM。",
                    "保留全部假设参数，便于情景敏感性复核。",
                ],
                "parameters": {
                    "serviceable_rate": sam_rate,
                    "obtainable_share_18m": som_share,
                },
                "coverage_pct": 100,
            },
            "related_records": [
                {"stage": "TAM", "value": tam, "formula": "source metric"},
                {"stage": "SAM", "value": sam, "formula": f"{tam:.2f} × {sam_rate:.0%}"},
                {"stage": "SOM", "value": som, "formula": f"{sam:.2f} × {som_share:.1%}"},
            ],
        }

    if evidence_id.startswith("EV-CALC-MARKET-PRESENCE-"):
        code = evidence_id.removeprefix("EV-CALC-MARKET-PRESENCE-")
        if code not in COUNTRY_NAMES:
            return None
        with get_db() as conn:
            rows = _many(
                conn,
                """
                SELECT c.customer_type,
                       COUNT(DISTINCT c.customer_id) AS customers,
                       ROUND(SUM(cm.revenue_usd) / 1000000.0, 2) AS revenue_m,
                       ROUND(SUM(cm.orders) / 1000.0, 1) AS orders_k,
                       ROUND(AVG(cm.repurchase_rate) * 100, 1) AS repurchase_pct,
                       ROUND(AVG(cm.satisfaction), 2) AS satisfaction
                FROM customers c
                JOIN customer_monthly cm ON cm.customer_id=c.customer_id
                WHERE c.country_code=? AND cm.month>=?
                GROUP BY c.customer_type
                ORDER BY revenue_m DESC
                """,
                (code, period_start(12)),
            )
        for row in rows:
            row["customer_type_label"] = CUSTOMER_TYPE_NAMES[row["customer_type"]]["zh"]
        return {
            **common,
            "evidence_id": evidence_id,
            "title": f"{COUNTRY_NAMES[code]['zh']}顺丰样本经营布局",
            "metric_key": "sf_market_presence",
            "country_code": code,
            "value_text": f"{sum(row['customers'] for row in rows)} customers",
            "unit": "customers",
            "definition": "按模拟客户经营表聚合的收入、订单、客户数和复购表现，不代表顺丰真实财务数据。",
            "excerpt": "；".join(
                f"{row['customer_type_label']}：{row['customers']} 客户、收入 {row['revenue_m']} USD m、订单 {row['orders_k']}k"
                for row in rows
            ),
            "methodology": {
                "formula": "SUM(customer_monthly.revenue_usd)、SUM(orders)、COUNT(DISTINCT customer_id)、AVG(repurchase_rate)。",
                "steps": [
                    "按国家筛选客户实体。",
                    "读取最近 12 个月客户月度经营记录。",
                    "按客户类型聚合收入、订单、复购率和满意度。",
                ],
                "parameters": {
                    "period_months": 12,
                    "data_version": "demo_v2.0_2026-12-07",
                },
                "coverage_pct": 100,
            },
            "related_records": rows,
        }

    if evidence_id == "EV-CALC-GLOBAL-TREND":
        with get_db() as conn:
            rows = _many(
                conn,
                """
                SELECT year,
                       ROUND(SUM(ecommerce_gmv_bn), 2) AS ecommerce_gmv_bn,
                       ROUND(SUM(logistics_market_bn), 2) AS logistics_market_bn,
                       GROUP_CONCAT(country_code, ',') AS markets
                FROM market_history
                GROUP BY year
                ORDER BY year
                """,
            )
        return {
            **common,
            "evidence_id": evidence_id,
            "title": "三国市场趋势序列",
            "metric_key": "global_market_trend",
            "country_code": None,
            "value_text": f"{len(rows)} years",
            "unit": "years",
            "definition": "新加坡、马来西亚、越南三国年度电商与物流市场演示序列的按年汇总。",
            "excerpt": "；".join(
                f"{row['year']} 电商 {row['ecommerce_gmv_bn']} / 物流 {row['logistics_market_bn']} USD bn"
                for row in rows
            ),
            "methodology": {
                "formula": "按 year 分组，对三国 ecommerce_gmv_bn 与 logistics_market_bn 分别 SUM。",
                "steps": [
                    "读取 market_history 年度市场序列。",
                    "按年份对三国电商 GMV 和物流市场规模求和。",
                    "保留原始纪年，不使用预测模型外推。",
                ],
                "parameters": {"markets": "SGP/MYS/VNM", "years": "2022–2026"},
                "coverage_pct": 100,
            },
            "related_records": rows,
        }

    if evidence_id == "EV-CALC-GLOBAL-PORTFOLIO":
        with get_db() as conn:
            rows = _many(
                conn,
                """
                SELECT c.country_code,
                       COUNT(DISTINCT c.customer_id) AS customers,
                       ROUND(SUM(cm.revenue_usd) / 1000000.0, 2) AS revenue_m,
                       ROUND(SUM(cm.orders) / 1000.0, 1) AS orders_k,
                       ROUND(AVG(cm.satisfaction), 2) AS satisfaction
                FROM customers c
                JOIN customer_monthly cm ON cm.customer_id=c.customer_id
                WHERE cm.month>=?
                GROUP BY c.country_code
                ORDER BY revenue_m DESC
                """,
                (period_start(12),),
            )
        for row in rows:
            row["country"] = COUNTRY_NAMES[row["country_code"]]["zh"]
        return {
            **common,
            "evidence_id": evidence_id,
            "title": "三国模拟客户组合汇总",
            "metric_key": "global_portfolio",
            "country_code": None,
            "value_text": f"{sum(row['customers'] for row in rows)} simulated customers",
            "unit": "customers",
            "definition": "按国家聚合的模拟客户数量、收入、订单和满意度，不代表顺丰真实市场覆盖。",
            "excerpt": "；".join(
                f"{row['country']}：{row['customers']} 客户、收入 {row['revenue_m']} USD m"
                for row in rows
            ),
            "methodology": {
                "formula": "按 country_code 聚合 COUNT(DISTINCT customer_id)、SUM(revenue_usd)、SUM(orders)、AVG(satisfaction)。",
                "steps": [
                    "筛选最近 12 个月模拟客户月度经营记录。",
                    "按国家聚合客户、收入、订单和满意度。",
                    "对三国结果再次求和形成样本组合汇总。",
                ],
                "parameters": {"period_months": 12, "data_version": "demo_v2.0_2026-12-07"},
                "coverage_pct": 100,
            },
            "related_records": rows,
        }

    if evidence_id == "EV-CALC-GLOBAL-VOC-SUMMARY" or evidence_id.startswith(
        "EV-CALC-MARKET-VOC-SUMMARY-"
    ):
        country_code = (
            None
            if evidence_id == "EV-CALC-GLOBAL-VOC-SUMMARY"
            else evidence_id.removeprefix("EV-CALC-MARKET-VOC-SUMMARY-")
        )
        if country_code is not None and country_code not in COUNTRY_NAMES:
            return None
        condition = "AND f.country_code=?" if country_code else ""
        params: tuple[Any, ...] = (
            (period_start(12), country_code)
            if country_code
            else (period_start(12),)
        )
        with get_db() as conn:
            rows = _many(
                conn,
                f"""
                SELECT f.country_code, fa.topic, COUNT(*) AS negative_mentions
                FROM feedback_aspects fa
                JOIN feedbacks f ON f.feedback_id=fa.feedback_id
                WHERE substr(f.feedback_at,1,7)>=?
                  AND fa.sentiment='negative' {condition}
                GROUP BY f.country_code, fa.topic
                ORDER BY negative_mentions DESC
                """,
                params,
            )
        total = sum(row["negative_mentions"] for row in rows)
        for row in rows:
            row["topic_label"] = TOPIC_NAMES.get(row["topic"], row["topic"])
            row["share_pct"] = round(row["negative_mentions"] / max(total, 1) * 100, 1)
        market = (
            COUNTRY_NAMES[country_code]["zh"]
            if country_code
            else "三国样本"
        )
        return {
            **common,
            "evidence_id": evidence_id,
            "title": f"{market}客户负面反馈主题统计",
            "metric_key": "market_voc_summary" if country_code else "global_voc_summary",
            "country_code": country_code,
            "value_text": f"{total} negative aspect mentions",
            "unit": "mentions",
            "definition": "对模拟客户反馈中的负面方面标签进行主题计数和占比计算。该结果仅表示反馈信号，不等同于真实市场需求规模。",
            "excerpt": "；".join(
                f"{row['topic_label']} {row['negative_mentions']} 次（{row['share_pct']}%）"
                for row in rows[:6]
            ),
            "methodology": {
                "formula": "主题占比 = 负面方面提及次数 ÷ 所选范围内全部负面方面提及次数。",
                "steps": [
                    "按国家与最近 12 个月筛选模拟客户反馈。",
                    "保留 sentiment=negative 的方面级标签。",
                    "按主题汇总提及次数并计算占比。",
                    "占比仅用于识别待验证的服务议题，不直接推导市场规模。",
                ],
                "parameters": {"period_months": 12, "scope": market},
                "coverage_pct": 100,
            },
            "related_records": rows,
        }
    return None


def _country(code: str) -> dict:
    return {"code": code, **COUNTRY_NAMES.get(code, {"zh": code, "en": code})}


def get_meta(ai_configured: bool, model: str) -> dict:
    with get_db() as conn:
        sources = _many(conn, "SELECT * FROM source_registry ORDER BY source_id")
        feedback_count = _one(conn, "SELECT COUNT(*) AS n FROM feedbacks")["n"]
        customer_count = _one(conn, "SELECT COUNT(*) AS n FROM customers")["n"]
        survey_count = _one(conn, "SELECT COUNT(*) AS n FROM survey_responses")["n"]
    return {
        "product": "SF Global Insight AI",
        "data_version": "demo_v2.0_2026-12-07",
        "as_of": "2026-11-30",
        "countries": [_country(code) for code in COUNTRY_NAMES],
        "customerTypes": [
            {"code": code, **name} for code, name in CUSTOMER_TYPE_NAMES.items()
        ],
        "products": [{"code": code, "name": name} for code, name in PRODUCT_NAMES.items()],
        "filters": {
            "timeRange": "最近 12 个月",
            "industry": "全部行业",
        },
        "coverage": {
            "customers": customer_count,
            "feedback": feedback_count,
            "surveys": survey_count,
            "sources": len(sources),
        },
        "ai": {"configured": ai_configured, "model": model if ai_configured else None},
        "labels": {
            "dataModes": [
                "真实公开数据",
                "模拟经营数据",
                "预置结构化分析",
                "实时 AI",
                "规则草稿",
            ]
        },
    }


def _kpi_for_country(
    conn, code: str, customer_type: str | None, months: int, score: dict | None = None
) -> dict[str, Any]:
    metrics = {
        row["metric_key"]: row
        for row in _many(
            conn, "SELECT * FROM market_metrics WHERE country_code = ?", (code,)
        )
    }
    score = score or market_scores()[list(COUNTRY_NAMES).index(code)]
    type_clause = " AND c.customer_type = ?" if customer_type else ""
    params: tuple[Any, ...] = (
        (code, customer_type, period_start(months))
        if customer_type else (code, period_start(months))
    )
    ops = _one(
        conn,
        f"""
        SELECT
            ROUND(SUM(cm.revenue_usd) / 1000000.0, 2) AS revenue_m_usd,
            ROUND(SUM(cm.orders) / 1000.0, 1) AS orders_k,
            ROUND(AVG(cm.satisfaction), 2) AS satisfaction,
            COUNT(DISTINCT cm.customer_id) AS customers
        FROM customer_monthly cm
        JOIN customers c ON c.customer_id = cm.customer_id
        WHERE c.country_code = ? {type_clause} AND cm.month >= ?
        """,
        params,
    )
    sample = _one(
        conn,
        f"""
        SELECT MIN(cm.evidence_id) AS evidence_id
        FROM customer_monthly cm
        JOIN customers c ON c.customer_id = cm.customer_id
        WHERE c.country_code = ? {type_clause} AND cm.month >= ?
        """,
        params,
    )
    return {
        "country": _country(code),
        "score": score["score"],
        "completeness": score["completeness"],
        "score_components": score["components"],
        "metrics": {
            "gdp": metrics["gdp_usd"]["value"],
            "trade_pct_gdp": metrics["trade_pct_gdp"]["value"],
            "ecommerce_gmv": metrics["ecommerce_gmv_bn"]["value"],
            "ecommerce_growth": metrics["ecommerce_growth"]["value"],
            "logistics_market": metrics["logistics_market_bn"]["value"],
            "logistics_growth": metrics["logistics_growth"]["value"],
            "revenue": ops["revenue_m_usd"],
            "orders": ops["orders_k"],
            "customers": ops["customers"],
            "satisfaction": ops["satisfaction"],
        },
        "metric_evidence": {
            key: metrics[key]["evidence_id"] for key in metrics
        },
        "sample_evidence_id": sample.get("evidence_id"),
    }


def get_overview(
    customer_type: str = "all",
    months: int = 12,
    weights: dict[str, float] | None = None,
) -> dict:
    if customer_type not in {*CUSTOMER_TYPE_NAMES, "all"}:
        raise ValueError("Unknown customer type")
    normalized_type = None if customer_type == "all" else customer_type
    start_month = period_start(months)
    dynamic_scores = {
        item["country_code"]: item for item in market_scores(weights)
    }
    with get_db() as conn:
        countries = [
            _kpi_for_country(
                conn, code, normalized_type, months, dynamic_scores[code]
            )
            for code in COUNTRY_NAMES
        ]
        type_clause = " AND c.customer_type = ?" if normalized_type else ""
        trend_params: tuple[Any, ...] = (
            (start_month, normalized_type)
            if normalized_type else (start_month,)
        )
        trends = _many(
            conn,
            f"""
            SELECT c.country_code, cm.month,
                   ROUND(SUM(cm.revenue_usd) / 1000000.0, 2) AS revenue,
                   ROUND(SUM(cm.orders) / 1000.0, 1) AS orders
            FROM customer_monthly cm
            JOIN customers c ON c.customer_id = cm.customer_id
            WHERE cm.month >= ? {type_clause}
            GROUP BY c.country_code, cm.month
            ORDER BY cm.month, c.country_code
            """,
            trend_params,
        )
        market_hist = _many(
            conn,
            f"""
            SELECT country_code, year, ecommerce_gmv_bn, logistics_market_bn
            FROM market_history ORDER BY year, country_code
            """,
        )
        feedback_type_clause = " AND customer_type = ?" if normalized_type else ""
        feedback_params: tuple[Any, ...] = (
            (start_month, normalized_type)
            if normalized_type else (start_month,)
        )
        feedback = _one(
            conn,
            f"""
            SELECT
              COALESCE(ROUND(100.0 * SUM(CASE WHEN overall_sentiment='positive' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1), 0) AS positive_pct,
              COALESCE(ROUND(100.0 * SUM(CASE WHEN overall_sentiment='negative' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1), 0) AS negative_pct,
              COUNT(*) AS total
            FROM feedbacks
            WHERE substr(feedback_at,1,7) >= ? {feedback_type_clause}
            """,
            feedback_params,
        )
        industry_mix = _many(
            conn,
            f"""
            SELECT c.industry,
                   COUNT(DISTINCT c.customer_id) AS customers,
                   ROUND(SUM(cm.revenue_usd), 0) AS revenue,
                   ROUND(SUM(cm.orders), 0) AS orders
            FROM customers c
            JOIN customer_monthly cm ON cm.customer_id=c.customer_id
            WHERE cm.month >= ? {type_clause}
            GROUP BY c.industry
            ORDER BY revenue DESC
            """,
            trend_params,
        )
        audience_mix = _many(
            conn,
            f"""
            SELECT c.customer_type,
                   COUNT(DISTINCT c.customer_id) AS customers,
                   ROUND(SUM(cm.revenue_usd), 0) AS revenue,
                   ROUND(SUM(cm.orders), 0) AS orders,
                   ROUND(AVG(cm.repurchase_rate) * 100, 1) AS repurchase
            FROM customers c
            JOIN customer_monthly cm ON cm.customer_id=c.customer_id
            WHERE cm.month >= ? {type_clause}
            GROUP BY c.customer_type
            ORDER BY revenue DESC
            """,
            trend_params,
        )
        for row in audience_mix:
            row["label"] = CUSTOMER_TYPE_NAMES[row["customer_type"]]["zh"]
        global_feedback_topics = _many(
            conn,
            f"""
            SELECT fa.topic, COUNT(*) AS count
            FROM feedback_aspects fa
            JOIN feedbacks f ON f.feedback_id=fa.feedback_id
            WHERE substr(f.feedback_at,1,7) >= ?
              AND fa.sentiment='negative' {feedback_type_clause}
            GROUP BY fa.topic
            ORDER BY count DESC
            LIMIT 5
            """,
            feedback_params,
        )
        negative_total = sum(row["count"] for row in global_feedback_topics)
        for row in global_feedback_topics:
            row["label"] = TOPIC_NAMES.get(row["topic"], row["topic"])
            row["share_pct"] = round(row["count"] / max(negative_total, 1) * 100, 1)
            sample = _one(
                conn,
                f"""
                SELECT f.evidence_id, f.feedback_id, f.translated_text
                FROM feedback_aspects fa
                JOIN feedbacks f ON f.feedback_id=fa.feedback_id
                WHERE substr(f.feedback_at,1,7) >= ?
                  AND fa.sentiment='negative' AND fa.topic=? {feedback_type_clause}
                ORDER BY f.feedback_at DESC LIMIT 1
                """,
                (
                    (start_month, row["topic"], normalized_type)
                    if normalized_type
                    else (start_month, row["topic"])
                ),
            )
            row["evidence_id"] = sample.get("evidence_id")
            row["sample_excerpt"] = sample.get("translated_text")
    ranked = sorted(countries, key=lambda item: item["score"], reverse=True)
    recommended = ranked[0]
    recommended_code = recommended["country"]["code"]
    recommended_evidence = recommended["metric_evidence"]
    market_total = round(sum(item["metrics"]["logistics_market"] for item in countries), 2)
    revenue_total = round(sum(item["metrics"]["revenue"] for item in countries), 2)
    orders_total = round(sum(item["metrics"]["orders"] for item in countries), 1)
    satisfaction_weighted = round(
        sum(item["metrics"]["satisfaction"] * item["metrics"]["customers"] for item in countries)
        / max(customer_total := sum(item["metrics"]["customers"] for item in countries), 1),
        2,
    )
    gmv_total = sum(item["metrics"]["ecommerce_gmv"] for item in countries)
    weighted_ecommerce_growth = round(
        sum(item["metrics"]["ecommerce_gmv"] * item["metrics"]["ecommerce_growth"] for item in countries)
        / max(gmv_total, 0.001),
        1,
    )
    audience = AUDIENCE_NAMES[customer_type]
    claims = [
        {
            "id": "CL-OV-01",
            "type": "Fact",
            "text": f"{recommended['country']['zh']}在三国市场机会相对指数中排名第一，得分 {recommended['score']} / 100。",
            "evidence_ids": [
                recommended_evidence["logistics_market_bn"],
                recommended_evidence["logistics_growth"],
                recommended_evidence["competition_intensity"],
                "EV-SF-CAP-01",
            ],
        },
        {
            "id": "CL-OV-02",
            "type": "Fact",
            "text": f"当前客群为「{audience}」，在{period_label(months)}内覆盖 {customer_total} 个模拟客户实体。",
            "evidence_ids": [
                *[item["sample_evidence_id"] for item in countries if item.get("sample_evidence_id")],
            ],
        },
        {
            "id": "CL-OV-03",
            "type": "Inference",
            "text": f"{recommended['country']['zh']}的优先机会来自增长潜力、竞争空间与经营基础的组合，而不是单一市场规模。",
            "evidence_ids": [
                recommended_evidence["logistics_growth"],
                recommended_evidence["competition_intensity"],
                recommended_evidence["readiness"],
            ],
        },
        {
            "id": "CL-OV-04",
            "type": "Hypothesis",
            "text": audience_hypothesis(customer_type),
            "evidence_ids": [recommended_evidence["satisfaction"]],
        },
    ]
    return {
        "countries": countries,
        "recommended_country": recommended_code,
        "global_summary": {
            "markets": len(countries),
            "market_total_bn": market_total,
            "revenue_total_m": revenue_total,
            "orders_total_k": orders_total,
            "weighted_satisfaction": satisfaction_weighted,
            "weighted_ecommerce_growth": weighted_ecommerce_growth,
            "customer_total": customer_total,
            "top_score": recommended["score"],
            "top_completeness": recommended["completeness"],
        },
        "filter_context": {
            "customer_type": customer_type,
            "customer_type_label": audience,
            "months": months,
            "period_start": start_month,
            "period_label": period_label(months),
        },
        "summary": {
            "mode": "rule",
            "title": f"{recommended['country']['zh']}：{audience}视角下的优先增长市场",
            "claims": claims,
        },
        "trends": trends,
        "market_history": market_hist,
        "feedback_snapshot": feedback,
        "industry_mix": industry_mix,
        "audience_mix": audience_mix,
        "feedback_topics": global_feedback_topics,
        "data_notes": [
            "GDP 与贸易占 GDP 比重为 World Bank 2024 年公开数据快照。",
            "国家宏观与物流市场指标不随客群切换；客户、经营与反馈指标按当前筛选动态计算。",
            "机会指数是国家级三国相对指数，不是客群级市场规模。",
        ],
        "as_of": "2026-11-30",
        "data_version": "demo_v2.0_2026-12-07",
    }


def get_market(
    country: str, customer_type: str = "all", months: int = 12
) -> dict:
    country = country.upper()
    if country not in COUNTRY_NAMES:
        raise ValueError("Unknown country")
    if customer_type not in {*CUSTOMER_TYPE_NAMES, "all"}:
        raise ValueError("Unknown customer type")
    normalized_type = None if customer_type == "all" else customer_type
    type_clause = " AND c.customer_type=?" if normalized_type else ""
    feedback_type_clause = " AND f.customer_type=?" if normalized_type else ""
    start_month = period_start(months)
    with get_db() as conn:
        items = _many(conn, "SELECT * FROM market_metrics WHERE country_code = ?", (country,))
        metrics = {item["metric_key"]: item for item in items}
        score_rows = {item["country_code"]: item for item in market_scores()}
        score_item = score_rows[country]
        history = _many(
            conn,
            "SELECT * FROM market_history WHERE country_code = ? ORDER BY year",
            (country,),
        )
        competitors = _many(
            conn,
            f"""
            SELECT c.*, s.url AS source_url, s.name AS source_name
            FROM competitors c JOIN source_registry s ON s.source_id = c.source_id
            WHERE c.competitor_id IN ('DHL-MY','FEDEX-MY','JT-MY','NINJA-MY')
              AND ? = 'MYS'
            ORDER BY c.price_index DESC
            """,
            (country,),
        )
        for comp in competitors:
            comp["relevant"] = (
                True if normalized_type is None
                else normalized_type in comp["target_customer_types"].split(",")
            )
        competitors.sort(key=lambda item: (not item["relevant"], -item["reputation_index"]))
        ops = _one(
            conn,
            f"""
            SELECT ROUND(SUM(cm.revenue_usd)/1000000.0, 2) AS revenue_m,
                   ROUND(SUM(cm.orders)/1000.0, 1) AS orders_k,
                   ROUND(AVG(cm.delay_rate)*100, 1) AS delay_rate_pct,
                   ROUND(AVG(cm.satisfaction), 2) AS satisfaction
            FROM customer_monthly cm JOIN customers c ON c.customer_id=cm.customer_id
            WHERE c.country_code=? {type_clause} AND cm.month>=?
            """,
            ((country, normalized_type, start_month) if normalized_type else (country, start_month)),
        )
        feedback_topics = _many(
            conn,
            f"""
            SELECT fa.topic, COUNT(*) AS n
            FROM feedback_aspects fa JOIN feedbacks f ON f.feedback_id=fa.feedback_id
            WHERE f.country_code=? {feedback_type_clause} AND substr(f.feedback_at,1,7)>=?
              AND fa.sentiment='negative'
            GROUP BY fa.topic ORDER BY n DESC LIMIT 3
            """,
            ((country, normalized_type, start_month) if normalized_type else (country, start_month)),
        )
        negative_total = sum(row["n"] for row in feedback_topics)
        for row in feedback_topics:
            row["label"] = TOPIC_NAMES.get(row["topic"], row["topic"])
            row["share_pct"] = round(row["n"] / max(negative_total, 1) * 100, 1)
            sample = _one(
                conn,
                f"""
                SELECT f.evidence_id, f.feedback_id, f.translated_text
                FROM feedback_aspects fa
                JOIN feedbacks f ON f.feedback_id=fa.feedback_id
                WHERE f.country_code=? AND substr(f.feedback_at,1,7)>=?
                  AND fa.sentiment='negative' AND fa.topic=? {feedback_type_clause}
                ORDER BY f.feedback_at DESC LIMIT 1
                """,
                (
                    (country, start_month, row["topic"], normalized_type)
                    if normalized_type
                    else (country, start_month, row["topic"])
                ),
            )
            row["evidence_id"] = sample.get("evidence_id")
            row["sample_excerpt"] = sample.get("translated_text")
        industry_mix = _many(
            conn,
            f"""
            SELECT c.industry,
                   COUNT(DISTINCT c.customer_id) AS customers,
                   ROUND(SUM(cm.revenue_usd), 0) AS revenue,
                   ROUND(SUM(cm.orders), 0) AS orders
            FROM customers c
            JOIN customer_monthly cm ON cm.customer_id=c.customer_id
            WHERE c.country_code=? {type_clause} AND cm.month>=?
            GROUP BY c.industry
            ORDER BY revenue DESC
            """,
            ((country, normalized_type, start_month) if normalized_type else (country, start_month)),
        )
        product_mix = _many(
            conn,
            f"""
            SELECT c.product_type,
                   COUNT(DISTINCT c.customer_id) AS customers,
                   ROUND(SUM(cm.revenue_usd), 0) AS revenue
            FROM customers c
            JOIN customer_monthly cm ON cm.customer_id=c.customer_id
            WHERE c.country_code=? {type_clause} AND cm.month>=?
            GROUP BY c.product_type
            ORDER BY revenue DESC
            """,
            ((country, normalized_type, start_month) if normalized_type else (country, start_month)),
        )
        for row in product_mix:
            row["label"] = PRODUCT_NAMES.get(row["product_type"], row["product_type"])
        customer_type_mix = _many(
            conn,
            f"""
            SELECT c.customer_type,
                   COUNT(DISTINCT c.customer_id) AS customers,
                   ROUND(SUM(cm.revenue_usd), 0) AS revenue,
                   ROUND(SUM(cm.orders), 0) AS orders,
                   ROUND(AVG(cm.repurchase_rate) * 100, 1) AS repurchase,
                   ROUND(AVG(cm.satisfaction), 2) AS satisfaction
            FROM customers c
            JOIN customer_monthly cm ON cm.customer_id=c.customer_id
            WHERE c.country_code=? {type_clause} AND cm.month>=?
            GROUP BY c.customer_type
            ORDER BY revenue DESC
            """,
            ((country, normalized_type, start_month) if normalized_type else (country, start_month)),
        )
        for row in customer_type_mix:
            row["label"] = CUSTOMER_TYPE_NAMES[row["customer_type"]]["zh"]
        segment = _one(
            conn,
            f"""
            SELECT COUNT(DISTINCT c.customer_id) AS customers,
                   COALESCE(ROUND(SUM(cm.revenue_usd), 0), 0) AS revenue,
                   COALESCE(ROUND(SUM(cm.orders), 0), 0) AS orders,
                   COALESCE(ROUND(AVG(cm.repurchase_rate)*100, 1), 0) AS repurchase,
                   COALESCE(ROUND(AVG(cm.complaint_rate)*100, 2), 0) AS complaint_rate,
                   COALESCE(ROUND(AVG(cm.delay_rate)*100, 2), 0) AS delay_rate,
                   COALESCE(ROUND(AVG(cm.satisfaction), 2), 0) AS satisfaction,
                   COALESCE(ROUND(AVG(c.price_sensitivity), 2), 0) AS price_sensitivity,
                   COALESCE(ROUND(AVG(c.speed_priority), 2), 0) AS speed_priority,
                   COALESCE(ROUND(AVG(c.customs_priority), 2), 0) AS customs_priority
            FROM customer_monthly cm JOIN customers c ON c.customer_id=cm.customer_id
            WHERE c.country_code=? {type_clause} AND cm.month>=?
            """,
            ((country, normalized_type, start_month) if normalized_type else (country, start_month)),
        )
        all_segment_revenue = _one(
            conn,
            """
            SELECT COALESCE(SUM(cm.revenue_usd), 0) AS revenue
            FROM customer_monthly cm JOIN customers c ON c.customer_id=cm.customer_id
            WHERE c.country_code=? AND cm.month>=?
            """,
            (country, start_month),
        )["revenue"]
        segment_trend = _many(
            conn,
            f"""
            SELECT cm.month, SUM(cm.revenue_usd) AS revenue
            FROM customer_monthly cm JOIN customers c ON c.customer_id=cm.customer_id
            WHERE c.country_code=? {type_clause} AND cm.month>=?
            GROUP BY cm.month ORDER BY cm.month
            """,
            ((country, normalized_type, start_month) if normalized_type else (country, start_month)),
        )
    segment["has_data"] = bool(segment["customers"])
    segment["customer_type"] = customer_type
    segment["label"] = AUDIENCE_NAMES[customer_type]
    segment["revenue_share_pct"] = round(
        segment["revenue"] / all_segment_revenue * 100, 1
    ) if all_segment_revenue else 0
    segment["revenue_growth_pct"] = revenue_growth(
        [row["revenue"] for row in segment_trend]
    )
    size = metrics["logistics_market_bn"]["value"]
    serviceable = round(size * 0.52, 2)
    obtainable = round(serviceable * 0.062, 2)
    negative_topic = feedback_topics[0]["topic"] if feedback_topics else "delivery"
    risk_text = {
        "price": "价格与清关成本透明度仍是主要转化门槛。",
        "delivery": "承诺时效与异常主动通知存在改善空间。",
        "clearance": "清关资料复杂度影响卖家运营效率。",
    }.get(negative_topic, "服务质量一致性仍是主要改进方向。")
    inference_by_type = {
        "all": f"全体客户当前最高频负面主题为「{TOPIC_NAMES.get(negative_topic, negative_topic)}」，应继续拆分商业身份与需求分层后再确定差异化策略。",
        "local_seller": f"本地卖家更关注清关确定性、补货稳定与价格透明；当前最高频负面主题为「{TOPIC_NAMES.get(negative_topic, negative_topic)}」。",
        "china_seller": f"中国出海卖家更关注末端体验、退件和时效可视；当前最高频负面主题为「{TOPIC_NAMES.get(negative_topic, negative_topic)}」。",
        "individual": f"个人客户更关注价格透明、操作便利和基础售后；当前最高频负面主题为「{TOPIC_NAMES.get(negative_topic, negative_topic)}」。",
    }
    readout_inference = (
        inference_by_type[customer_type]
        if segment["has_data"]
        else "当前国家、客群与周期组合暂无客户样本，暂不生成客群级竞争结论。"
    )
    readout_risk = (
        risk_text
        if segment["has_data"]
        else "样本量不足，请调整客群或周期后再进行分析。"
    )
    return {
        "country": _country(country),
        "score": score_item["score"],
        "completeness": score_item["completeness"],
        "components": score_item["components"],
        "metrics": [
            {
                **item,
                "source": _one(conn, "SELECT * FROM source_registry WHERE source_id=?", (item["evidence_id"],)) if False else None,
            }
            for item in items
        ],
        "history": history,
        "operations": ops,
        "segment_opportunity": segment,
        "filter_context": {
            "customer_type": customer_type,
            "customer_type_label": AUDIENCE_NAMES[customer_type],
            "months": months,
            "period_start": start_month,
            "period_label": period_label(months),
        },
        "opportunity_scope": "country_level",
        "tam_sam_som": {
            "tam": {"value": size, "unit": "USD bn", "definition": "跨境物流与履约相关支出（演示估算）"},
            "sam": {"value": serviceable, "unit": "USD bn", "definition": "可服务的产品与客群（按 52% 可服务率假设）"},
            "som": {"value": obtainable, "unit": "USD bn", "definition": "18 个月内可争取份额（按 SAM 的 6.2% 假设）"},
            "assumptions": ["服务范围比例 52%（模拟）", "可争取份额 6.2%（模拟）", "未使用 LLM 生成市场规模"],
        },
        "competitors": competitors,
        "competitive_readout": {
            "mode": "rule",
            "facts": [
                "竞品官网服务信息为公开事实快照；价格、时效、覆盖和口碑指数均为演示基准。",
            ],
            "inference": readout_inference,
            "risk": readout_risk,
            "evidence_ids": [c["evidence_id"] for c in competitors[:2]]
            + [metrics[negative_topic]["evidence_id"]]
            if negative_topic in metrics
            else [c["evidence_id"] for c in competitors[:2]],
            "audience_signals": {
                "price_sensitivity": segment["price_sensitivity"],
                "speed_priority": segment["speed_priority"],
                "customs_priority": segment["customs_priority"],
            },
        },
        "feedback_topics": feedback_topics,
        "industry_mix": industry_mix,
        "product_mix": product_mix,
        "customer_type_mix": customer_type_mix,
        "data_notes": [
            f"客群级经营与反馈按{AUDIENCE_NAMES[customer_type]}及{period_label(months)}计算；国家宏观指标不变。",
            "市场规模、TAM/SAM/SOM 为演示情景，不是官方市场报告原值。",
            "竞品官方服务范围为公开事实；价格、时效和口碑指数为模拟基准。",
            "同线路、同重量、同服务条件不足时不做正式排名。",
        ],
        "as_of": "2026-11-30",
    }


def get_customers(
    country: str, customer_type: str | None = None, months: int = 12
) -> dict:
    country = country.upper()
    start_month = period_start(months)
    type_clause = " AND c.customer_type = ?" if customer_type else ""
    params: tuple[Any, ...] = (
        (country, customer_type, start_month) if customer_type
        else (country, start_month)
    )
    with get_db() as conn:
        summary = _one(
            conn,
            f"""
            SELECT COUNT(DISTINCT c.customer_id) AS customers,
                   COALESCE(ROUND(SUM(cm.revenue_usd), 0), 0) AS revenue,
                   COALESCE(ROUND(SUM(cm.orders), 0), 0) AS orders,
                   COALESCE(ROUND(AVG(cm.repurchase_rate)*100, 1), 0) AS repurchase,
                   COALESCE(ROUND(AVG(cm.complaint_rate)*100, 2), 0) AS complaint_rate,
                   COALESCE(ROUND(AVG(cm.delay_rate)*100, 2), 0) AS delay_rate,
                   COALESCE(ROUND(AVG(cm.satisfaction), 2), 0) AS satisfaction,
                   COALESCE(ROUND(AVG(c.price_sensitivity), 2), 0) AS price_sensitivity,
                   COALESCE(ROUND(AVG(c.speed_priority), 2), 0) AS speed_priority,
                   COALESCE(ROUND(AVG(c.customs_priority), 2), 0) AS customs_priority
            FROM customers c JOIN customer_monthly cm ON c.customer_id=cm.customer_id
            WHERE c.country_code=? {type_clause} AND cm.month >= ?
            """,
            params,
        )
        type_comparison = _many(
            conn,
            """
            SELECT c.customer_type,
                   COUNT(DISTINCT c.customer_id) AS customers,
                   ROUND(SUM(cm.revenue_usd), 0) AS revenue,
                   ROUND(SUM(cm.orders), 0) AS orders,
                   ROUND(AVG(cm.repurchase_rate)*100, 1) AS repurchase,
                   ROUND(AVG(cm.satisfaction), 2) AS satisfaction
            FROM customers c JOIN customer_monthly cm ON c.customer_id=cm.customer_id
            WHERE c.country_code=? AND cm.month >= ?
            GROUP BY c.customer_type
            ORDER BY revenue DESC
            """,
            (country, start_month),
        )
        for item in type_comparison:
            item["label"] = CUSTOMER_TYPE_NAMES[item["customer_type"]]["zh"]

        survey_sql = """
            SELECT COALESCE(ROUND(AVG(wtp_standard_usd), 2), 0) AS wtp_standard,
                   COALESCE(ROUND(AVG(price_importance), 2), 0) AS price_importance,
                   COALESCE(ROUND(AVG(speed_importance), 2), 0) AS speed_importance,
                   COALESCE(ROUND(AVG(customs_importance), 2), 0) AS customs_importance,
                   COALESCE(ROUND(AVG(tracking_importance), 2), 0) AS tracking_importance,
                   COALESCE(ROUND(AVG(nps), 2), 0) AS nps
            FROM survey_responses
            WHERE country_code = ? {type_clause}
              AND substr(submitted_at,1,7) >= ?
        """.format(type_clause=type_clause.replace("c.", ""))
        survey_summary = _one(conn, survey_sql, params)
        summary.update(survey_summary)

        segment_params: tuple[Any, ...] = (
            (country, customer_type, start_month) if customer_type
            else (country, start_month)
        )
        segments = _many(
            conn,
            f"""
            SELECT c.segment_label,
                   COUNT(DISTINCT c.customer_id) AS customers,
                   ROUND(SUM(cm.revenue_usd), 0) AS revenue,
                   ROUND(SUM(cm.orders), 0) AS orders,
                   ROUND(AVG(cm.repurchase_rate)*100, 1) AS repurchase
            FROM customers c JOIN customer_monthly cm ON c.customer_id=cm.customer_id
            WHERE c.country_code=? {type_clause} AND cm.month >= ?
            GROUP BY c.segment_label ORDER BY revenue DESC
            """,
            segment_params,
        )
        trend = _many(
            conn,
            f"""
            SELECT cm.month, ROUND(SUM(cm.revenue_usd), 0) AS revenue,
                   ROUND(SUM(cm.orders), 0) AS orders,
                   ROUND(AVG(cm.satisfaction), 2) AS satisfaction
            FROM customers c JOIN customer_monthly cm ON c.customer_id=cm.customer_id
            WHERE c.country_code=? {type_clause} AND cm.month >= ?
            GROUP BY cm.month ORDER BY cm.month
            """,
            segment_params,
        )
        product_mix = _many(
            conn,
            f"""
            SELECT c.product_type, COUNT(DISTINCT c.customer_id) AS customers,
                   ROUND(SUM(cm.revenue_usd), 0) AS revenue
            FROM customers c JOIN customer_monthly cm ON c.customer_id=cm.customer_id
            WHERE c.country_code=? {type_clause} AND cm.month >= ?
            GROUP BY c.product_type ORDER BY revenue DESC
            """,
            segment_params,
        )
        for item in product_mix:
            item["label"] = PRODUCT_NAMES.get(item["product_type"], item["product_type"])

        feedback_types = _many(
            conn,
            f"""
            SELECT f.customer_type, fa.topic, fa.sentiment, fa.need_label, COUNT(*) AS n
            FROM feedbacks f JOIN feedback_aspects fa ON f.feedback_id=fa.feedback_id
            WHERE f.country_code=? {type_clause.replace("c.", "f.")}
              AND substr(f.feedback_at,1,7) >= ? AND fa.sentiment='negative'
            GROUP BY f.customer_type, fa.topic, fa.need_label
            ORDER BY n DESC LIMIT 5
            """,
            segment_params,
        )
        sample = _one(
            conn,
            f"""
            SELECT c.customer_id, c.segment_label, c.industry, c.product_type,
                   ROUND(SUM(cm.revenue_usd),2) AS revenue, ROUND(SUM(cm.orders),0) AS orders,
                   MIN(cm.evidence_id) AS evidence_id
            FROM customers c JOIN customer_monthly cm ON c.customer_id=cm.customer_id
            WHERE c.country_code=? {type_clause} AND cm.month >= ?
            GROUP BY c.customer_id ORDER BY revenue DESC LIMIT 1
            """,
            segment_params,
        )
    active_type = customer_type or "all"
    market_name_zh = COUNTRY_NAMES.get(country, {"zh": country})["zh"]
    persona_by_type = {
        "all": {
            "name": "全部客户",
            "description": f"{market_name_zh}全部客户的需求、价值和反馈概览，需进一步拆分商业身份与需求分层。",
            "needs": ["价格与成本", "时效稳定", "清关可视化", "物流追踪"],
            "products": ["跨境电商专线", "跨境快递", "履约与增值服务"],
            "strategy": "先比较不同商业身份的价值与需求，再针对优先客群制定差异化策略。",
            "growth": "待分层",
            "potential_label": "全量观察",
        },
        "local_seller": {
            "name": "本地补货成长型卖家",
            "description": f"从事跨境采购、需要稳定补货与可预测清关时效的{market_name_zh}本地电商卖家。",
            "needs": ["清关可预测", "旺季补货稳定", "价格透明", "全链路追踪"],
            "products": ["跨境电商专线", "清关辅导", "定向派送"],
            "strategy": "以“稳定补货 + 清关可视化”形成差异化，而不是参与单纯最低价竞争。",
            "growth": "高",
            "potential_label": "优先重点客群",
        },
        "china_seller": {
            "name": "平台履约型出海卖家",
            "description": f"面向{market_name_zh}消费者提供跨境履约的卖家，重视末端体验、退货与平台时效。",
            "needs": ["末端派送体验", "退货便利", "轨迹及时", "平台履约稳定"],
            "products": ["跨境电商专线", "退件履约", "物流追踪 API"],
            "strategy": "以平台时效与消费者体验为切入点，提供端到端可视化履约。",
            "growth": "中高",
            "potential_label": "规模扩张客群",
        },
        "individual": {
            "name": "价格敏感跨境个人用户",
            "description": f"{market_name_zh}跨境收寄包裹的个人客户，更关注报价透明、便捷寄件与基础客服。",
            "needs": ["价格透明", "操作便利", "基础追踪", "售后明确"],
            "products": ["标准跨境快递", "周末派送", "在线客服"],
            "strategy": "通过简单价格套餐和透明费用降低决策门槛，不直接复用 B2B 账户策略。",
            "growth": "中",
            "potential_label": "品牌触达客群",
        },
    }
    persona = persona_by_type.get(active_type, persona_by_type["local_seller"])
    persona["customer_type"] = active_type
    persona["sample_customers"] = summary.get("customers", 0)
    persona["feedback_signals"] = feedback_types
    persona["sample_evidence"] = sample.get("evidence_id")
    summary["revenue_growth"] = revenue_growth([row["revenue"] for row in trend])
    return {
        "country": _country(country),
        "selected_customer_type": active_type,
        "summary": summary,
        "type_comparison": type_comparison,
        "segments": segments,
        "trend": trend,
        "product_mix": product_mix,
        "feedback_signals": feedback_types,
        "persona": persona,
        "filter_context": {
            "customer_type": active_type,
            "customer_type_label": AUDIENCE_NAMES[active_type],
            "months": months,
            "period_start": start_month,
            "period_label": period_label(months),
        },
        "data_notes": [
            f"客户经营指标按「{AUDIENCE_NAMES[active_type]}」和{period_label(months)}动态聚合。",
            "客户分层使用可解释的 RFM/规则方法，不使用 K-means。",
            "客户 ID 已匿名化，个人客户不展示身份信息。",
        ],
    }


def get_feedback(
    country: str,
    customer_type: str | None = None,
    topic: str | None = None,
    sentiment: str | None = None,
    months: int = 12,
    limit: int = 60,
) -> dict:
    country = country.upper()
    start_month = period_start(months)
    conditions = ["f.country_code = ?", "substr(f.feedback_at,1,7) >= ?"]
    params: list[Any] = [country, start_month]
    if customer_type:
        conditions.append("f.customer_type = ?")
        params.append(customer_type)
    if topic:
        conditions.append(
            "EXISTS (SELECT 1 FROM feedback_aspects fx WHERE fx.feedback_id=f.feedback_id AND fx.topic=?)"
        )
        params.append(topic)
    if sentiment:
        conditions.append(
            "EXISTS (SELECT 1 FROM feedback_aspects fs WHERE fs.feedback_id=f.feedback_id AND fs.sentiment=?)"
        )
        params.append(sentiment)
    where = " AND ".join(conditions)
    with get_db() as conn:
        summary = _one(
            conn,
            f"""
            SELECT COUNT(*) AS total,
                   COALESCE(SUM(CASE WHEN f.overall_sentiment='positive' THEN 1 ELSE 0 END), 0) AS positive,
                   COALESCE(SUM(CASE WHEN f.overall_sentiment='neutral' THEN 1 ELSE 0 END), 0) AS neutral,
                   COALESCE(SUM(CASE WHEN f.overall_sentiment='negative' THEN 1 ELSE 0 END), 0) AS negative,
                   COALESCE(SUM(CASE WHEN f.review_status='pending' THEN 1 ELSE 0 END), 0) AS pending_review
            FROM feedbacks f WHERE {where}
            """,
            tuple(params),
        )
        topics = _many(
            conn,
            f"""
            SELECT fa.topic,
                   SUM(CASE WHEN fa.sentiment='positive' THEN 1 ELSE 0 END) AS positive,
                   SUM(CASE WHEN fa.sentiment='neutral' THEN 1 ELSE 0 END) AS neutral,
                   SUM(CASE WHEN fa.sentiment='negative' THEN 1 ELSE 0 END) AS negative,
                   COUNT(*) AS total
            FROM feedback_aspects fa JOIN feedbacks f ON f.feedback_id=fa.feedback_id
            WHERE {where}
            GROUP BY fa.topic ORDER BY total DESC
            """,
            tuple(params),
        )
        for item in topics:
            item["label"] = TOPIC_NAMES.get(item["topic"], item["topic"])
        languages = _many(
            conn,
            f"SELECT f.language, COUNT(*) AS count FROM feedbacks f WHERE {where} GROUP BY f.language ORDER BY count DESC",
            tuple(params),
        )
        trend_rows = _many(
            conn,
            f"""
            SELECT substr(f.feedback_at,1,7) AS month,
                   SUM(CASE WHEN f.overall_sentiment='positive' THEN 1 ELSE 0 END) AS positive,
                   SUM(CASE WHEN f.overall_sentiment='negative' THEN 1 ELSE 0 END) AS negative,
                   COUNT(*) AS total
            FROM feedbacks f WHERE {where}
            GROUP BY month ORDER BY month
            """,
            tuple(params),
        )
        needs = _many(
            conn,
            f"""
            SELECT fa.topic, fa.need_label AS label, COUNT(*) AS count
            FROM feedback_aspects fa JOIN feedbacks f ON f.feedback_id=fa.feedback_id
            WHERE {where}
            GROUP BY fa.topic, fa.need_label ORDER BY count DESC LIMIT 8
            """,
            tuple(params),
        )
        competitor_mentions = _many(
            conn,
            f"""
            SELECT f.competitor_mention AS name, COUNT(*) AS count
            FROM feedbacks f WHERE {where} AND f.competitor_mention IS NOT NULL
            GROUP BY f.competitor_mention ORDER BY count DESC
            """,
            tuple(params),
        )
        rows = _many(
            conn,
            f"""
            SELECT f.*, s.data_type AS source_data_type, s.institution AS source_name
            FROM feedbacks f
            JOIN evidence_items e ON e.evidence_id=f.evidence_id
            JOIN source_registry s ON s.source_id=e.source_id
            WHERE {where}
            ORDER BY f.feedback_at DESC LIMIT ?
            """,
            (*params, limit),
        )
        ids = [item["feedback_id"] for item in rows]
        aspects: dict[str, list[dict]] = {fid: [] for fid in ids}
        if ids:
            placeholders = ",".join("?" for _ in ids)
            for aspect in _many(
                conn,
                f"SELECT * FROM feedback_aspects WHERE feedback_id IN ({placeholders})",
                tuple(ids),
            ):
                aspects[aspect["feedback_id"]].append(aspect)
        for item in rows:
            item["aspects"] = aspects.get(item["feedback_id"], [])
    return {
        "summary": summary,
        "topics": topics,
        "languages": languages,
        "trend": trend_rows,
        "needs": needs,
        "competitor_mentions": competitor_mentions,
        "items": rows,
        "analysis_mode": "prepared_rule_assisted",
        "analysis_label": "预置结构化分析",
        "filter": {
            "topic": topic,
            "sentiment": sentiment,
            "customer_type": customer_type,
            "months": months,
            "period_start": start_month,
        },
        "data_notes": [
            f"当前结果仅使用{country}市场、{AUDIENCE_NAMES[customer_type or 'local_seller']}和{period_label(months)}的反馈。",
            "实时 AI 分析仅在模型已配置时调用，未配置时不会返回伪造结果。",
            "未匹配到样本时不会沿用其他客群的数据。",
        ],
    }


def get_surveys(
    country: str,
    customer_type: str | None = None,
    months: int = 12,
    limit: int = 100,
) -> dict:
    country = country.upper()
    start_month = period_start(months)
    conditions = [
        "country_code = ?",
        "substr(submitted_at,1,7) >= ?",
    ]
    params: list[Any] = [country, start_month]
    if customer_type:
        conditions.append("customer_type = ?")
        params.append(customer_type)
    where = " AND ".join(conditions)
    with get_db() as conn:
        total = _one(
            conn,
            f"SELECT COUNT(*) AS n FROM survey_responses WHERE {where}",
            tuple(params),
        )["n"]
        items = _many(
            conn,
            f"""
            SELECT * FROM survey_responses
            WHERE {where}
            ORDER BY submitted_at DESC, respondent_id
            LIMIT ?
            """,
            (*params, limit),
        )
    return {
        "total": total,
        "items": items,
        "filter_context": {
            "country": country,
            "customer_type": customer_type,
            "months": months,
            "period_start": start_month,
            "period_label": period_label(months),
        },
        "data_note": "所有问卷均为模拟演示数据，不包含真实个人信息。",
    }


def get_customer_insights(
    country: str,
    customer_type: str | None = None,
    months: int = 12,
) -> dict:
    country = country.upper()
    start_month = period_start(months)
    type_clause = " AND customer_type = ?" if customer_type else ""
    params: tuple[Any, ...] = (
        (country, customer_type, start_month)
        if customer_type
        else (country, start_month)
    )
    with get_db() as conn:
        survey = _one(
            conn,
            f"""
            SELECT
              COALESCE(AVG(price_importance), 0) AS price_importance,
              COALESCE(AVG(speed_importance), 0) AS speed_importance,
              COALESCE(AVG(security_importance), 0) AS security_importance,
              COALESCE(AVG(customs_importance), 0) AS customs_importance,
              COALESCE(AVG(tracking_importance), 0) AS tracking_importance,
              COALESCE(AVG(price_satisfaction), 0) AS price_satisfaction,
              COALESCE(AVG(speed_satisfaction), 0) AS speed_satisfaction,
              COALESCE(AVG(security_satisfaction), 0) AS security_satisfaction,
              COALESCE(AVG(customs_satisfaction), 0) AS customs_satisfaction,
              COALESCE(AVG(tracking_satisfaction), 0) AS tracking_satisfaction,
              COUNT(*) AS sample_size
            FROM survey_responses
            WHERE country_code = ? {type_clause}
              AND substr(submitted_at,1,7) >= ?
            """,
            params,
        )
        feedback_summary = _one(
            conn,
            f"""
            SELECT COUNT(*) AS feedback_count
            FROM feedbacks
            WHERE country_code = ? {type_clause}
              AND substr(feedback_at,1,7) >= ?
            """,
            params,
        )
        topic_rows = _many(
            conn,
            f"""
            SELECT fa.topic,
                   COUNT(*) AS mentions,
                   SUM(CASE WHEN fa.sentiment='negative' THEN 1 ELSE 0 END) AS negative,
                   SUM(CASE WHEN fa.sentiment='positive' THEN 1 ELSE 0 END) AS positive
            FROM feedback_aspects fa
            JOIN feedbacks f ON f.feedback_id = fa.feedback_id
            WHERE f.country_code = ? {type_clause.replace("customer_type", "f.customer_type")}
              AND substr(f.feedback_at,1,7) >= ?
            GROUP BY fa.topic
            """,
            params,
        )
        topic_trend_rows = _many(
            conn,
            f"""
            SELECT fa.topic, substr(f.feedback_at,1,7) AS month,
                   SUM(CASE WHEN fa.sentiment='negative' THEN 1 ELSE 0 END) AS negative
            FROM feedback_aspects fa
            JOIN feedbacks f ON f.feedback_id = fa.feedback_id
            WHERE f.country_code = ? {type_clause.replace("customer_type", "f.customer_type")}
              AND substr(f.feedback_at,1,7) >= ?
            GROUP BY fa.topic, month ORDER BY fa.topic, month
            """,
            params,
        )
        evidence = _many(
            conn,
            f"""
            SELECT evidence_id FROM survey_responses
            WHERE country_code = ? {type_clause}
              AND substr(submitted_at,1,7) >= ?
            ORDER BY submitted_at DESC LIMIT 3
            """,
            params,
        )
    topic_map = {row["topic"]: row for row in topic_rows}
    trend_map: dict[str, list[float]] = {}
    for row in topic_trend_rows:
        trend_map.setdefault(row["topic"], []).append(float(row["negative"]))
    dimensions = [
        ("price", "价格", "Price", "price", "price"),
        ("speed", "时效", "Speed", "speed", "delivery"),
        ("security", "稳定性与安全", "Reliability & security", "security", "security"),
        ("customs", "清关", "Customs", "customs", "clearance"),
        ("tracking", "物流追踪", "Tracking", "tracking", "tracking"),
    ]
    output_dimensions = []
    for key, zh, en, survey_key, feedback_topic in dimensions:
        importance = round(float(survey[f"{survey_key}_importance"]), 2)
        satisfaction = round(float(survey[f"{survey_key}_satisfaction"]), 2)
        topic = topic_map.get(feedback_topic, {})
        mentions = int(topic.get("mentions", 0))
        negative = int(topic.get("negative", 0))
        negative_rate = negative / mentions if mentions else 0
        trend_pct = revenue_growth(trend_map.get(feedback_topic, []))
        trend_score = max(0, min(100, 50 + trend_pct))
        importance_score = max(0, min(100, (importance - 1) / 4 * 100))
        gap_score = max(0, min(100, (importance - satisfaction) / 4 * 100))
        # Customer-value impact is unavailable until value attribution is validated.
        pain_score = round(
            (
                importance_score * 0.25
                + gap_score * 0.25
                + negative_rate * 100 * 0.20
                + trend_score * 0.10
            )
            / 0.90,
            1,
        )
        output_dimensions.append(
            {
                "key": key,
                "label": zh,
                "label_en": en,
                "importance": importance,
                "satisfaction": satisfaction,
                "importance_score": round(importance_score, 1),
                "gap_score": round(gap_score, 1),
                "negative_mentions": negative,
                "topic_mentions": mentions,
                "negative_rate_pct": round(negative_rate * 100, 1),
                "trend_pct": trend_pct,
                "customer_value_impact": None,
                "pain_score": pain_score,
                "quadrant": (
                    "priority_improve"
                    if importance >= 3.5 and satisfaction < 3.5
                    else "keep_strength"
                    if importance >= 3.5
                    else "lower_priority"
                ),
            }
        )
    output_dimensions.sort(key=lambda item: item["pain_score"], reverse=True)
    for index, item in enumerate(output_dimensions, start=1):
        item["rank"] = index
    return {
        "dimensions": output_dimensions,
        "survey_sample": int(survey["sample_size"]),
        "feedback_sample": int(feedback_summary["feedback_count"]),
        "evidence_ids": [row["evidence_id"] for row in evidence],
        "methodology": {
            "ipa_threshold": 3.5,
            "pain_weights": {
                "importance": 25,
                "satisfaction_gap": 25,
                "negative_mention_rate": 20,
                "customer_value_impact": 20,
                "trend": 10,
            },
            "value_impact_status": "missing",
            "trend_status": "available",
            "effective_coverage": 90,
            "note": "客户价值影响数据不足，不计入痛点分数；其余指标覆盖度 90%。",
        },
    }


def get_evidence(
    country: str | None = None,
    customer_type: str | None = None,
    months: int = 12,
    q: str | None = None,
    limit: int = 200,
    offset: int = 0,
) -> dict:
    conditions = ["1=1"]
    params: list[Any] = []
    start_month = period_start(months)
    if country:
        conditions.append("e.country_code = ?")
        params.append(country.upper())
    if customer_type:
        conditions.append(
            """(
                EXISTS (
                    SELECT 1 FROM customer_monthly cm
                    JOIN customers c ON c.customer_id = cm.customer_id
                    WHERE cm.evidence_id = e.evidence_id
                      AND c.customer_type = ? AND cm.month >= ?
                )
                OR EXISTS (
                    SELECT 1 FROM feedbacks f
                    WHERE f.evidence_id = e.evidence_id
                      AND f.customer_type = ? AND substr(f.feedback_at,1,7) >= ?
                )
                OR (
                    NOT EXISTS (
                        SELECT 1 FROM customer_monthly cm2
                        WHERE cm2.evidence_id = e.evidence_id
                    )
                    AND NOT EXISTS (
                        SELECT 1 FROM feedbacks f2
                        WHERE f2.evidence_id = e.evidence_id
                    )
                    AND NOT EXISTS (
                        SELECT 1 FROM competitors cp
                        WHERE cp.evidence_id = e.evidence_id
                          AND instr(',' || cp.target_customer_types || ',', ',' || ? || ',') = 0
                    )
                )
            )"""
        )
        params.extend(
            [customer_type, start_month, customer_type, start_month, customer_type]
        )
    if q:
        conditions.append(
            "(e.title LIKE ? OR e.metric_key LIKE ? OR e.excerpt LIKE ? OR e.evidence_id LIKE ?)"
        )
        like = f"%{q}%"
        params.extend([like, like, like, like])
    where = " AND ".join(conditions)
    with get_db() as conn:
        total = _one(conn, f"SELECT COUNT(*) AS n FROM evidence_items e WHERE {where}", tuple(params))["n"]
        items = _many(
            conn,
            f"""
            SELECT e.*, s.name AS source_name, s.institution, s.url AS source_url,
                   s.accessed_at, s.status AS source_status
            FROM evidence_items e JOIN source_registry s ON s.source_id=e.source_id
            WHERE {where}
            ORDER BY CASE e.data_type WHEN 'real_public' THEN 0 ELSE 1 END,
                     e.country_code, e.evidence_id
            LIMIT ? OFFSET ?
            """,
            (*params, min(limit, 1000), offset),
        )
        sources = _many(
            conn,
            """
            SELECT s.*, COUNT(e.evidence_id) AS evidence_count
            FROM source_registry s LEFT JOIN evidence_items e ON e.source_id=s.source_id
            GROUP BY s.source_id ORDER BY s.data_type, s.source_id
            """,
        )
    return {
        "total": total,
        "items": items,
        "sources": sources,
        "filter_context": {
            "country": country,
            "customer_type": customer_type,
            "months": months,
            "period_start": start_month,
        },
    }


def get_evidence_item(evidence_id: str) -> dict:
    calculated = _calculated_evidence(evidence_id)
    if calculated:
        return calculated
    with get_db() as conn:
        item = _one(
            conn,
            """
            SELECT e.*, s.name AS source_name, s.institution, s.url AS source_url,
                   s.accessed_at, s.published_at, s.status AS source_status
            FROM evidence_items e JOIN source_registry s ON s.source_id=e.source_id
            WHERE e.evidence_id=?
            """,
            (evidence_id,),
        )
        if not item:
            raise KeyError(evidence_id)
        related_feedback = _one(
            conn, "SELECT * FROM feedbacks WHERE evidence_id=?", (evidence_id,)
        )
        if related_feedback:
            item["feedback"] = related_feedback
        if item["data_type"] == "mixed":
            related_competitor = _one(
                conn, "SELECT * FROM competitors WHERE evidence_id=?", (evidence_id,)
            )
            if related_competitor:
                item["related_records"] = [related_competitor]
        elif item.get("metric_key") == "customer_monthly_revenue":
            item["related_records"] = _many(
                conn,
                """
                SELECT cm.customer_id, cm.month, cm.revenue_usd, cm.orders,
                       cm.avg_order_value, cm.repurchase_rate, cm.complaint_rate,
                       cm.delay_rate, cm.satisfaction, c.customer_type, c.industry
                FROM customer_monthly cm
                JOIN customers c ON c.customer_id=cm.customer_id
                WHERE cm.evidence_id=?
                """,
                (evidence_id,),
            )
        elif related_feedback:
            item["related_records"] = [
                {
                    "feedback_id": related_feedback["feedback_id"],
                    "customer_type": related_feedback["customer_type"],
                    "feedback_at": related_feedback["feedback_at"],
                    "language": related_feedback["language"],
                    "overall_sentiment": related_feedback["overall_sentiment"],
                    "translated_text": related_feedback["translated_text"],
                }
            ]
        elif item.get("metric_key"):
            item["related_records"] = _many(
                conn,
                """
                SELECT country_code, metric_key, value, unit, period, data_type
                FROM market_metrics WHERE evidence_id=?
                """,
                (evidence_id,),
            )
        if item["data_type"] == "real_public":
            formula = "原始公开数据，无二次计算。"
            steps = [
                "按来源网页或公开指标快照保留原始字段与时间。",
                "执行来源可访问性与字段完整性检查。",
                "分析页面只展示快照值，不修改原始公开数据。",
            ]
        elif item["data_type"] == "simulated":
            formula = "固定随机种子生成模拟原始记录，再按当前筛选条件聚合；不是真实观测值。"
            steps = [
                "读取 generator 中显式定义的分布、参数和固定随机种子 20261206。",
                "生成可追溯的匿名客户、经营、问卷或反馈原始记录。",
                "为每条原始记录分配 Evidence ID，并在查询时按国家、客群和周期聚合。",
            ]
        else:
            formula = "公开服务事实与模拟评分合并；模拟指数不用于同条件不足时的正式排名。"
            steps = [
                "保留竞品官网公开服务事实与来源链接。",
                "使用演示基准生成价格、时效、覆盖和口碑指数。",
                "在页面中显式标注事实与模拟数据边界。",
            ]
        item["code_key"] = (
            "data-generation"
            if item["data_type"] in {"simulated", "mixed"}
            else "analytics"
        )
        item["methodology"] = {
            "formula": formula,
            "steps": steps,
            "parameters": {
                "data_version": "demo_v2.0_2026-12-07",
                "source_status": item.get("source_status"),
                "period": item.get("period"),
                "quality_status": item.get("quality_status"),
            },
        }
    return item


def get_evidence_items(evidence_ids: list[str]) -> list[dict]:
    items: list[dict] = []
    for evidence_id in list(dict.fromkeys(evidence_ids)):
        try:
            items.append(get_evidence_item(evidence_id))
        except KeyError:
            continue
    return items


def export_csv(
    dataset: str,
    country: str,
    customer_type: str | None,
    months: int,
) -> str:
    start_month = period_start(months)
    type_clause = " AND customer_type = ?" if customer_type else ""
    params: tuple[Any, ...] = (
        (country.upper(), customer_type, start_month)
        if customer_type else (country.upper(), start_month)
    )
    queries = {
        "customers": f"""
            SELECT c.*, cm.month, cm.revenue_usd, cm.orders, cm.avg_order_value,
                   cm.repurchase_rate, cm.complaint_rate, cm.delay_rate, cm.satisfaction,
                   cm.evidence_id
            FROM customers c JOIN customer_monthly cm ON c.customer_id = cm.customer_id
            WHERE c.country_code = ? {type_clause.replace("customer_type", "c.customer_type")}
              AND cm.month >= ?
            ORDER BY c.customer_id, cm.month
        """,
        "surveys": f"""
            SELECT * FROM survey_responses
            WHERE country_code = ? {type_clause}
              AND substr(submitted_at,1,7) >= ?
            ORDER BY respondent_id
        """,
        "reviews": f"""
            SELECT * FROM feedbacks
            WHERE country_code = ? {type_clause}
              AND substr(feedback_at,1,7) >= ?
            ORDER BY feedback_id
        """,
    }
    if dataset not in queries:
        raise ValueError("Unsupported dataset")
    with get_db() as conn:
        cursor = conn.execute(queries[dataset], params)
        rows = cursor.fetchall()
        headers = [description[0] for description in cursor.description]
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(headers)
    writer.writerows([tuple(row) for row in rows])
    return output.getvalue()


def build_strategy_context(
    country: str, customer_type: str, months: int = 12, run_id: str | None = None
) -> dict:
    country = country.upper()
    customers = get_customers(country, customer_type, months)
    if not customers["summary"].get("customers"):
        raise LookupError("INSUFFICIENT_CUSTOMER_DATA")
    feedback = get_feedback(country, customer_type, months=months, limit=12)
    market = get_market(country, customer_type, months)
    evidence_ids = list(
        dict.fromkeys(
            [
                *summary_evidence_ids(customers),
                *(item["evidence_id"] for item in feedback["items"][:6]),
                *(comp["evidence_id"] for comp in market["competitors"][:2]),
            ]
        )
    )
    evidence = [get_evidence_item(item) for item in evidence_ids if item]
    return {
        "country": market["country"],
        "customer_type": customer_type,
        "customer_type_label": CUSTOMER_TYPE_NAMES[customer_type]["zh"],
        "persona": customers["persona"],
        "customer_summary": customers["summary"],
        "feedback_summary": feedback["summary"],
        "filter_context": {
            "customer_type": customer_type,
            "customer_type_label": AUDIENCE_NAMES[customer_type],
            "months": months,
            "period_start": period_start(months),
            "period_label": period_label(months),
            "analysis_run_id": run_id,
        },
        "top_feedback_topics": feedback["topics"][:4],
        "competitors": [
            {
                "name": comp["name"],
                "positioning": comp["positioning"],
                "advantage": comp["advantage"],
            }
            for comp in market["competitors"]
        ],
        "market": {
            "score": market["score"],
            "metrics": {item["metric_key"]: item["value"] for item in market["metrics"]},
        },
        "evidence": evidence,
    }


def summary_evidence_ids(customers: dict) -> list[str]:
    evidence = []
    if customers.get("persona", {}).get("sample_evidence"):
        evidence.append(customers["persona"]["sample_evidence"])
    return list(dict.fromkeys(evidence))


def build_strategy_candidates(
    context: dict,
    config: dict[str, float] | None = None,
) -> dict:
    config = config or {}
    summary = context["customer_summary"]
    customers = max(int(summary.get("customers", 0)), 1)
    revenue = float(summary.get("revenue", 0))
    orders = float(summary.get("orders", 0))
    price = round(revenue / max(orders, 1), 2)
    if price <= 0:
        price = float(summary.get("wtp_standard") or 1)
    unit_cost = round(
        price * float(config.get("unit_cost_ratio", 0.66)), 2
    )
    baseline_conversion = float(config.get("baseline_conversion", 0.10))
    discount_pct = float(config.get("discount_pct", 0.08))
    marketing_budget = float(config.get("marketing_budget", 10000))
    fixed_cost = float(config.get("fixed_cost", 3000))
    base_price = price
    base_unit_contribution = max(base_price - unit_cost, 0)
    evidence_ids = context.get("evidence", [])[:4]
    evidence_refs = [item["evidence_id"] for item in evidence_ids]

    definitions = [
        {
            "candidate_id": "pricing",
            "name": "价格与优惠",
            "name_en": "Pricing and incentives",
            "objective": "提升转化与复购",
            "target_n": max(customers * 100, 500),
            "p0": baseline_conversion,
            "p1": baseline_conversion + 0.035,
            "price": base_price * (1 - discount_pct),
            "unit_cost": unit_cost,
            "marketing_delta": marketing_budget,
            "fixed_delta": fixed_cost,
            "action": "阶梯优惠 + 月包方案",
            "risk": "优惠可能蚕食原价订单，需监测净增量贡献。",
        },
        {
            "candidate_id": "localized",
            "name": "本土化营销",
            "name_en": "Localized marketing",
            "objective": "提升高质量新客与复购",
            "target_n": max(customers * 100, 500),
            "p0": baseline_conversion,
            "p1": baseline_conversion + 0.025,
            "price": base_price,
            "unit_cost": unit_cost,
            "marketing_delta": marketing_budget * 1.15,
            "fixed_delta": fixed_cost,
            "action": "本地语言内容 + 清关可视化案例",
            "risk": "品牌与内容效果需要更长实验周期。",
        },
        {
            "candidate_id": "expansion",
            "name": "市场开拓",
            "name_en": "Market expansion",
            "objective": "触达新增高潜客户",
            "target_n": customers * 400,
            "p0": max(0.02, baseline_conversion * 0.45),
            "p1": max(0.035, baseline_conversion * 0.70),
            "price": base_price,
            "unit_cost": unit_cost,
            "marketing_delta": marketing_budget * 1.8,
            "fixed_delta": fixed_cost * 3,
            "action": "行业社群 + 平台商家 + 合作伙伴联合触达",
            "risk": "新增触达和履约能力需验证，不能直接规模化。",
        },
    ]
    candidates = []
    for definition in definitions:
        n = definition["target_n"]
        p0 = definition["p0"]
        p1 = definition["p1"]
        r0 = base_price
        r1 = definition["price"]
        c0 = unit_cost
        c1 = definition["unit_cost"]
        baseline_orders = n * p0
        solution_orders = n * p1
        baseline_contribution = baseline_orders * (r0 - c0)
        solution_contribution = solution_orders * (r1 - c1)
        pre_marketing_increment = solution_contribution - baseline_contribution
        incremental_investment = definition["marketing_delta"] + definition["fixed_delta"]
        net_increment = pre_marketing_increment - incremental_investment
        incremental_customers = n * (p1 - p0)
        roi = (
            net_increment / incremental_investment
            if incremental_investment > 0 else None
        )
        cac = (
            incremental_investment / incremental_customers
            if incremental_customers > 0 else None
        )
        unit_increment = r1 - c1
        break_even_customers = (
            incremental_investment / unit_increment
            if unit_increment > 0 else None
        )
        status = "recommended" if net_increment > 0 and (roi or 0) >= 0.1 else (
            "break_even" if net_increment >= 0 else "not_recommended"
        )
        candidates.append(
            {
                **definition,
                "baseline_orders": round(baseline_orders, 1),
                "solution_orders": round(solution_orders, 1),
                "incremental_orders": round(solution_orders - baseline_orders, 1),
                "baseline_revenue": round(baseline_orders * r0, 2),
                "solution_revenue": round(solution_orders * r1, 2),
                "incremental_revenue": round(
                    solution_orders * r1 - baseline_orders * r0, 2
                ),
                "incremental_contribution": round(net_increment, 2),
                "incremental_customers": round(incremental_customers, 1),
                "roi": round(roi, 4) if roi is not None else None,
                "cac": round(cac, 2) if cac is not None else None,
                "break_even_customers": round(break_even_customers, 1)
                if break_even_customers is not None else None,
                "status": status,
                "evidence_ids": evidence_refs,
            }
        )
    recommended = max(candidates, key=lambda item: item["incremental_contribution"])
    recommended_id = recommended["candidate_id"] if recommended["status"] != "not_recommended" else None
    return {
        "inputs": {
            "customers": customers,
            "average_order_value": base_price,
            "unit_cost": unit_cost,
            "baseline_conversion": baseline_conversion,
            "discount_pct": discount_pct,
            "marketing_budget": marketing_budget,
            "fixed_cost": fixed_cost,
        },
        "candidates": candidates,
        "recommended_candidate_id": recommended_id,
        "disclaimer": "候选盈利结果为基于当前模拟经营数据和用户输入假设的情景测算，不是已实现收益。",
    }


def build_rule_strategy(
    country: str,
    customer_type: str,
    lang: str = "zh",
    months: int = 12,
    run_id: str | None = None,
) -> dict:
    context = build_strategy_context(country, customer_type, months, run_id)
    candidate_analysis = build_strategy_candidates(context)
    sample_per_group = two_proportion_sample_size(0.10, 0.13, 0.05, 0.8)
    persona = context["persona"]
    english = lang == "en"
    topic_counts = {item["topic"]: item["total"] for item in context["top_feedback_topics"]}
    top_topic_key = max(topic_counts, key=topic_counts.get) if topic_counts else "delivery"
    english_topics = {
        "price": "pricing",
        "delivery": "delivery reliability",
        "clearance": "customs",
        "tracking": "tracking",
        "customer_service": "customer service",
        "pickup": "pickup",
        "security": "shipment security",
        "documentation": "documentation",
        "returns": "returns",
    }
    top_topic = english_topics.get(top_topic_key, top_topic_key) if english else TOPIC_NAMES.get(top_topic_key, top_topic_key)
    ev_customer = context["evidence"][0]["evidence_id"] if context["evidence"] else None
    ev_feedback = next(
        (item["evidence_id"] for item in context["evidence"] if item["evidence_id"].startswith("EV-VOC")),
        None,
    )
    refs = [item for item in [ev_customer, ev_feedback] if item]
    if customer_type == "local_seller":
        positioning = (
            "A local-seller growth partner for customs visibility and reliable replenishment"
            if english
            else "清关可视化 + 稳定补货的本地卖家增长伙伴"
        )
        slogan_en = "Restock with confidence. Track every step."
        slogan_ms = "Tambah stok dengan yakin. Jejak setiap langkah."
        product = "Cross-border e-commerce line + customs pre-check + scheduled replenishment" if english else "跨境电商专线 + 清关预审 + 定向补货"
    elif customer_type == "china_seller":
        positioning = (
            "A one-stop, visible fulfillment partner for Malaysian consumers"
            if english
            else "面向马来西亚消费者的一站式可视履约伙伴"
        )
        slogan_en = "One partner from pickup to the last mile."
        slogan_ms = "Satu rakan dari pengambilan hingga penghantaran akhir."
        product = "Cross-border e-commerce line + last mile + returns" if english else "跨境电商专线 + 末端派送 + 退件履约"
    else:
        positioning = (
            "Transparent pricing with clear cross-border tracking"
            if english
            else "价格透明、轨迹清晰的跨境寄件服务"
        )
        slogan_en = "Clear pricing. Visible delivery."
        slogan_ms = "Harga jelas. Penghantaran boleh dijejak."
        product = "Standard cross-border express + weekend delivery" if english else "标准跨境快递 + 周末派送"
    persona_name = {
        "local_seller": "local restocking growth seller",
        "china_seller": "platform fulfillment seller",
        "individual": "price-sensitive individual customer",
    }[customer_type] if english else persona["name"]
    persona_description = {
        "local_seller": "A local seller that sources across borders and needs reliable replenishment with predictable customs and delivery.",
        "china_seller": "A seller serving Malaysian consumers and prioritizing last-mile experience, returns and platform service levels.",
        "individual": "An individual customer who values transparent pricing, convenience and basic support.",
    }[customer_type] if english else persona["description"]
    market_name = context["country"]["en"] if english else context["country"]["zh"]
    return {
        "mode": "rule",
        "mode_label": "Rule draft (not AI)" if english else "规则草稿（非 AI）",
        "generated_at": "2026-12-06T18:00:00+08:00",
        "context": {
            "country": context["country"],
            "customer_type": customer_type,
            "customer_type_label": context["customer_type_label"],
            "months": months,
            "period_label": period_label(months),
            "analysis_run_id": run_id,
        },
        "headline": (
            f"{market_name}: validate the {persona_name} first"
            if english
            else f"{market_name}市场：以{persona_name}作为优先验证客群"
        ),
        "executive_summary": (
            f"{persona_description} The most frequent opportunity theme in current feedback is {top_topic}. Start with a measurable pilot around {product}, then scale based on conversion and repurchase results."
            if english
            else f"{persona_description} 当前反馈最集中的机会主题是{top_topic}。建议先围绕{product}建立一个可测量的小规模增长实验，再根据转化与复购结果扩大投入。"
        ),
        "stp": {
            "segmentation": persona_description,
            "targeting": (
                f"{persona_name}; {context['customer_summary'].get('customers', 0)} sample customers."
                if english
                else f"{persona_name}，样本客户 {context['customer_summary'].get('customers', 0)} 个。"
            ),
            "positioning": positioning,
        },
        "four_p": {
            "product": product,
            "price": "Use tiered quotes with a full fee preview; avoid unexplained surcharges after a low headline price." if english else "分层报价并提供完整费用预览，避免低价引流后增加未解释附加费。",
            "place": "Account managers + e-commerce merchant centers + local industry communities" if english else "客户经理 + 电商平台商家中心 + 本地行业社群",
            "promotion": "Lead with customs certainty, proactive exception alerts and end-to-end tracking." if english else "以清关确定性、异常主动通知和全链路追踪为内容主线。",
        },
        "localized_copy": {"en": slogan_en, "ms": slogan_ms},
        "channels": [
            {"channel": "Targeted account outreach" if english else "客户经理定向触达", "share": 40, "purpose": "High-value acquisition" if english else "高价值客户转化"},
            {"channel": "E-commerce merchant centers" if english else "电商平台商家中心", "share": 35, "purpose": "Scaled seller acquisition" if english else "规模化获取成长卖家"},
            {"channel": "Local communities and events" if english else "本地行业社群/活动", "share": 25, "purpose": "Local brand awareness" if english else "建立本土认知"},
        ],
        "budget": {
            "6_month_usd": 120000,
            "allocation": [
                {"item": "Joint account visits and trials" if english else "客户经理联合拜访与试用", "amount": 48000},
                {"item": "Merchant co-marketing" if english else "平台商家联合营销", "amount": 42000},
                {"item": "Malay content and local events" if english else "马来语内容与本地活动", "amount": 30000},
            ],
        },
        "kpis": [
            {"name": "Trial conversion" if english else "新客试用转化率", "target": "≥ 18%", "method": "Treatment vs control" if english else "实验组 / 对照组"},
            {"name": "90-day repurchase" if english else "90 天复购率", "target": "+5pp", "method": "Cohort comparison" if english else "同客群前后对比"},
            {"name": "Pricing complaint share" if english else "价格投诉占比", "target": "-20%", "method": "ABSA topic share" if english else "ABSA 主题占比"},
            {"name": "Proactive exception alerts" if english else "清关异常主动通知率", "target": "≥ 90%", "method": "Operations ticket audit" if english else "操作工单核验"},
        ],
        "ab_test": {
            "hypothesis": "Customs certainty and proactive exception alerts can drive higher-quality trial conversion than a simple discount." if english else "突出清关确定性与主动异常通知，比单纯价格折扣更能提升高质量试用转化。",
            "control": "Standard pricing and generic service introduction" if english else "标准价格与通用服务介绍",
            "variant": "Transparent fees + customs pre-check + proactive exception alerts" if english else "费用透明 + 清关预审 + 异常主动通知的组合方案",
            "metric": "7-day trial conversion and 90-day repurchase" if english else "7 天试用转化率及 90 天复购率",
            "minimum_duration": "4 weeks" if english else "4 周",
            "baseline_rate": 0.10,
            "target_rate": 0.13,
            "alpha": 0.05,
            "power": 0.8,
            "sample_size_per_group": sample_per_group,
            "total_sample_size": sample_per_group * 2,
        },
        "risks": [
            "Feedback and operating data are simulated and cannot replace real customer validation." if english else "反馈与经营数据为模拟数据，不能替代真实客户验证。",
            "Competitor price and transit are not fully comparable and cannot be ranked directly." if english else "竞品价格和时效未处于完全相同的服务条件，不能直接排名。",
            "Promotion response may include seasonality; the experiment needs a concurrent control group." if english else "促销响应可能包含季节性因素，实验需设置同期对照组。",
        ],
        "claims": [
            {
                "claim_id": "SC-RULE-1",
                "type": "Fact",
                "text": (
                    f"The {persona_name} shows a clear {top_topic} signal in the sample."
                    if english
                    else f"{persona_name}在样本中呈现明确的{top_topic}相关需求信号。"
                ),
                "evidence_ids": refs,
                "method": "Aggregated structured feedback" if english else "聚合预置结构化反馈",
                "validation_status": "passed" if refs else "partial",
            },
            {
                "claim_id": "SC-RULE-2",
                "type": "Inference",
                "text": (
                    f"Positioning around '{positioning}' can improve differentiation from competitors."
                    if english
                    else f"围绕「{positioning}」设计可显著提升本客群与竞品的差异辨识度。"
                ),
                "evidence_ids": refs,
                "method": "Customer persona + feedback themes + competitor positioning" if english else "客户画像 + 反馈主题 + 竞品定位",
                "validation_status": "passed" if refs else "partial",
            },
            {
                "claim_id": "SC-RULE-3",
                "type": "Hypothesis",
                "text": (
                    "Transparent fees plus proactive exception alerts may improve trial conversion and repurchase; validate with an A/B test."
                    if english
                    else "费用透明与主动异常通知组合可提升试用转化与复购，需要通过 A/B 测试验证。"
                ),
                "evidence_ids": refs,
                "method": "Marketing hypothesis, not yet validated" if english else "营销假设，尚未验证",
                "validation_status": "pending",
            },
        ],
        "candidate_analysis": candidate_analysis,
        "evidence": context["evidence"],
        "disclaimer": "This is a rule-based demonstration draft, not a live model response." if english else "这是规则生成的演示草稿，不是实时大模型输出。",
    }


def calculate_impact(payload: dict[str, Any]) -> dict:
    users = max(0, float(payload.get("users", 18)))
    hours_saved = max(0, float(payload.get("hours_saved", 7)))
    hourly_cost = max(0, float(payload.get("hourly_cost", 38)))
    opportunities = max(0, float(payload.get("opportunities", 420)))
    conversion_lift = float(payload.get("conversion_lift", 0.045))
    revenue_per_customer = max(0, float(payload.get("revenue_per_customer", 8600)))
    margin_rate = max(0, min(1, float(payload.get("margin_rate", 0.22))))
    existing_customers = max(0, float(payload.get("existing_customers", 120)))
    churn_reduction = max(0, min(1, float(payload.get("churn_reduction", 0.018))))
    marketing_spend = max(0, float(payload.get("marketing_spend", 120000)))
    ai_cost = max(1, float(payload.get("ai_cost", 36000)))

    productivity_value = users * hours_saved * hourly_cost * 12
    new_customers = opportunities * conversion_lift
    incremental_revenue = new_customers * revenue_per_customer
    incremental_profit = incremental_revenue * margin_rate
    retained_customers = existing_customers * churn_reduction
    retained_revenue = retained_customers * revenue_per_customer
    retained_profit = retained_revenue * margin_rate
    attributable_profit = incremental_profit + retained_profit
    roi = (attributable_profit - ai_cost) / ai_cost
    cac = marketing_spend / max(new_customers, 0.001)
    scenarios = {}
    for name, factor in {"conservative": 0.65, "base": 1.0, "optimistic": 1.35}.items():
        profit = attributable_profit * factor
        scenarios[name] = {
            "label": {"conservative": "保守", "base": "基准", "optimistic": "乐观"}[name],
            "incremental_profit": round(profit, 0),
            "roi": round((profit - ai_cost) / ai_cost, 3),
            "cac": round(marketing_spend / max(new_customers * factor, 0.001), 0),
        }
    return {
        "inputs": {
            "users": users,
            "hours_saved": hours_saved,
            "hourly_cost": hourly_cost,
            "opportunities": opportunities,
            "conversion_lift": conversion_lift,
            "revenue_per_customer": revenue_per_customer,
            "margin_rate": margin_rate,
            "existing_customers": existing_customers,
            "churn_reduction": churn_reduction,
            "marketing_spend": marketing_spend,
            "ai_cost": ai_cost,
        },
        "outputs": {
            "productivity_value": round(productivity_value, 0),
            "new_customers": round(new_customers, 0),
            "incremental_revenue": round(incremental_revenue, 0),
            "incremental_profit": round(incremental_profit, 0),
            "retained_customers": round(retained_customers, 0),
            "retained_revenue": round(retained_revenue, 0),
            "attributable_profit": round(attributable_profit, 0),
            "cac": round(cac, 0),
            "roi": round(roi, 3),
        },
        "scenarios": scenarios,
        "formula_version": "impact_v1",
        "disclaimer": "模拟预测，不代表已实现收益。人力产能价值与实际现金成本节省分别计算。",
    }


def record_ai_run(
    run_id: str,
    task_type: str,
    mode: str,
    model_name: str,
    status: str,
    latency_ms: int,
    input_json: str,
    output_json: str,
) -> None:
    with get_db() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO ai_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))",
            (run_id, task_type, mode, model_name, status, latency_ms, input_json, output_json),
        )
        conn.commit()

