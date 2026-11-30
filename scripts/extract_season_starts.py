"""Refresca la tabla `season_starts` a mano (la app ya lo hace sola al arrancar y cada hora).

Uso:
    uv run python scripts/extract_season_starts.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from src.core.season_starts import refresh_season_starts  # noqa: E402

if __name__ == "__main__":
    print(refresh_season_starts())
