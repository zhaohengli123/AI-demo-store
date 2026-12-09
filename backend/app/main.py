from __future__ import annotations

import shutil
from pathlib import Path
from typing import Any, Literal

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import analytics, llm, segmentation


ROOT = Path(__file__).resolve().parents[2]
app = FastAPI(
    title="SF Global Insight AI API",
    version="1.0.0",
    description="Evidence-backed international marketing intelligence MVP",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class StrategyRequest(BaseModel):
    country: str = Field(default="MYS", pattern="^(SGP|MYS|VNM|sgp|mys|vnm)$")
    customer_type: str = Field(
        default="local_seller",
        pattern="^(local_seller|china_seller|individual)$",
    )
    language: str = Field(default="zh", pattern="^(zh|en)$")
    months: Literal[3, 6, 12] = 12
    run_id: str | None = None


class FeedbackAnalysisRequest(BaseModel):
    text: str = Field(min_length=5, max_length=4000)
    language_hint: str | None = None


class SegmentationRequest(BaseModel):
    country: str = Field(default="MYS", pattern="^(SGP|MYS|VNM|sgp|mys|vnm)$")
    customer_type: str | None = None
    months: Literal[3, 6, 12] = 12
    features: list[str] = Field(default_factory=lambda: segmentation.DEFAULT_FEATURES)
    k: int = Field(default=4, ge=2, le=8)
    pca_components: Literal[2, 3] = 2
    random_seed: int = 42


class StrategyCandidateRequest(BaseModel):
    country: str = Field(default="MYS", pattern="^(SGP|MYS|VNM|sgp|mys|vnm)$")
    customer_type: str = Field(
        default="local_seller",
        pattern="^(local_seller|china_seller|individual)$",
    )
    months: Literal[3, 6, 12] = 12
    baseline_conversion: float = Field(default=0.10, ge=0.001, le=0.9)
    discount_pct: float = Field(default=0.08, ge=0, le=0.5)
    marketing_budget: float = Field(default=10000, ge=0)
    fixed_cost: float = Field(default=3000, ge=0)
    unit_cost_ratio: float = Field(default=0.66, ge=0.05, le=0.95)
    run_id: str | None = None


class ImpactRequest(BaseModel):
    users: float = 18
    hours_saved: float = 7
    hourly_cost: float = 38
    opportunities: float = 420
    conversion_lift: float = 0.045
    revenue_per_customer: float = 8600
    margin_rate: float = 0.22
    existing_customers: float = 120
    churn_reduction: float = 0.018
    marketing_spend: float = 120000
    ai_cost: float = 36000


def month_window(
    months: int = Query(default=12, ge=3, le=12),
) -> int:
    if months not in {3, 6, 12}:
        raise HTTPException(status_code=422, detail="months must be 3, 6 or 12")
    return months


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "database": analytics.get_meta(llm.configured(), llm.MODEL)["coverage"],
        "ai": {"configured": llm.configured(), "model": llm.MODEL if llm.configured() else None},
    }


@app.get("/api/meta")
def meta() -> dict:
    return analytics.get_meta(llm.configured(), llm.MODEL)


@app.get("/api/overview")
def overview(
    customer_type: str = Query(default="local_seller"),
    months: int = Depends(month_window),
) -> dict:
    if customer_type not in {*analytics.CUSTOMER_TYPE_NAMES, "all"}:
        raise HTTPException(status_code=422, detail="Unknown customer type")
    return analytics.get_overview(customer_type, months)


@app.get("/api/market/scores")
def market_scores(
    demand: float = Query(default=20, ge=0),
    growth: float = Query(default=20, ge=0),
    trade: float = Query(default=15, ge=0),
    competition: float = Query(default=15, ge=0),
    capability: float = Query(default=20, ge=0),
    feasibility: float = Query(default=10, ge=0),
) -> dict:
    try:
        countries = analytics.market_scores(
            {
                "demand": demand,
                "growth": growth,
                "trade": trade,
                "competition": competition,
                "capability": capability,
                "feasibility": feasibility,
            }
        )
        return {
            "weights": {
                "demand": demand,
                "growth": growth,
                "trade": trade,
                "competition": competition,
                "capability": capability,
                "feasibility": feasibility,
            },
            "countries": countries,
        }
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/market")
def market(
    country: str = Query(default="MYS"),
    customer_type: str = Query(default="local_seller"),
    months: int = Depends(month_window),
) -> dict:
    try:
        return analytics.get_market(country, customer_type, months)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/customers")
def customers(
    country: str = Query(default="MYS"),
    customer_type: str | None = Query(default=None),
    months: int = Depends(month_window),
) -> dict:
    if customer_type and customer_type not in analytics.CUSTOMER_TYPE_NAMES:
        raise HTTPException(status_code=422, detail="Unknown customer type")
    return analytics.get_customers(country, customer_type, months)


