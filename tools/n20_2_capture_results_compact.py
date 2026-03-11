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
        picks = page.locator("[data-search-material-recommend] input[type='checkbox']")
        if picks.count() > 0:
            picks.nth(0).check()
        if picks.count() > 1:
            picks.nth(1).check()
        page.click("[data-search-material] button[type='submit']")
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(500)

        page.screenshot(path=str(SCREEN_DIR / "n20_2_results_top.png"), full_page=False)
        page.mouse.wheel(0, 700)
        page.wait_for_timeout(350)
        page.screenshot(path=str(SCREEN_DIR / "n20_2_results_top5.png"), full_page=False)
        page.mouse.wheel(0, 900)
        page.wait_for_timeout(350)
        page.screenshot(path=str(SCREEN_DIR / "n20_2_results_list.png"), full_page=False)

        context.close()
        browser.close()

    for name in [
        "n20_2_results_top.png",
        "n20_2_results_top5.png",
        "n20_2_results_list.png",
    ]:
        print(SCREEN_DIR / name)


if __name__ == "__main__":
    run()
