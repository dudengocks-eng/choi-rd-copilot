from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SCREEN_DIR = ROOT / "screenshots"
HOST = "127.0.0.1"
PORT = 4173


def setup_studio_form(page):
    page.goto(f"http://{HOST}:{PORT}/additive-studio.html", wait_until="networkidle")
    page.wait_for_timeout(350)
    page.fill("[data-studio-target-product]", "난연 단열 패널")
    page.select_option("[data-studio-binder-family]", "alkali_na")
    goals = page.locator('input[name="studioGoal"]')
    if goals.count() > 0:
        goals.nth(1).check()
    if goals.count() > 1:
        goals.nth(3).check()
    if goals.count() > 2:
        goals.nth(7).check()
    considered = page.locator('input[name="studioConsidered"]')
    if considered.count() > 0:
        considered.nth(0).check()
    if considered.count() > 1:
        considered.nth(1).check()
    page.click("[data-studio-form] button[type='submit']")
    page.wait_for_timeout(700)


def run():
    SCREEN_DIR.mkdir(parents=True, exist_ok=True)
    out = [
        SCREEN_DIR / "n23_1_studio_top5.png",
        SCREEN_DIR / "n23_2_results_bridge.png",
        SCREEN_DIR / "n23_3_compare_context.png",
        SCREEN_DIR / "n23_4_experiment_prefill.png",
        SCREEN_DIR / "n23_5_detail_additives.png",
    ]

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()
        page.on("dialog", lambda d: d.accept())

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(700)

        setup_studio_form(page)
        page.screenshot(path=str(out[0]), full_page=False)

        recipe_view = page.locator("[data-studio-top-list] a:has-text('이 물질이 들어간 레시피 보기')").first
        if recipe_view.count() > 0:
            recipe_view.click()
            page.wait_for_load_state("networkidle")
            page.wait_for_timeout(700)
            page.screenshot(path=str(out[1]), full_page=False)

        setup_studio_form(page)
        cmp_buttons = page.locator("[data-studio-top-list] [data-studio-cmp]")
        if cmp_buttons.count() > 0:
            cmp_buttons.nth(0).click()
            page.wait_for_timeout(250)
        if cmp_buttons.count() > 1:
            cmp_buttons.nth(1).click()
            page.wait_for_timeout(250)
        page.goto(f"http://{HOST}:{PORT}/compare.html", wait_until="networkidle")
        page.wait_for_timeout(700)
        page.screenshot(path=str(out[2]), full_page=False)

        detail_btn = page.locator("[data-compare-root] a:has-text('상세 보기')").first
        if detail_btn.count() > 0:
            detail_btn.click()
            page.wait_for_load_state("networkidle")
            page.wait_for_timeout(700)
            page.screenshot(path=str(out[4]), full_page=False)

        setup_studio_form(page)
        memo_btn = page.locator("[data-studio-top-list] [data-studio-memo]").first
        if memo_btn.count() > 0:
            memo_btn.click()
            page.wait_for_load_state("networkidle")
            page.wait_for_timeout(700)
            page.screenshot(path=str(out[3]), full_page=False)

        context.close()
        browser.close()

    for path in out:
        print(path)


if __name__ == "__main__":
    run()
