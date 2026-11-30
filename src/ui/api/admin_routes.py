"""FastAPI router for Sherlock Admin Panel API & HTML Page Views."""

from __future__ import annotations

import os

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from fastapi.responses import RedirectResponse, StreamingResponse
from fastapi.templating import Jinja2Templates
from sqlalchemy.orm import Session

from src.core.database import get_db
from src.schemas.admin import (
    AuditLogOut,
    DashboardSummaryOut,
    DatabaseQuery,
    DatabaseRowsOut,
    DatabaseRowUpdate,
    DatabaseTableInfo,
    DatabaseTableSchema,
    OperationalFieldsUpdate,
    PickDetailOut,
    StatsAnomaliesOut,
    StatsGroupedOut,
)
from src.services.admin_audit_service import get_audit_logs
from src.services.admin_database_service import (
    delete_table_row,
    export_table,
    get_table_row,
    get_table_schema,
    insert_table_row,
    list_whitelisted_tables,
    query_table_rows,
    run_readonly_query,
    update_table_row,
)
from src.services.admin_picks_service import (
    export_picks_file,
    get_pick_detail,
    mark_for_recalculation,
    query_picks,
    update_operational_fields,
)
from src.services.admin_stats_service import (
    calculate_dashboard_summary,
    detect_data_anomalies,
    export_stats_file,
    get_grouped_stats,
)
from src.ui.api.shared import data_cached

admin_router = APIRouter(tags=["Admin Panel"])

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB_DIR = os.path.join(BASE_DIR, "web")
templates = Jinja2Templates(directory=os.path.join(WEB_DIR, "templates"))


def get_current_admin_role(request: Request) -> str:
    """Dependency to check admin role permissions (read-only vs admin)."""
    # Header or query param authorization check
    role = request.headers.get("X-Admin-Role") or request.query_params.get("admin_role") or "admin"
    return role.lower()


def require_admin_write(role: str = Depends(get_current_admin_role)) -> str:
    """Enforce write permissions for administrative mutations."""
    if role not in ("admin", "superuser", "write"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Permisos insuficientes: Se requiere rol de Administrador para modificar datos.",
        )
    return role


# ---------------------------------------------------------------------------
# HTML Page Views
# ---------------------------------------------------------------------------

# Rutas antiguas /admin/*: redirigen a las vistas principales (/picks, /stats, /database).
_LEGACY_ADMIN_REDIRECTS = {
    "/admin": "/",
    "/admin/dashboard": "/",
    "/admin/picks": "/picks",
    "/admin/stats": "/stats",
    "/admin/database": "/database",
}


def _make_redirect(target: str):
    async def _redirect(request: Request):
        qs = request.url.query
        return RedirectResponse(url=f"{target}?{qs}" if qs else target, status_code=307)

    return _redirect


for _src, _dst in _LEGACY_ADMIN_REDIRECTS.items():
    admin_router.add_api_route(_src, _make_redirect(_dst), methods=["GET"], include_in_schema=False)


# ---------------------------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------------------------

# ── Dashboard API ──

@admin_router.get("/api/v1/admin/dashboard/summary", response_model=DashboardSummaryOut)
@data_cached
def get_admin_dashboard_summary(
    date_range: str | None = Query(None, description="Preset date range (today, 3d, 7d, 30d, all)"),
    date_from: str | None = Query(None),
    date_to: str | None = Query(None),
    competition: str | None = Query(None),
    market: str | None = Query(None),
    category: str | None = Query(None),
    bookmaker: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    count_in_profitability: bool | None = Query(None),
    is_blacklisted: bool | None = Query(None),
    is_value: bool | None = Query(None),
    is_publishable: bool | None = Query(None),
    is_underdog: bool | None = Query(None),
    min_sample: int = Query(10, ge=1),
    db: Session = Depends(get_db),
):
    return calculate_dashboard_summary(
        db=db,
        date_range=date_range,
        date_from=date_from,
        date_to=date_to,
        competition=competition,
        market=market,
        category=category,
        bookmaker=bookmaker,
        status=status_filter,
        count_in_profitability=count_in_profitability,
        is_blacklisted=is_blacklisted,
        is_value=is_value,
        is_publishable=is_publishable,
        is_underdog=is_underdog,
        min_sample=min_sample,
    )


# ── Picks API ──

