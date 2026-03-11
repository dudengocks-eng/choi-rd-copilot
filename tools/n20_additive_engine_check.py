from playwright.sync_api import sync_playwright


HOST = "127.0.0.1"
PORT = 4173


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1600, "height": 1100})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(900)

        page.goto(f"http://{HOST}:{PORT}/search.html", wait_until="networkidle")
        page.click("[data-search-mode='material']")
        page.select_option("[data-search-material-goal]", "high_strength")
        page.wait_for_timeout(500)
        print(
            "search_additive_engine_visible",
            page.locator("[data-search-additive-engine] .list-link").count() > 0,
        )

        page.locator("[data-search-material-recommend] input[type='checkbox']").first.check()
        page.click("[data-search-material] button[type='submit']")
        page.wait_for_load_state("networkidle")
        print(
            "results_core_additives_visible",
            page.locator("[data-result-core-additives] .chip").count() > 0,
        )
        print(
            "results_additive_engine_visible",
            page.locator("[data-result-additive-engine] .list-link").count() > 0,
        )
        first_card_text = page.locator(".result-list .recipe-card").first.inner_text()
        print("card_has_additive_line", "핵심 추가 배합물질" in first_card_text)

        page.locator(".result-list .recipe-card .solid-link").first.click()
        page.wait_for_load_state("networkidle")
        detail_text = page.locator("[data-detail-root]").inner_text()
        print("detail_has_additive_importance_slot", "추가 물질 중요성" in detail_text)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
