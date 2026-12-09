from __future__ import annotations

import hashlib
import json
import os
import uuid
from collections import Counter
from datetime import datetime

import numpy as np
import pandas as pd
os.environ.setdefault("LOKY_MAX_CPU_COUNT", "1")
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import (
    calinski_harabasz_score,
    davies_bouldin_score,
    adjusted_rand_score,
    silhouette_score,
)
from sklearn.preprocessing import StandardScaler

from .analytics import CUSTOMER_TYPE_NAMES, PRODUCT_NAMES, period_start
from .db import get_db


FEATURES = {
    "price_sensitivity": "价格敏感度",
    "speed_priority": "时效优先级",
    "customs_priority": "清关优先级",
    "repurchase_rate": "复购率",
    "complaint_rate": "投诉率",
    "delay_rate": "延误率",
    "customer_satisfaction": "客户满意度",
    "monthly_revenue": "月均收入",
    "monthly_orders": "月均订单",
    "price_importance": "问卷价格重要性",
    "speed_importance": "问卷时效重要性",
    "customs_importance": "问卷清关重要性",
    "tracking_importance": "问卷追踪重要性",
    "wtp_standard": "标准产品支付意愿",
    "nps": "NPS",
    "monthly_logistics_spend": "月度物流支出",
}

FEATURES_EN = {
    "price_sensitivity": "Price sensitivity",
    "speed_priority": "Speed priority",
    "customs_priority": "Customs priority",
    "repurchase_rate": "Repurchase rate",
    "complaint_rate": "Complaint rate",
    "delay_rate": "Delay rate",
    "customer_satisfaction": "Customer satisfaction",
    "monthly_revenue": "Monthly revenue",
    "monthly_orders": "Monthly orders",
    "price_importance": "Price importance",
    "speed_importance": "Speed importance",
    "customs_importance": "Customs importance",
    "tracking_importance": "Tracking importance",
    "wtp_standard": "Standard-service WTP",
    "nps": "NPS",
    "monthly_logistics_spend": "Monthly logistics spend",
}

FEATURE_BUSINESS_LABELS = {
    "price_sensitivity": ("价格敏感", "Price-sensitive", "价格包容", "Price-tolerant"),
    "speed_priority": ("时效优先", "Speed-first", "时效弹性", "Transit-flexible"),
    "customs_priority": ("清关导向", "Clearance-focused", "清关简化", "Simplified-clearance"),
    "repurchase_rate": ("高复购", "High-retention", "待激活", "Activation-needed"),
    "complaint_rate": ("服务修复需求", "Service-recovery", "低投诉", "Low-complaint"),
    "delay_rate": ("延误敏感", "Delay-sensitive", "稳定时效", "Reliable-transit"),
    "customer_satisfaction": ("高满意", "High-satisfaction", "体验待提升", "Experience-improvement"),
    "monthly_revenue": ("高价值", "High-value", "价值待提升", "Value-growth"),
    "monthly_orders": ("高频寄递", "High-frequency", "低频寄递", "Lower-frequency"),
    "price_importance": ("价格决策", "Price-driven", "非价格决策", "Price-flexible"),
    "speed_importance": ("时效决策", "Speed-driven", "时效非首要", "Speed-flexible"),
    "customs_importance": ("合规决策", "Compliance-driven", "合规简化", "Compliance-light"),
    "tracking_importance": ("全程可视", "Visibility-driven", "基础追踪", "Basic-tracking"),
    "wtp_standard": ("高支付意愿", "High-WTP", "预算约束", "Budget-constrained"),
    "nps": ("高忠诚", "High-loyalty", "忠诚待提升", "Loyalty-improvement"),
    "monthly_logistics_spend": ("高物流投入", "High-logistics-spend", "低物流投入", "Low-logistics-spend"),
}

PRODUCT_NAMES_EN = {
    "cross_border_express": "Cross-border express",
    "ecommerce_line": "Cross-border e-commerce line",
    "bonded_fulfillment": "Bonded fulfillment",
    "heavy_freight": "Cross-border heavy freight",
}

INDUSTRY_NAMES_BILINGUAL = {
    "ecommerce": ("电商零售", "E-commerce retail"),
    "brand_export": ("品牌出海", "Brand export"),
    "distribution": ("贸易分销", "Trade and distribution"),
    "electronics": ("消费电子", "Consumer electronics"),
    "fashion": ("服饰时尚", "Fashion and apparel"),
    "personal": ("个人寄递", "Personal shipping"),
}

