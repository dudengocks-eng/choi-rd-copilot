from __future__ import annotations

from urllib.parse import parse_qs, urlparse

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173


def goto(page: Page, path: str, wait: int = 900) -> None:
    page.goto(f"http://{HOST}:{PORT}/{path}", wait_until="networkidle")
    page.wait_for_timeout(wait)


def login(page: Page) -> None:
    goto(page, "home.html", 500)
    if page.locator("input[name='password']").count():
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(700)


def open_results_from_search(page: Page, goal_key: str) -> bool:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(200)
    page.select_option("[data-search-material-goal]", goal_key)
    page.wait_for_timeout(1400)
    if not page.locator("[data-gold-card]").count():
        return False
    href = page.locator("[data-gold-card]").first.locator(".gold-card-actions a.ghost-btn").first.get_attribute("href")
    if not href:
        return False
    page.goto(f"http://{HOST}:{PORT}/{href.lstrip('./')}", wait_until="networkidle")
    page.wait_for_timeout(1000)
    return True


def current_session_id(page: Page) -> str:
    q = parse_qs(urlparse(page.url).query)
    return (q.get("sessionId") or [""])[0]


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login(page)

        water_ok = open_results_from_search(page, "water_resistance")
        print("water_results_opened", water_ok)
        if not water_ok:
            context.close()
            browser.close()
            return

        if page.locator("[data-results-primary-start='primary']").count():
            page.locator("[data-results-primary-start='primary']").first.click()
            page.wait_for_timeout(1200)
        print("exp_opened", "experiment-log.html" in (page.url or ""))

        exp_text = page.locator("[data-experiment-root]").inner_text()
        print("section_basic_info", "1) 실험 기본 정보" in exp_text)
        print("section_actual_formula", "2) 실제 배합" in exp_text)
        print("section_change_points", "3) 후보안 변경 포인트" in exp_text)
        print("section_observation", "4) 관찰/결과 기록" in exp_text)
        print("section_next_action", "5) 다음 액션" in exp_text)

        status_value = page.locator("select[name='sessionStatus']").input_value()
        print("status_default_planned", status_value == "planned")

        prefill_ok = bool(page.locator("textarea[name='actualFormulation']").input_value().strip()) and bool(page.locator("textarea[name='variantChangePoint']").input_value().strip())
        print("prefill_loaded", prefill_ok)

        page.select_option("select[name='sessionStatus']", "in_progress")
        page.fill("textarea[name='processMemo']", "N28 진행중 상태 테스트")
        page.fill("textarea[name='nextActionMemo']", "다음 배합 미세 조정 예정")
        page.click("[data-session-save-draft]")
        page.wait_for_timeout(700)

        sid1 = current_session_id(page)
        print("saved_session_id_exists", bool(sid1))

        goto(page, "home.html", 900)
        home_text = page.locator("[data-home-root]").inner_text()
        print("home_recent_has_progress", "진행중" in home_text)
        print("home_recent_has_resume_cta", page.locator("[data-home-logs] a[href*='sessionId=']").count() > 0)

        if sid1:
            page.click(f"[data-home-logs] a[href*='sessionId={sid1}']")
            page.wait_for_timeout(1000)
        restored = "N28 진행중 상태 테스트" in page.locator("textarea[name='processMemo']").input_value()
        print("resume_restored_inputs", restored)

        page.click("[data-session-clone]")
        page.wait_for_timeout(700)
        sid2 = current_session_id(page)
        print("clone_created_new_id", bool(sid2) and sid2 != sid1)

        page.select_option("select[name='sessionStatus']", "done")
        page.fill("textarea[name='nextActionMemo']", "완료 세션 저장")
        page.click("[data-session-save-draft]")
        page.wait_for_timeout(700)
        print("done_status_saved", page.locator("select[name='sessionStatus']").input_value() == "done")

        page.click("[data-session-clone]")
        page.wait_for_timeout(700)
        sid3 = current_session_id(page)
        print("second_clone_new_id", bool(sid3) and sid3 not in {sid1, sid2})

        page.select_option("select[name='sessionStatus']", "paused")
        page.fill("textarea[name='holdReasonMemo']", "원료 수급 지연으로 보류")
        page.click("[data-session-save-draft]")
        page.wait_for_timeout(700)
        print("paused_status_saved", page.locator("select[name='sessionStatus']").input_value() == "paused")

        goto(page, "home.html", 900)
        home_text = page.locator("[data-home-root]").inner_text()
        print("home_has_done_badge", "완료" in home_text)
        print("home_has_paused_badge", "보류" in home_text)

        ids = page.evaluate(
            """
            () => Array.from(document.querySelectorAll('[data-home-logs] a[href*="sessionId="]'))
              .map(a => {
                const href = a.getAttribute('href') || '';
                const q = href.split('?')[1] || '';
                const params = new URLSearchParams(q);
                return params.get('sessionId') || '';
              })
              .filter(Boolean)
            """
        )
        print("home_sorted_latest_first", bool(ids) and ids[0] == sid3)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
