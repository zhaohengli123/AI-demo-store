from __future__ import annotations

from fastapi.testclient import TestClient

from backend.app import llm
from backend.app.main import app


client = TestClient(app)


def test_health_and_main_pages() -> None:
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/meta").status_code == 200
    assert client.get("/api/overview").status_code == 200
    assert client.get("/api/market?country=MYS").status_code == 200
    assert client.get("/api/customers?country=MYS&customer_type=local_seller").status_code == 200
    assert client.get("/api/feedback?country=MYS&customer_type=local_seller").status_code == 200
    assert client.get("/api/evidence?country=MYS&limit=5").status_code == 200
    assert client.post("/api/impact", json={}).status_code == 200
    english_strategy = client.get(
        "/api/strategy/draft?country=MYS&customer_type=local_seller&lang=en"
    )
    assert english_strategy.status_code == 200
    assert english_strategy.json()["mode_label"] == "Rule draft (not AI)"


def test_missing_evidence_is_404() -> None:
    assert client.get("/api/evidence/EV-NOT-FOUND").status_code == 404


def test_derived_market_evidence_endpoint_is_traceable() -> None:
    response = client.get("/api/evidence/EV-CALC-COUNTRY-SCORE-MYS")
    assert response.status_code == 200
    data = response.json()
    assert data["data_type"] == "calculated"
    assert data["methodology"]["formula"]
    assert data["related_records"]
    assert client.get("/api/code/analytics").status_code == 200


def test_market_evidence_batch_returns_all_cited_items() -> None:
    ids = [
        "EV-CALC-GLOBAL-RANKING",
        "EV-CALC-GLOBAL-VOC-SUMMARY",
        "EV-MKT-MYS-GDP_USD",
    ]
    response = client.post("/api/evidence/batch", json={"ids": ids})
    assert response.status_code == 200
    assert [item["evidence_id"] for item in response.json()["items"]] == ids


def test_surveys_are_filtered_and_available() -> None:
    response = client.get(
        "/api/surveys?country=MYS&customer_type=local_seller&months=6&limit=5"
    )
    assert response.status_code == 200
    data = response.json()
    assert data["total"] > 0
    assert len(data["items"]) == 5
    assert all(item["customer_type"] == "local_seller" for item in data["items"])


def test_kmeans_run_code_and_member_data_are_traceable() -> None:
    response = client.post(
        "/api/segmentation/run",
        json={
            "country": "MYS",
            "customer_type": "local_seller",
            "months": 12,
            "features": [
                "price_sensitivity",
                "speed_priority",
                "customs_priority",
                "repurchase_rate",
            ],
            "k": 3,
            "pca_components": 2,
            "random_seed": 42,
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["run_id"].startswith("RUN-KM-")
    assert data["k"] == 3
    assert len(data["profiles"]) == 3
    assert len(data["points"]) == data["sample_size"]
    assert len({profile["name"] for profile in data["profiles"]}) == 3
    for profile in data["profiles"]:
        assert profile["name"]
        assert profile["name_en"]
        assert profile["naming_basis"]
        assert all(basis["feature"] in data["features"] for basis in profile["naming_basis"])
        assert profile["profile_analysis"]["traits"]["zh"]
        assert profile["profile_analysis"]["pain_points"]["zh"]
        assert profile["profile_analysis"]["frequency"]["zh"]
        assert profile["profile_analysis"]["scenario"]["zh"]
        assert profile["profile_analysis"]["business_implication"]["zh"]
    assert client.get(f"/api/segmentation/runs/{data['run_id']}/code").status_code == 200
    assert client.get(f"/api/segmentation/runs/{data['run_id']}/data").status_code == 200


def test_customer_ipa_and_candidate_economics() -> None:
    insights = client.get(
        "/api/customer-insights?country=MYS&customer_type=local_seller&months=12"
    )
    assert insights.status_code == 200
    assert insights.json()["survey_sample"] > 0
    assert insights.json()["dimensions"]

    candidates = client.post(
        "/api/strategy/candidates",
        json={
            "country": "MYS",
            "customer_type": "local_seller",
            "months": 12,
            "baseline_conversion": 0.1,
            "discount_pct": 0.08,
            "marketing_budget": 10000,
            "fixed_cost": 3000,
            "unit_cost_ratio": 0.66,
        },
    )
    assert candidates.status_code == 200
    assert len(candidates.json()["candidates"]) == 3


def test_custom_market_weights_recalculate_scores() -> None:
    default = client.get("/api/market/scores").json()
    growth_only = client.get(
        "/api/market/scores?demand=0&growth=100&trade=0&competition=0&capability=0&feasibility=0"
    ).json()
    assert {row["country_code"]: row["score"] for row in default["countries"]} != {
        row["country_code"]: row["score"] for row in growth_only["countries"]
    }


def test_raw_data_exports_are_available() -> None:
    for dataset in ("customers", "surveys", "reviews"):
        response = client.get(
            f"/api/export/{dataset}?country=MYS&customer_type=local_seller&months=6"
        )
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/csv")
        assert len(response.text.splitlines()) > 1


def test_demo_reset_restores_fixed_snapshot() -> None:
    response = client.post("/api/demo/reset")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_live_ai_never_fakes_success_without_key(monkeypatch) -> None:
    monkeypatch.setattr(llm, "configured", lambda: False)
    response = client.post(
        "/api/strategy/generate",
        json={"country": "MYS", "customer_type": "local_seller"},
    )
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "LLM_NOT_CONFIGURED"


def test_global_audience_and_period_filters_are_applied() -> None:
    local = client.get(
        "/api/overview?customer_type=local_seller&months=3"
    ).json()
    individual = client.get(
        "/api/overview?customer_type=individual&months=3"
    ).json()
    assert local["global_summary"]["revenue_total_m"] != individual["global_summary"]["revenue_total_m"]
    assert local["global_summary"]["customer_total"] != individual["global_summary"]["customer_total"]
    assert local["countries"][1]["metrics"]["logistics_market"] == individual["countries"][1]["metrics"]["logistics_market"]

    market_local = client.get(
        "/api/market?country=MYS&customer_type=local_seller&months=3"
    ).json()
    market_individual = client.get(
        "/api/market?country=MYS&customer_type=individual&months=3"
    ).json()
    assert market_local["score"] == market_individual["score"]
    assert market_local["segment_opportunity"]["revenue"] != market_individual["segment_opportunity"]["revenue"]

    evidence_local = client.get(
        "/api/evidence?country=MYS&customer_type=local_seller&months=3&limit=1"
    ).json()
    evidence_individual = client.get(
        "/api/evidence?country=MYS&customer_type=individual&months=3&limit=1"
    ).json()
    assert evidence_local["total"] != evidence_individual["total"]


def test_frontend_is_served() -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert "SF Global Insight AI" in response.text

