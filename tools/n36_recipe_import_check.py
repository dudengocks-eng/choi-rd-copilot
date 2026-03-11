from __future__ import annotations

import json
from datetime import datetime

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173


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
    ts = datetime.now().strftime("%H%M%S")
    new_code = f"N36-IMPORTED-{ts}"
    payload = [
        {
            "code": new_code,
            "title": "N36 Imported Demo Recipe",
            "goal": "내수성",
            "materials": ["PDMS", "Silane", "Metakaolin"],
            "formula": "Metakaolin 55 wt% | Sand 30 wt% | Water 13 wt% | PDMS 2 wt%",
            "process": "Step 1 원료 건식 혼합 | Step 2 물과 함께 혼합 | Step 3 PDMS 투입 후 5분 교반 | Step 4 60C 건조 24h",
            "source": "n36-check",
        },
        {
            "code": "CER-COT-NB01-0001-v1",
            "title": "N36 Update Probe",
            "goal": "유연성",
            "materials": ["Polyvinyl Alcohol", "Metakaolin"],
            "formula": "Base 97 wt% | PVA 3 wt%",
            "process": "Step 1 분말 혼합 | Step 2 액상 투입 | Step 3 양생",
            "source": "n36-check-update",
        },
    ]
    jsonl = "\n".join(json.dumps(row, ensure_ascii=False) for row in payload)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login_if_needed(page)
        ensure_data_admin_ready(page)

        panel_exists = page.locator("[data-admin-import-run]").count() > 0 and page.locator("[data-admin-import-file]").count() > 0
        print("import_panel_visible", panel_exists)

        page.set_input_files(
            "[data-admin-import-file]",
            {
                "name": "n36_import_check.jsonl",
                "mimeType": "application/json",
                "buffer": jsonl.encode("utf-8"),
            },
        )
        page.wait_for_timeout(350)
        page.click("[data-admin-import-run]", no_wait_after=True)
        page.wait_for_timeout(1500)

        feedback_text = page.locator("[data-admin-feedback]").first.inner_text() if page.locator("[data-admin-feedback]").count() else ""
        summary_text = page.locator("[data-admin-import-summary]").first.inner_text() if page.locator("[data-admin-import-summary]").count() else ""
        print("import_feedback_done", "Import 완료" in feedback_text, feedback_text)
        print("import_summary_visible", bool(summary_text.strip()))
        print("import_summary_has_counts", all(k in summary_text for k in ["imported", "updated", "skipped"]), summary_text)

        page.fill("[data-admin-search]", new_code)
        page.wait_for_timeout(700)
        row_exists = page.locator("[data-admin-recipe-table] tr").count() > 0 and page.locator(f"text={new_code}").count() > 0
        print("imported_recipe_row_visible", row_exists, new_code)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
