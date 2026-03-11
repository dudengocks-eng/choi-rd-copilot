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

        goto(page, "home.html", 1200)
        top_panel = page.locator("[data-home-top-recipes]")
        print("home_top_recipes_panel_visible", top_panel.count() > 0)
        rows = page.locator("[data-home-ranking-row]")
        row_count = rows.count()
        print("home_top10_list_exists", row_count > 0, row_count)
        print("home_top10_list_max_10", row_count <= 10, row_count)
        score_count = page.locator("[data-home-ranking-score]").count()
        print("home_ranking_score_visible", score_count >= 1, score_count)

        sorted_ok = page.evaluate(
            """() => {
              const scores = Array.from(document.querySelectorAll('[data-home-ranking-score]'))
                .map(el => parseFloat((el.getAttribute('data-home-ranking-score') || el.textContent || '0').trim()))
                .filter(v => Number.isFinite(v));
              if (!scores.length) return false;
              for (let i = 1; i < scores.length; i += 1) {
                if (scores[i] > scores[i - 1] + 1e-6) return false;
              }
              return true;
            }"""
        )
        print("home_ranking_sorted_desc", bool(sorted_ok))

        ensure_data_admin_ready(page)
        header_ok = page.evaluate(
            """() => Array.from(document.querySelectorAll('table.data-admin-table thead th'))
                .some(th => (th.textContent || '').toLowerCase().includes('ranking score'));"""
        )
        print("data_admin_ranking_header_visible", bool(header_ok))
        rank_cells = page.locator("[data-ranking-score]")
        print("data_admin_ranking_score_cells", rank_cells.count() >= 1, rank_cells.count())

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
