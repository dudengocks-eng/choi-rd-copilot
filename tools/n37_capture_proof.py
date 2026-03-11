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
    page.click("[data-auth-form] button[type='submit']", no_wait_after=True)
    page.wait_for_timeout(900)
    if page.locator("[data-auth-change-form]").count() and page.locator("[data-auth-change-form]").is_visible():
        page.fill("[data-auth-change-form] input[name='newPassword']", "0000")
        page.fill("[data-auth-change-form] input[name='confirmPassword']", "0000")
        page.click("[data-auth-change-form] button[type='submit']", no_wait_after=True)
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


def run_import(page: Page, payload_rows: list[dict], file_name: str) -> None:
    if page.locator("[data-admin-import-file]").count() == 0:
        ensure_data_admin_ready(page)
    jsonl = "\n".join(json.dumps(row, ensure_ascii=False) for row in payload_rows)
    page.set_input_files(
        "[data-admin-import-file]",
        {
            "name": file_name,
            "mimeType": "application/json",
            "buffer": jsonl.encode("utf-8"),
        },
    )
    page.wait_for_timeout(300)
    page.click("[data-admin-import-run]", no_wait_after=True)
    page.wait_for_timeout(1600)


def run() -> None:
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    code = "N37-CAP-" + datetime.now().strftime("%H%M%S")
    pack_dir = PROOF_ROOT / stamp
    shot_dir = pack_dir / "screens"
    shot_dir.mkdir(parents=True, exist_ok=True)

    payload = [
        {
            "code": code,
            "title": "N37 Capture Flexible Fiber Board",
            "goal": "유연성",
            "materials": ["Metakaolin", "Sodium Silicate", "PVA fiber"],
            "formula": "Metakaolin 56 wt% | Sand 32 wt% | Water 10 wt% | PVA fiber 2 wt%",
            "process": "Step 1 원료 혼합 | Step 2 슬러리 제조 | Step 3 성형 | Step 4 양생",
            "source": "NotebookLM",
            "notebookName": "NB37_capture",
        }
    ]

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
        run_import(page, payload, "n37_capture.jsonl")

        history_wrap = page.locator(".data-admin-import-history-panel .data-admin-table-wrap").first
        if history_wrap.count() > 0:
            history_wrap.scroll_into_view_if_needed()
            page.wait_for_timeout(250)
        p1 = shot_dir / "01_import_history.png"
        if history_wrap.count() > 0:
            history_wrap.screenshot(path=str(p1.resolve()))
        else:
            page.screenshot(path=str(p1.resolve()), full_page=False)
        result["screenshots"]["01_import_history"] = str(p1.resolve())

        page.fill("[data-admin-search]", code)
        page.wait_for_timeout(700)
        meta_chip = page.locator(f"[data-admin-recipe-meta='{code}']").first
        if meta_chip.count() > 0:
            meta_chip.scroll_into_view_if_needed()
            page.wait_for_timeout(220)
        p2 = shot_dir / "02_recipe_meta.png"
        if meta_chip.count() > 0:
            meta_chip.screenshot(path=str(p2.resolve()))
        else:
            page.screenshot(path=str(p2.resolve()), full_page=False)
        result["screenshots"]["02_recipe_meta"] = str(p2.resolve())

        goto(page, f"detail.html?code={code}", 1200)
        prov_block = page.locator(f"[data-provenance-source='{code}']").first
        if prov_block.count() > 0:
            prov_block.scroll_into_view_if_needed()
            page.wait_for_timeout(250)
        p3 = shot_dir / "03_recipe_provenance.png"
        if prov_block.count() > 0:
            page.screenshot(path=str(p3.resolve()), full_page=False)
        else:
            page.screenshot(path=str(p3.resolve()), full_page=False)
        result["screenshots"]["03_recipe_provenance"] = str(p3.resolve())

        goto(page, "data/recipes_import_store.json", 900)
        p4 = shot_dir / "04_store_file.png"
        page.screenshot(path=str(p4.resolve()), full_page=True)
        result["screenshots"]["04_store_file"] = str(p4.resolve())

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
