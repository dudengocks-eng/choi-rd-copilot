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


def ensure_data_admin_ready(page: Page) -> None:
    goto(page, "data-admin.html", 1000)
    if page.locator("[data-admin-recipe-action='create-session']").count() > 0:
        return
    if page.locator("[data-auth-form]").count() > 0:
        page.fill("input[name='email']", "dudengocks@gmail.com")
        page.fill("input[name='password']", "0000")
        page.click("[data-auth-form] button[type='submit']")
        page.wait_for_timeout(900)
    goto(page, "data-admin.html", 1200)
    page.wait_for_selector("[data-admin-recipe-action='create-session']", timeout=60000)


def qs(url: str, key: str) -> str:
    return (parse_qs(urlparse(url).query).get(key) or [""])[0]


def click_record_result(page: Page, session_id: str, result: str, note: str, operator: str) -> None:
    selector = f"[data-exp-record-result='{session_id}']"
    page.evaluate(
        """(payload) => {
          const queue = [payload.result, payload.note, payload.operator];
          window.prompt = function () { return queue.length ? String(queue.shift()) : ""; };
        }""",
        {"result": result, "note": note, "operator": operator},
    )
    page.eval_on_selector(selector, "el => el.click()")
    page.wait_for_timeout(900)


def create_session_and_record(page: Page, recipe_code: str, result: str) -> str:
    ensure_data_admin_ready(page)
    if page.locator("[data-admin-search]").count():
        page.fill("[data-admin-search]", recipe_code)
        page.wait_for_timeout(700)
    btn = page.locator("[data-admin-recipe-action='create-session']").first
    btn.scroll_into_view_if_needed()
    btn.click(timeout=20000)
    page.wait_for_timeout(1200)
    sid = qs(page.url, "sessionId")
    click_record_result(page, sid, result, f"N31.4 {result} note", f"n31_4_{result}")
    return sid


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login_if_needed(page)
        ensure_data_admin_ready(page)

        recipe_code = page.locator("[data-admin-recipe-action='create-session']").first.get_attribute("data-code") or ""
        print("target_recipe_code_exists", bool(recipe_code), recipe_code)

        sid_success = create_session_and_record(page, recipe_code, "success")
        sid_fail = create_session_and_record(page, recipe_code, "fail")
        print("session_success_created", bool(sid_success), sid_success)
        print("session_fail_created", bool(sid_fail), sid_fail)

        ensure_data_admin_ready(page)
        table_text = page.locator("[data-admin-panel='recipe'] thead").inner_text() if page.locator("[data-admin-panel='recipe'] thead").count() else ""
        print("column_experiments_visible", "Experiments" in table_text)
        print("column_success_rate_visible", "Success Rate" in table_text)
        print("column_repro_score_visible", "Repro Score" in table_text)

        exp_cell = page.locator(f"[data-analytics-exp='{recipe_code}']")
        rate_cell = page.locator(f"[data-analytics-rate='{recipe_code}']")
        score_cell = page.locator(f"[data-analytics-score='{recipe_code}']")
        exp_text = exp_cell.first.inner_text().strip() if exp_cell.count() else "0"
        rate_text = (rate_cell.first.inner_text().strip().replace("%", "")) if rate_cell.count() else "0"
        score_text = score_cell.first.inner_text().strip() if score_cell.count() else "0"

        print("analytics_exp_cell_visible", bool(exp_text), exp_text)
        print("analytics_rate_cell_visible", bool(rate_text), rate_text)
        print("analytics_score_cell_visible", bool(score_text), score_text)

        expected = page.evaluate(
            """(code) => {
              const rows = JSON.parse(localStorage.getItem('cerako_exp_sessions_v1') || '[]')
                .filter((x) => String(x.recipeCode || x.baseRecipeCode || '') === String(code || ''));
              const experimentCount = rows.length;
              const successCount = rows.filter((x) => String(x.resultStatus || '').toLowerCase() === 'success' || String(x.evaluation || '') === '성공').length;
              const failCount = rows.filter((x) => String(x.resultStatus || '').toLowerCase() === 'fail' || String(x.evaluation || '') === '실패').length;
              const successRate = experimentCount > 0 ? successCount / experimentCount : 0;
              let score = (successRate * 70) + (Math.log(experimentCount + 1) * 30);
              if (!Number.isFinite(score)) score = 0;
              score = Math.max(0, Math.min(100, score));
              let status = 'blocked';
              if (score > 80) status = 'ready';
              else if (score >= 50) status = 'partial';
              else if (score >= 20) status = 'weak';
              return {
                experimentCount,
                successCount,
                failCount,
                successRatePct: Math.round(successRate * 1000) / 10,
                reproScore: Math.round(score * 10) / 10,
                status,
              };
            }""",
            recipe_code,
        )
        print("expected_metrics", expected)

        shown_exp = int(float(exp_text or "0"))
        shown_rate = float(rate_text or "0")
        shown_score = float(score_text or "0")

        print("analytics_experiment_match", shown_exp == expected["experimentCount"], shown_exp, expected["experimentCount"])
        print("analytics_rate_match", abs(shown_rate - expected["successRatePct"]) <= 0.2, shown_rate, expected["successRatePct"])
        print("analytics_score_match", abs(shown_score - expected["reproScore"]) <= 0.2, shown_score, expected["reproScore"])

        status_sel = page.locator(f"[data-admin-set-quality='{recipe_code}']")
        status_value = status_sel.first.input_value() if status_sel.count() else ""
        print("quality_auto_adjust_match", status_value == expected["status"], status_value, expected["status"])

        goto(page, f"detail.html?code={recipe_code}", 1100)
        print("detail_reliability_panel_visible", page.locator(f"[data-detail-reliability='{recipe_code}']").count() > 0)
        d_exp = page.locator(f"[data-detail-exp-count='{recipe_code}']").inner_text().strip()
        d_rate = page.locator(f"[data-detail-success-rate='{recipe_code}']").inner_text().strip().replace("%", "")
        d_score = page.locator(f"[data-detail-repro-score='{recipe_code}']").inner_text().strip()
        d_last = page.locator(f"[data-detail-last-exp='{recipe_code}']").inner_text().strip()
        print("detail_exp_match", int(float(d_exp or "0")) == expected["experimentCount"], d_exp, expected["experimentCount"])
        print("detail_rate_match", abs(float(d_rate or "0") - expected["successRatePct"]) <= 0.2, d_rate, expected["successRatePct"])
        print("detail_score_match", abs(float(d_score or "0") - expected["reproScore"]) <= 0.2, d_score, expected["reproScore"])
        print("detail_last_experiment_exists", d_last != "-", d_last)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