DEFAULT_FEATURES = [
    "price_sensitivity",
    "speed_priority",
    "customs_priority",
    "repurchase_rate",
    "customer_satisfaction",
    "wtp_standard",
]


def _load_data(
    country: str, customer_type: str | None, months: int
) -> pd.DataFrame:
    start_month = period_start(months)
    type_clause = " AND c.customer_type = ?" if customer_type else ""
    survey_type_clause = " AND customer_type = ?" if customer_type else ""
    type_params = (customer_type,) if customer_type else ()
    with get_db() as conn:
        customer_sql = f"""
            SELECT c.customer_id, c.customer_type, c.industry, c.product_type,
                   ROUND(SUM(cm.revenue_usd), 2) AS revenue_total,
                   ROUND(AVG(cm.revenue_usd), 2) AS monthly_revenue,
                   ROUND(AVG(cm.orders), 2) AS monthly_orders,
                   ROUND(AVG(cm.repurchase_rate) * 100, 4) AS repurchase_rate,
                   ROUND(AVG(cm.complaint_rate) * 100, 4) AS complaint_rate,
                   ROUND(AVG(cm.delay_rate) * 100, 4) AS delay_rate,
                   ROUND(AVG(cm.satisfaction), 4) AS customer_satisfaction,
                   ROUND(AVG(c.price_sensitivity), 4) AS price_sensitivity,
                   ROUND(AVG(c.speed_priority), 4) AS speed_priority,
                   ROUND(AVG(c.customs_priority), 4) AS customs_priority,
                   MIN(cm.evidence_id) AS evidence_id
            FROM customers c
            JOIN customer_monthly cm ON c.customer_id = cm.customer_id
            WHERE c.country_code = ? {type_clause} AND cm.month >= ?
            GROUP BY c.customer_id
        """
        customer_rows = pd.read_sql_query(
            customer_sql,
            conn,
            params=(country.upper(), *type_params, start_month),
        )
        survey_sql = f"""
            SELECT customer_id,
                   ROUND(AVG(price_importance), 4) AS price_importance,
                   ROUND(AVG(speed_importance), 4) AS speed_importance,
                   ROUND(AVG(security_importance), 4) AS security_importance,
                   ROUND(AVG(customs_importance), 4) AS customs_importance,
                   ROUND(AVG(tracking_importance), 4) AS tracking_importance,
                   ROUND(AVG(wtp_standard_usd), 4) AS wtp_standard,
                   ROUND(AVG(nps), 4) AS nps,
                   ROUND(AVG(monthly_logistics_spend_usd), 4) AS monthly_logistics_spend
            FROM survey_responses
            WHERE country_code = ? {survey_type_clause}
              AND substr(submitted_at,1,7) >= ?
              AND customer_id IS NOT NULL
            GROUP BY customer_id
        """
        survey_rows = pd.read_sql_query(
            survey_sql,
            conn,
            params=(country.upper(), *type_params, start_month),
        )
    if customer_rows.empty:
        return customer_rows
    return customer_rows.merge(survey_rows, on="customer_id", how="left")


