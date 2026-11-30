"""Rutas web de la API (extraídas de main.py)."""

from __future__ import annotations

import os

from fastapi import APIRouter, Request

from src.ui.api.shared import WEB_DIR, file_version, templates

router = APIRouter()


@router.get("/", tags=["Web UI"])
def serve_main_dashboard(request: Request):
    css_path = os.path.join(WEB_DIR, "static", "css", "styles.css")
    js_path = os.path.join(WEB_DIR, "static", "js", "dashboard_main.js")

    js_ver = "1"
    if os.path.exists(js_path):
        js_ver = file_version(js_path)

    return templates.TemplateResponse(
        request=request,
        name="main_dashboard.html",
        context={
            "request": request,
            "css_version": file_version(css_path),
            "js_version": js_ver,
        },
    )


@router.get("/compare", tags=["Web UI"])
def serve_dashboard(request: Request):
    css_path = os.path.join(WEB_DIR, "static", "css", "styles.css")
    js_path = os.path.join(WEB_DIR, "static", "js", "comparator.js")

    return templates.TemplateResponse(
        request=request,
        name="dashboard.html",
        context={
            "request": request,
            "css_version": file_version(css_path),
            "js_version": file_version(js_path),
        },
    )


@router.get("/leagues", tags=["Web UI"])
def serve_leagues(request: Request):
    css_path = os.path.join(WEB_DIR, "static", "css", "styles.css")
    js_path = os.path.join(WEB_DIR, "static", "js", "leagues.js")

    js_ver = "1"
    if os.path.exists(js_path):
        js_ver = file_version(js_path)

    return templates.TemplateResponse(
        request=request,
        name="leagues.html",
        context={
            "request": request,
            "css_version": file_version(css_path),
            "js_version": js_ver,
        },
    )


@router.get("/history", tags=["Web UI"])
def serve_history(request: Request):
    css_path = os.path.join(WEB_DIR, "static", "css", "styles.css")
    js_path = os.path.join(WEB_DIR, "static", "js", "history.js")
    return templates.TemplateResponse(
        request=request,
        name="history.html",
        context={
            "request": request,
            "css_version": file_version(css_path),
            "js_version": file_version(js_path),
        },
    )


@router.get("/calibration", tags=["Web UI"])
def serve_calibration(request: Request):
    css_path = os.path.join(WEB_DIR, "static", "css", "styles.css")
    return templates.TemplateResponse(
        request=request,
        name="calibration.html",
        context={"request": request, "css_version": file_version(css_path)},
    )


def _workspace(request: Request, tab: str, title: str):
    css_path = os.path.join(WEB_DIR, "static", "css", "styles.css")
    js_path = os.path.join(WEB_DIR, "static", "js", "admin.js")
    return templates.TemplateResponse(
        request=request,
        name="workspace.html",
        context={
            "request": request,
            "active_tab": tab,
            "page_title": title,
            "css_version": file_version(css_path),
            "js_version": file_version(js_path),
        },
    )


@router.get("/picks", tags=["Web UI"])
def serve_picks(request: Request):
    return _workspace(request, "picks", "Explorador de Picks")


@router.get("/stats", tags=["Web UI"])
def serve_stats(request: Request):
    return _workspace(request, "stats", "Estadísticas Avanzadas")


@router.get("/database", tags=["Web UI"])
def serve_database(request: Request):
    return _workspace(request, "database", "Base de Datos")
