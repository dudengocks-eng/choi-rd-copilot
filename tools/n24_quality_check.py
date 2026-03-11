from playwright.sync_api import sync_playwright


HOST = "127.0.0.1"
PORT = 4173


def prepare_studio(page):
    page.goto(f"http://{HOST}:{PORT}/additive-studio.html", wait_until="networkidle")
    page.fill("[data-studio-target-product]", "난연 단열 패널")
    page.select_option("[data-studio-binder-family]", "alkali_na")
    goals = page.locator('input[name="studioGoal"]')
    if goals.count() > 0:
        goals.nth(1).check()
    if goals.count() > 1:
        goals.nth(3).check()
    if goals.count() > 2:
        goals.nth(7).check()
    page.click("[data-studio-form] button[type='submit']")
    page.wait_for_timeout(700)


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1700, "height": 1100})
        page = context.new_page()
        page.on("dialog", lambda d: d.accept())

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(500)

        prepare_studio(page)
        studio = page.locator("[data-additive-studio-root]").inner_text()
        print("studio_top_has_why", "왜 맞는지" in studio)
        print("studio_top_has_avoid", "언제 피해야 하는지" in studio)
        print("studio_top_has_binder", "바인더/활성화제 적합" in studio)
        print("studio_top_has_range", "일반 배합 범위" in studio)
        print("studio_top_has_difficulty", "실험 시작 난이도" in studio)
        print("studio_top_has_hint", "실험 적용 힌트" in studio)
        print("studio_has_expanded_B", "B. 대체/보조/확장 후보 보기" in studio)

        # Compare page
        cmp_btns = page.locator("[data-studio-top-list] [data-studio-cmp]")
        if cmp_btns.count() > 0:
            cmp_btns.nth(0).click()
        if cmp_btns.count() > 1:
            cmp_btns.nth(1).click()
        page.goto(f"http://{HOST}:{PORT}/compare.html", wait_until="networkidle")
        compare_text = page.locator("[data-compare-root]").inner_text()
        print("compare_priority_heading", "다음 개선 제안 (우선순위)" in compare_text)

        # Detail page
        page.goto(f"http://{HOST}:{PORT}/detail.html", wait_until="networkidle")
        detail_text = page.locator("[data-detail-root]").inner_text()
        print("detail_additive_guide", "실험 적용 가이드 (추가 물질)" in detail_text)
        print("detail_has_increase", "다음 실험에서 늘려볼 후보" in detail_text)
        print("detail_has_decrease", "다음 실험에서 줄여볼 후보" in detail_text)
        print("detail_has_cautious", "보수적으로 시작해야 하는 물질" in detail_text)

        # Experiment page through studio memo
        prepare_studio(page)
        memo = page.locator("[data-studio-top-list] [data-studio-memo]").first
        if memo.count():
            memo.click()
            page.wait_for_load_state("networkidle")
        exp_text = page.locator("[data-experiment-root]").inner_text()
        print("exp_has_difficulty", "실험 시작 난이도" in exp_text)
        print("exp_has_key_additives", "핵심 추가 물질" in exp_text)
        print("exp_has_increase", "늘려볼 후보" in exp_text)
        print("exp_has_cautious", "보수 시작 후보" in exp_text)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
