from playwright.sync_api import sync_playwright

RESULTS_URL = "http://127.0.0.1:4173/results.html"


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1700, "height": 1200})
        page.add_init_script(
            "window.localStorage.setItem('cerako_auth_session_v1', JSON.stringify({ts: Date.now(), email: 'dudengocks@gmail.com'}));"
            "window.localStorage.setItem('cerako_cmp_v5', JSON.stringify([]));"
        )
        page.goto(RESULTS_URL, wait_until="domcontentloaded")

        for _ in range(30):
            if page.locator("[data-compare-select]").count() >= 1:
                break
            page.wait_for_timeout(250)

        checks = page.locator("[data-compare-select]")
        if checks.count() < 1:
            raise RuntimeError("compare checkbox가 없습니다.")
        checks.nth(0).click(force=True)
        page.wait_for_timeout(300)

        variant_btn = page.locator("#compare-panel .variant-btn").first
        if variant_btn.count() < 1:
            raise RuntimeError("compare panel variant 버튼이 없습니다.")
        variant_btn.click(force=True)
        page.wait_for_timeout(350)

        panel = page.locator("#variant-panel .variant-panel")
        if panel.count() < 1:
            raise RuntimeError("variant panel이 생성되지 않았습니다.")

        panel_text = panel.inner_text()
        for keyword in ("보수안", "균형안", "공격안"):
            if keyword not in panel_text:
                raise RuntimeError(f"variant 카드 누락: {keyword}")

        rows = page.locator("#variant-panel .variant-table tbody tr").count()
        if rows < 3:
            raise RuntimeError(f"variant table row 부족: {rows}")

        print("PASS N57 variant generator check")
        browser.close()


if __name__ == "__main__":
    main()
