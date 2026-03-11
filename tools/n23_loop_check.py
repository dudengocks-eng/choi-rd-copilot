from playwright.sync_api import sync_playwright


HOST = "127.0.0.1"
PORT = 4173


def setup_studio(page):
    page.goto(f"http://{HOST}:{PORT}/additive-studio.html", wait_until="networkidle")
    page.fill("[data-studio-target-product]", "난연 단열 패널")
    page.select_option("[data-studio-binder-family]", "alkali_na")
    goals = page.locator('input[name="studioGoal"]')
    if goals.count() > 0:
        goals.nth(1).check()
    if goals.count() > 1:
        goals.nth(3).check()
    page.click("[data-studio-form] button[type='submit']")
    page.wait_for_timeout(700)


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1600, "height": 1000})
        page = context.new_page()
        page.on("dialog", lambda d: d.accept())

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(500)

        setup_studio(page)
        page.locator("[data-studio-top-list] a:has-text('이 물질이 들어간 레시피 보기')").first.click()
        page.wait_for_load_state("networkidle")
        body = page.locator("[data-results-root]").inner_text()
        print("results_bridge_visible", "Additive Studio -> Results 연결" in body)
        print("results_related_count_visible", "관련 레시피 수" in body)
        print("results_top_visible", "즉시 노출 Top 결과" in body)

        setup_studio(page)
        cmp_buttons = page.locator("[data-studio-top-list] [data-studio-cmp]")
        if cmp_buttons.count() > 0:
            cmp_buttons.nth(0).click()
        if cmp_buttons.count() > 1:
            cmp_buttons.nth(1).click()
        page.goto(f"http://{HOST}:{PORT}/compare.html", wait_until="networkidle")
        compare_text = page.locator("[data-compare-root]").inner_text()
        print("compare_context_visible", "유입 컨텍스트" in compare_text)
        print("compare_additive_diff_visible", "후보별 핵심 추가 배합물질 차이" in compare_text)
        print("compare_contributor_visible", "성능 차이 기여 가능성이 높은 추가 물질" in compare_text)

        page.goto(f"http://{HOST}:{PORT}/detail.html", wait_until="networkidle")
        detail_text = page.locator("[data-detail-root]").inner_text()
        print("detail_related_section_visible", "관련 추가 배합물질 제안" in detail_text)
        print("detail_upgrade_section_visible", "레시피 업그레이드용 추가 물질" in detail_text)

        setup_studio(page)
        page.locator("[data-studio-top-list] [data-studio-memo]").first.click()
        page.wait_for_load_state("networkidle")
        exp_text = page.locator("[data-experiment-root]").inner_text()
        print("exp_prefill_material", "추가 배합물질:" in exp_text)
        print("exp_prefill_role", "역할:" in exp_text)
        print("exp_prefill_expected", "예상 변화:" in exp_text)
        print("exp_prefill_risk", "리스크:" in exp_text)
        print("exp_prefill_alternative", "대체 물질:" in exp_text)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
