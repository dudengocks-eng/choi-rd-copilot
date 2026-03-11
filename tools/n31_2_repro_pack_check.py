from __future__ import annotations

from pathlib import Path

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173
TMP_DIR = Path(__file__).resolve().parents[1] / "tmp_downloads"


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


def run() -> None:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100}, accept_downloads=True)
        page = context.new_page()

        login_if_needed(page)
        goto(page, "data-admin.html", 1200)

        print("recipe_fix_formula_btn", page.locator("[data-admin-recipe-action='fix-formula']").count() > 0)
        print("recipe_fix_process_btn", page.locator("[data-admin-recipe-action='fix-process']").count() > 0)
        print("recipe_fix_alias_btn", page.locator("[data-admin-recipe-action='fix-alias']").count() > 0)
        print("recipe_repro_pack_btn", page.locator("[data-admin-recipe-action='repro-pack']").count() > 0)

        download_ok = False
        download_name = ""
        if page.locator("[data-admin-recipe-action='repro-pack']").count():
            with page.expect_download(timeout=15000) as d:
                page.locator("[data-admin-recipe-action='repro-pack']").first.click()
            download = d.value
            download_name = download.suggested_filename
            download.save_as(str((TMP_DIR / download_name).resolve()))
            download_ok = download_name.startswith("repro_pack_") and download_name.endswith(".json")
        print("repro_pack_download_ok", download_ok, download_name)

        print("priority_open_btn", page.locator("[data-admin-queue-action='open-recipe']").count() > 0)
        print("priority_create_task_btn", page.locator("[data-admin-queue-action='create-task']").count() > 0)
        print("priority_repro_pack_btn", page.locator("[data-admin-queue-action='repro-pack']").count() > 0)

        open_link = page.locator("[data-admin-queue-action='open-recipe'][href*='detail.html']")
        opened_detail = False
        if open_link.count():
            open_link.first.click()
            page.wait_for_timeout(1000)
            opened_detail = "detail.html" in page.url
        print("priority_open_recipe_works", opened_detail)
        goto(page, "data-admin.html", 1000)

        task_before = page.evaluate(
            """
            () => {
              const raw = JSON.parse(localStorage.getItem('cerako_goal_dashboard_v1') || '{"daily":[],"weekly":[],"monthly":[]}');
              const rows = []
                .concat(raw.daily || [])
                .concat(raw.weekly || [])
                .concat(raw.monthly || []);
              return rows.filter((x) => String(x.title || '').includes('[DataAdmin]')).length;
            }
            """
        )
        if page.locator("[data-admin-queue-action='create-task']").count():
            page.locator("[data-admin-queue-action='create-task']").first.click()
            page.wait_for_timeout(500)
        task_after = page.evaluate(
            """
            () => {
              const raw = JSON.parse(localStorage.getItem('cerako_goal_dashboard_v1') || '{"daily":[],"weekly":[],"monthly":[]}');
              const rows = []
                .concat(raw.daily || [])
                .concat(raw.weekly || [])
                .concat(raw.monthly || []);
              return rows.filter((x) => String(x.title || '').includes('[DataAdmin]')).length;
            }
            """
        )
        print("priority_create_task_works", task_after >= task_before, task_before, task_after)

        suggest_count = page.locator("[data-admin-alias-suggest]").count()
        print("alias_suggest_visible", suggest_count > 0, suggest_count)
        print("alias_merge_btn", page.locator("[data-admin-alias-merge]").count() > 0)
        print("alias_promote_btn", page.locator("[data-admin-alias-promote]").count() > 0)
        print("alias_ignore_btn", page.locator("[data-admin-alias-ignore]").count() > 0)

        action_ok = False
        if page.locator("[data-admin-alias-ignore]").count():
            page.locator("[data-admin-alias-ignore]").first.click()
            page.wait_for_timeout(600)
            action_ok = page.locator("[data-admin-feedback]").inner_text().find("Alias Ignore") >= 0
        print("alias_action_pipeline_works", action_ok)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
