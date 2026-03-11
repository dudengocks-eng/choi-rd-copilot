from playwright.sync_api import sync_playwright

BASE_URL = "http://127.0.0.1:4173/results.html"


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1600, "height": 1100})
        page.add_init_script(
            "window.localStorage.setItem('cerako_auth_session_v1', JSON.stringify({ts: Date.now(), email: 'dudengocks@gmail.com'}));"
            "window.localStorage.setItem('cerako_cmp_v5', JSON.stringify([]));"
        )
        page.goto(BASE_URL, wait_until="domcontentloaded")
        for _ in range(20):
            if page.locator(".recipe-card").count() > 0 or page.locator("[data-compare-select]").count() > 0:
                break
            page.wait_for_timeout(300)

        cards = page.locator(".recipe-card")
        checks = page.locator("[data-compare-select]")
        error_screen = page.locator(".ui-error-screen")
        print("recipe-cards:", cards.count())
        print("compare-checks:", checks.count())
        print("ui-error-screen:", error_screen.count())
        count = checks.count()
        if count < 3:
            raise RuntimeError(f"compare checkbox 부족: {count}")

        picked = 0
        for i in range(count):
            if picked >= 3:
                break
            checks.nth(i).click(force=True)
            page.wait_for_timeout(120)
            panel_text = page.locator("#compare-panel").inner_text().strip()
            if "Recipe Compare (" in panel_text:
                try:
                    picked = int(panel_text.split("Recipe Compare (", 1)[1].split(")", 1)[0])
                except Exception:
                    picked = 0

        page.wait_for_timeout(250)
        panel_text = page.locator("#compare-panel").inner_text().strip()
        if "Recipe Compare (3)" not in panel_text:
            raise RuntimeError(f"상단 compare 패널 렌더 실패: {panel_text[:140]}")

        if count >= 4:
            checks.nth(3).click(force=True)
            page.wait_for_timeout(250)
            panel_text = page.locator("#compare-panel").inner_text().strip()
            if "Recipe Compare (3)" not in panel_text:
                raise RuntimeError("4번째 선택 후 3개 제한이 유지되지 않음")

        print("PASS N55 compare engine check")
        browser.close()


if __name__ == "__main__":
    main()
