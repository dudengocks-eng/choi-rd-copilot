from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from playwright.sync_api import Page, sync_playwright
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError


HOST = "127.0.0.1"
PORT = 4173
ROOT = Path(__file__).resolve().parents[2]
PROOF_ROOT = ROOT / "proofpacks"


def goto(page: Page, path: str, wait: int = 900) -> None:
    page.goto(f"http://{HOST}:{PORT}/{path}", wait_until="networkidle")
    page.wait_for_timeout(wait)


def login_if_needed(page: Page) -> None:
    goto(page, "home.html", 700)
    if page.locator("[data-auth-form]").count() == 0:
        return
    page.fill("input[name='email']", "dudengocks@gmail.com")
    page.fill("input[name='password']", "0000")
    page.click("[data-auth-form] button[type='submit']")
    page.wait_for_timeout(900)
    if page.locator("[data-auth-change-form]").count() and page.locator("[data-auth-change-form]").is_visible():
        page.fill("[data-auth-change-form] input[name='newPassword']", "0000")
        page.fill("[data-auth-change-form] input[name='confirmPassword']", "0000")
        page.click("[data-auth-change-form] button[type='submit']")
        page.wait_for_timeout(900)


def ensure_data_admin_ready(page: Page) -> None:
    goto(page, "data-admin.html", 1000)
    if page.locator("[data-admin-recipe-action='create-session']").count() > 0:
        return
    if page.locator("[data-auth-form]").count() > 0:
        page.fill("input[name='email']", "dudengocks@gmail.com")
        page.fill("input[name='password']", "0000")
        page.click("[data-auth-form] button[type='submit']")
        page.wait_for_timeout(900)
    goto(page, "data-admin.html", 1200)
    page.wait_for_selector("[data-admin-recipe-action='create-session']", timeout=60000)


def shot(page: Page, path: Path) -> str:
    page.screenshot(path=str(path.resolve()), full_page=False)
    return str(path.resolve())


def shot_locator_with_fallback(page: Page, selector: str, path: Path) -> str:
    loc = page.locator(selector).first
    if loc.count() == 0:
        return shot(page, path)
    try:
        loc.scroll_into_view_if_needed()
        page.wait_for_timeout(200)
        loc.screenshot(path=str(path.resolve()), timeout=5000)
        return str(path.resolve())
    except PlaywrightTimeoutError:
        return shot(page, path)


def run() -> None:
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    pack_dir = PROOF_ROOT / stamp
    shot_dir = pack_dir / "screens"
    shot_dir.mkdir(parents=True, exist_ok=True)

    result: dict[str, object] = {
        "timestamp": stamp,
        "pack_dir": str(pack_dir.resolve()),
        "screenshots": {},
    }

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login_if_needed(page)

        goto(page, "home.html", 1300)
        top_panel = page.locator("[data-home-top-recipes]")
        top_panel.scroll_into_view_if_needed()
        page.wait_for_timeout(300)

        p1 = shot_dir / "01_top_recipes_panel.png"
        result["screenshots"]["01_top_recipes_panel"] = shot(page, p1)

        p4 = shot_dir / "04_top10_list.png"
        top_panel.screenshot(path=str(p4.resolve()))
        result["screenshots"]["04_top10_list"] = str(p4.resolve())

        ensure_data_admin_ready(page)
        p2 = shot_dir / "02_ranking_table.png"
        result["screenshots"]["02_ranking_table"] = shot_locator_with_fallback(page, ".data-admin-table-wrap", p2)

        first_rank_cell = page.locator("[data-ranking-score]").first
        if first_rank_cell.count() > 0:
            first_rank_cell.scroll_into_view_if_needed()
            page.wait_for_timeout(250)
            p3 = shot_dir / "03_ranking_score_column.png"
            try:
                first_rank_cell.screenshot(path=str(p3.resolve()), timeout=5000)
                result["screenshots"]["03_ranking_score_column"] = str(p3.resolve())
            except PlaywrightTimeoutError:
                result["screenshots"]["03_ranking_score_column"] = shot(page, p3)
        else:
            p3 = shot_dir / "03_ranking_score_column.png"
            result["screenshots"]["03_ranking_score_column"] = shot(page, p3)

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
