from src.ui.api.routes.analysis_routes import _resolve_use_general_stats


def test_omitted_flag_reuses_last_explicit_value(tmp_path):
    path = str(tmp_path / "recalc_settings.json")
    assert _resolve_use_general_stats(None, path) is False
    assert _resolve_use_general_stats(True, path) is True
    assert _resolve_use_general_stats(None, path) is True
    assert _resolve_use_general_stats(False, path) is False
    assert _resolve_use_general_stats(None, path) is False
