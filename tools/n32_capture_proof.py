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
        ensure_data_admin_ready(page)
        recipe_code = page.locator("[data-admin-recipe-action='create-session']").first.get_attribute("data-code") or "CER-COT-NB01-0001-v1"

        goto(page, f"detail.html?code={recipe_code}", 1200)
        root = page.locator(f"[data-detail-recommendations='{recipe_code}']")
        root.scroll_into_view_if_needed()
        page.wait_for_timeout(500)

        p1 = shot_dir / "01_recommendation_cards.png"
        result["screenshots"]["01_recommendation_cards"] = shot(page, p1)

        c1 = page.locator("[data-recommend-strategy='Conservative']").first
        c1.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        p2 = shot_dir / "02_conservative_strategy.png"
        c1.screenshot(path=str(p2.resolve()))
        result["screenshots"]["02_conservative_strategy"] = str(p2.resolve())

        c2 = page.locator("[data-recommend-strategy='Balanced']").first
        c2.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        p3 = shot_dir / "03_balanced_strategy.png"
        c2.screenshot(path=str(p3.resolve()))
        result["screenshots"]["03_balanced_strategy"] = str(p3.resolve())

        c3 = page.locator("[data-recommend-strategy='Aggressive']").first
        c3.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        p4 = shot_dir / "04_aggressive_strategy.png"
        c3.screenshot(path=str(p4.resolve()))
        result["screenshots"]["04_aggressive_strategy"] = str(p4.resolve())

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
