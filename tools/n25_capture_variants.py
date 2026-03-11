from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SCREEN_DIR = ROOT / "screenshots"
HOST = "127.0.0.1"
PORT = 4173


def run():
    SCREEN_DIR.mkdir(parents=True, exist_ok=True)
    studio_path = SCREEN_DIR / "n25_additive_variants.png"
    exp_path = SCREEN_DIR / "n25_experiment_variant_prefill.png"
    detail_path = SCREEN_DIR / "n25_detail_variants.png"
    compare_path = SCREEN_DIR / "n25_compare_variants.png"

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
        page.wait_for_timeout(1000)
        page.locator("[data-studio-variant-list]").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=str(studio_path), full_page=False)

        variant_btn = page.locator("[data-studio-variant]").first
        if variant_btn.count():
            variant_btn.click()
            page.wait_for_timeout(1000)
            page.locator("[data-exp-prefill]").scroll_into_view_if_needed()
            page.wait_for_timeout(300)
            page.screenshot(path=str(exp_path), full_page=False)

        page.goto(f"http://{HOST}:{PORT}/detail.html", wait_until="networkidle")
        page.wait_for_timeout(900)
        detail_heading = page.locator("h2", has_text="실험용 배합 후보안 생성")
        if detail_heading.count():
            detail_heading.first.scroll_into_view_if_needed()
            page.wait_for_timeout(300)
        page.screenshot(path=str(detail_path), full_page=False)

        page.goto(f"http://{HOST}:{PORT}/results.html", wait_until="networkidle")
        page.wait_for_timeout(900)
        compare_btns = page.locator("[data-top5-list] [data-compare]")
        if compare_btns.count() >= 2:
            compare_btns.nth(0).click()
            page.wait_for_timeout(180)
            compare_btns.nth(1).click()
            page.wait_for_timeout(180)

        page.goto(f"http://{HOST}:{PORT}/compare.html", wait_until="networkidle")
        page.wait_for_timeout(1000)
        compare_heading = page.locator("h2", has_text="다음 실험안 생성 (보수/균형/공격)")
        if compare_heading.count():
            compare_heading.first.scroll_into_view_if_needed()
            page.wait_for_timeout(300)
        page.screenshot(path=str(compare_path), full_page=False)

        context.close()
        browser.close()

    print(studio_path)
    print(exp_path)
    print(detail_path)
    print(compare_path)


if __name__ == "__main__":
    run()
