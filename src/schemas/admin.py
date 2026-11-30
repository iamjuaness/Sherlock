"""Pydantic schemas for Sherlock Admin Panel."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

# ---------------------------------------------------------------------------
# Base & Pagination
# ---------------------------------------------------------------------------

class PaginationMeta(BaseModel):
    page: int
    page_size: int
    total_records: int
    total_pages: int
    has_next: bool
    has_prev: bool
    warning: str | None = None


# ---------------------------------------------------------------------------
# Audit Log
# ---------------------------------------------------------------------------

class AuditLogOut(BaseModel):
    id: str
    timestamp: datetime
    admin_user: str | None = None
    action: str
    target_table: str | None = None
    record_id: str | None = None
    old_values: str | None = None
    new_values: str | None = None
    origin: str | None = None
    status: str
    error_message: str | None = None

    model_config = ConfigDict(from_attributes=True)


class AuditLogCreate(BaseModel):
    admin_user: str | None = "admin"
    action: str
    target_table: str | None = None
    record_id: str | None = None
    old_values: dict[str, Any] | None = None
    new_values: dict[str, Any] | None = None
    origin: str | None = "web_admin"
    status: str = "success"
    error_message: str | None = None


# ---------------------------------------------------------------------------
# Dashboard KPIs & Charts
# ---------------------------------------------------------------------------

class DashboardKPIs(BaseModel):
    total_analyses: int
    total_picks: int
    picks_resolved: int
    picks_pending: int
    picks_won: int
    picks_lost: int
    picks_push: int
    picks_void: int
    hit_rate: float          # won / picks_resolved_valid
    roi: float               # (net_profit / units_staked) * 100
    net_profit: float        # Sum profit/loss in units
    units_staked: float      # Sum stakes
    avg_odds: float          # Average odds of picks
    avg_winning_odds: float  # Average odds of winning picks
    break_even_rate: float   # (1 / avg_odds) * 100
    avg_edge: float          # Average model edge
    yield_rate: float        # Equal to ROI
    avg_kelly: float         # Average Kelly fraction
    clv: float | None = None
    net_profit_adjusted: float = 0.0     # Sum profit/loss assuming flat stake = 1.0
    yield_rate_adjusted: float = 0.0     # Yield assuming flat stake = 1.0
    units_staked_adjusted: float = 0.0   # Count of resolved picks with flat stake = 1.0
    avg_clv: float | None = None       # Average CLV percentage across picks with closing odds



class CalibrationBand(BaseModel):
    band: str                # e.g., "50-55%", "55-60%", "60-65%", "65-70%", "70%+"
    total_picks: int
    avg_model_prob: float
    actual_hit_rate: float
    diff: float


class ModelQualityMetrics(BaseModel):
    avg_model_prob: float
    avg_implied_prob: float
    avg_edge: float
    actual_vs_expected_diff: float
    brier_score: float | None = None
    calibration_bands: list[CalibrationBand] = Field(default_factory=list)


class ChartDataPoint(BaseModel):
    label: str
    value: float
    extra: dict[str, Any] | None = None


class AccumulatedYieldPoint(BaseModel):
    date: str
    profit: float
    cumulative_profit: float
    picks_count: int


class DashboardChartsData(BaseModel):
    cumulative_yield: list[AccumulatedYieldPoint] = Field(default_factory=list)
    roi_by_league: list[ChartDataPoint] = Field(default_factory=list)
    roi_by_market: list[ChartDataPoint] = Field(default_factory=list)
    roi_by_team: list[ChartDataPoint] = Field(default_factory=list)
    performance_by_odds_range: list[ChartDataPoint] = Field(default_factory=list)
    performance_by_edge_range: list[ChartDataPoint] = Field(default_factory=list)
    outcome_distribution: dict[str, int] = Field(default_factory=dict)
    expected_vs_actual_calibration: list[CalibrationBand] = Field(default_factory=list)


class DashboardSummaryOut(BaseModel):
    kpis: DashboardKPIs
    quality: ModelQualityMetrics
    charts: DashboardChartsData


# ---------------------------------------------------------------------------
# Picks Explorer
# ---------------------------------------------------------------------------

class PickItemOut(BaseModel):
    id: str                   # Analysis ID or Pick synthetic ID
    analysis_id: str
    match_date: datetime | None
    match_title: str
    competition: str | None
    market: str
    selection: str
    status: str               # pending, won, lost, push, void, cancelled
    odds: float
    model_prob: float
    model_prob_raw: float | None = None
    calibrated_prob: float | None = None
    implied_prob: float
    edge: float
    kelly: float
    stake: float
    profit: float
    roi: float | None = None
    category: str | None = "Normal"
    bookmaker: str | None = None
    created_at: datetime
    updated_at: datetime | None = None
    closing_odds: float | None = None
    clv_pct: float | None = None
    count_in_profitability: bool = True
    needs_recalc: bool = False
    is_blacklisted: bool = False
    is_value: bool = False
    is_publishable: bool = False
    is_underdog: bool = False
    is_published: bool = False
    # Métricas analíticas (no influyen en si el pick se publica o no)
    quality_score: int | None = None
    strategic_score: int | None = None
    stat_support: float | None = None
    proj_support: float | None = None


class PickDetailOut(BaseModel):
    pick: PickItemOut
    analysis: dict[str, Any]
    predictive_context: dict[str, Any]
    pre_match_evidence: dict[str, Any]
    post_match_audit: dict[str, Any]


class OperationalFieldsUpdate(BaseModel):
    competition: str | None = None
    bookmaker: str | None = None
    stake_units: float | None = None
    count_in_profitability: bool | None = None
    needs_recalc: bool | None = None


# ---------------------------------------------------------------------------
# Advanced Stats
# ---------------------------------------------------------------------------

class GroupedStatItem(BaseModel):
    segment_name: str
    total_picks: int
    resolved_picks: int
    pending_picks: int
    won_picks: int
    lost_picks: int
    push_picks: int
    void_picks: int
    hit_rate: float
    avg_odds: float
    avg_winning_odds: float
    total_stake: float
    avg_stake: float
    net_profit: float
    roi: float
    yield_rate: float
    break_even_rate: float
    avg_edge: float
    avg_kelly: float
    avg_model_prob: float
    avg_implied_prob: float
    actual_vs_model_diff: float
    max_drawdown: float
    max_losing_streak: int
    max_winning_streak: int


class StatsGroupedOut(BaseModel):
    group_by: str
    min_sample: int
    items: list[GroupedStatItem]


class DataAnomalyItem(BaseModel):
    analysis_id: str
    match_title: str
    competition: str | None
    anomaly_type: str
    description: str
    severity: str             # low, medium, high


class StatsAnomaliesOut(BaseModel):
    total_anomalies: int
    anomalies: list[DataAnomalyItem]


# ---------------------------------------------------------------------------
# Database Explorer
# ---------------------------------------------------------------------------

class ColumnSchemaInfo(BaseModel):
    name: str
    type: str
    nullable: bool
    primary_key: bool
    default_value: str | None = None
    is_foreign_key: bool = False
    foreign_target: str | None = None
    is_indexed: bool = False
    editable: bool = False
    options: list[str] | None = None


class DatabaseTableInfo(BaseModel):
    name: str
    approx_rows: int
    description: str
    columns_count: int
    editable: bool = True


class DatabaseTableSchema(BaseModel):
    table_name: str
    description: str
    approx_rows: int
    columns: list[ColumnSchemaInfo]
    editable: bool = True
    indexes: list[dict[str, Any]] = []
    ddl: str | None = None


class DatabaseRowsOut(BaseModel):
    table_name: str
    columns: list[ColumnSchemaInfo]
    rows: list[dict[str, Any]]
    pagination: PaginationMeta


class DatabaseQuery(BaseModel):
    sql: str


class DatabaseRowUpdate(BaseModel):
    updates: dict[str, Any]
    reason: str | None = None
