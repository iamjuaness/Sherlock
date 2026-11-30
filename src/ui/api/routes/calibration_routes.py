"""Panel de calibración: crear calibraciones por fecha y recalcular todo, como jobs en segundo plano."""

from __future__ import annotations

import asyncio
import json
import threading
import time
import uuid
from datetime import date, datetime
from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()

CAL_DIR = Path("data/calibration")

_lock = threading.Lock()
_jobs: dict[str, dict] = {}  # shortcut: en memoria, se pierde al reiniciar el servidor


class CreateReq(BaseModel):
    until_date: str  # YYYY-MM-DD; se calibra con datos hasta el fin de ese día (UTC)
    recalc: bool = True


def _running() -> dict | None:
    return next((j for j in _jobs.values() if j["status"] == "running"), None)


def _log(job: dict, msg: str) -> None:
    job["log"].append(f"[{datetime.now():%H:%M:%S}] {msg}")


def _recalc(job: dict) -> None:
    from src.core.database import SessionLocal
    from src.ui.api.routes.analysis_routes import recalculate_all_accuracy

    _log(job, "Recalculando todos los análisis…")
    t = time.perf_counter()
    db = SessionLocal()
    try:
        res = asyncio.run(
            recalculate_all_accuracy(use_general_stats=None, threshold_date=None, parallel=True, db=db)
        )
    finally:
        db.close()
    _log(job, f"Recalculo listo en {time.perf_counter() - t:.0f}s: {res.get('message')}")
    job["result"]["recalc"] = res


def _run(job: dict) -> None:
    try:
        if job["kind"] == "create":
            from src.core.train_calibration import run_training
            from src.ui.api.compare import reset_calibrator_cache

            cut = job["params"]["until_date"]
            _log(job, f"Buscando mejores parámetros y entrenando hasta {cut}…")
            t = time.perf_counter()
            rep = run_training(until_date=cut)  # prior_strength/min_samples=None -> búsqueda automática
            reset_calibrator_cache()
            tun = rep.tuning or {}
            job["result"]["training"] = {
                "promoted": rep.promoted,
                "reason": rep.reason,
                "n_samples": rep.n_samples,
                "version": rep.calibrator_version,
                "prior_strength": tun.get("prior_strength"),
                "min_samples": tun.get("min_samples"),
                "blend": tun.get("blend"),
                "summary": rep.summary(),
            }
            _log(job, f"Entrenamiento: {rep.reason} | muestras={rep.n_samples} | "
                      f"κ={tun.get('prior_strength')} min={tun.get('min_samples')} "
                      f"blend={tun.get('blend')} ({time.perf_counter() - t:.0f}s)")
            if rep.promoted and job["params"]["recalc"]:
                _recalc(job)
            elif not rep.promoted:
                _log(job, "No promovida: no se recalcula.")
        else:
            _recalc(job)
        job["status"] = "done"
    except Exception as err:  # noqa: BLE001
        job["status"] = "error"
        job["error"] = str(err)
        _log(job, f"ERROR: {err}")
    finally:
        job["finished_at"] = datetime.now().isoformat(timespec="seconds")


def _start(kind: str, params: dict) -> dict:
    with _lock:
        if _running():
            raise HTTPException(status_code=409, detail="Ya hay un trabajo en curso.")
        job = {
            "id": uuid.uuid4().hex[:8], "kind": kind, "params": params, "status": "running",
            "started_at": datetime.now().isoformat(timespec="seconds"), "finished_at": None,
            "log": [], "result": {}, "error": None,
        }
        _jobs[job["id"]] = job
    threading.Thread(target=_run, args=(job,), daemon=True).start()
    return job


@router.get("/api/v1/calibration/list", tags=["Calibration"])
def list_calibrations():
    active_v = None
    rows = []
    for f in [CAL_DIR / "active.json", *sorted((CAL_DIR / "history").glob("*.json"))]:
        try:
            d = json.loads(f.read_text(encoding="utf-8"))
        except Exception:
            continue
        if f.name == "active.json":
            active_v = d.get("version")
        rows.append({
            "version": d.get("version"),
            "activated_at": d.get("activated_at_utc"),
            "fitted_at": d.get("fitted_at"),
            "prior_strength": d.get("prior_strength"),
            "min_samples": d.get("min_samples_global"),
            "blend": d.get("blend"),
            "curves": len(d.get("curves") or {}),
            "is_active": f.name == "active.json",
        })
    # active.json duplica una de history: se deja una sola fila marcada activa
    seen: dict[str, dict] = {}
    for r in rows:
        if r["version"] in seen:
            seen[r["version"]]["is_active"] |= r["is_active"]
        else:
            seen[r["version"]] = r
    out = sorted(seen.values(), key=lambda r: r["activated_at"] or "", reverse=True)
    return {"active": active_v, "calibrations": out}


def _read(f: Path) -> dict | None:
    try:
        return json.loads(f.read_text(encoding="utf-8"))
    except Exception:
        return None


@router.delete("/api/v1/calibration/{version}", tags=["Calibration"])
def delete_calibration(version: str):
    """Borra una calibración. Si era la activa, active.json pasa a la más reciente que quede; si no queda ninguna, se borra."""
    if _running():
        raise HTTPException(status_code=409, detail="Hay un trabajo en curso.")
    from src.ui.api.compare import reset_calibrator_cache

    active = CAL_DIR / "active.json"
    hist = sorted((CAL_DIR / "history").glob("*.json"))
    # Se compara por el campo `version` del archivo (nunca se arma una ruta con el parámetro).
    targets = [f for f in hist if (_read(f) or {}).get("version") == version]
    was_active = (_read(active) or {}).get("version") == version
    if not targets and not was_active:
        raise HTTPException(status_code=404, detail="Calibración no encontrada")
    for f in targets:
        f.unlink()
    if was_active:
        left = [(d, f) for f in hist if f not in targets and (d := _read(f))]
        if left:
            _, latest = max(left, key=lambda x: x[0].get("activated_at_utc") or "")
            active.write_text(latest.read_text(encoding="utf-8"), encoding="utf-8")
        else:
            active.unlink(missing_ok=True)
    reset_calibrator_cache()
    return {"deleted": version, "active": (_read(active) or {}).get("version")}


@router.post("/api/v1/calibration/create", tags=["Calibration"])
def create_calibration(req: CreateReq):
    try:
        d = date.fromisoformat(req.until_date)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="until_date debe ser YYYY-MM-DD") from exc
    if d > date.today():
        raise HTTPException(status_code=422, detail="La fecha no puede ser futura")
    return _start("create", {"until_date": req.until_date, "recalc": req.recalc})


@router.post("/api/v1/calibration/recalculate", tags=["Calibration"])
def recalculate_everything():
    return _start("recalc", {})


@router.get("/api/v1/calibration/jobs", tags=["Calibration"])
def list_jobs():
    return sorted(_jobs.values(), key=lambda j: j["started_at"], reverse=True)[:10]
