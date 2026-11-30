import pytest

from src.core import domain  # noqa: F401  registra las tablas en Base
from src.core.database import Base, engine


@pytest.fixture(scope="session", autouse=True)
def _db_schema():
    """En un clon limpio (CI) no existe data/sherlock.db: crea las tablas que falten."""
    Base.metadata.create_all(bind=engine)
