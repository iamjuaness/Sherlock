import shutil

import pytest

from src.core import domain  # noqa: F401  registra las tablas en Base
from src.core.database import Base, engine
from src.ui.api import shared


@pytest.fixture(scope="session", autouse=True)
def _db_schema():
    """En un clon limpio (CI) no existe data/sherlock.db: crea las tablas que falten."""
    Base.metadata.create_all(bind=engine)


@pytest.fixture(autouse=True)
def _isolated_profitable_list(tmp_path, monkeypatch):
    """La lista de rentabilidad se sincroniza sola: ningún test debe escribir en data/."""
    copy = tmp_path / "profitable_leagues.json"
    shutil.copyfile(shared.PROFITABLE_LEAGUES_PATH, copy)
    monkeypatch.setattr(shared, "PROFITABLE_LEAGUES_PATH", str(copy))