def run_kmeans(
    country: str,
    customer_type: str | None,
    months: int,
    features: list[str],
    k: int,
    pca_components: int = 2,
    random_seed: int = 42,
) -> dict:
    country = country.upper()
    selected_features = [feature for feature in features if feature in FEATURES]
    if len(selected_features) < 2:
        raise ValueError("Select at least two valid features")
    if k not in range(2, 9):
        raise ValueError("K must be between 2 and 8")
    if pca_components not in {2, 3}:
        raise ValueError("PCA components must be 2 or 3")
    df = _load_data(country, customer_type, months)
    if len(df) < k * 3:
        raise ValueError("Insufficient customer sample for the selected K")

    for feature in selected_features:
        df[feature] = pd.to_numeric(df[feature], errors="coerce")
        median = df[feature].median()
        df[feature] = df[feature].fillna(0 if pd.isna(median) else median)
    usable = [f for f in selected_features if df[f].nunique(dropna=True) > 1]
    if len(usable) < 2:
        raise ValueError("Selected features have insufficient variance")

    scaler = StandardScaler()
    scaled = scaler.fit_transform(df[usable])
    model = KMeans(
        n_clusters=k,
        random_state=random_seed,
        n_init=20,
    )
    cluster_ids = model.fit_predict(scaled)
    df["cluster_id"] = [int(value) for value in cluster_ids]

    pca = PCA(n_components=min(pca_components, scaled.shape[1]))
    points = pca.fit_transform(scaled)
    df["pca_x"] = points[:, 0]
    df["pca_y"] = points[:, 1]

    silhouette = (
        float(silhouette_score(scaled, cluster_ids)) if 1 < k < len(df) else None
    )
    db_score = float(davies_bouldin_score(scaled, cluster_ids)) if k > 1 else None
    ch_score = float(calinski_harabasz_score(scaled, cluster_ids)) if k > 1 else None
    stability_runs = []
    for seed in [random_seed + 1, random_seed + 2]:
        other = KMeans(n_clusters=k, random_state=seed, n_init=20).fit_predict(scaled)
        stability_runs.append(float(adjusted_rand_score(cluster_ids, other)))

    centers_scaled = model.cluster_centers_
    centers_original = scaler.inverse_transform(centers_scaled)
    profiles = []
    cluster_points = []
    name_counts: Counter[str] = Counter()
    overall_means = {
        "monthly_revenue": float(df["monthly_revenue"].mean()),
        "monthly_orders": float(df["monthly_orders"].mean()),
        "repurchase_rate": float(df["repurchase_rate"].mean()),
        "complaint_rate": float(df["complaint_rate"].mean()),
        "customer_satisfaction": float(df["customer_satisfaction"].mean()),
        "revenue_total": float(df["revenue_total"].mean()),
    }
    for cluster_id in sorted(df["cluster_id"].unique()):
        members = df[df["cluster_id"] == cluster_id]
        center = centers_original[cluster_id]
        center_scaled = centers_scaled[cluster_id]
        feature_means = {
            feature: round(float(value), 3)
            for feature, value in zip(usable, center)
        }
        feature_zscores = {
            feature: round(float(value), 4)
            for feature, value in zip(usable, center_scaled)
        }
        top_products = Counter(members["product_type"]).most_common(1)
        top_industries = Counter(members["industry"]).most_common(1)
        size = len(members)
        top_product = top_products[0][0] if top_products else None
        top_industry = top_industries[0][0] if top_industries else None
        metrics = {
            "monthly_revenue": round(float(members["monthly_revenue"].mean()), 2),
            "monthly_orders": round(float(members["monthly_orders"].mean()), 1),
            "repurchase_rate": round(float(members["repurchase_rate"].mean()), 1),
            "complaint_rate": round(float(members["complaint_rate"].mean()), 2),
            "customer_satisfaction": round(
                float(members["customer_satisfaction"].mean()), 2
            ),
            "revenue_total": round(float(members["revenue_total"].mean()), 2),
        }
        identity = build_profile_identity(
            feature_means=feature_means,
            feature_zscores=feature_zscores,
            metrics=metrics,
            overall=overall_means,
            top_product=top_product,
            top_industry=top_industry,
            size=size,
            share_pct=round(size / len(df) * 100, 1),
        )
        name_counts[identity["name"]] += 1
        if name_counts[identity["name"]] > 1:
            identity["name"] = (
                f"{identity['name']}·{'高价值' if metrics['revenue_total'] >= overall_means['revenue_total'] else '稳健经营'}"
            )
            identity["name_en"] = (
                f"{identity['name_en']} & {'High-value' if metrics['revenue_total'] >= overall_means['revenue_total'] else 'Steady-operations'}"
            )
        profiles.append(
            {
                "cluster_id": int(cluster_id),
                "name": identity["name"],
                "name_en": identity["name_en"],
                "size": size,
                "share_pct": round(size / len(df) * 100, 1),
                "revenue": round(float(members["revenue_total"].sum()), 2),
                **metrics,
                "satisfaction": metrics["customer_satisfaction"],
                "wtp_standard": round(float(members["wtp_standard"].mean()), 2)
                if members["wtp_standard"].notna().any() else None,
                "top_product": top_product,
                "top_industry": top_industry,
                "feature_means": feature_means,
                "feature_zscores": feature_zscores,
                "naming_basis": identity["naming_basis"],
                "profile_analysis": identity["profile_analysis"],
                "customer_types": dict(Counter(members["customer_type"])),
                "evidence_ids": members["evidence_id"].dropna().head(3).tolist(),
            }
        )
        for _, member in members.iterrows():
            cluster_points.append(
                {
                    "customer_id": member["customer_id"],
                    "cluster_id": int(cluster_id),
                    "cluster_name": profiles[-1]["name"],
                    "pca_x": round(float(member["pca_x"]), 5),
                    "pca_y": round(float(member["pca_y"]), 5),
                    "revenue": float(member["revenue_total"]),
                    "customer_type": member["customer_type"],
                    **{feature: member[feature] for feature in usable},
                }
            )

    run_id = (
        f"RUN-KM-{datetime.now().strftime('%Y%m%d%H%M%S')}-"
        f"{uuid.uuid4().hex[:6].upper()}"
    )
    code_hash = hashlib.sha256(open(__file__, "rb").read()).hexdigest()[:10]
    result = {
        "run_id": run_id,
        "method": "K-means",
        "country": country,
        "customer_type": customer_type or "all",
        "customer_type_label": (
            CUSTOMER_TYPE_NAMES[customer_type]["zh"] if customer_type else "全部客群"
        ),
        "months": months,
        "period_start": period_start(months),
        "sample_size": len(df),
        "features": usable,
        "feature_labels": {feature: FEATURES[feature] for feature in usable},
        "k": k,
        "random_seed": random_seed,
        "pca_components": pca_components,
        "pca_explained_variance": [
            round(float(value), 4) for value in pca.explained_variance_ratio_
        ],
        "pca_cumulative_variance": round(
            float(np.sum(pca.explained_variance_ratio_)), 4
        ),
        "metrics": {
            "inertia": round(float(model.inertia_), 3),
            "silhouette": round(silhouette, 4) if silhouette is not None else None,
            "davies_bouldin": round(db_score, 4) if db_score is not None else None,
            "calinski_harabasz": round(ch_score, 3) if ch_score is not None else None,
            "min_cluster_size": int(df.groupby("cluster_id").size().min()),
            "seed_agreement_mean": round(float(np.mean(stability_runs)), 4),
        },
        "profiles": profiles,
        "points": cluster_points,
        "code_version": code_hash,
        "created_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "limitations": [
            "客户行为与问卷均为模拟数据，结果用于验证分析流程。",
            "PCA 二维散点只用于可视化，不表示完整特征空间。",
            "聚类名称由程序依据中心特征生成，不是 LLM 输出。",
        ],
    }
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO analysis_runs
            (run_id, country_code, customer_type, time_start, time_end,
             features_json, k, pca_components, metrics_json, result_json,
             code_version, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                run_id, country, customer_type or "all", period_start(months),
                "2026-11", json.dumps(usable, ensure_ascii=False), k,
                pca_components, json.dumps(result["metrics"], ensure_ascii=False),
                json.dumps(result, ensure_ascii=False), code_hash, "completed",
                result["created_at"],
            ),
        )
        conn.executemany(
            """
            INSERT INTO segment_results
            (run_id, customer_id, cluster_id, pca_x, pca_y)
            VALUES (?, ?, ?, ?, ?)
            """,
            [
                (
                    run_id, point["customer_id"], point["cluster_id"],
                    point["pca_x"], point["pca_y"],
                )
                for point in cluster_points
            ],
        )
        conn.commit()
    return result


