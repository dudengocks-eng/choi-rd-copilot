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


def open_results_from_search(page: Page, goal_key: str, keyword: str = "") -> tuple[bool, bool]:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(200)
    page.select_option("[data-search-material-goal]", goal_key)
    page.wait_for_timeout(1400)
    js = """
    (kw) => {
      const cards = Array.from(document.querySelectorAll('[data-gold-card]'));
      if (!cards.length) return { href: '', foundKeyword: false };
      const low = String(kw || '').toLowerCase();
      let target = cards[0];
      let foundKeyword = false;
      if (low) {
        const hit = cards.find(c => (c.innerText || '').toLowerCase().includes(low));
        if (hit) {
          target = hit;
          foundKeyword = true;
        }
      }
      const href = target.querySelector('.gold-card-actions a.ghost-btn')?.getAttribute('href') || '';
      return { href, foundKeyword };
    }
    """
    out = page.evaluate(js, keyword)
    href = out.get("href", "")
    if not href:
        return False, bool(out.get("foundKeyword"))
    page.goto(f"http://{HOST}:{PORT}/{href.lstrip('./')}", wait_until="networkidle")
    page.wait_for_timeout(1000)
    return True, bool(out.get("foundKeyword"))


def detail_status_for_code(page: Page, code: str) -> str:
    goto(page, f"detail.html?code={code}", 1000)
    status = page.locator("[data-repro-pack][data-repro-context='detail'] [data-repro-status]")
    if not status.count():
        return ""
    return status.first.inner_text().strip()


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login(page)

        flex_ok, pva_found = open_results_from_search(page, "flexibility", "pva")
        print("flex_results_opened", flex_ok)
        print("pva_gold_found", pva_found)
        if flex_ok:
            print("results_primary_has_repro_pack", page.locator("[data-experiment-start-panel] [data-repro-pack]").count() > 0)
            print("results_primary_has_repro_status", page.locator("[data-experiment-start-panel] [data-repro-status]").count() > 0)
            panel_text = page.locator("[data-experiment-start-panel]").inner_text()
            print("results_primary_has_summary_toggle", "재현 패키지 요약 보기" in panel_text)

            if page.locator("[data-top5-list] a.solid-link").count():
                page.locator("[data-top5-list] a.solid-link").first.click()
                page.wait_for_timeout(1000)
                detail_text = page.locator("[data-detail-root]").inner_text()
                print("detail_has_repro_pack", page.locator("[data-repro-pack][data-repro-context='detail']").count() > 0)
                print("detail_has_repro_status", "1) 재현 가능 상태" in detail_text)
                print("detail_has_batch_table", "2) 1kg 기준 배합표" in detail_text)
                print("detail_has_raw_formula", "3) 원문 배합/비율 정보" in detail_text)
                print("detail_has_process_steps", "4) 제조순서" in detail_text)
                print("detail_has_warnings", "5) 주의사항 / 결측 정보" in detail_text)

            open_results_from_search(page, "flexibility", "pva")
            if page.locator("[data-results-primary-start='primary']").count():
                page.locator("[data-results-primary-start='primary']").first.click()
                page.wait_for_timeout(1100)
                exp_text = page.locator("[data-experiment-root]").inner_text()
                print("experiment_has_repro_pack", page.locator("[data-exp-repro] [data-repro-pack]").count() > 0)
                print("experiment_has_repro_table", "2) 1kg 기준 배합표" in exp_text)
                print("experiment_has_repro_process", "4) 제조순서" in exp_text)

        water_ok, _ = open_results_from_search(page, "water_resistance")
        print("water_results_opened", water_ok)
        if water_ok:
            print("water_primary_repro_visible", page.locator("[data-experiment-start-panel] [data-repro-pack]").count() > 0)

        light_ok, _ = open_results_from_search(page, "lightweight")
        print("light_results_opened", light_ok)
        if light_ok:
            print("light_primary_repro_visible", page.locator("[data-experiment-start-panel] [data-repro-pack]").count() > 0)

        # A/B/C 분류 샘플 확인
        status_a = detail_status_for_code(page, "CER-STR-NB01-0001-v1")
        status_b = detail_status_for_code(page, "CER-REP-NB07-0001-v1")
        status_c = detail_status_for_code(page, "CER-COT-NB20-0005-v1")
        c_text = page.locator("[data-detail-root]").inner_text()
        pva_hard_status = detail_status_for_code(page, "CER-FIR-NB01-0001-v1")
        pva_text = page.locator("[data-detail-root]").inner_text()
        print("status_A_detected", status_a.startswith("A."))
        print("status_B_detected", status_b.startswith("B."))
        print("status_C_detected", status_c.startswith("C."))

        print("non_convertible_reason_visible", "불가 사유" in c_text)
        print("missing_process_warning_visible", ("제조순서 데이터 없음" in c_text) and ("원문에서 확인되지 않음" in c_text))
        print("pva_reason_visible", pva_hard_status.startswith("C.") and ("불가 사유" in pva_text))

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
