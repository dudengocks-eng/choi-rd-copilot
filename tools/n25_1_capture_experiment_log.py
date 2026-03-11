from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SCREEN_DIR = ROOT / "screenshots"
HOST = "127.0.0.1"
PORT = 4173


def run():
    SCREEN_DIR.mkdir(parents=True, exist_ok=True)
    exp_additive_path = SCREEN_DIR / "n25_1_experiment_additive_variant.png"
    exp_detail_path = SCREEN_DIR / "n25_1_experiment_detail_variant.png"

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
        if page.locator("[data-studio-variant]").count():
            page.locator("[data-studio-variant]").first.click()
            page.wait_for_timeout(1000)
        page.locator("[data-exp-prefill]").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=str(exp_additive_path), full_page=False)

        page.goto(f"http://{HOST}:{PORT}/detail.html", wait_until="networkidle")
        page.wait_for_timeout(900)
        if page.locator("[data-detail-variant]").count():
            page.locator("[data-detail-variant]").first.click()
            page.wait_for_timeout(1000)
        page.locator("[name='variantChangePoint']").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=str(exp_detail_path), full_page=False)

        context.close()
        browser.close()

    print(exp_additive_path)
    print(exp_detail_path)


if __name__ == "__main__":
    run()
