from __future__ import annotations

import pytest

from backend.app.llm import validate_strategy


def valid_payload() -> dict:
    return {
        "headline": "Malaysia test strategy",
        "executive_summary": "Evidence-based summary.",
        "stp": {"segmentation": "s", "targeting": "t", "positioning": "p"},
        "four_p": {"product": "p", "price": "p", "place": "p", "promotion": "p"},
        "localized_copy": {"en": "Copy", "ms": "Salinan"},
        "channels": [{"channel": "Account manager", "share": 100, "purpose": "Conversion"}],
        "budget": {"6_month_usd": 1000, "allocation": [{"item": "Test", "amount": 1000}]},
        "kpis": [{"name": "Conversion", "target": "+5pp", "method": "A/B test"}],
        "ab_test": {
            "hypothesis": "h",
            "control": "c",
            "variant": "v",
            "metric": "m",
            "minimum_duration": "4 weeks",
        },
        "claims": [
            {
                "claim_id": "C1",
                "type": "Fact",
                "text": "Supported fact",
                "evidence_ids": ["EV-VALID", "EV-FAKE"],
            }
        ],
        "risks": ["Simulation only"],
    }


def test_strategy_schema_and_evidence_ids_are_validated() -> None:
    result = validate_strategy(valid_payload(), {"EV-VALID"})
    assert result["claims"][0]["evidence_ids"] == ["EV-VALID"]
    assert result["claims"][0]["validation_status"] == "passed"


def test_fact_without_valid_evidence_is_marked_failed() -> None:
    payload = valid_payload()
    payload["claims"][0]["evidence_ids"] = ["EV-FAKE"]
    result = validate_strategy(payload, {"EV-VALID"})
    assert result["claims"][0]["validation_status"] == "failed"


def test_incomplete_model_output_is_rejected() -> None:
    payload = valid_payload()
    del payload["budget"]
    with pytest.raises(ValueError, match="Missing strategy fields"):
        validate_strategy(payload, {"EV-VALID"})