def build_profile_identity(
    *,
    feature_means: dict[str, float],
    feature_zscores: dict[str, float],
    metrics: dict[str, float],
    overall: dict[str, float],
    top_product: str | None,
    top_industry: str | None,
    size: int,
    share_pct: float,
) -> dict:
    ranked = sorted(
        feature_zscores.items(),
        key=lambda item: abs(item[1]),
        reverse=True,
    )
    high_signals = [
        (key, z_score)
        for key, z_score in sorted(
            feature_zscores.items(), key=lambda item: item[1], reverse=True
        )
        if z_score >= 0.4
    ]
    labels_zh: list[str] = []
    labels_en: list[str] = []
    used_keys: list[str] = []
    for key, z_score in high_signals:
        high_zh, high_en, _, _ = FEATURE_BUSINESS_LABELS[key]
        if high_zh not in labels_zh:
            labels_zh.append(high_zh)
            labels_en.append(high_en)
            used_keys.append(key)
        if len(labels_zh) == 2:
            break

    satisfaction_delta = (
        metrics["customer_satisfaction"] - overall["customer_satisfaction"]
    )
    complaint_delta = metrics["complaint_rate"] - overall["complaint_rate"]
    repurchase_delta = metrics["repurchase_rate"] - overall["repurchase_rate"]

    risk_zh: str | None = None
    risk_en: str | None = None
    risk_key: str | None = None
    if satisfaction_delta <= -0.08 or complaint_delta >= 0.15:
        risk_zh, risk_en, risk_key = "体验待提升", "Experience-improvement", "customer_satisfaction"
    elif repurchase_delta <= -2.0:
        risk_zh, risk_en, risk_key = "复购待提升", "Retention-improvement", "repurchase_rate"
    else:
        negative = [
            (key, z_score)
            for key, z_score in sorted(
                feature_zscores.items(), key=lambda item: item[1]
            )
            if z_score <= -0.75
        ]
        if negative:
            risk_key, risk_z = negative[0]
            _, _, low_zh, low_en = FEATURE_BUSINESS_LABELS[risk_key]
            risk_zh, risk_en = low_zh, low_en

    if risk_zh and risk_zh not in labels_zh:
        labels_zh.append(risk_zh)
        labels_en.append(risk_en or risk_zh)
        if risk_key:
            used_keys.append(risk_key)

    if not labels_zh:
        if repurchase_delta >= 0.5:
            labels_zh.append("稳复购")
            labels_en.append("Stable-retention")
            used_keys.append("repurchase_rate")
        elif metrics["monthly_orders"] >= overall["monthly_orders"] * 1.12:
            labels_zh.append("高频经营")
            labels_en.append("High-frequency operations")
            used_keys.append("monthly_orders")
        else:
            labels_zh.append("综合均衡")
            labels_en.append("Balanced")
    elif len(labels_zh) == 1:
        if repurchase_delta >= 0.5 and "repurchase_rate" not in used_keys:
            labels_zh.append("稳复购")
            labels_en.append("Stable-retention")
            used_keys.append("repurchase_rate")
        elif (
            metrics["monthly_orders"] >= overall["monthly_orders"] * 1.12
            and "monthly_orders" not in used_keys
        ):
            labels_zh.append("高频经营")
            labels_en.append("High-frequency operations")
            used_keys.append("monthly_orders")

    name_zh = "·".join(labels_zh[:2]) + "客群"
    name_en = " & ".join(labels_en[:2]) + " segment"

    basis_keys = list(dict.fromkeys(used_keys))
    for key, z_score in ranked:
        if key not in basis_keys:
            basis_keys.append(key)
        if len(basis_keys) == 3:
            break
    naming_basis = [
        {
            "feature": key,
            "label": FEATURES[key],
            "label_en": FEATURES_EN[key],
            "direction": "high" if feature_zscores[key] >= 0 else "low",
            "z_score": round(feature_zscores[key], 2),
            "value": feature_means[key],
        }
        for key in basis_keys
    ]

    feature_high_zh = [
        FEATURE_BUSINESS_LABELS[key][0]
        for key, z_score in high_signals[:2]
    ]
    feature_high_en = [
        FEATURE_BUSINESS_LABELS[key][1]
        for key, z_score in high_signals[:2]
    ]
    order_delta_pct = (
        (metrics["monthly_orders"] / max(overall["monthly_orders"], 0.01) - 1) * 100
    )
    revenue_delta_pct = (
        (metrics["monthly_revenue"] / max(overall["monthly_revenue"], 0.01) - 1) * 100
    )
    product_zh = PRODUCT_NAMES.get(top_product or "", top_product or "暂无")
    product_en = PRODUCT_NAMES_EN.get(top_product or "", top_product or "Not available")
    industry_zh, industry_en = INDUSTRY_NAMES_BILINGUAL.get(
        top_industry or "", (top_industry or "暂无", top_industry or "Not available")
    )

    traits_zh = (
        f"{'、'.join(feature_high_zh) if feature_high_zh else '核心特征相对均衡'}；"
        f"月均订单较样本均值{'高' if order_delta_pct >= 0 else '低'}{abs(order_delta_pct):.1f}%，"
        f"复购率较样本均值{'高' if repurchase_delta >= 0 else '低'}{abs(repurchase_delta):.1f}个百分点，"
        f"满意度{metrics['customer_satisfaction']:.2f}/5。"
    )
    traits_en = (
        f"{', '.join(feature_high_en) if feature_high_en else 'Relatively balanced core features'}; "
        f"monthly orders are {abs(order_delta_pct):.1f}% {'above' if order_delta_pct >= 0 else 'below'} the sample mean, "
        f"repurchase is {abs(repurchase_delta):.1f}pp {'higher' if repurchase_delta >= 0 else 'lower'}, "
        f"and satisfaction is {metrics['customer_satisfaction']:.2f}/5."
    )

    pain_points_zh: list[str] = []
    pain_points_en: list[str] = []
    if feature_zscores.get("price_sensitivity", 0) >= 0.35:
        pain_points_zh.append("价格与费用透明度")
        pain_points_en.append("Price and fee transparency")
    if feature_zscores.get("speed_priority", 0) >= 0.35:
        pain_points_zh.append("配送时效与延误风险")
        pain_points_en.append("Transit reliability and delay risk")
    if feature_zscores.get("customs_priority", 0) >= 0.35:
        pain_points_zh.append("清关时效、资料复杂度与可视化")
        pain_points_en.append("Customs speed, documentation and visibility")
    if feature_zscores.get("tracking_importance", 0) >= 0.4:
        pain_points_zh.append("全链路追踪")
        pain_points_en.append("End-to-end tracking")
    if satisfaction_delta <= -0.08 or complaint_delta >= 0.15:
        pain_points_zh.append("服务体验与投诉处理")
        pain_points_en.append("Service experience and complaint handling")
    if repurchase_delta <= -2.0:
        pain_points_zh.append("复购与客户留存")
        pain_points_en.append("Repurchase and retention")
    if not pain_points_zh:
        pain_points_zh.append("当前特征组合未形成单一显著痛点，需结合客户原声继续验证")
        pain_points_en.append(
            "No single dominant pain point is evident from this feature set; validate with source feedback"
        )

    implications_zh: list[str] = []
    implications_en: list[str] = []
    if feature_zscores.get("price_sensitivity", 0) >= 0.35:
        implications_zh.append("用阶梯价格、费用透明和可测优惠降低决策门槛，并监控折扣对贡献毛利的侵蚀")
        implications_en.append("Use tiered pricing, fee transparency and measurable incentives while protecting contribution margin")
    if feature_zscores.get("speed_priority", 0) >= 0.35:
        implications_zh.append("围绕稳定时效、主动异常通知和延误补救建立可验证的服务承诺")
        implications_en.append("Build verifiable service promises around stable transit, proactive alerts and delay recovery")
    if feature_zscores.get("customs_priority", 0) >= 0.35:
        implications_zh.append("优先强化清关预审、资料辅导和节点可视化，降低履约不确定性")
        implications_en.append("Prioritize customs pre-check, documentation support and milestone visibility")
    if feature_zscores.get("monthly_orders", 0) >= 0.35:
        implications_zh.append("配置批量寄递、协议价和专属服务团队承接高频需求")
        implications_en.append("Offer volume shipping, contracted rates and dedicated support for frequent demand")
    if repurchase_delta <= -2.0:
        implications_zh.append("启动客户激活和服务修复实验，验证复购改善是否成立")
        implications_en.append("Run activation and service-recovery experiments to validate retention improvement")
    if not implications_zh:
        implications_zh.append("先用小规模客户实验验证需求强度和付费意愿，再决定资源投入")
        implications_en.append("Validate demand intensity and willingness to pay in a small pilot before scaling")

    return {
        "name": name_zh,
        "name_en": name_en,
        "naming_basis": naming_basis,
        "profile_analysis": {
            "traits": {"zh": traits_zh, "en": traits_en},
            "pain_points": {
                "zh": "；".join(pain_points_zh[:2]) + "。",
                "en": "; ".join(pain_points_en[:2]) + ".",
            },
            "frequency": {
                "zh": f"月均 {metrics['monthly_orders']:.1f} 单，较样本均值{'高' if order_delta_pct >= 0 else '低'}{abs(order_delta_pct):.1f}%；月均收入 {metrics['monthly_revenue'] / 1_000_000:.2f} USD m。",
                "en": f"{metrics['monthly_orders']:.1f} orders per month, {abs(order_delta_pct):.1f}% {'above' if order_delta_pct >= 0 else 'below'} the sample mean; monthly revenue is USD {metrics['monthly_revenue'] / 1_000_000:.2f}m.",
            },
            "scenario": {
                "zh": f"共 {size} 位客户（{share_pct:.1f}%），主要使用{product_zh}，集中在{industry_zh}行业。",
                "en": f"{size} customers ({share_pct:.1f}% of the sample), primarily using {product_en} in {industry_en}.",
            },
            "business_implication": {
                "zh": "；".join(implications_zh[:2]) + "。",
                "en": "; ".join(implications_en[:2]) + ".",
            },
        },
    }


def get_run(run_id: str) -> dict:
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM analysis_runs WHERE run_id = ?", (run_id,)
        ).fetchone()
    if not row:
        raise KeyError(run_id)
    return json.loads(row["result_json"])


def get_run_csv(run_id: str) -> str:
    result = get_run(run_id)
    return pd.DataFrame(result["points"]).to_csv(index=False)

