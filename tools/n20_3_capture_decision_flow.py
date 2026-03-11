from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SCREEN_DIR = ROOT / "screenshots"
HOST = "127.0.0.1"
PORT = 4173


def run():
    SCREEN_DIR.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(800)

        page.goto(f"http://{HOST}:{PORT}/search.html#mode-material", wait_until="networkidle")
        page.select_option("[data-search-material-goal]", "lightweight")
        page.wait_for_timeout(400)
        checks = page.locator("[data-search-material-recommend] input[type='checkbox']")
        if checks.count() > 0:
            checks.nth(0).check()
        page.click("[data-search-material] button[type='submit']")
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(500)
        page.screenshot(path=str(SCREEN_DIR / "n20_3_flow_results.png"), full_page=False)

        page.locator("[data-top5-list] .recipe-card .solid-link").first.click()
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(400)
        page.screenshot(path=str(SCREEN_DIR / "n20_3_flow_detail.png"), full_page=False)

        page.locator("[data-exp-start-detail]").first.click()
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(450)
        page.screenshot(path=str(SCREEN_DIR / "n20_3_flow_experiment.png"), full_page=False)

        context.close()
        browser.close()

    for name in [
        "n20_3_flow_results.png",
        "n20_3_flow_detail.png",
        "n20_3_flow_experiment.png",
    ]:
        print(SCREEN_DIR / name)


if __name__ == "__main__":
    run()
