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
    if page.locator("[data-admin-import-run]").count() > 0:
        return
    if page.locator("[data-auth-form]").count() > 0:
        page.fill("input[name='email']", "dudengocks@gmail.com")
        page.fill("input[name='password']", "0000")
        page.click("[data-auth-form] button[type='submit']", no_wait_after=True)
        page.wait_for_timeout(900)
    goto(page, "data-admin.html", 1200)
    page.wait_for_selector("[data-admin-import-run]", timeout=60000)


def run() -> None:
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    code = "N36-CAP-" + datetime.now().strftime("%H%M%S")
    pack_dir = PROOF_ROOT / stamp
    shot_dir = pack_dir / "screens"
    shot_dir.mkdir(parents=True, exist_ok=True)

    payload = [
        {
            "code": code,
            "title": "N36 Capture Recipe",
            "goal": "경량성",
            "materials": ["Hydrogen Peroxide", "Aluminum Powder"],
            "formula": "Base 95 wt% | Hydrogen Peroxide 3 wt% | Aluminum Powder 2 wt%",
            "process": "Step 1 분말 혼합 | Step 2 액상 혼합 | Step 3 발포 확인 | Step 4 경화",
            "source": "n36-capture",
        },
        {
            "code": "CER-COT-NB01-0001-v1",
            "title": "N36 Capture Update",
            "goal": "내수성",
            "materials": ["PDMS", "Metakaolin"],
            "formula": "Base 98 wt% | PDMS 2 wt%",
            "process": "Step 1 혼합 | Step 2 성형 | Step 3 양생",
            "source": "n36-capture-update",
        },
    ]
    jsonl = "\n".join(json.dumps(row, ensure_ascii=False) for row in payload)

    result: dict[str, object] = {
        "timestamp": stamp,
        "pack_dir": str(pack_dir.resolve()),
        "recipe_code": code,
        "screenshots": {},
    }

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login_if_needed(page)
        ensure_data_admin_ready(page)

        panel = page.locator(".data-admin-import-panel").first
        if panel.count() > 0:
            panel.scroll_into_view_if_needed()
        page.wait_for_timeout(250)
        p1 = shot_dir / "01_import_panel.png"
        if panel.count() > 0:
            panel.screenshot(path=str(p1.resolve()))
        else:
            page.screenshot(path=str(p1.resolve()), full_page=False)
        result["screenshots"]["01_import_panel"] = str(p1.resolve())

        page.set_input_files(
            "[data-admin-import-file]",
            {
                "name": "n36_capture_import.jsonl",
                "mimeType": "application/json",
                "buffer": jsonl.encode("utf-8"),
            },
        )
        page.wait_for_timeout(350)
        p2 = shot_dir / "02_import_file_upload.png"
        if panel.count() > 0:
            panel.screenshot(path=str(p2.resolve()))
        else:
            page.screenshot(path=str(p2.resolve()), full_page=False)
        result["screenshots"]["02_import_file_upload"] = str(p2.resolve())

        page.click("[data-admin-import-run]", no_wait_after=True)
        page.wait_for_timeout(1600)
        summary = page.locator("[data-admin-import-summary]").first
        if summary.count() > 0:
            summary.scroll_into_view_if_needed()
        page.wait_for_timeout(220)
        p3 = shot_dir / "03_import_summary.png"
        if summary.count() > 0:
            summary.screenshot(path=str(p3.resolve()))
        else:
            page.screenshot(path=str(p3.resolve()), full_page=False)
        result["screenshots"]["03_import_summary"] = str(p3.resolve())

        page.fill("[data-admin-search]", code)
        page.wait_for_timeout(750)
        table = page.locator(".data-admin-table-wrap").first
        if table.count() > 0:
            table.scroll_into_view_if_needed()
        page.wait_for_timeout(220)
        p4 = shot_dir / "04_recipe_added.png"
        if table.count() > 0:
            table.screenshot(path=str(p4.resolve()))
        else:
            page.screenshot(path=str(p4.resolve()), full_page=False)
        result["screenshots"]["04_recipe_added"] = str(p4.resolve())

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
