import uuid
from datetime import datetime
from typing import List
import pandas as pd
import numpy as np
from app.schemas.insight_schema import (
    InsightGenerationRequest,
    AdvisoryInsight,
    EvidenceItem,
    DataWindow,
)

MODEL_VERSION = "freshloop-advisory-analytics-v1.2"

def analyze_operational_data(request: InsightGenerationRequest) -> List[AdvisoryInsight]:
    insights: List[AdvisoryInsight] = []
    total_records = len(request.wasteRecords) + len(request.movementRecords)

    # 1. Sparse Data Case
    if len(request.wasteRecords) < 3:
        insights.append(
            AdvisoryInsight(
                id=str(uuid.uuid4()),
                title="Operational Data Baseline Under Construction",
                category="general",
                summary=(
                    f"Only {len(request.wasteRecords)} waste record(s) and {len(request.movementRecords)} "
                    "movement(s) found in the selected operational window. Statistical confidence is currently limited."
                ),
                evidence=[
                    EvidenceItem(
                        label="Waste Incidents Logged",
                        value=len(request.wasteRecords),
                        context="Minimum recommended for pattern clustering is 5+ records",
                    ),
                    EvidenceItem(
                        label="Stock Movements Recorded",
                        value=len(request.movementRecords),
                        context="Total ledger movements in window",
                    ),
                ],
                dataWindow=DataWindow(
                    startDate=request.startDate,
                    endDate=request.endDate,
                    recordsAnalyzed=total_records,
                ),
                limitations=[
                    "Small sample size precludes high-confidence trend clustering",
                    "Observations will refine as kitchen staff log more daily prep and usage records",
                ],
                modelVersion=MODEL_VERSION,
                createdAt=datetime.utcnow().isoformat() + "Z",
                humanReviewRequired=True,
            )
        )
        return insights

    # Convert waste records to DataFrame for analysis
    waste_df = pd.DataFrame([w.model_dump() for w in request.wasteRecords])

    # 2. Waste Reason Concentration Analysis
    if not waste_df.empty and "reason" in waste_df.columns:
        reason_counts = waste_df["reason"].value_counts()
        reason_quantities = waste_df.groupby("reason")["quantity"].sum()

        top_reason = reason_counts.index[0]
        top_count = int(reason_counts.iloc[0])
        total_waste_incidents = len(waste_df)
        pct_of_incidents = round((top_count / total_waste_incidents) * 100, 1)

        summary_text = (
            f"'{top_reason}' is the most frequently recorded waste category, "
            f"accounting for {pct_of_incidents}% of all logged waste incidents ({top_count} of {total_waste_incidents})."
        )

        insights.append(
            AdvisoryInsight(
                id=str(uuid.uuid4()),
                title=f"Recurring Waste Category: {top_reason}",
                category="waste_pattern",
                summary=summary_text,
                evidence=[
                    EvidenceItem(
                        label="Category Incident Share",
                        value=f"{pct_of_incidents}%",
                        context=f"{top_count} out of {total_waste_incidents} logged events",
                    ),
                    EvidenceItem(
                        label="Total Quantity Discarded",
                        value=round(float(reason_quantities.loc[top_reason]), 2),
                        context="Aggregated units recorded under this reason",
                    ),
                ],
                dataWindow=DataWindow(
                    startDate=request.startDate,
                    endDate=request.endDate,
                    recordsAnalyzed=total_records,
                ),
                limitations=[
                    "Based purely on operator-selected reason categories at time of entry",
                    "Excludes unrecorded or unclassified food discards",
                ],
                modelVersion=MODEL_VERSION,
                createdAt=datetime.utcnow().isoformat() + "Z",
                humanReviewRequired=True,
            )
        )

    # 3. High-Loss Ingredient Concentration
    if not waste_df.empty and "ingredientName" in waste_df.columns:
        ingredient_loss = (
            waste_df.groupby(["ingredientName", "unit"])
            .agg(total_qty=("quantity", "sum"), incidents=("quantity", "count"))
            .reset_index()
            .sort_values(by="total_qty", ascending=False)
        )

        if not ingredient_loss.empty:
            top_ing = ingredient_loss.iloc[0]
            top_name = str(top_ing["ingredientName"])
            top_qty = round(float(top_ing["total_qty"]), 2)
            top_unit = str(top_ing["unit"])
            top_incidents = int(top_ing["incidents"])

            insights.append(
                AdvisoryInsight(
                    id=str(uuid.uuid4()),
                    title=f"Primary Food Loss Item: {top_name}",
                    category="stock_velocity",
                    summary=(
                        f"{top_name} represents your highest accumulated food discard in this window "
                        f"with {top_qty} {top_unit} recorded across {top_incidents} incident(s)."
                    ),
                    evidence=[
                        EvidenceItem(
                            label="Total Discarded Quantity",
                            value=f"{top_qty} {top_unit}",
                            context=f"Recorded across {top_incidents} incident(s)",
                        ),
                        EvidenceItem(
                            label="Ingredient Share Rank",
                            value="#1 Loss Item",
                            context="Highest discard quantity in organization",
                        ),
                    ],
                    dataWindow=DataWindow(
                        startDate=request.startDate,
                        endDate=request.endDate,
                        recordsAnalyzed=total_records,
                    ),
                    limitations=[
                        "Does not account for differing purchase cost per unit",
                        "Does not evaluate recipe yield or acceptable prep trim ratios",
                    ],
                    modelVersion=MODEL_VERSION,
                    createdAt=datetime.utcnow().isoformat() + "Z",
                    humanReviewRequired=True,
                )
            )

    # 4. Upcoming Review Clusters (Advisory Only)
    if request.upcomingBatches:
        overdue_or_due_batches = [
            b for b in request.upcomingBatches if b.urgency in ["overdue", "due_today"]
        ]
        if overdue_or_due_batches:
            batch_names = list(set([b.ingredientName for b in overdue_or_due_batches]))[:3]
            names_str = ", ".join(batch_names)

            insights.append(
                AdvisoryInsight(
                    id=str(uuid.uuid4()),
                    title="Recorded Date Review Cluster Detected",
                    category="reminder_advisory",
                    summary=(
                        f"{len(overdue_or_due_batches)} active lot(s) ({names_str}) have reached or passed "
                        "their operator-recorded packaging review dates. Physical kitchen inspection recommended."
                    ),
                    evidence=[
                        EvidenceItem(
                            label="Lots Due for Review",
                            value=len(overdue_or_due_batches),
                            context="Batches matching organization review criteria",
                        ),
                        EvidenceItem(
                            label="Key Ingredients Affected",
                            value=names_str,
                            context="Top ingredients in review queue",
                        ),
                    ],
                    dataWindow=DataWindow(
                        startDate=request.startDate,
                        endDate=request.endDate,
                        recordsAnalyzed=len(request.upcomingBatches),
                    ),
                    limitations=[
                        "Prompts manual operational inspection only",
                        "FreshLoop never predicts food safety or alters physical label dates",
                    ],
                    modelVersion=MODEL_VERSION,
                    createdAt=datetime.utcnow().isoformat() + "Z",
                    humanReviewRequired=True,
                )
            )

    return insights


