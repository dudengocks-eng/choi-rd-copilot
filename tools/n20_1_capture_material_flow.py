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
        context = browser.new_context(viewport={"width": 1600, "height": 1100})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(900)

        page.goto(f"http://{HOST}:{PORT}/search.html", wait_until="networkidle")
        page.click("[data-search-mode='material']")
        page.select_option("[data-search-material-goal]", "lightweight")
        page.wait_for_timeout(500)
        page.screenshot(path=str(SCREEN_DIR / "n20_1_search_material.png"), full_page=True)

        page.click("[data-search-mode='ai']")
        page.fill("[data-mode-panel='ai'] textarea[name='aiQuery']", "경량성과 단열성을 같이 노린 후보 추천")
        page.wait_for_timeout(400)
        page.screenshot(path=str(SCREEN_DIR / "n20_1_search_ai.png"), full_page=True)

        page.click("[data-search-mode='composite']")
        page.wait_for_timeout(250)
        page.screenshot(path=str(SCREEN_DIR / "n20_1_search_composite.png"), full_page=True)

        page.click("[data-search-mode='material']")
        page.locator("[data-search-material-recommend] input[type='checkbox']").first.check()
        page.click("[data-search-material] button[type='submit']")
        page.wait_for_load_state("networkidle")
        page.screenshot(path=str(SCREEN_DIR / "n20_1_results_material.png"), full_page=True)

        context.close()
        browser.close()

    for name in [
        "n20_1_search_material.png",
        "n20_1_search_ai.png",
        "n20_1_search_composite.png",
        "n20_1_results_material.png",
    ]:
        print(SCREEN_DIR / name)


if __name__ == "__main__":
    run()
