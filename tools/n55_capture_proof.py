from pathlib import Path
from playwright.sync_api import sync_playwright

BASE_URL = "http://127.0.0.1:4173/results.html"
OUT_DIR = Path("proofpacks/latest/screens")


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1700, "height": 1200})
        page.add_init_script(
            "window.localStorage.setItem('cerako_auth_session_v1', JSON.stringify({ts: Date.now(), email: 'dudengocks@gmail.com'}));"
        )
        page.on("dialog", lambda d: d.dismiss())
        page.goto(BASE_URL, wait_until="domcontentloaded")
        for _ in range(25):
            if page.locator("[data-compare-select]").count() >= 4:
                break
            page.wait_for_timeout(250)

        checks = page.locator("[data-compare-select]")
        for i in range(3):
            checks.nth(i).check(force=True)
        page.wait_for_timeout(300)
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(150)
        page.screenshot(path=str(OUT_DIR / "n55_compare_panel.png"))
        panel = page.locator("#compare-panel")
        if panel.count():
            panel.first.screenshot(path=str(OUT_DIR / "n55_compare_panel_focus.png"))

        checks.nth(3).click(force=True)
        page.wait_for_timeout(300)
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(150)
        page.screenshot(path=str(OUT_DIR / "n55_compare_limit.png"))
        first_card = page.locator(".recipe-card").first
        if first_card.count():
            first_card.screenshot(path=str(OUT_DIR / "n55_compare_card_checkbox.png"))
        browser.close()

    print(f"Saved: {OUT_DIR / 'n55_compare_panel.png'}")
    print(f"Saved: {OUT_DIR / 'n55_compare_panel_focus.png'}")
    print(f"Saved: {OUT_DIR / 'n55_compare_limit.png'}")
    print(f"Saved: {OUT_DIR / 'n55_compare_card_checkbox.png'}")


if __name__ == "__main__":
    main()
