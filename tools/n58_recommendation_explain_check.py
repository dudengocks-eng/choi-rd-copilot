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

        explain_btn = page.locator("#compare-panel .explain-btn").first
        if explain_btn.count() < 1:
            raise RuntimeError("근거 보기 버튼이 없습니다.")
        explain_btn.click(force=True)
        page.wait_for_timeout(300)

        panel = page.locator("#explain-panel .explain-panel")
        if panel.count() < 1:
            raise RuntimeError("Explain 패널이 생성되지 않았습니다.")

        text = panel.inner_text()
        for label in ("예상 효과", "리스크", "배합 신호"):
            if label not in text:
                raise RuntimeError(f"Explain 섹션 누락: {label}")

        print("PASS N58 recommendation explain check")
        browser.close()


if __name__ == "__main__":
    main()
