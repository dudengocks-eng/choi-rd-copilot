from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173
ROOT = Path(__file__).resolve().parents[2]
PROOF_ROOT = ROOT / "proofpacks"


def goto(page: Page, path: str, wait: int = 900) -> None:
    page.goto(f"http://{HOST}:{PORT}/{path}", wait_until="networkidle")
    page.wait_for_timeout(wait)


def login(page: Page) -> None:
    goto(page, "home.html", 500)
    if page.locator("input[name='password']").count():
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(600)


def prepare_goal(page: Page, goal_key: str) -> None:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(200)
    page.select_option("[data-search-material-goal]", goal_key)
    page.wait_for_timeout(1300)


def run() -> None:
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    pack_dir = PROOF_ROOT / stamp
    shot_dir = pack_dir / "screens"
    shot_dir.mkdir(parents=True, exist_ok=True)
    out = {"timestamp": stamp, "screenshots": {}}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login(page)

        prepare_goal(page, "water_resistance")
        out["screenshots"]["water_full"] = str((shot_dir / "01_search_water_row_layout.png").resolve())
        page.screenshot(path=out["screenshots"]["water_full"], full_page=True)

        if page.locator("[data-gold-card]").count():
            out["screenshots"]["gold_card_focus"] = str((shot_dir / "02_gold_card_focus_blocks.png").resolve())
            page.locator("[data-gold-card]").first.screenshot(path=out["screenshots"]["gold_card_focus"])

        page.evaluate(
            "() => { const d=document.querySelector('.tier-row-silver details.material-expand-block'); if (d) d.open=true; }"
        )
        page.wait_for_timeout(300)
        out["screenshots"]["silver_open"] = str((shot_dir / "03_silver_open_compact.png").resolve())
        page.screenshot(path=out["screenshots"]["silver_open"], full_page=True)

        page.evaluate(
            "() => { const d=document.querySelector('.tier-row-bronze details.material-expand-block'); if (d) d.open=true; }"
        )
        page.wait_for_timeout(300)
        out["screenshots"]["bronze_open"] = str((shot_dir / "04_bronze_open_compact.png").resolve())
        page.screenshot(path=out["screenshots"]["bronze_open"], full_page=True)

        prepare_goal(page, "lightweight")
        out["screenshots"]["lightweight_full"] = str((shot_dir / "05_search_lightweight_gold_layout.png").resolve())
        page.screenshot(path=out["screenshots"]["lightweight_full"], full_page=True)

        if page.locator("[data-gold-card]").count() > 1:
            out["screenshots"]["buttons_align"] = str((shot_dir / "06_gold_action_alignment.png").resolve())
            page.locator("[data-gold-card]").nth(1).screenshot(path=out["screenshots"]["buttons_align"])

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
