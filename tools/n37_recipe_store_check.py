from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173
ROOT = Path(__file__).resolve().parents[2]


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
    page.wait_for_timeout(350)
    page.click("[data-admin-import-run]", no_wait_after=True)
    page.wait_for_timeout(1600)


def run() -> None:
    ts = datetime.now().strftime("%H%M%S")
    code_a = f"N37-STORE-{ts}"
    code_b = f"N37-STORE-{ts}-ALT"
    store_file = ROOT / "ui_mvp" / "data" / "recipes_import_store.json"

    payload_first = [
        {
            "code": code_a,
            "title": "N37 Flexible Fiber Composite",
            "goal": "유연성",
            "materials": ["Metakaolin", "Sodium Silicate", "PVA fiber"],
            "formula": "Metakaolin 58 wt% | Sand 30 wt% | Water 10 wt% | PVA fiber 2 wt%",
            "process": "Step 1 원료 혼합 | Step 2 슬러리 준비 | Step 3 성형 | Step 4 양생",
            "source": "NotebookLM",
            "notebookName": "NB37_demo",
        }
    ]
    payload_similarity_update = [
        {
            "code": code_b,
            "title": "N37 Flexible Fiber Composite",
            "goal": "유연성",
            "materials": ["Metakaolin", "Sodium Silicate", "PVA fiber"],
            "formula": "Metakaolin 57 wt% | Sand 30 wt% | Water 10 wt% | PVA fiber 3 wt%",
            "process": "Step 1 원료 혼합 | Step 2 슬러리 준비 | Step 3 성형 | Step 4 양생",
            "source": "NotebookLM",
            "notebookName": "NB37_demo",
        }
    ]

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login_if_needed(page)
        ensure_data_admin_ready(page)

        run_import(page, payload_first, "n37_first.jsonl")
        run_import(page, payload_similarity_update, "n37_similarity_update.jsonl")

        summary_text = page.locator("[data-admin-import-summary]").first.inner_text() if page.locator("[data-admin-import-summary]").count() else ""
        history_row_count = page.locator("[data-admin-import-history-row]").count()
        print("import_summary_visible", bool(summary_text.strip()))
        print("import_history_rows", history_row_count >= 1, history_row_count)

        page.fill("[data-admin-search]", code_a)
        page.wait_for_timeout(700)
        row_visible = page.locator(f"text={code_a}").count() > 0
        print("recipe_saved_in_table", row_visible, code_a)

        store_eval = page.evaluate(
            f"""() => {{
              const raw = localStorage.getItem('cerako_recipe_store_v1');
              if (!raw) return {{exists:false, recipeFound:false, metaOk:false, altCodeExists:false, historyCount:0}};
              let parsed = null;
              try {{ parsed = JSON.parse(raw); }} catch (_e) {{ return {{exists:true, recipeFound:false, metaOk:false, altCodeExists:false, historyCount:0}}; }}
              const recipes = Array.isArray(parsed && parsed.recipes) ? parsed.recipes : [];
              const history = Array.isArray(parsed && parsed.history) ? parsed.history : [];
              const target = recipes.find(r => String((r && r.code) || '') === {json.dumps(code_a)});
              const alt = recipes.find(r => String((r && r.code) || '') === {json.dumps(code_b)});
              const meta = target && target.meta ? target.meta : null;
              const metaOk = !!(meta && meta.binder_type && meta.activator_type && Object.prototype.hasOwnProperty.call(meta, 'fiber_present') && meta.estimated_class);
              return {{exists:true, recipeFound:!!target, metaOk, altCodeExists:!!alt, historyCount:history.length}};
            }}"""
        )
        print("persistent_store_exists", bool(store_eval.get("exists")))
        print("persistent_recipe_saved", bool(store_eval.get("recipeFound")))
        print("meta_generated", bool(store_eval.get("metaOk")))
        print("history_logged_in_store", int(store_eval.get("historyCount", 0)) >= 1, int(store_eval.get("historyCount", 0)))
        print("similarity_duplicate_resolved", not bool(store_eval.get("altCodeExists")))

        goto(page, f"detail.html?code={code_a}", 1200)
        prov_source_visible = page.locator(f"[data-provenance-source='{code_a}']").count() > 0
        prov_imported_visible = page.locator(f"[data-provenance-imported='{code_a}']").count() > 0
        prov_notebook_visible = page.locator(f"[data-provenance-notebook='{code_a}']").count() > 0
        print("detail_provenance_source_visible", prov_source_visible)
        print("detail_provenance_imported_visible", prov_imported_visible)
        print("detail_provenance_notebook_visible", prov_notebook_visible)

        goto(page, "home.html", 1200)
        home_source_chip = page.locator("[data-home-recent] .source-chip").count() > 0
        print("home_provenance_chip_visible", home_source_chip)

        print("store_file_exists", store_file.exists(), str(store_file))

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
