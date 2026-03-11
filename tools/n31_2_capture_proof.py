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
    dl_dir = pack_dir / "downloads"
    shot_dir.mkdir(parents=True, exist_ok=True)
    dl_dir.mkdir(parents=True, exist_ok=True)

    result: dict[str, object] = {
        "timestamp": stamp,
        "pack_dir": str(pack_dir.resolve()),
        "screenshots": {},
        "downloads": [],
    }

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100}, accept_downloads=True)
        page = context.new_page()

        login_if_needed(page)
        goto(page, "data-admin.html", 1200)

        p1 = shot_dir / "01_data_admin_action_buttons.png"
        result["screenshots"]["01_data_admin_action_buttons"] = shot(page, p1)

        if page.locator("[data-admin-recipe-action='repro-pack']").count():
            with page.expect_download(timeout=15000) as d:
                page.locator("[data-admin-recipe-action='repro-pack']").first.click()
            download = d.value
            save_path = dl_dir / download.suggested_filename
            download.save_as(str(save_path.resolve()))
            result["downloads"].append(str(save_path.resolve()))
            page.wait_for_timeout(600)
        p2 = shot_dir / "02_repro_pack_download.png"
        result["screenshots"]["02_repro_pack_download"] = shot(page, p2)

        page.locator("[data-admin-panel='queue']").scroll_into_view_if_needed()
        page.wait_for_timeout(500)
        p3 = shot_dir / "03_priority_queue_action.png"
        result["screenshots"]["03_priority_queue_action"] = shot(page, p3)

        page.locator("[data-admin-panel='alias']").scroll_into_view_if_needed()
        page.wait_for_timeout(700)
        if page.locator("[data-admin-alias-merge]").count():
            page.locator("[data-admin-alias-merge]").first.click()
            page.wait_for_timeout(700)
        p4 = shot_dir / "04_alias_suggest_merge.png"
        result["screenshots"]["04_alias_suggest_merge"] = shot(page, p4)

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