def answer_assistant_question(payload: dict) -> dict:
    """
    Conversational Q&A assistant over authorized organization records only.
    Clearly separates recorded figures from advisory recommendations and handles missing data honestly.
    """
    question = str(payload.get("question", "")).strip()
    q_lower = question.lower()
    currency = payload.get("currency", "USD")
    waste_records = payload.get("wasteRecords", [])
    movement_records = payload.get("movementRecords", [])
    low_stock_items = payload.get("lowStockItems", [])
    upcoming_batches = payload.get("upcomingBatches", [])

    evidence = []
    limitations = [
        "Answers are derived strictly from recorded database entries for your organization.",
        "Advisory only: FreshLoop does not make food-safety determinations or automated purchasing decisions.",
    ]

    waste_df = pd.DataFrame(waste_records) if waste_records else pd.DataFrame()
    mov_df = pd.DataFrame(movement_records) if movement_records else pd.DataFrame()

    # 1. Highest waste cost / waste ingredient
    if ("waste" in q_lower and ("cost" in q_lower or "highest" in q_lower or "most" in q_lower)) and not (
        "compare" in q_lower or "period" in q_lower
    ):
        if waste_df.empty:
            answer = (
                "No food waste events have been recorded in the analyzed period, so there is no recorded waste cost yet."
            )
        else:
            if "estimatedCost" not in waste_df.columns:
                waste_df["estimatedCost"] = 0.0
            waste_df["estimatedCost"] = pd.to_numeric(waste_df["estimatedCost"], errors="coerce").fillna(0.0)
            grouped = (
                waste_df.groupby(["ingredientName", "unit"], as_index=False)
                .agg(total_cost=("estimatedCost", "sum"), total_qty=("quantity", "sum"), incidents=("quantity", "count"))
                .sort_values(by=["total_cost", "total_qty"], ascending=False)
            )
            top = grouped.iloc[0]
            total_cost_all = round(float(waste_df["estimatedCost"].sum()), 2)
            answer = (
                f"Based on {len(waste_df)} recorded waste event(s), **{top['ingredientName']}** has the highest "
                f"recorded waste impact: {round(float(top['total_cost']), 2)} {currency} across "
                f"{round(float(top['total_qty']), 2)} {top['unit']} ({int(top['incidents'])} incident(s)). "
                f"Total recorded waste cost across all items in this window is {total_cost_all} {currency}."
            )
            for _, row in grouped.head(3).iterrows():
                evidence.append({
                    "label": f"{row['ingredientName']}",
                    "value": f"{round(float(row['total_cost']), 2)} {currency} ({round(float(row['total_qty']), 2)} {row['unit']})",
                    "context": f"{int(row['incidents'])} recorded waste incident(s)",
                })

    # 2. Low stock
    elif "low" in q_lower or "running out" in q_lower or "reorder" in q_lower or "par" in q_lower:
        if not low_stock_items:
            answer = (
                "No active ingredients are currently at or below their configured minimum stock thresholds. "
                "Note: only ingredients with a configured Minimum Stock Level (> 0) are tracked for low-stock alerts."
            )
        else:
            names = ", ".join([f"{i['name']} ({i['currentOnHand']}/{i['minStockLevel']} {i['unit']})" for i in low_stock_items[:5]])
            answer = (
                f"There are currently **{len(low_stock_items)} ingredient(s)** at or below their minimum par level: {names}. "
                "Please review supplier lead times and upcoming prep schedules before placing orders."
            )
            for item in low_stock_items[:5]:
                evidence.append({
                    "label": item["name"],
                    "value": f"{item['currentOnHand']} {item['unit']} on hand",
                    "context": f"Par level: {item['minStockLevel']} {item['unit']} | Supplier: {item.get('supplier') or 'Unassigned'}",
                })

    # 3. Repeated waste
    elif "repeat" in q_lower or "recurring" in q_lower:
        if waste_df.empty:
            answer = "No waste incidents are recorded in this window, so no repeated waste patterns exist."
        else:
            rep = (
                waste_df.groupby(["ingredientName", "unit"], as_index=False)
                .agg(incidents=("quantity", "count"), total_qty=("quantity", "sum"))
            )
            rep = rep[rep["incidents"] >= 2].sort_values(by="incidents", ascending=False)
            if rep.empty:
                answer = (
                    f"Across {len(waste_df)} recorded waste event(s), no single ingredient has 2 or more repeated waste incidents."
                )
            else:
                top_list = "; ".join([f"{r['ingredientName']} ({int(r['incidents'])} incidents, {round(float(r['total_qty']), 2)} {r['unit']})" for _, r in rep.head(4).iterrows()])
                answer = (
                    f"Repeated waste (2+ incidents) was detected for **{len(rep)} ingredient(s)**: {top_list}. "
                    "Review prep portions, storage conditions, and batch sizes for these items."
                )
                for _, r in rep.head(4).iterrows():
                    evidence.append({
                        "label": r["ingredientName"],
                        "value": f"{int(r['incidents'])} incidents",
                        "context": f"Total discarded: {round(float(r['total_qty']), 2)} {r['unit']}",
                    })

    # 4. Compare waste across periods
    elif "compare" in q_lower or "period" in q_lower:
        if waste_df.empty or "recordedAt" not in waste_df.columns:
            answer = "Insufficient dated waste records to compare two periods."
        else:
            waste_df["dt"] = pd.to_datetime(waste_df["recordedAt"], utc=True, errors="coerce")
            now_ts = pd.Timestamp.utcnow()
            split_ts = now_ts - pd.Timedelta(days=15)
            recent = waste_df[waste_df["dt"] >= split_ts]
            prior = waste_df[waste_df["dt"] < split_ts]
            r_qty = round(float(recent["quantity"].sum()), 2) if not recent.empty else 0.0
            p_qty = round(float(prior["quantity"].sum()), 2) if not prior.empty else 0.0
            answer = (
                f"Comparing the last 15 days against the prior period: **{len(recent)} waste event(s)** "
                f"({r_qty} total units) were logged in the last 15 days versus **{len(prior)} event(s)** "
                f"({p_qty} total units) in the earlier period."
            )
            evidence.append({"label": "Last 15 Days", "value": f"{len(recent)} events ({r_qty} units)", "context": "Recent period"})
            evidence.append({"label": "Prior Period", "value": f"{len(prior)} events ({p_qty} units)", "context": "Earlier window"})

    # 5. Pre-purchase review
    elif "purchase" in q_lower or "order" in q_lower or "buy" in q_lower:
        due_count = len([b for b in upcoming_batches if b.get("daysRemaining", 99) <= 3])
        answer = (
            f"Before your next purchase, review: (1) **{len(low_stock_items)} low-stock ingredient(s)** below par level, "
            f"(2) **{due_count} active batch(es)** approaching or past their operator-recorded review dates, and "
            f"(3) **{len(waste_df)} recent waste event(s)** to avoid over-ordering slow-moving items."
        )
        evidence.append({"label": "Low-Stock Items", "value": len(low_stock_items), "context": "At or below par level"})
        evidence.append({"label": "Batches Near Recorded Date", "value": due_count, "context": "Within 3-day window"})

    # 6. Inventory changes / general summary
    else:
        if mov_df.empty and waste_df.empty:
            answer = (
                "Your organization currently has no recorded stock movements or waste events in the last 60 days. "
                "Start by receiving batches and recording daily usage or waste to unlock detailed operational answers."
            )
        else:
            counts = mov_df["type"].value_counts().to_dict() if not mov_df.empty and "type" in mov_df.columns else {}
            answer = (
                f"In the analyzed window, your kitchen logged **{len(mov_df)} stock movement(s)** "
                f"(Receives: {counts.get('receive', 0)}, Uses: {counts.get('use', 0)}, "
                f"Adjustments: {counts.get('adjust', 0)}, Transfers: {counts.get('transfer', 0)}, "
                f"Waste: {counts.get('waste', 0)}), **{len(waste_df)} waste event(s)**, and currently has "
                f"**{len(low_stock_items)} low-stock alert(s)**."
            )
            evidence.append({"label": "Total Movements", "value": len(mov_df), "context": "Audited ledger entries"})
            evidence.append({"label": "Low-Stock Alerts", "value": len(low_stock_items), "context": "Below par level"})

    return {
        "question": question,
        "answer": answer,
        "evidence": evidence,
        "limitations": limitations,
        "modelVersion": MODEL_VERSION,
        "answeredAt": datetime.utcnow().isoformat() + "Z",
        "humanReviewRequired": True,
    }


