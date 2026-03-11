from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SCREEN_DIR = ROOT / "screenshots"
HOST = "127.0.0.1"
PORT = 4173


def run():
    SCREEN_DIR.mkdir(parents=True, exist_ok=True)
    files = [
        SCREEN_DIR / "n24_additive_input.png",
        SCREEN_DIR / "n24_additive_top5.png",
        SCREEN_DIR / "n24_additive_extended.png",
    ]
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(600)

        page.goto(f"http://{HOST}:{PORT}/additive-studio.html", wait_until="networkidle")
        page.wait_for_timeout(300)
        page.screenshot(path=str(files[0]), full_page=False)

        page.fill("[data-studio-target-product]", "난연 단열 패널")
        page.select_option("[data-studio-binder-family]", "alkali_na")
        goals = page.locator('input[name="studioGoal"]')
        if goals.count() > 0:
            goals.nth(1).check()
        if goals.count() > 1:
            goals.nth(3).check()
        if goals.count() > 2:
            goals.nth(7).check()
        page.click("[data-studio-form] button[type='submit']")
        page.wait_for_timeout(700)
        page.screenshot(path=str(files[1]), full_page=False)

        summary = page.locator("[data-studio-group-list] .material-expand-block > summary").first
        if summary.count():
            summary.click()
            page.wait_for_timeout(500)
        page.mouse.wheel(0, 700)
        page.wait_for_timeout(300)
        page.screenshot(path=str(files[2]), full_page=False)

        context.close()
        browser.close()

    for f in files:
        print(f)


if __name__ == "__main__":
    run()
