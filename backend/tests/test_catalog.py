from app.services.catalog import fingerprint_ordered_ids, slug_from_ted_url


def test_slug_normalization_strips_url_whitespace():
    assert slug_from_ted_url(
        " https://www.ted.com/talks/ken_robinson_says_schools_kill_creativity\n"
    ) == "ken_robinson_says_schools_kill_creativity"


def test_ordered_id_fingerprint_depends_on_order():
    assert fingerprint_ordered_ids(["alpha", "beta"]) != fingerprint_ordered_ids(["beta", "alpha"])
