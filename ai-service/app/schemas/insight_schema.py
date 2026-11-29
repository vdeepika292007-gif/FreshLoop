from typing import List, Optional, Union
from pydantic import BaseModel, Field

class WasteRecordInput(BaseModel):
    ingredientId: str
    ingredientName: str
    category: str
    reason: str
    quantity: float = Field(gt=0)
    unit: str
    recordedAt: str

class MovementRecordInput(BaseModel):
    type: str
    ingredientId: str
    quantity: float = Field(gt=0)
    unit: str
    occurredAt: str

class BatchSummaryInput(BaseModel):
    batchId: str
    ingredientName: str
    currentQuantity: float
    unit: str
    daysRemaining: Optional[int] = None
    urgency: Optional[str] = None

class InsightGenerationRequest(BaseModel):
    organizationId: str
    startDate: str
    endDate: str
    wasteRecords: List[WasteRecordInput] = Field(default_factory=list)
    movementRecords: List[MovementRecordInput] = Field(default_factory=list)
    upcomingBatches: List[BatchSummaryInput] = Field(default_factory=list)

class EvidenceItem(BaseModel):
    label: str
    value: Union[str, int, float]
    context: str

class DataWindow(BaseModel):
    startDate: str
    endDate: str
    recordsAnalyzed: int

class AdvisoryInsight(BaseModel):
    id: str
    title: str
    category: str  # 'waste_pattern' | 'stock_velocity' | 'reminder_advisory' | 'general'
    summary: str
    evidence: List[EvidenceItem]
    dataWindow: DataWindow
    limitations: List[str]
    modelVersion: str
    createdAt: str
    humanReviewRequired: bool = True

class InsightGenerationResponse(BaseModel):
    success: bool
    modelVersion: str
    insights: List[AdvisoryInsight]
    foodSafetySafequard: str = (
        "Mandatory Notice: Advisory operational observations only. "
        "Never replaces human judgment or approved food-safety procedures. "
        "No automated date alteration or safety certification."
    )
