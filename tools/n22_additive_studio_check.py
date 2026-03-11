from playwright.sync_api import sync_playwright


HOST = "127.0.0.1"
PORT = 4173


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(700)

        page.goto(f"http://{HOST}:{PORT}/additive-studio.html", wait_until="networkidle")
        page.fill("[data-studio-target-product]", "단열 패널")
        page.select_option("[data-studio-binder-family]", "alkali_na")
        goals = page.locator('input[name="studioGoal"]')
        if goals.count() > 0:
            goals.nth(1).check()
        if goals.count() > 1:
            goals.nth(7).check()
        considered = page.locator('input[name="studioConsidered"]')
        if considered.count() > 0:
            considered.nth(0).check()
        page.click("[data-studio-form] button[type='submit']")
        page.wait_for_timeout(700)

        body = page.locator("[data-additive-studio-root]").inner_text()
        print("studio_top5_visible", "추천 추가 배합물질 Top 5" in body)
        print("studio_has_role_expected_risk", ("역할" in body and "예상 물성 변화" in body and "예상 리스크" in body))
        print("studio_has_alternative_material", "대체 물질" in body)
        print("studio_has_recipe_link_action", "이 물질이 들어간 레시피 보기" in body)
        print("studio_has_compare_action", "비교 후보에 추가" in body)
        print("studio_has_memo_action", "실험 메모로 가져가기" in body)
        print("studio_has_group_types", ("발포/경량화용" in body and "표면/코팅/개질용" in body and "섬유보강용" in body))

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
