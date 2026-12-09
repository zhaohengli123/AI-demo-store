from __future__ import annotations

import json
import os
import re
import time
import uuid
from datetime import datetime
from typing import Any

import httpx
from dotenv import load_dotenv

from .analytics import record_ai_run


ROOT = __import__("pathlib").Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")

API_KEY = os.getenv("LLM_API_KEY", "").strip()
BASE_URL = os.getenv("LLM_BASE_URL", "https://api.openai.com/v1").rstrip("/")
MODEL = os.getenv("LLM_MODEL", "gpt-4.1-mini").strip()


def configured() -> bool:
    return bool(API_KEY)


def _extract_json(text: str) -> dict:
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    start = text.find("{")
    end = text.rfind("}")
    if start < 0 or end < start:
        raise ValueError("Model response did not contain a JSON object")
    return json.loads(text[start : end + 1])


async def chat_json(system_prompt: str, user_prompt: str) -> tuple[dict, int]:
    if not configured():
        raise RuntimeError("LLM_NOT_CONFIGURED")
    payload = {
        "model": MODEL,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    start = time.perf_counter()
    async with httpx.AsyncClient(timeout=55) as client:
        response = await client.post(
            f"{BASE_URL}/chat/completions",
            headers={"Authorization": f"Bearer {API_KEY}", "Content-Type": "application/json"},
            json=payload,
        )
        response.raise_for_status()
        body = response.json()
    text = body["choices"][0]["message"]["content"]
    latency = int((time.perf_counter() - start) * 1000)
    return _extract_json(text), latency


def validate_strategy(output: dict, allowed_evidence: set[str]) -> dict:
    required = [
        "headline", "executive_summary", "stp", "four_p", "localized_copy",
        "channels", "budget", "kpis", "ab_test", "claims", "risks",
    ]
    missing = [key for key in required if key not in output]
    if missing:
        raise ValueError(f"Missing strategy fields: {', '.join(missing)}")
    claims = []
    for claim in output.get("claims", []):
        if not isinstance(claim, dict) or not claim.get("text"):
            continue
        refs = [
            evidence_id
            for evidence_id in claim.get("evidence_ids", [])
            if evidence_id in allowed_evidence
        ]
        claim_type = str(claim.get("type", "Inference")).title()
        if claim_type not in {"Fact", "Inference", "Hypothesis"}:
            claim_type = "Inference"
        claims.append(
            {
                "claim_id": claim.get("claim_id") or f"AI-CLAIM-{len(claims)+1}",
                "type": claim_type,
                "text": str(claim["text"]),
                "evidence_ids": refs,
                "method": str(claim.get("method", "AI analysis")),
                "validation_status": (
                    "passed"
                    if claim_type != "Fact" or refs
                    else "failed"
                ),
            }
        )
    if not claims:
        raise ValueError("No valid claims were returned")
    output["claims"] = claims
    return output


async def generate_strategy(context: dict, language: str = "zh") -> dict:
    evidence = context.get("evidence", [])
    allowed = {item["evidence_id"] for item in evidence}
    evidence_brief = [
        {
            "evidence_id": item["evidence_id"],
            "title": item["title"],
            "excerpt": item["excerpt"][:220],
            "data_type": item["data_type"],
        }
        for item in evidence
    ]
    language_instruction = "请使用简体中文输出所有面向用户的文本。" if language == "zh" else "Write all user-facing narrative fields in clear business English. Keep English and Malay marketing copy in localized_copy."
    system_prompt = f"""你是顺丰国际市场的资深增长策略分析师。请只根据用户提供的上下文和证据提出结构化营销策略。
严格返回 JSON 对象，不要返回 Markdown。所有事实型结论必须引用 evidence_ids 中真实存在的 ID。
不要发明市场规模、来源、客户数或财务结果。数字仅可引用输入内容。
区分 Fact（可核验事实）、Inference（基于数据的推断）、Hypothesis（待实验验证的假设）。
使用 STP 和 4P 框架。营销文案需提供英文和马来文。
{language_instruction}"""
    user_prompt = json.dumps(
        {
            "task": "为指定市场与客群生成 6 个月本土化增长策略",
            "required_schema": {
                "headline": "string",
                "executive_summary": "string",
                "stp": {"segmentation": "string", "targeting": "string", "positioning": "string"},
                "four_p": {"product": "string", "price": "string", "place": "string", "promotion": "string"},
                "localized_copy": {"en": "string", "ms": "string"},
                "channels": [{"channel": "string", "share": "number", "purpose": "string"}],
                "budget": {"6_month_usd": "number", "allocation": [{"item": "string", "amount": "number"}]},
                "kpis": [{"name": "string", "target": "string", "method": "string"}],
                "ab_test": {"hypothesis": "string", "control": "string", "variant": "string", "metric": "string", "minimum_duration": "string"},
                "risks": ["string"],
                "claims": [{"claim_id": "string", "type": "Fact|Inference|Hypothesis", "text": "string", "evidence_ids": ["id"], "method": "string"}],
            },
            "context": context,
            "evidence": evidence_brief,
        },
        ensure_ascii=False,
    )
    run_id = f"RUN-{uuid.uuid4().hex[:10]}"
    started_at = datetime.now().astimezone().isoformat(timespec="seconds")
    try:
        output, latency = await chat_json(system_prompt, user_prompt)
        output = validate_strategy(output, allowed)
    except Exception:
        record_ai_run(run_id, "strategy", "live_ai", MODEL, "failed", 0, user_prompt[:20000], "{}")
        raise
    output["mode"] = "live_ai"
    output["mode_label"] = "实时 AI"
    output["generated_at"] = started_at
    output["model"] = MODEL
    output["latency_ms"] = latency
    output["evidence"] = evidence
    output["disclaimer"] = "本策略由实时大模型基于当前演示证据生成；事实、推断与假设已分别标注。"
    record_ai_run(
        run_id, "strategy", "live_ai", MODEL, "success", latency,
        json.dumps(context, ensure_ascii=False)[:20000],
        json.dumps(output, ensure_ascii=False),
    )
    return output


async def analyze_feedback(text: str, language_hint: str | None = None) -> dict:
    system_prompt = """你是多语言客户反馈 ABSA 分析器。返回严格 JSON。
识别语言，并输出整条反馈情感及每个方面的情感。方面仅可使用：
price, delivery, clearance, tracking, customer_service, pickup, security, documentation, returns。
每条反馈可有多个方面及不同情感。evidence_span 必须是原反馈中的连续片段；无法确定时标记 review。
整条反馈情感必须按方面结果汇总：任一方面为 negative 则整条为 negative；否则任一方面为 positive 则整条为 positive；所有方面均为 neutral 才为 neutral。
need_label 使用简洁、自然、可直接展示的业务短语，不要使用 snake_case。"""
    prompt = json.dumps(
        {
            "text": text,
            "language_hint": language_hint,
            "schema": {
                "language": "en|zh|ms|vi|unknown",
                "translation_zh": "string",
                "overall_sentiment": "positive|neutral|negative|review",
                "severity": "low|medium|high",
                "aspects": [
                    {
                        "topic": "enum",
                        "sentiment": "positive|neutral|negative",
                        "need_label": "string",
                        "evidence_span": "string",
                    }
                ],
            },
        },
        ensure_ascii=False,
    )
    output, latency = await chat_json(system_prompt, prompt)
    if not isinstance(output.get("aspects"), list) or not output["aspects"]:
        raise ValueError("No aspects returned")
    for aspect in output["aspects"]:
        if aspect.get("evidence_span") not in text:
            aspect["evidence_span"] = ""
    aspect_sentiments = [
        aspect.get("sentiment")
        for aspect in output["aspects"]
        if aspect.get("sentiment") in {"positive", "neutral", "negative"}
    ]
    if "negative" in aspect_sentiments:
        output["overall_sentiment"] = "negative"
    elif "positive" in aspect_sentiments:
        output["overall_sentiment"] = "positive"
    elif aspect_sentiments:
        output["overall_sentiment"] = "neutral"
    else:
        output["overall_sentiment"] = "review"
    output["mode"] = "live_ai"
    output["mode_label"] = "实时 AI"
    output["latency_ms"] = latency
    output["model"] = MODEL
    return output