def forecast_ingredient_demand(payload: dict) -> dict:
    """
    Analyzes historical 'use' stock movements per ingredient and produces cautious demand estimates
    with uncertainty ranges. Explicitly marks insufficient data when < 3 usage records or < 3 days exist.
    """
    horizon_days = int(payload.get("horizonDays", 7))
    ingredients = payload.get("ingredients", [])
    movement_records = payload.get("movementRecords", [])

    mov_df = pd.DataFrame(movement_records) if movement_records else pd.DataFrame()
    use_df = pd.DataFrame()
    if not mov_df.empty and "type" in mov_df.columns:
        use_df = mov_df[mov_df["type"] == "use"].copy()
        if not use_df.empty:
            use_df["dt"] = pd.to_datetime(use_df["occurredAt"], utc=True, errors="coerce")
            use_df["day"] = use_df["dt"].dt.date

    forecasts = []
    for ing in ingredients:
        ing_id = str(ing.get("id"))
        name = ing.get("name", "Unknown")
        unit = ing.get("baseUnit", "")
        on_hand = float(ing.get("currentStock", 0))

        ing_uses = use_df[use_df["ingredientId"] == ing_id] if not use_df.empty else pd.DataFrame()
        record_count = len(ing_uses)
        distinct_days = int(ing_uses["day"].nunique()) if not ing_uses.empty else 0

        if record_count < 3 or distinct_days < 3:
            forecasts.append({
                "ingredientId": ing_id,
                "ingredientName": name,
                "unit": unit,
                "currentOnHand": round(on_hand, 2),
                "status": "insufficient_data",
                "dataPointsUsed": record_count,
                "daysCovered": distinct_days,
                "projectedDemand": None,
                "lowEstimate": None,
                "highEstimate": None,
                "dailyAvgUsage": None,
                "explanation": (
                    f"Insufficient consumption history ({record_count} usage record(s) across {distinct_days} day(s)). "
                    "At least 3 usage records across 3+ distinct days are required before generating a demand estimate."
                ),
            })
            continue

        daily_totals = ing_uses.groupby("day")["quantity"].sum()
        daily_avg = float(daily_totals.mean())
        daily_std = float(daily_totals.std(ddof=1)) if len(daily_totals) > 1 else daily_avg * 0.25
        if np.isnan(daily_std):
            daily_std = daily_avg * 0.25

        projected = daily_avg * horizon_days
        margin = 1.28 * daily_std * float(np.sqrt(horizon_days))
        low_est = max(0.0, projected - margin)
        high_est = projected + margin

        forecasts.append({
            "ingredientId": ing_id,
            "ingredientName": name,
            "unit": unit,
            "currentOnHand": round(on_hand, 2),
            "status": "forecast_ready",
            "dataPointsUsed": record_count,
            "daysCovered": distinct_days,
            "dailyAvgUsage": round(daily_avg, 2),
            "projectedDemand": round(projected, 2),
            "lowEstimate": round(low_est, 2),
            "highEstimate": round(high_est, 2),
            "explanation": (
                f"Estimated from {record_count} recorded usage entries over {distinct_days} active day(s) "
                f"(avg {round(daily_avg, 2)} {unit}/day ± {round(daily_std, 2)} {unit} daily variation)."
            ),
        })

    return {
        "horizonDays": horizon_days,
        "forecasts": forecasts,
        "limitations": [
            "Estimates are based strictly on historical manual usage movements and do not account for upcoming private events or seasonal menu changes.",
            "Human manager review is required before placing supplier orders.",
        ],
        "modelVersion": MODEL_VERSION,
        "generatedAt": datetime.utcnow().isoformat() + "Z",
    }

