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

        page.goto(f"http://{HOST}:{PORT}/additive-studio.html", wait_until="networkidle")
        page.wait_for_timeout(350)
        page.screenshot(path=str(SCREEN_DIR / "n22_studio_input.png"), full_page=False)

        page.fill("[data-studio-target-product]", "난연 단열 패널")
        page.select_option("[data-studio-binder-family]", "alkali_na")
        goals = page.locator('input[name="studioGoal"]')
        if goals.count() > 0:
            goals.nth(1).check()
        if goals.count() > 1:
            goals.nth(3).check()
        if goals.count() > 2:
            goals.nth(7).check()
        picks = page.locator('input[name="studioConsidered"]')
        if picks.count() > 0:
            picks.nth(0).check()
        if picks.count() > 1:
            picks.nth(1).check()
        page.click("[data-studio-form] button[type='submit']")
        page.wait_for_timeout(700)
        page.screenshot(path=str(SCREEN_DIR / "n22_studio_top5.png"), full_page=False)

        page.mouse.wheel(0, 850)
        page.wait_for_timeout(350)
        page.screenshot(path=str(SCREEN_DIR / "n22_studio_groups.png"), full_page=False)

        context.close()
        browser.close()

    for name in [
        "n22_studio_input.png",
        "n22_studio_top5.png",
        "n22_studio_groups.png",
    ]:
        print(SCREEN_DIR / name)


if __name__ == "__main__":
    run()
