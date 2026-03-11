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
        page.wait_for_timeout(700)
        page.evaluate("localStorage.removeItem('cerako_cmp_v5');")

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
        if cmp_btns.count() > 2:
            cmp_btns.nth(2).click()

        page.goto(f"http://{HOST}:{PORT}/compare.html", wait_until="networkidle")
        page.wait_for_timeout(500)
        page.screenshot(path=str(SCREEN_DIR / "n21_compare_top.png"), full_page=False)
        page.mouse.wheel(0, 650)
        page.wait_for_timeout(350)
        page.screenshot(path=str(SCREEN_DIR / "n21_compare_cards.png"), full_page=False)
        page.mouse.wheel(0, 800)
        page.wait_for_timeout(350)
        page.screenshot(path=str(SCREEN_DIR / "n21_compare_improvement.png"), full_page=False)

        context.close()
        browser.close()

    for name in [
        "n21_compare_top.png",
        "n21_compare_cards.png",
        "n21_compare_improvement.png",
    ]:
        print(SCREEN_DIR / name)


if __name__ == "__main__":
    run()
