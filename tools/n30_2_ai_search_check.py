from __future__ import annotations

from urllib.parse import parse_qs, urlparse

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173


def goto(page: Page, path: str, wait: int = 1000) -> None:
    page.goto(f"http://{HOST}:{PORT}/{path}", wait_until="networkidle")
    page.wait_for_timeout(wait)


def reset_auth(page: Page) -> None:
    goto(page, "home.html", 500)
    page.evaluate(
        """
        () => {
          const keys = [
            "cerako_auth_session_v1",
            "cerako_auth_session_v1_mem",
            "cerako_auth_profile_v1"
          ];
          keys.forEach((k) => localStorage.removeItem(k));
          if (window.sessionStorage) {
            sessionStorage.removeItem("cerako_auth_session_v1_mem");
          }
        }
        """
    )
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(700)


def login(page: Page) -> None:
    if page.locator("input[name='email']").count():
        page.fill("input[name='email']", "dudengocks@gmail.com")
    if page.locator("input[name='password']").count():
        page.fill("input[name='password']", "0000")
    if page.locator("[data-auth-form] button[type='submit']").count():
        page.click("[data-auth-form] button[type='submit']")
        page.wait_for_timeout(900)


def run_ai_query(page: Page, query: str) -> dict[str, object]:
    goto(page, "search.html", 900)
    page.click("[data-search-mode='ai']")
    page.wait_for_timeout(250)
    page.fill("[data-search-ai] textarea[name='aiQuery']", query)
    page.click("[data-search-ai] button[type='submit']")
    page.wait_for_timeout(1400)
    # Wait for AI panel render and at least one state transition
    page.wait_for_timeout(1400)

    panel_visible = page.locator("[data-results-ai-panel]").is_visible()
    summary_text = page.locator("[data-ai-summary]").inner_text().strip() if page.locator("[data-ai-summary]").count() else ""
    materials_count = page.locator("[data-ai-materials] .ai-material-row").count()
    recipes_count = page.locator("[data-ai-recipes] .ai-recipe-row").count()
    warnings_count = page.locator("[data-ai-crosscheck] .warning-box").count()
    top5_count = page.locator("[data-top5-list] .recipe-card").count()
    detail_link_ok = page.locator("[data-top5-list] a.solid-link[href*='detail.html']").count() > 0
    crosscheck_cta = page.locator("[data-ai-crosscheck-run]").count() > 0
    status_text = page.locator("[data-filter-ai-status]").inner_text().strip() if page.locator("[data-filter-ai-status]").count() else ""
    return {
        "panel_visible": panel_visible,
        "summary_ok": ("질의 해석" in summary_text) or ("해석" in summary_text) or ("핵심 판단" in summary_text),
        "materials_count": materials_count,
        "recipes_count": recipes_count,
        "warnings_count": warnings_count,
        "top5_count": top5_count,
        "detail_link_ok": detail_link_ok,
        "crosscheck_cta": crosscheck_cta,
        "status_text": status_text,
    }


def run() -> None:
    queries = [
        "pva로 유연성을 증가하기 위한 레시피 조사해줘",
        "내수성을 높이기 위해 실리콘계 첨가물이 들어간 후보를 찾고 싶다",
        "경량성과 단열성을 같이 노릴 수 있는 배합 방향을 알려줘",
    ]

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()
        page.on("dialog", lambda d: d.accept())

        reset_auth(page)
        login(page)
        print("login_success", page.locator("[data-auth-user-summary]").inner_text().find("dudengocks@gmail.com") >= 0)

        # 3 mandatory queries
        for idx, query in enumerate(queries, start=1):
            result = run_ai_query(page, query)
            print(f"q{idx}_panel_visible", result["panel_visible"])
            print(f"q{idx}_summary_ok", result["summary_ok"])
            print(f"q{idx}_materials_ge_3", int(result["materials_count"]) >= 3)
            print(f"q{idx}_recipes_ge_3", int(result["recipes_count"]) >= 3)
            print(f"q{idx}_crosscheck_cta", result["crosscheck_cta"])
            print(f"q{idx}_top5_connected", int(result["top5_count"]) >= 1 and bool(result["detail_link_ok"]))

        # Crosscheck CTA behavior
        q1 = run_ai_query(page, queries[0])
        print("crosscheck_pre_cta_exists", q1["crosscheck_cta"])
        if page.locator("[data-ai-crosscheck-run]").count():
            page.click("[data-ai-crosscheck-run]")
            page.wait_for_timeout(1100)
        parsed = parse_qs(urlparse(page.url).query)
        axis = (parsed.get("axis") or [""])[0]
        material_ids = (parsed.get("materialIds") or [""])[0]
        print("crosscheck_axis_material", axis == "material")
        print("crosscheck_material_ids_present", bool(material_ids))
        print("crosscheck_sidebar_material_tab_active", page.locator("[data-axis-tab='material'].is-active").count() > 0)

        # 0-result / sparse fallback
        sparse = run_ai_query(page, "zzqv nmqx unknown lattice token")
        print("sparse_panel_visible", sparse["panel_visible"])
        print("sparse_materials_zero_or_low", int(sparse["materials_count"]) <= 1)
        print("sparse_recipes_zero_or_low", int(sparse["recipes_count"]) <= 1)
        sparse_text = page.locator("[data-ai-crosscheck]").inner_text() if page.locator("[data-ai-crosscheck]").count() else ""
        print("sparse_has_alternative_guidance", ("확장" in sparse_text) or ("유사" in sparse_text) or ("부족" in sparse_text))

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
