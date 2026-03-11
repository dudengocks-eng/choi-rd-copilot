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


def shot(page: Page, path: Path) -> str:
    page.screenshot(path=str(path.resolve()), full_page=False)
    return str(path.resolve())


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

        goto(page, "data-admin.html", 1200)
        result["screenshots"]["data_admin_overview"] = shot(page, shot_dir / "01_data_admin_overview.png")

        page.locator("[data-admin-panel='recipe']").scroll_into_view_if_needed()
        page.wait_for_timeout(500)
        result["screenshots"]["recipe_quality_panel"] = shot(page, shot_dir / "02_recipe_quality_panel.png")

        page.locator("[data-admin-panel='alias']").scroll_into_view_if_needed()
        page.wait_for_timeout(500)
        result["screenshots"]["alias_workbench"] = shot(page, shot_dir / "03_alias_workbench.png")

        page.locator("[data-admin-panel='gap']").scroll_into_view_if_needed()
        page.wait_for_timeout(500)
        result["screenshots"]["repro_gap_panel"] = shot(page, shot_dir / "04_repro_gap_panel.png")

        page.locator("[data-admin-panel='queue']").scroll_into_view_if_needed()
        page.wait_for_timeout(500)
        result["screenshots"]["priority_queue_panel"] = shot(page, shot_dir / "05_priority_queue_panel.png")

        goto(page, "search.html", 900)
        result["screenshots"]["public_search_regression"] = shot(page, shot_dir / "06_public_search_regression.png")

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
