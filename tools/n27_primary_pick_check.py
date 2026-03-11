from __future__ import annotations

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


def read_primary_card_state(page: Page) -> dict:
    panel = page.locator("[data-experiment-start-panel]")
    txt = panel.inner_text() if panel.count() else ""
    return {
        "exists": page.locator("[data-results-primary-start='primary']").count() > 0,
        "has_base_code": "기준 레시피 코드" in txt,
        "has_observation": "1차 관찰 포인트" in txt,
        "has_stop_signal": "주의/중단 신호" in txt,
    }


def check_experiment_log_prefill(page: Page) -> dict:
    page.locator("[data-results-primary-start='primary']").first.click()
    page.wait_for_timeout(1200)
    return {
        "moved": "experiment-log.html" in (page.url or ""),
        "actual_formulation_filled": bool(page.locator("textarea[name='actualFormulation']").input_value().strip()),
        "change_point_filled": bool(page.locator("textarea[name='variantChangePoint']").input_value().strip()),
        "process_memo_filled": bool(page.locator("textarea[name='processMemo']").input_value().strip()),
        "observation_contains_points": "관찰 포인트" in page.locator("textarea[name='observationMemo']").input_value(),
        "observation_contains_stop": "중단 신호" in page.locator("textarea[name='observationMemo']").input_value(),
    }


def check_detail(page: Page, goal_key: str) -> dict:
    ok = open_results_from_search(page, goal_key)
    if not ok:
        return {"detail_opened": False, "detail_has_primary": False, "detail_has_shortlist_reason": False}
    page.locator("[data-top5-list] a.solid-link").first.click()
    page.wait_for_timeout(1000)
    body = page.inner_text("main")
    return {
        "detail_opened": "detail.html" in (page.url or ""),
        "detail_has_primary": page.locator("[data-detail-primary-start='primary']").count() > 0,
        "detail_has_shortlist_reason": "Gold 숏리스트 포함 사유" in body,
    }


def check_compare(page: Page, goal_key: str) -> dict:
    ok = open_results_from_search(page, goal_key)
    if not ok:
        return {"compare_opened": False, "compare_has_primary": False, "compare_has_sections": False}
    buttons = page.locator("[data-top5-list] [data-compare]")
    count = buttons.count()
    if count >= 2:
        buttons.nth(0).click()
        page.wait_for_timeout(150)
        buttons.nth(1).click()
        page.wait_for_timeout(150)
    goto(page, "compare.html", 1000)
    txt = page.inner_text("main")
    return {
        "compare_opened": "compare.html" in (page.url or ""),
        "compare_has_primary": page.locator("[data-compare-primary-start='primary']").count() > 0,
        "compare_has_sections": ("추천 시작안" in txt and "대안" in txt and "주의 후보" in txt),
    }


def check_sparse_case(page: Page) -> dict:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(200)
    page.select_option("[data-search-material-goal]", "water_resistance")
    page.wait_for_timeout(1400)
    sparse = page.evaluate(
        """
        () => {
          const cards = Array.from(document.querySelectorAll('[data-gold-card]'));
          for (const c of cards) {
            const related = Number(c.getAttribute('data-related-count') || 0);
            if (related <= 1) {
              const a = c.querySelector('.gold-card-actions a.ghost-btn');
              const h4 = c.querySelector('h4');
              return {
                related,
                label: h4 ? h4.textContent.trim() : '',
                href: a ? a.getAttribute('href') : ''
              };
            }
          }
          return null;
        }
        """
    )
    if not sparse or not sparse.get("href"):
        return {"sparse_case_found": False, "sparse_pick_tagged": False, "sparse_label": ""}
    page.goto(f"http://{HOST}:{PORT}/{str(sparse['href']).lstrip('./')}", wait_until="networkidle")
    page.wait_for_timeout(1000)
    txt = page.locator("[data-experiment-start-panel]").inner_text()
    return {
        "sparse_case_found": True,
        "sparse_pick_tagged": "탐색용 1안" in txt,
        "sparse_label": sparse.get("label", ""),
    }


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login(page)

        water_ok = open_results_from_search(page, "water_resistance")
        print("water_results_opened", water_ok)
        if water_ok:
            water_state = read_primary_card_state(page)
            for k, v in water_state.items():
                print(f"water_{k}", bool(v))
            exp_state = check_experiment_log_prefill(page)
            for k, v in exp_state.items():
                print(f"exp_{k}", bool(v))

        light_ok = open_results_from_search(page, "lightweight")
        print("light_results_opened", light_ok)
        if light_ok:
            light_state = read_primary_card_state(page)
            for k, v in light_state.items():
                print(f"light_{k}", bool(v))

        detail_state = check_detail(page, "water_resistance")
        for k, v in detail_state.items():
            print(k, bool(v))

        compare_state = check_compare(page, "water_resistance")
        for k, v in compare_state.items():
            print(k, bool(v))

        sparse_state = check_sparse_case(page)
        print("sparse_case_found", bool(sparse_state["sparse_case_found"]))
        print("sparse_pick_tagged", bool(sparse_state["sparse_pick_tagged"]))
        print("sparse_label", sparse_state["sparse_label"])
        print("sparse_waterborne_like", "waterborne" in str(sparse_state["sparse_label"]).lower())

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
