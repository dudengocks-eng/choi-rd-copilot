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
        page.evaluate("localStorage.setItem('experimentDB', JSON.stringify([]));")
        for _ in range(30):
            if page.locator("[data-compare-select]").count() >= 2:
                break
            page.wait_for_timeout(250)

        checks = page.locator("[data-compare-select]")
        if checks.count() < 2:
            raise RuntimeError("compare checkbox가 부족합니다.")
        checks.nth(0).click(force=True)
        checks.nth(1).click(force=True)
        page.wait_for_timeout(300)

        btn = page.locator("#compare-panel .start-exp-btn").first
        if btn.count() < 1:
            raise RuntimeError("compare panel 실험 시작 버튼이 없습니다.")

        page.on("dialog", lambda d: d.accept())
        btn.click(force=True)
        page.wait_for_url("**/experiment-log.html**", timeout=12000)
        page.wait_for_timeout(800)

        logs_json = page.evaluate("localStorage.getItem('experimentDB') || '[]'")
        if logs_json in ("[]", "", None):
            raise RuntimeError("experimentDB 저장 실패")

        # 실험 상태 변경 저장 확인
        status_select = page.locator(".exp-status").first
        if status_select.count() > 0:
            status_select.select_option("success")
            page.wait_for_timeout(250)
            status_after = page.evaluate(
                "(() => { const rows = JSON.parse(localStorage.getItem('experimentDB') || '[]'); return (rows[0] && rows[0].status) || ''; })()"
            )
            if status_after != "success":
                raise RuntimeError("실험 상태 업데이트 저장 실패")

        print("PASS N56 experiment record check")
        browser.close()


if __name__ == "__main__":
    main()
