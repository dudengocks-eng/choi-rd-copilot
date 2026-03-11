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
        recommend_root = page.locator(f"[data-detail-recommendations='{recipe_code}']")
        recommend_root.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        p1 = shot_dir / "01_create_variant_button.png"
        result["screenshots"]["01_create_variant_button"] = shot(page, p1)

        page.once("dialog", lambda dlg: dlg.accept())
        page.locator("[data-create-variant]").first.click()
        page.wait_for_timeout(1200)
        page.wait_for_load_state("networkidle")
        p2 = shot_dir / "02_variant_created.png"
        result["screenshots"]["02_variant_created"] = shot(page, p2)

        history = page.locator(f"[data-variant-history='{recipe_code}']")
        history.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        p3 = shot_dir / "03_variant_history_panel.png"
        history.screenshot(path=str(p3.resolve()))
        result["screenshots"]["03_variant_history_panel"] = str(p3.resolve())

        variant_code = ""
        if page.locator("[data-variant-code]").count() > 0:
            variant_code = page.locator("[data-variant-code]").first.get_attribute("data-variant-code") or ""

        goto(page, "data-admin.html", 1300)
        if variant_code:
            queue_row = page.locator(f"article.admin-row-card:has([data-queue-variant='{variant_code}'])").first
            if queue_row.count() > 0:
                queue_row.scroll_into_view_if_needed()
                page.wait_for_timeout(300)
                p4 = shot_dir / "04_variant_queue_row.png"
                queue_row.screenshot(path=str(p4.resolve()))
                result["screenshots"]["04_variant_queue_row"] = str(p4.resolve())
            else:
                p4 = shot_dir / "04_variant_queue_row.png"
                result["screenshots"]["04_variant_queue_row"] = shot(page, p4)
        else:
            p4 = shot_dir / "04_variant_queue_row.png"
            result["screenshots"]["04_variant_queue_row"] = shot(page, p4)

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
