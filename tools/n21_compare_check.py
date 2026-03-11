from playwright.sync_api import sync_playwright


HOST = "127.0.0.1"
PORT = 4173


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.evaluate(
            """
            localStorage.removeItem('cerako_auth_session_v1');
            sessionStorage.removeItem('cerako_auth_session_v1_mem');
            localStorage.removeItem('cerako_cmp_v5');
            """
        )
        page.reload(wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(700)

        page.goto(f"http://{HOST}:{PORT}/search.html#mode-material", wait_until="networkidle")
        page.select_option("[data-search-material-goal]", "lightweight")
        page.wait_for_timeout(400)
        page.locator("[data-search-material-recommend] input[type='checkbox']").first.check()
        page.click("[data-search-material] button[type='submit']")
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(450)

        cmp_btns = page.locator("[data-top5-list] [data-compare]")
        if cmp_btns.count() > 0:
            cmp_btns.nth(0).click()
        if cmp_btns.count() > 1:
            cmp_btns.nth(1).click()

        page.goto(f"http://{HOST}:{PORT}/compare.html", wait_until="networkidle")
        root = page.locator("[data-compare-root]").inner_text()
        print("compare_has_pick_box", "최종 선택 보조 박스" in root)
        print("compare_has_primary_alt_caution", ("먼저 해볼 후보 1개" in root and "대안 후보 1개" in root and "주의 후보 1개" in root))
        print("compare_has_next_improvement", "다음 개선 제안" in root)
        print("compare_has_required_fields", ("핵심 추가 배합물질" in root and "추천 순위" in root and "추천 이유" in root and "재현 가능 여부" in root))
        print("compare_has_actions", ("이 레시피로 실험 착수" in root and "즐겨찾기" in root and "상세 보기" in root and "비교 제외" in root))

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
