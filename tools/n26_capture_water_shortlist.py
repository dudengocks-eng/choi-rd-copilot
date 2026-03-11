from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SCREEN_DIR = ROOT / "screenshots"
HOST = "127.0.0.1"
PORT = 4173


def run():
    SCREEN_DIR.mkdir(parents=True, exist_ok=True)
    files = [
        SCREEN_DIR / "n26_water_gold_cards.png",
        SCREEN_DIR / "n26_water_shortlist_gold1.png",
        SCREEN_DIR / "n26_water_shortlist_gold3.png",
        SCREEN_DIR / "n26_water_silver_bronze_counts.png",
    ]

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(500)

        page.goto(f"http://{HOST}:{PORT}/search.html#mode-material", wait_until="networkidle")
        page.select_option("[data-search-material-goal]", "water_resistance")
        page.wait_for_timeout(900)

        page.screenshot(path=str(files[0]), full_page=False)

        cards = page.locator("[data-search-material-recommend] [data-gold-card]")
        if cards.count() > 0:
            cards.nth(0).locator("[data-gold-shortlist-btn]").click()
            page.wait_for_timeout(400)
            page.screenshot(path=str(files[1]), full_page=False)

        if cards.count() > 2:
            cards.nth(2).locator("[data-gold-shortlist-btn]").click()
            page.wait_for_timeout(400)
            page.screenshot(path=str(files[2]), full_page=False)

        summary = page.locator("[data-search-material-recommend] .material-expand-block > summary").first
        if summary.count():
            summary.click()
            page.wait_for_timeout(300)
        page.mouse.wheel(0, 350)
        page.wait_for_timeout(300)
        page.screenshot(path=str(files[3]), full_page=False)

        context.close()
        browser.close()

    for f in files:
        print(f)


if __name__ == "__main__":
    run()
