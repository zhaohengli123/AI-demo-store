from __future__ import annotations

from backend.app import analytics


def test_demo_dataset_scale() -> None:
    meta = analytics.get_meta(False, "test-model")
    assert meta["coverage"]["customers"] == 300
    assert meta["coverage"]["feedback"] == 3000
    assert meta["coverage"]["surveys"] == 2400
    assert meta["coverage"]["sources"] >= 10
    assert "lane" not in meta["filters"]


def test_overview_has_three_countries_and_valid_claims() -> None:
    data = analytics.get_overview()
    assert len(data["countries"]) == 3
    assert data["recommended_country"] in {"SGP", "MYS", "VNM"}
    for claim in data["summary"]["claims"]:
        assert claim["evidence_ids"]
        for evidence_id in claim["evidence_ids"]:
            assert analytics.get_evidence_item(evidence_id)["evidence_id"] == evidence_id
    assert data["global_summary"]["markets"] == 3
    assert data["global_summary"]["customer_total"] == 300
    assert data["global_summary"]["market_total_bn"] > 0


def test_market_size_and_competitors_are_labeled() -> None:
    data = analytics.get_market("MYS")
    assert data["tam_sam_som"]["tam"]["value"] > data["tam_sam_som"]["sam"]["value"]
    assert data["tam_sam_som"]["sam"]["value"] > data["tam_sam_som"]["som"]["value"]
    assert len(data["competitors"]) == 4
    assert all(item["data_type"] == "mixed" for item in data["competitors"])
    assert data["industry_mix"]
    assert data["customer_type_mix"]
    assert data["feedback_topics"][0]["evidence_id"]


def test_customer_types_are_distinct_and_traceable() -> None:
    local = analytics.get_customers("MYS", "local_seller")
    china = analytics.get_customers("MYS", "china_seller")
    individual = analytics.get_customers("MYS", "individual")
    assert local["summary"]["customers"] > 0
    assert china["summary"]["customers"] > 0
    assert individual["summary"]["customers"] > 0
    assert local["summary"]["customers"] + china["summary"]["customers"] + individual["summary"]["customers"] == 120
    assert local["persona"]["sample_evidence"].startswith("EV-CUST-MYS")


def test_feedback_topic_filter_and_ab_sa() -> None:
    data = analytics.get_feedback(
        "MYS", "local_seller", "price", "negative", months=12, limit=20
    )
    assert data["summary"]["total"] > 0
    assert data["items"]
    for item in data["items"]:
        assert item["evidence_id"].startswith("EV-VOC-MYS")
        assert any(aspect["topic"] == "price" for aspect in item["aspects"])
        assert any(aspect["sentiment"] == "negative" for aspect in item["aspects"])


def test_strategy_claims_reference_existing_evidence() -> None:
    strategy = analytics.build_rule_strategy("MYS", "local_seller")
    assert strategy["mode"] == "rule"
    assert "非 AI" in strategy["mode_label"]
    for claim in strategy["claims"]:
        for evidence_id in claim["evidence_ids"]:
            assert analytics.get_evidence_item(evidence_id)


def test_english_rule_strategy_is_fully_localized() -> None:
    strategy = analytics.build_rule_strategy("MYS", "local_seller", "en")
    assert strategy["headline"].startswith("Malaysia:")
    assert "Rule draft" in strategy["mode_label"]
    assert "规则" not in strategy["executive_summary"]


def test_audience_filters_change_operating_and_feedback_metrics() -> None:
    local = analytics.get_overview("local_seller", 12)
    china = analytics.get_overview("china_seller", 12)
    individual = analytics.get_overview("individual", 12)
    totals = {
        item["global_summary"]["customer_total"]
        for item in (local, china, individual)
    }
    revenues = {
        item["global_summary"]["revenue_total_m"]
        for item in (local, china, individual)
    }
    assert len(totals) == 3
    assert len(revenues) == 3
    assert local["countries"][1]["metrics"]["logistics_market"] == china["countries"][1]["metrics"]["logistics_market"]
    assert local["feedback_snapshot"] != individual["feedback_snapshot"]


def test_time_window_updates_customer_and_feedback_results() -> None:
    three = analytics.get_feedback("MYS", "local_seller", months=3, limit=20)
    twelve = analytics.get_feedback("MYS", "local_seller", months=12, limit=20)
    assert three["filter"]["period_start"] > twelve["filter"]["period_start"]
    assert three["summary"]["total"] < twelve["summary"]["total"]
    customers_three = analytics.get_customers("MYS", "local_seller", 3)
    customers_twelve = analytics.get_customers("MYS", "local_seller", 12)
    assert customers_three["summary"]["revenue"] < customers_twelve["summary"]["revenue"]


