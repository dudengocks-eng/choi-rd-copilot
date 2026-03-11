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
        page.wait_for_timeout(500)

        page.goto(f"http://{HOST}:{PORT}/additive-studio.html", wait_until="networkidle")
        page.fill("[data-studio-target-product]", "외장 패널")
        page.check("input[name='studioGoal'][value='내수성']")
        page.click("button[type='submit']")
        page.wait_for_timeout(900)

        studio_text = page.locator("[data-studio-variant-list]").inner_text()
        studio_has_conservative = "보수안" in studio_text
        studio_has_balanced = "균형안" in studio_text
        studio_has_aggressive = "공격안" in studio_text
        studio_has_action = page.locator("[data-studio-variant]").count() >= 1

        if studio_has_action:
            page.locator("[data-studio-variant]").first.click()
            page.wait_for_timeout(1000)
        exp_text = page.content()
        exp_has_block_summary = "후보안 요약" in exp_text
        exp_has_block_change = "변경 포인트" in exp_text
        exp_has_block_benefit = "예상 장점" in exp_text
        exp_has_block_risk = "예상 리스크" in exp_text
        exp_has_split_input = "후보안 변경 포인트" in exp_text and "관찰 포인트" in exp_text

        page.goto(f"http://{HOST}:{PORT}/results.html", wait_until="networkidle")
        page.wait_for_timeout(1000)
        compare_btns = page.locator("[data-top5-list] [data-compare]")
        if compare_btns.count() >= 2:
            compare_btns.nth(0).click()
            page.wait_for_timeout(200)
            compare_btns.nth(1).click()
            page.wait_for_timeout(200)

        page.goto(f"http://{HOST}:{PORT}/detail.html", wait_until="networkidle")
        page.wait_for_timeout(700)
        detail_has_variant_section = "실험용 배합 후보안 생성" in page.content()

        page.goto(f"http://{HOST}:{PORT}/compare.html", wait_until="networkidle")
        page.wait_for_timeout(900)
        compare_has_variant_section = "다음 실험안 생성 (보수/균형/공격)" in page.content()
        compare_has_variant_action = page.locator("[data-compare-variant]").count() >= 1

        print("studio_has_conservative", studio_has_conservative)
        print("studio_has_balanced", studio_has_balanced)
        print("studio_has_aggressive", studio_has_aggressive)
        print("studio_has_action", studio_has_action)
        print("exp_has_block_summary", exp_has_block_summary)
        print("exp_has_block_change", exp_has_block_change)
        print("exp_has_block_benefit", exp_has_block_benefit)
        print("exp_has_block_risk", exp_has_block_risk)
        print("exp_has_split_input", exp_has_split_input)
        print("detail_has_variant_section", detail_has_variant_section)
        print("compare_has_variant_section", compare_has_variant_section)
        print("compare_has_variant_action", compare_has_variant_action)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