@app.get("/api/feedback")
def feedback(
    country: str = Query(default="MYS"),
    customer_type: str | None = Query(default=None),
    topic: str | None = Query(default=None),
    sentiment: str | None = Query(default=None),
    months: int = Depends(month_window),
    limit: int = Query(default=60, ge=1, le=300),
) -> dict:
    return analytics.get_feedback(country, customer_type, topic, sentiment, months, limit)


@app.get("/api/evidence")
def evidence(
    country: str | None = Query(default=None),
    customer_type: str | None = Query(default=None),
    months: int = Depends(month_window),
    q: str | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
) -> dict:
    return analytics.get_evidence(country, customer_type, months, q, limit, offset)


@app.post("/api/evidence/batch")
def evidence_batch(payload: dict) -> dict:
    ids = payload.get("ids", [])
    if not isinstance(ids, list) or not all(isinstance(item, str) for item in ids):
        raise HTTPException(status_code=422, detail="ids must be a list of strings")
    if len(ids) > 200:
        raise HTTPException(status_code=422, detail="Too many evidence ids")
    return {"items": analytics.get_evidence_items(ids)}


@app.get("/api/evidence/{evidence_id}")
def evidence_item(evidence_id: str) -> dict:
    try:
        return analytics.get_evidence_item(evidence_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Evidence not found") from exc


@app.get("/api/surveys")
def surveys(
    country: str = Query(default="MYS"),
    customer_type: str | None = Query(default=None),
    months: int = Depends(month_window),
    limit: int = Query(default=100, ge=1, le=500),
) -> dict:
    return analytics.get_surveys(country, customer_type, months, limit)


@app.get("/api/customer-insights")
def customer_insights(
    country: str = Query(default="MYS"),
    customer_type: str | None = Query(default=None),
    months: int = Depends(month_window),
) -> dict:
    if customer_type == "all":
        customer_type = None
    return analytics.get_customer_insights(country, customer_type, months)


@app.get("/api/export/{dataset}")
def export_dataset(
    dataset: str,
    country: str = Query(default="MYS"),
    customer_type: str | None = Query(default=None),
    months: int = Depends(month_window),
) -> PlainTextResponse:
    if customer_type == "all":
        customer_type = None
    try:
        content = analytics.export_csv(dataset, country, customer_type, months)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return PlainTextResponse(
        content,
        media_type="text/csv",
        headers={
            "Content-Disposition": (
                f'attachment; filename="sf_{dataset}_{country}_{months}m.csv"'
            )
        },
    )


@app.post("/api/segmentation/run")
def segmentation_run(request: SegmentationRequest) -> dict:
    if request.customer_type == "all":
        customer_type = None
    else:
        customer_type = request.customer_type
    if customer_type and customer_type not in analytics.CUSTOMER_TYPE_NAMES:
        raise HTTPException(status_code=422, detail="Unknown customer type")
    try:
        return segmentation.run_kmeans(
            country=request.country,
            customer_type=customer_type,
            months=request.months,
            features=request.features,
            k=request.k,
            pca_components=request.pca_components,
            random_seed=request.random_seed,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/segmentation/runs/{run_id}")
def segmentation_result(run_id: str) -> dict:
    try:
        return segmentation.get_run(run_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Analysis run not found") from exc


@app.get("/api/segmentation/runs/{run_id}/data")
def segmentation_data(run_id: str) -> PlainTextResponse:
    try:
        content = segmentation.get_run_csv(run_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Analysis run not found") from exc
    return PlainTextResponse(
        content,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{run_id}.csv"'},
    )


@app.get("/api/segmentation/runs/{run_id}/code")
def segmentation_code(run_id: str) -> PlainTextResponse:
    try:
        result = segmentation.get_run(run_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Analysis run not found") from exc
    code_path = ROOT / "backend" / "app" / "segmentation.py"
    content = (
        f"# Run ID: {run_id}\n"
        f"# Config: {request_config_json(result)}\n\n"
        + code_path.read_text(encoding="utf-8")
    )
    return PlainTextResponse(
        content,
        media_type="text/x-python",
        headers={"Content-Disposition": f'attachment; filename="{run_id}.py"'},
    )


def request_config_json(result: dict) -> str:
    import json

    return json.dumps(
        {
            "country": result.get("country"),
            "customer_type": result.get("customer_type"),
            "months": result.get("months"),
            "features": result.get("features"),
            "k": result.get("k"),
            "pca_components": result.get("pca_components"),
            "random_seed": result.get("random_seed"),
        },
        ensure_ascii=False,
    )


@app.get("/api/strategy/draft")
def strategy_draft(
    country: str = Query(default="MYS"),
    customer_type: str = Query(default="local_seller"),
    lang: str = Query(default="zh", pattern="^(zh|en)$"),
    months: int = Depends(month_window),
    run_id: str | None = Query(default=None),
) -> dict:
    if customer_type not in analytics.CUSTOMER_TYPE_NAMES:
        raise HTTPException(status_code=422, detail="Unknown customer type")
    try:
        return analytics.build_rule_strategy(country, customer_type, lang, months, run_id)
    except LookupError as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "INSUFFICIENT_CUSTOMER_DATA",
                "message": "当前国家、客群与周期组合暂无数据，无法生成策略。",
            },
        ) from exc


@app.post("/api/strategy/candidates")
def strategy_candidates(request: StrategyCandidateRequest) -> dict:
    try:
        context = analytics.build_strategy_context(
            request.country, request.customer_type, request.months, request.run_id
        )
        return analytics.build_strategy_candidates(
            context,
            request.model_dump(exclude={"country", "customer_type", "months", "run_id"}),
        )
    except LookupError as exc:
        raise HTTPException(
            status_code=409,
            detail={"code": "INSUFFICIENT_CUSTOMER_DATA", "message": "暂无足够客户数据。"},
        ) from exc


@app.post("/api/strategy/generate")
async def strategy_generate(request: StrategyRequest) -> dict:
    if customer_type := request.customer_type:
        if customer_type not in analytics.CUSTOMER_TYPE_NAMES:
            raise HTTPException(status_code=422, detail="Unknown customer type")
    if not llm.configured():
        raise HTTPException(
            status_code=503,
            detail={
                "code": "LLM_NOT_CONFIGURED",
                "message": "实时 AI 未配置。请在 .env 设置 LLM_API_KEY 后重启后端。",
            },
        )
    try:
        context = analytics.build_strategy_context(
            request.country, request.customer_type, request.months
        )
        output = await llm.generate_strategy(context, request.language)
        output["candidate_analysis"] = analytics.build_strategy_candidates(context)
        return output
    except LookupError as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "INSUFFICIENT_CUSTOMER_DATA",
                "message": "当前国家、客群与周期组合暂无数据，无法生成策略。",
            },
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail={"code": str(exc), "message": "实时 AI 不可用。"}) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={"code": "AI_GENERATION_FAILED", "message": f"AI 生成或校验失败：{str(exc)}"},
        ) from exc


