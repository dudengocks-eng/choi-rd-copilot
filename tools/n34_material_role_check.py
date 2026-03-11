from __future__ import annotations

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
        role_panel = page.locator(f"[data-material-role-panel='{recipe_code}']")
        print("material_roles_panel_visible", role_panel.count() > 0)

        role_rows = page.locator("[data-material-role-row]")
        print("role_inference_row_exists", role_rows.count() >= 1, role_rows.count())

        material_cell_ok = page.locator("[data-role-material]").count() >= 1
        role_cell_ok = page.locator("[data-role-name]").count() >= 1
        confidence_cell_ok = page.locator("[data-role-confidence]").count() >= 1
        print("role_material_field_visible", material_cell_ok)
        print("role_name_field_visible", role_cell_ok)
        print("role_confidence_field_visible", confidence_cell_ok)

        confidence_pct_ok = page.evaluate(
            """() => Array.from(document.querySelectorAll('[data-role-confidence]'))
            .some((el) => /\\d+%/.test((el.textContent || '').trim()));"""
        )
        print("role_confidence_format_percent", bool(confidence_pct_ok))

        role_based_reco = page.locator("[data-role-based='true']")
        role_demand = page.locator("[data-role-demand-line]")
        recommend_role = page.locator("[data-recommend-role]")
        print("role_based_recommendation_root", role_based_reco.count() > 0)
        print("role_demand_line_visible", role_demand.count() > 0)
        print("recommendation_role_chip_visible", recommend_role.count() >= 1, recommend_role.count())

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