def test_market_macro_is_invariant_while_segment_and_competitor_relevance_changes() -> None:
    local = analytics.get_market("MYS", "local_seller", 12)
    individual = analytics.get_market("MYS", "individual", 12)
    local_macro = next(
        item for item in local["metrics"] if item["metric_key"] == "logistics_market_bn"
    )
    individual_macro = next(
        item for item in individual["metrics"] if item["metric_key"] == "logistics_market_bn"
    )
    assert local_macro["value"] == individual_macro["value"]
    assert local["segment_opportunity"]["revenue"] != individual["segment_opportunity"]["revenue"]
    assert sum(item["relevant"] for item in local["competitors"]) > sum(
        item["relevant"] for item in individual["competitors"]
    )


def test_evidence_center_respects_audience_and_period() -> None:
    local = analytics.get_evidence("MYS", "local_seller", 12, limit=1000)
    individual = analytics.get_evidence("MYS", "individual", 12, limit=1000)
    assert local["total"] != individual["total"]
    assert local["filter_context"]["customer_type"] == "local_seller"
    assert individual["filter_context"]["customer_type"] == "individual"


def test_derived_market_evidence_has_formula_intermediate_values_and_code() -> None:
    score = analytics.get_evidence_item("EV-CALC-COUNTRY-SCORE-MYS")
    assert score["data_type"] == "calculated"
    assert score["code_key"] == "analytics"
    assert score["methodology"]["formula"]
    assert len(score["methodology"]["steps"]) >= 3
    assert len(score["related_records"]) == 6

    ranking = analytics.get_evidence_item("EV-CALC-GLOBAL-RANKING")
    assert ranking["related_records"][0]["rank"] == 1
    assert "Score" in ranking["methodology"]["formula"]
    portfolio = analytics.get_evidence_item("EV-CALC-GLOBAL-PORTFOLIO")
    assert portfolio["metric_key"] == "global_portfolio"
    assert sum(row["customers"] for row in portfolio["related_records"]) == 300
    voc = analytics.get_evidence_item("EV-CALC-MARKET-VOC-SUMMARY-MYS")
    assert voc["metric_key"] == "market_voc_summary"
    assert voc["related_records"][0]["negative_mentions"] > 0


def test_public_and_simulated_evidence_have_honest_provenance() -> None:
    public = analytics.get_evidence_item("EV-MKT-MYS-GDP_USD")
    assert public["data_type"] == "real_public"
    assert public["source_url"].startswith("https://")
    assert public["methodology"]["formula"] == "原始公开数据，无二次计算。"

    simulated = analytics.get_evidence_item("EV-MKT-MYS-LOGISTICS_MARKET_BN")
    assert simulated["data_type"] == "simulated"
    assert simulated["code_key"] == "data-generation"
    assert simulated["related_records"]


def test_market_page_evidence_ids_all_resolve() -> None:
    overview = analytics.get_overview()
    market = analytics.get_market("MYS")
    ids = {
        "EV-CALC-GLOBAL-RANKING",
        *[item for claim in overview["summary"]["claims"] for item in claim["evidence_ids"]],
        *[country["metric_evidence"]["readiness"] for country in overview["countries"]],
        "EV-CALC-COUNTRY-SCORE-MYS",
        "EV-CALC-MARKET-SIZE-MYS",
        "EV-CALC-MARKET-PRESENCE-MYS",
        *[item["evidence_id"] for item in market["metrics"]],
        *[
            evidence_id
            for component in market["components"]
            for evidence_id in component["evidence_ids"]
        ],
        *[item["evidence_id"] for item in market["competitors"]],
        *[item["evidence_id"] for item in market["feedback_topics"] if item.get("evidence_id")],
    }
    for evidence_id in ids:
        assert analytics.get_evidence_item(evidence_id)["evidence_id"] == evidence_id


def test_impact_is_reproducible() -> None:
    result = analytics.calculate_impact({})
    expected_new_customers = 420 * 0.045
    expected_profit = expected_new_customers * 8600 * 0.22 + 120 * 0.018 * 8600 * 0.22
    assert result["outputs"]["new_customers"] == round(expected_new_customers)
    assert abs(result["outputs"]["attributable_profit"] - round(expected_profit)) <= 1
    assert result["outputs"]["productivity_value"] == 18 * 7 * 38 * 12

