from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SCREEN_DIR = ROOT / "screenshots"
HOST = "127.0.0.1"
PORT = 4173


def run():
    SCREEN_DIR.mkdir(parents=True, exist_ok=True)
    top_path = SCREEN_DIR / "n23_1_water_top.png"
    ext_path = SCREEN_DIR / "n23_1_water_extended.png"

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(600)

        page.goto(f"http://{HOST}:{PORT}/search.html#mode-material", wait_until="networkidle")
        page.select_option("[data-search-material-goal]", "water_resistance")
        page.wait_for_timeout(900)
        page.screenshot(path=str(top_path), full_page=False)

        summary = page.locator("[data-search-material-recommend] .material-expand-block > summary").first
        if summary.count():
            summary.click()
            page.wait_for_timeout(600)
        page.screenshot(path=str(ext_path), full_page=False)

        context.close()
        browser.close()

    print(top_path)
    print(ext_path)


if __name__ == "__main__":
    run()
