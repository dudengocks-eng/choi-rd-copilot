from playwright.sync_api import sync_playwright


HOST = "127.0.0.1"
PORT = 4173


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1600, "height": 1100})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.evaluate(
            """
            localStorage.removeItem('cerako_auth_session_v1');
            sessionStorage.removeItem('cerako_auth_session_v1_mem');
            """
        )
        page.reload(wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(800)

        page.goto(f"http://{HOST}:{PORT}/search.html", wait_until="networkidle")
        mode_labels = page.locator(".mode-switch-row .axis-tab").all_inner_texts()
        print("tab_order_material_ai_composite", mode_labels[:3] == ["원료별 검색", "AI 검색", "복합재 검색"])

        page.click("[data-search-mode='material']")
        page.select_option("[data-search-material-goal]", "lightweight")
        page.wait_for_timeout(400)
        rec_count = page.locator("[data-search-material-recommend] .material-option").count()
        print("material_recommendations_visible", rec_count > 0)
        first_label = page.locator("[data-search-material-recommend] .material-option strong").first.inner_text()
        print("material_label_eng_ko_format", "(" in first_label and ")" in first_label)
        page.locator("[data-search-material-recommend] input[type='checkbox']").first.check()
        page.click("[data-search-material] button[type='submit']")
        page.wait_for_load_state("networkidle")

        print("results_axis_material", "axis=material" in page.url)
        print("results_has_goal_param", "materialGoal=lightweight" in page.url)
        print("results_has_material_ids_param", "materialIds=" in page.url)
        result_card_text = page.locator(".result-list .recipe-card").first.inner_text()
        print("results_card_has_material_basis", "원료 해석(material master)" in result_card_text)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
