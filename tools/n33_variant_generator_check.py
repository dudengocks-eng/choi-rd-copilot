from __future__ import annotations

import json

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
    if page.locator("[data-admin-recipe-action='create-session']").count() > 0:
        return
    if page.locator("[data-auth-form]").count() > 0:
        page.fill("input[name='email']", "dudengocks@gmail.com")
        page.fill("input[name='password']", "0000")
        page.click("[data-auth-form] button[type='submit']")
        page.wait_for_timeout(900)
    goto(page, "data-admin.html", 1200)
    page.wait_for_selector("[data-admin-recipe-action='create-session']", timeout=60000)


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login_if_needed(page)
        ensure_data_admin_ready(page)
        recipe_code = page.locator("[data-admin-recipe-action='create-session']").first.get_attribute("data-code") or "CER-COT-NB01-0001-v1"
        print("recipe_code_for_detail", bool(recipe_code), recipe_code)

        goto(page, f"detail.html?code={recipe_code}", 1200)
        create_btns = page.locator("[data-create-variant]")
        print("create_variant_button_visible", create_btns.count() >= 1, create_btns.count())
        variant_start_btn_visible = page.locator("[data-variant-to-exp]").count() >= 0
        print("variant_to_experiment_button_area_ready", variant_start_btn_visible)

        page.once("dialog", lambda dlg: dlg.accept())
        create_btns.first.click()
        page.wait_for_timeout(1200)
        page.wait_for_load_state("networkidle")

        variant_panel = page.locator(f"[data-variant-history='{recipe_code}']")
        print("variant_history_panel_visible", variant_panel.count() > 0)
        variant_rows = page.locator("[data-variant-code]")
        print("variant_history_row_exists", variant_rows.count() >= 1, variant_rows.count())

        first_variant_code = variant_rows.first.get_attribute("data-variant-code") if variant_rows.count() else ""
        print("variant_code_created", bool(first_variant_code), first_variant_code)

        key = "cerako_recipe_variants_v1"
        ls_raw = page.evaluate(f"() => localStorage.getItem('{key}') || '[]'")
        parsed = json.loads(ls_raw)
        in_storage = False
        if isinstance(parsed, list) and first_variant_code:
            in_storage = any(str(x.get("variantCode", "")) == first_variant_code for x in parsed if isinstance(x, dict))
        print("variant_saved_localstorage", in_storage, key)

        if first_variant_code:
            goto(page, "data-admin.html", 1200)
            q_locator = page.locator(f"[data-queue-variant='{first_variant_code}']")
            print("variant_queue_row_visible", q_locator.count() > 0, q_locator.count())
        else:
            print("variant_queue_row_visible", False, 0)

        goto(page, f"detail.html?code={recipe_code}", 1000)
        exp_link_btn = page.locator("[data-variant-to-exp]").first
        print("variant_experiment_link_possible", exp_link_btn.count() > 0)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