@app.post("/api/feedback/analyze")
async def feedback_analyze(request: FeedbackAnalysisRequest) -> dict:
    if not llm.configured():
        raise HTTPException(
            status_code=503,
            detail={
                "code": "LLM_NOT_CONFIGURED",
                "message": "实时 AI 未配置。当前展示的预置分析不会被伪装成实时结果。",
            },
        )
    try:
        return await llm.analyze_feedback(request.text, request.language_hint)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={"code": "AI_ANALYSIS_FAILED", "message": f"AI 分析失败：{str(exc)}"},
        ) from exc


@app.post("/api/impact")
def impact(request: ImpactRequest) -> dict:
    return analytics.calculate_impact(request.model_dump())


@app.get("/api/ai/status")
def ai_status() -> dict:
    return {"configured": llm.configured(), "model": llm.MODEL if llm.configured() else None}


@app.get("/api/code/{name}")
def analysis_code(name: str) -> PlainTextResponse:
    allowed = {
        "analytics": ROOT / "backend" / "app" / "analytics.py",
        "segmentation": ROOT / "backend" / "app" / "segmentation.py",
        "data-generation": ROOT / "backend" / "scripts" / "generate_demo_db.py",
    }
    path = allowed.get(name)
    if path is None or not path.is_file():
        raise HTTPException(status_code=404, detail="Code artifact not found")
    return PlainTextResponse(
        path.read_text(encoding="utf-8"),
        media_type="text/x-python",
        headers={"Content-Disposition": f'attachment; filename="{name}.py"'},
    )


@app.post("/api/demo/reset")
def reset_demo() -> dict:
    backup = ROOT / "backend" / "data" / "sf_global_insight_backup.db"
    target = ROOT / "backend" / "data" / "sf_global_insight.db"
    if not backup.exists():
        raise HTTPException(status_code=404, detail="Demo backup is missing")
    shutil.copy2(backup, target)
    return {"status": "ok", "message": "Demo data restored to the fixed seed snapshot."}


FRONTEND_DIST = ROOT / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets = FRONTEND_DIST / "assets"
    if assets.exists():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    @app.get("/{full_path:path}")
    def spa(full_path: str) -> FileResponse:
        target = FRONTEND_DIST / full_path
        if target.is_file():
            return FileResponse(target)
        return FileResponse(FRONTEND_DIST / "index.html")

