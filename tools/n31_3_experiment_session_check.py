from __future__ import annotations

from urllib.parse import parse_qs, urlparse

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173


def goto(page: Page, path: str, wait: int = 900) -> None:
    page.goto(f"http://{HOST}:{PORT}/{path}", wait_until="networkidle")
    page.wait_for_timeout(wait)


def login_if_needed(page: Page) -> None:
    goto(page, "home.html", 700)
    if page.locator("[data-auth-form]").count() == 0:
        return
    page.fill("input[name='email']", "dudengocks@gmail.com")
    page.fill("input[name='password']", "0000")
    page.click("[data-auth-form] button[type='submit']")
    page.wait_for_timeout(900)
    if page.locator("[data-auth-change-form]").count() and page.locator("[data-auth-change-form]").is_visible():
        page.fill("[data-auth-change-form] input[name='newPassword']", "0000")
        page.fill("[data-auth-change-form] input[name='confirmPassword']", "0000")
        page.click("[data-auth-change-form] button[type='submit']")
        page.wait_for_timeout(900)


def qs(url: str, key: str) -> str:
    q = parse_qs(urlparse(url).query)
    return (q.get(key) or [""])[0]


def click_record_result(page: Page, selector: str, result: str, notes: str, operator: str) -> None:
    page.evaluate(
        """(payload) => {
          const queue = [payload.result, payload.notes, payload.operator];
          window.prompt = function () { return queue.length ? String(queue.shift()) : ""; };
        }""",
        {"result": result, "notes": notes, "operator": operator},
    )
    page.eval_on_selector(selector, "el => el.click()")


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100}, accept_downloads=True)
        page = context.new_page()

        login_if_needed(page)
        goto(page, "data-admin.html", 1200)

        print("create_session_btn_visible", page.locator("[data-admin-recipe-action='create-session']").count() > 0)
        first_btn = page.locator("[data-admin-recipe-action='create-session']").first
        recipe_code = first_btn.get_attribute("data-code") or ""
        print("recipe_code_found", bool(recipe_code), recipe_code)

        meta_before = page.evaluate(
            """(code) => {
              const m = JSON.parse(localStorage.getItem('dataAdminRecipeMeta') || '{}');
              const row = m[code] || {};
              return { status: String(row.qualityStatus || ''), gaps: Array.isArray(row.reproGap) ? row.reproGap : [] };
            }""",
            recipe_code,
        )
        order = {"blocked": 0, "weak": 1, "partial": 2, "ready": 3}
        before_status = str(meta_before.get("status") or "partial")
        before_rank = order.get(before_status, 2)

        first_btn.click()
        page.wait_for_timeout(1400)
        print("redirect_experiment_log", "experiment-log.html" in page.url)

        session_id = qs(page.url, "sessionId")
        print("session_id_exists", bool(session_id), session_id)

        in_legacy = page.evaluate(
            """(sid) => {
              const rows = JSON.parse(localStorage.getItem('experimentSessions') || '[]');
              return rows.some((x) => String(x.sessionId || '') === String(sid || ''));
            }""",
            session_id,
        )
        print("localstorage_experimentSessions_saved", in_legacy)

        row_visible = page.locator(f"[data-exp-session-table] tr:has-text('{session_id}')").count() > 0
        print("session_table_row_visible", row_visible)

        click_record_result(
            page,
            f"[data-exp-record-result='{session_id}']",
            "success",
            "N31.3 success result note",
            "operator_n31",
        )
        page.wait_for_timeout(1200)

        stored = page.evaluate(
            """(sid) => {
              const rows = JSON.parse(localStorage.getItem('cerako_exp_sessions_v1') || '[]');
              return rows.find((x) => String(x.sessionId || '') === String(sid || '')) || null;
            }""",
            session_id,
        )
        print("record_result_success_saved", bool(stored))
        print("record_result_status_done", bool(stored) and stored.get("status") == "done")
        print("record_result_resultStatus_success", bool(stored) and stored.get("resultStatus") == "success")
        print("record_result_operator_saved", bool(stored) and stored.get("operator") == "operator_n31")

        meta_after = page.evaluate(
            """(code) => {
              const m = JSON.parse(localStorage.getItem('dataAdminRecipeMeta') || '{}');
              const row = m[code] || {};
              return {
                status: String(row.qualityStatus || ''),
                lastResult: String(row.lastExperimentResult || ''),
                reason: Array.isArray(row.qualityReason) ? row.qualityReason : [],
              };
            }""",
            recipe_code,
        )
        after_status = str(meta_after.get("status") or "partial")
        after_rank = order.get(after_status, 2)
        print("quality_last_result_success", meta_after.get("lastResult") == "success")
        print("quality_status_improved_or_equal", after_rank >= before_rank, before_status, after_status)

        # fail path check
        goto(page, "data-admin.html", 1000)
        page.locator("[data-admin-recipe-action='create-session']").first.click()
        page.wait_for_timeout(1200)
        fail_sid = qs(page.url, "sessionId")
        click_record_result(
            page,
            f"[data-exp-record-result='{fail_sid}']",
            "fail",
            "N31.3 fail result note",
            "operator_n31_fail",
        )
        page.wait_for_timeout(1200)
        fail_stored = page.evaluate(
            """(sid) => {
              const rows = JSON.parse(localStorage.getItem('cerako_exp_sessions_v1') || '[]');
              return rows.find((x) => String(x.sessionId || '') === String(sid || '')) || null;
            }""",
            fail_sid,
        )
        print("record_result_fail_saved", bool(fail_stored))
        print("record_result_fail_status_paused", bool(fail_stored) and fail_stored.get("status") == "paused")
        print("record_result_fail_resultStatus", bool(fail_stored) and fail_stored.get("resultStatus") == "fail")

        meta_fail = page.evaluate(
            """(code) => {
              const m = JSON.parse(localStorage.getItem('dataAdminRecipeMeta') || '{}');
              const row = m[code] || {};
              return {
                lastResult: String(row.lastExperimentResult || ''),
                hasFailReason: Array.isArray(row.qualityReason) && row.qualityReason.some((x) => String(x).includes('실험 실패')),
              };
            }""",
            recipe_code,
        )
        print("quality_last_result_fail", meta_fail.get("lastResult") == "fail")
        print("quality_fail_reason_kept", bool(meta_fail.get("hasFailReason")))

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