@admin_router.get("/api/v1/admin/picks")
def get_admin_picks(
    page: int = Query(1, ge=1),
    page_size: int = Query(50),
    search: str | None = Query(None),
    date_from: str | None = Query(None),
    date_to: str | None = Query(None),
    competition: str | None = Query(None),
    team: str | None = Query(None),
    market: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    category: str | None = Query(None),
    bookmaker: str | None = Query(None),
    min_odds: float | None = Query(None),
    max_odds: float | None = Query(None),
    min_edge: float | None = Query(None),
    max_edge: float | None = Query(None),
    only_resolved: bool = Query(False),
    only_pending: bool = Query(False),
    count_in_profitability: bool | None = Query(None),
    needs_recalc: bool | None = Query(None),
    is_blacklisted: bool | None = Query(None),
    is_value: bool | None = Query(None),
    is_publishable: bool | None = Query(None),
    is_underdog: bool | None = Query(None),
    filter_correlated: bool = Query(False),
    publication: str = Query("published", pattern="^(published|unpublished|all)$"),
    sort_by: str = Query("match_date"),
    sort_dir: str = Query("desc"),
    db: Session = Depends(get_db),
):
    picks, meta = query_picks(
        db=db,
        page=page,
        page_size=page_size,
        search=search,
        date_from=date_from,
        date_to=date_to,
        competition=competition,
        team=team,
        market=market,
        status=status_filter,
        category=category,
        bookmaker=bookmaker,
        min_odds=min_odds,
        max_odds=max_odds,
        min_edge=min_edge,
        max_edge=max_edge,
        only_resolved=only_resolved,
        only_pending=only_pending,
        count_in_profitability=count_in_profitability,
        needs_recalc=needs_recalc,
        is_blacklisted=is_blacklisted,
        is_value=is_value,
        is_publishable=is_publishable,
        is_underdog=is_underdog,
        filter_correlated=filter_correlated,
        publication=publication,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
    return {"picks": picks, "pagination": meta}


@admin_router.get("/api/v1/admin/picks/export")
def export_admin_picks(
    export_format: str = Query("excel"),
    search: str | None = Query(None),
    date_from: str | None = Query(None),
    date_to: str | None = Query(None),
    competition: str | None = Query(None),
    team: str | None = Query(None),
    market: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    category: str | None = Query(None),
    bookmaker: str | None = Query(None),
    min_odds: float | None = Query(None),
    max_odds: float | None = Query(None),
    min_edge: float | None = Query(None),
    max_edge: float | None = Query(None),
    only_resolved: bool = Query(False),
    only_pending: bool = Query(False),
    count_in_profitability: bool | None = Query(None),
    needs_recalc: bool | None = Query(None),
    is_blacklisted: bool | None = Query(None),
    is_value: bool | None = Query(None),
    is_publishable: bool | None = Query(None),
    is_underdog: bool | None = Query(None),
    publication: str = Query("published", pattern="^(published|unpublished|all)$"),
    filter_correlated: bool = Query(False),
    sort_by: str = Query("match_date"),
    sort_dir: str = Query("desc"),
    db: Session = Depends(get_db),
):
    content, mime_type, filename = export_picks_file(
        db=db,
        export_format=export_format,
        search=search,
        date_from=date_from,
        date_to=date_to,
        competition=competition,
        team=team,
        market=market,
        status=status_filter,
        category=category,
        bookmaker=bookmaker,
        min_odds=min_odds,
        max_odds=max_odds,
        min_edge=min_edge,
        max_edge=max_edge,
        only_resolved=only_resolved,
        only_pending=only_pending,
        count_in_profitability=count_in_profitability,
        needs_recalc=needs_recalc,
        is_blacklisted=is_blacklisted,
        is_value=is_value,
        is_publishable=is_publishable,
        is_underdog=is_underdog,
        filter_correlated=filter_correlated,
        publication=publication,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
    return Response(
        content=content,
        media_type=mime_type,
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@admin_router.get("/api/v1/admin/picks/{analysis_id}", response_model=PickDetailOut)
def get_admin_pick_detail(
    analysis_id: str,
    pick_id: str | None = Query(None),
    db: Session = Depends(get_db),
):
    detail = get_pick_detail(db, analysis_id, pick_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Pick no encontrado.")
    return detail


@admin_router.post("/api/v1/admin/picks/{analysis_id}/mark-for-recalculation")
def admin_mark_recalculation(
    analysis_id: str,
    db: Session = Depends(get_db),
    role: str = Depends(require_admin_write),
):
    success = mark_for_recalculation(db, analysis_id, admin_user=role)
    if not success:
        raise HTTPException(status_code=404, detail="Pick no encontrado.")
    return {"status": "success", "message": "Registro marcado para recálculo exitosamente."}


@admin_router.patch("/api/v1/admin/picks/{analysis_id}/operational-fields")
def admin_update_pick_operational(
    analysis_id: str,
    payload: OperationalFieldsUpdate,
    db: Session = Depends(get_db),
    role: str = Depends(require_admin_write),
):
    updated = update_operational_fields(db, analysis_id, payload, admin_user=role)
    if not updated:
        raise HTTPException(status_code=404, detail="Pick no encontrado.")
    return {"status": "success", "message": "Campos operativos actualizados exitosamente."}


# ── Stats API ──

@admin_router.get("/api/v1/admin/stats/grouped", response_model=StatsGroupedOut)
@data_cached
def get_admin_stats_grouped(
    group_by: str = Query("competition"),
    min_sample: int = Query(1, ge=1),
    date_from: str | None = Query(None),
    date_to: str | None = Query(None),
    publication: str = Query("published", pattern="^(published|unpublished|all)$"),
    date_range: str | None = Query(None),
    competition: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    count_in_profitability: bool | None = Query(None),
    db: Session = Depends(get_db),
):
    return get_grouped_stats(
        db,
        group_by=group_by,
        min_sample=min_sample,
        date_from=date_from,
        date_to=date_to,
        publication=publication,
        date_range=date_range,
        competition=competition,
        status=status_filter,
        count_in_profitability=count_in_profitability,
    )


@admin_router.get("/api/v1/admin/stats/anomalies", response_model=StatsAnomaliesOut)
@data_cached
def get_admin_stats_anomalies(db: Session = Depends(get_db)):
    return detect_data_anomalies(db)


@admin_router.get("/api/v1/admin/stats/export")
def export_admin_stats(
    export_format: str = Query("csv"),
    group_by: str = Query("competition"),
    publication: str = Query("published", pattern="^(published|unpublished|all)$"),
    date_range: str | None = Query(None),
    competition: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    count_in_profitability: bool | None = Query(None),
    db: Session = Depends(get_db),
):
    content, mime_type, filename = export_stats_file(
        db,
        export_format=export_format,
        group_by=group_by,
        publication=publication,
        date_range=date_range,
        competition=competition,
        status=status_filter,
        count_in_profitability=count_in_profitability,
    )
    return Response(
        content=content,
        media_type=mime_type,
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


# ── Database Explorer API ──

@admin_router.get("/api/v1/admin/database/tables", response_model=list[DatabaseTableInfo])
def get_admin_database_tables(db: Session = Depends(get_db)):
    return list_whitelisted_tables(db)


@admin_router.get("/api/v1/admin/database/tables/{table_name}/schema", response_model=DatabaseTableSchema)
def get_admin_database_schema(table_name: str, db: Session = Depends(get_db)):
    return get_table_schema(db, table_name)


@admin_router.get("/api/v1/admin/database/tables/{table_name}/rows", response_model=DatabaseRowsOut)
def get_admin_database_rows(
    table_name: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(50),
    search: str | None = Query(None),
    sort_by: str | None = Query(None),
    sort_dir: str = Query("desc"),
    filters: str | None = Query(None, description='JSON: [{"column","op","value"}]'),
    db: Session = Depends(get_db),
):
    return query_table_rows(
        db=db,
        table_name=table_name,
        page=page,
        page_size=page_size,
        search=search,
        sort_by=sort_by,
        sort_dir=sort_dir,
        filters=filters,
    )


@admin_router.get("/api/v1/admin/database/tables/{table_name}/export")
def export_admin_database_table(
    table_name: str,
    export_format: str = Query("csv", pattern="^(csv|json)$"),
    search: str | None = Query(None),
    sort_by: str | None = Query(None),
    sort_dir: str = Query("desc"),
    filters: str | None = Query(None),
    db: Session = Depends(get_db),
):
    content = export_table(db, table_name, export_format, search, sort_by, sort_dir, filters)
    media = "application/json" if export_format == "json" else "text/csv; charset=utf-8"
    return StreamingResponse(
        content,
        media_type=media,
        headers={"Content-Disposition": f"attachment; filename={table_name}.{export_format}"},
    )


@admin_router.get("/api/v1/admin/database/tables/{table_name}/rows/{record_id}")
def get_admin_database_row(table_name: str, record_id: str, db: Session = Depends(get_db)):
    return get_table_row(db, table_name, record_id)


@admin_router.post("/api/v1/admin/database/tables/{table_name}/rows")
def insert_admin_database_row(
    table_name: str,
    payload: DatabaseRowUpdate,
    db: Session = Depends(get_db),
    role: str = Depends(require_admin_write),
):
    record = insert_table_row(db, table_name, payload.updates, admin_user=role)
    return {"status": "success", "record": record}


@admin_router.patch("/api/v1/admin/database/tables/{table_name}/rows/{record_id}")
def update_admin_database_row(
    table_name: str,
    record_id: str,
    payload: DatabaseRowUpdate,
    db: Session = Depends(get_db),
    role: str = Depends(require_admin_write),
):
    updated = update_table_row(db, table_name=table_name, record_id=record_id, update_payload=payload, admin_user=role)
    return {"status": "success", "record": updated}


@admin_router.delete("/api/v1/admin/database/tables/{table_name}/rows/{record_id}")
def delete_admin_database_row(
    table_name: str,
    record_id: str,
    db: Session = Depends(get_db),
    role: str = Depends(require_admin_write),
):
    delete_table_row(db, table_name, record_id, admin_user=role)
    return {"status": "success"}


@admin_router.post("/api/v1/admin/database/query")
def run_admin_database_query(payload: DatabaseQuery, db: Session = Depends(get_db)):
    return run_readonly_query(db, payload.sql)


# ── Audit Log API ──

@admin_router.get("/api/v1/admin/audit-log", response_model=list[AuditLogOut])
def get_admin_audit_logs_api(
    page: int = Query(1, ge=1),
    page_size: int = Query(50),
    action: str | None = Query(None),
    target_table: str | None = Query(None),
    record_id: str | None = Query(None),
    db: Session = Depends(get_db),
):
    return get_audit_logs(
        db=db,
        page=page,
        page_size=page_size,
        action=action,
        target_table=target_table,
        record_id=record_id,
    )
