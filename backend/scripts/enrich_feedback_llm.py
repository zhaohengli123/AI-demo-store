"""Optionally re-label the demo feedback with a real LLM.

Usage:
    .venv/bin/python backend/scripts/enrich_feedback_llm.py --batch-size 20

Requires LLM_API_KEY in .env. Results are persisted with analysis_method=live_ai
and an ai_runs audit record. On any batch failure, the existing rule-assisted labels
are left untouched.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
import time
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app import llm
from backend.app.db import get_db


TOPICS = {
    "price", "delivery", "clearance", "tracking", "customer_service",
    "pickup", "security", "documentation", "returns",
}
SENTIMENTS = {"positive", "neutral", "negative"}


def load_feedback(limit: int | None) -> list[dict[str, Any]]:
    with get_db() as conn:
        sql = """
            SELECT feedback_id, country_code, customer_type, language, raw_text
            FROM feedbacks
            ORDER BY feedback_id
        """
        params: tuple[Any, ...] = ()
        if limit:
            sql += " LIMIT ?"
            params = (limit,)
        return [dict(row) for row in conn.execute(sql, params).fetchall()]


async def enrich_batch(batch: list[dict[str, Any]]) -> list[dict[str, Any]]:
    system_prompt = """你是多语言客户反馈 ABSA 分析器。只返回 JSON 对象。
对输入中的每条反馈识别语言、翻译成中文、判断整条情感，并输出所有方面的细粒度情感。
方面必须是：price, delivery, clearance, tracking, customer_service, pickup,
security, documentation, returns。evidence_span 必须逐字来自原始反馈。
无法可靠判断时 overall_sentiment 使用 review。不得编造客户未表达的内容。"""
    payload = {
        "task": "batch_absa",
        "items": batch,
        "schema": {
            "results": [
                {
                    "feedback_id": "string",
                    "language": "en|zh|ms|vi|unknown",
                    "translation_zh": "string",
                    "overall_sentiment": "positive|neutral|negative|review",
                    "severity": "low|medium|high",
                    "aspects": [
                        {
                            "topic": "allowed topic",
                            "sentiment": "positive|neutral|negative",
                            "need_label": "string",
                            "evidence_span": "exact substring",
                        }
                    ],
                }
            ]
        },
    }
    output, latency = await llm.chat_json(
        system_prompt, json.dumps(payload, ensure_ascii=False)
    )
    results = output.get("results")
    if not isinstance(results, list):
        raise ValueError("Model output does not contain results array")
    expected = {item["feedback_id"] for item in batch}
    valid: list[dict[str, Any]] = []
    for result in results:
        if result.get("feedback_id") not in expected:
            continue
        if result.get("overall_sentiment") not in SENTIMENTS | {"review"}:
            continue
        aspects = []
        seen_topics: set[str] = set()
        for aspect in result.get("aspects", []):
            topic = aspect.get("topic")
            sentiment = aspect.get("sentiment")
            if topic not in TOPICS or sentiment not in SENTIMENTS:
                continue
            if topic in seen_topics:
                continue
            seen_topics.add(topic)
            aspects.append(
                {
                    "topic": topic,
                    "sentiment": sentiment,
                    "need_label": str(aspect.get("need_label", "待确认需求"))[:80],
                    "evidence_span": str(aspect.get("evidence_span", ""))[:1000],
                }
            )
        if not aspects:
            continue
        result["aspects"] = aspects
        result["latency_ms"] = latency
        valid.append(result)
    return valid


def persist(results: list[dict[str, Any]], model: str) -> None:
    with get_db() as conn:
        for result in results:
            feedback_id = result["feedback_id"]
            review_status = "pending" if result["overall_sentiment"] == "review" else "approved"
            conn.execute(
                """
                UPDATE feedbacks
                SET language = ?,
                    translated_text = ?,
                    overall_sentiment = ?,
                    severity = ?,
                    review_status = ?,
                    analysis_method = 'live_ai'
                WHERE feedback_id = ?
                """,
                (
                    result.get("language", "unknown"),
                    result["translation_zh"],
                    result["overall_sentiment"],
                    result.get("severity", "medium"),
                    review_status,
                    feedback_id,
                ),
            )
            conn.execute("DELETE FROM feedback_aspects WHERE feedback_id = ?", (feedback_id,))
            for aspect in result["aspects"]:
                conn.execute(
                    """
                    INSERT INTO feedback_aspects
                    (feedback_id, topic, service_stage, sentiment, need_label, evidence_span)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        feedback_id,
                        aspect["topic"],
                        service_stage(aspect["topic"]),
                        aspect["sentiment"],
                        aspect["need_label"],
                        aspect["evidence_span"],
                    ),
                )
        conn.commit()

    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO ai_runs
            (run_id, task_type, mode, model_name, status, latency_ms, input_json,
             output_json, created_at)
            VALUES (?, 'batch_feedback_absa', 'live_ai', ?, 'success', ?, ?, ?, ?)
            """,
            (
                f"RUN-{uuid.uuid4().hex[:10]}",
                model,
                max(result.get("latency_ms", 0) for result in results),
                json.dumps({"feedback_count": len(results)}),
                json.dumps(results, ensure_ascii=False),
                datetime.now().astimezone().isoformat(timespec="seconds"),
            ),
        )
        conn.commit()


def service_stage(topic: str) -> str:
    return {
        "price": "报价与结算",
        "delivery": "运输与派送",
        "clearance": "清关",
        "tracking": "物流追踪",
        "customer_service": "客户服务",
        "pickup": "揽收",
        "security": "运输安全",
        "documentation": "单证",
        "returns": "退件",
    }.get(topic, "其他")


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--batch-size", type=int, default=20)
    parser.add_argument("--concurrency", type=int, default=2)
    parser.add_argument("--limit", type=int)
    args = parser.parse_args()
    if not llm.configured():
        raise SystemExit("LLM_API_KEY is not configured. No data was changed.")

    items = load_feedback(args.limit)
    batches = [
        items[index : index + args.batch_size]
        for index in range(0, len(items), args.batch_size)
    ]
    semaphore = asyncio.Semaphore(max(1, args.concurrency))
    done = 0

    async def run_batch(batch: list[dict[str, Any]]) -> None:
        nonlocal done
        async with semaphore:
            started = time.perf_counter()
            try:
                results = await enrich_batch(batch)
                persist(results, llm.MODEL)
                done += len(results)
                print(
                    f"validated {done}/{len(items)} · batch {len(batch)} rows · "
                    f"{int((time.perf_counter() - started) * 1000)}ms"
                )
            except Exception as exc:
                print(f"batch failed, previous labels retained: {exc}")

    await asyncio.gather(*(run_batch(batch) for batch in batches))
    print(f"Completed real LLM analysis for {done}/{len(items)} feedback rows.")


if __name__ == "__main__":
    asyncio.run(main())

