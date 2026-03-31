import operator
from typing import Annotated, List, TypedDict, Optional
from pydantic import BaseModel, Field

class ResearchPlan(BaseModel):
    query: str = Field(description="The original user query")
    aspects: List[str] = Field(description="Key areas to investigate (e.g., Financial Metrics, Market Trends, Risks)")
    tools: List[str] = Field(description="Tools to be used (Web Search, Yahoo Finance, RAG)")
    depth: str = Field(description="Expected depth of research (Surface, Deep, Exhaustive)")
    estimated_steps: int = Field(description="Estimated number of search iterations")
    expected_output_structure: str = Field(description="Detailed breakdown of sections in the final report")

class ResearchStep(BaseModel):
    query: str
    result: str
    source_type: str  # 'Web', 'Financial_API', 'RAG'
    importance: int  # 1-10

class FinancialMetric(BaseModel):
    name: str
    value: float
    unit: str
    year: str
    source: str

class ResearchState(TypedDict):
    query: str
    sector: str  # 'IT', 'Pharma', 'General'
    ticker: str  # Added to store company ticker
    plan: Optional[ResearchPlan]
    approved: bool
    findings: Annotated[List[ResearchStep], operator.add]
    financial_data: Annotated[List[FinancialMetric], operator.add]
    messages: List[str]
    report: Optional[str]
    iteration: int
    max_iterations: int
    status: str  # 'routing', 'needs_clarification', 'planning', 'researching', 'analyzing', 'synthesizing', 'complete'
    confidence: float  # Router confidence score (0-1)
    historical_data: Optional[dict]  # Time-series trends from fetch_historical_data
    sector_kpis: Optional[dict]  # Sector-specific KPI data
    verification_results: Optional[dict]  # Cross-verification results
