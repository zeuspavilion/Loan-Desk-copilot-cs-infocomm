"""Targeted regression checks for extraction flexibility, reconciliation, and rule-ID binding."""
import json
from copy import deepcopy
from pathlib import Path
import pytest
from backend.documents import (
    extract,
    normalize_amount,
    normalize_period,
    parse_day,
    split_line,
)
from backend.engine import POLICY, Terms, assess

ROOT = Path(__file__).resolve().parents[1]
T = Terms(amount=200000, rate=12, months=24)


def parse_case(key):
    folder = ROOT / "data/synthetic_documents" / key
    return {p.stem: extract(p.read_bytes(), p.suffix, p.stem, f"{key}-{p.stem}") for p in folder.iterdir()}


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("INR 64,000.00", "64000.00"),
        ("Rs. 4,500", "4500"),
        ("-Rs. 4,500.00", "-4500.00"),
        ("INR -4,500.00", "-4500.00"),
        ("₹1,20,000.50", "120000.50"),
        ("(4,000.00)", "-4000.00"),
        ("5,200.00 DR", "-5200.00"),
        ("48,500.00 CR", "48500.00"),
        ("-5,200 DR", None),
        ("(4,000) CR", None),
        ("not-a-number", None),
    ],
)
def test_currency_normalization(raw, expected):
    assert normalize_amount(raw) == expected


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("2026-11", "2026-11"),
        ("2026/11", "2026-11"),
        ("11/2026", "2026-11"),
        ("November 2026", "2026-11"),
        ("Nov-2026", "2026-11"),
        ("2026-13", None),
    ],
)
def test_period_normalization(raw, expected):
    assert normalize_period(raw) == expected


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("2", 2),
        ("02", 2),
        ("2026-11-02", 2),
        ("02/11/2026", 2),
        ("02 Nov 2026", 2),
        ("32", None),
    ],
)
def test_parse_day_variants(raw, expected):
    assert parse_day(raw) == expected


def test_split_line_preserves_colons_in_pipe_rows():
    assert split_line("2 | UPI: Rent payment | -12,000") == ["2", "UPI: Rent payment", "-12,000"]
    assert split_line("Net Take-Home: INR 64,000.00") == ["Net Take-Home", "INR 64,000.00"]


def test_format_variant_fixtures():
    truth = json.loads((ROOT / "data/ground_truth/format_variants.json").read_text())["cases"]
    for key, target in truth.items():
        docs = parse_case(key)
        res = assess(key, docs, T)
        assert res["outcome"] == target["outcome"], (key, res)
        assert res["reconciliation"]["status"] == target["reconciliation"], (key, res["reconciliation"])
        assert docs["slip"]["fields"]["income"]["value"] == target["income"]
        assert [r["label"] for r in docs["statement"]["rows"]] == target["labels"]

        if key == "FMT-302":
            assert "Closing balance mismatch" in res["flags"]
            assert "ruled table" in docs["statement"]["method"]
            assert res["reconciliation"]["difference"] == 1200.0

        if key == "FMT-303":
            assert "Missing closing balance" in res["flags"]
            assert res["metrics"]["foir"] is None
            compat_policy = deepcopy(POLICY)
            compat_policy["require_closing_balance"] = False
            compat_res = assess(key, docs, T, compat_policy)
            assert compat_res["outcome"] == target["compat_outcome"]
            assert compat_res["warnings"]


def test_rule_evaluation_is_not_positional():
    docs = parse_case("LD-101")
    compat = deepcopy(POLICY)
    compat["require_closing_balance"] = False
    reordered = deepcopy(compat)
    # Reverse key order and inject an unregistered rule ID
    items = list(reversed(list(reordered["rules"].items())))
    items.insert(0, ("A00", {"description": "Future policy rule", "maximum": 10}))
    reordered["rules"] = dict(items)

    base = assess("LD-101", docs, T, compat)
    alt = assess("LD-101", docs, T, reordered)

    base_by_id = {r["id"]: r for r in base["rules"]}
    alt_by_id = {r["id"]: r for r in alt["rules"]}
    for rid, finding in base_by_id.items():
        assert alt_by_id[rid]["observed"] == finding["observed"]
        assert alt_by_id[rid]["status"] == finding["status"]
    assert alt_by_id["A00"]["status"] == "unknown"
    assert base["outcome"] == "Approve"
    assert alt["outcome"] == "Refer"
    assert "A00" in alt["note"]
    assert any("A00" in w for w in alt["warnings"])


def test_ocr_unavailable_refers_application(monkeypatch):
    import backend.documents as mod

    docs = parse_case("LD-101")
    monkeypatch.setattr(mod, "read_pages", lambda raw, ext: ([""], "OCR unavailable"))
    docs["slip"] = extract(b"%PDF-1.4\n", ".pdf", "slip", "s-ocr")
    assert any("OCR unavailable" in msg for msg in docs["slip"]["issues"])
    res = assess("LD-101", docs, T)
    assert res["outcome"] == "Refer"
    assert res["metrics"]["foir"] is None
