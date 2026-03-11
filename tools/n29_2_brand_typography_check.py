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


def font_px(page: Page, selector: str) -> float:
    if not page.locator(selector).count():
        return 0.0
    return float(
        page.evaluate(
            """(sel) => {
              const el = document.querySelector(sel);
              if (!el) return 0;
              return parseFloat(getComputedStyle(el).fontSize || '0');
            }""",
            selector,
        )
    )


def brand_ok(page: Page) -> bool:
    if not page.locator(".brand").count():
        return False
    return "CHOI's" in page.locator(".brand").first.inner_text()


def open_results_from_search(page: Page, goal_key: str, keyword: str = "") -> bool:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(200)
    page.select_option("[data-search-material-goal]", goal_key)
    page.wait_for_timeout(1200)
    href = page.evaluate(
        """
        (kw) => {
          const cards = Array.from(document.querySelectorAll('[data-gold-card]'));
          if (!cards.length) return '';
          const low = String(kw || '').toLowerCase();
          let card = cards[0];
          if (low) {
            const hit = cards.find((c) => (c.innerText || '').toLowerCase().includes(low));
            if (hit) card = hit;
          }
          const allBtn = Array.from(card.querySelectorAll('.gold-card-actions a.ghost-btn'))
            .find((a) => (a.textContent || '').includes('전체'));
          return allBtn ? allBtn.getAttribute('href') || '' : '';
        }
        """,
        keyword,
    )
    if not href:
        return False
    page.goto(f"http://{HOST}:{PORT}/{href.lstrip('./')}", wait_until="networkidle")
    page.wait_for_timeout(1100)
    return True


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()
        page.on("dialog", lambda d: d.accept())

        login(page)

        # Home
        goto(page, "home.html", 700)
        print("home_brand_ok", brand_ok(page))
        print("home_body_font_ge_15", font_px(page, "body") >= 15)
        print("home_dashboard_subtitle_ge_14", font_px(page, ".dashboard-subtitle") >= 14)

        # Search
        goto(page, "search.html", 900)
        print("search_brand_ok", brand_ok(page))
        page.select_option("[data-search-material-goal]", "water_resistance")
        page.wait_for_timeout(1200)
        print("search_body_font_ge_15", font_px(page, "body") >= 15)
        print("search_reason_font_ge_12", font_px(page, ".material-reason") >= 12)
        print("search_top3_state_font_ge_12", font_px(page, ".gold-top-state") >= 12)

        # Results (PVA full view from search)
        flex_opened = open_results_from_search(page, "flexibility", "pva")
        print("results_opened_from_search", flex_opened)
        if flex_opened:
            print("results_brand_ok", brand_ok(page))
            print("results_sidebar_row_font_ge_14", font_px(page, ".results-material-main strong") >= 14)
            print("results_context_font_ge_14", font_px(page, ".results-sidebar-context-box .inline-note") >= 14)
            print("results_card_body_font_ge_14", font_px(page, ".property-summary") >= 14)

            # detail 이동
            detail_opened = False
            if page.locator("[data-top5-list] a.solid-link").count():
                page.locator("[data-top5-list] a.solid-link").first.click()
                page.wait_for_timeout(1000)
                detail_opened = page.locator("[data-detail-root]").count() > 0
            print("detail_opened", detail_opened)
            if detail_opened:
                print("detail_brand_ok", brand_ok(page))
                print("detail_block_font_ge_14", font_px(page, ".detail-block") >= 14)
                print("detail_table_font_ge_12", font_px(page, ".repro-pack-table td") >= 12)
                print("detail_rail_font_ge_14", font_px(page, ".detail-rail-sticky .detail-block") >= 14)

                # experiment-log 이동
                exp_opened = False
                if page.locator("[data-exp-start-detail]").count():
                    page.locator("[data-exp-start-detail]").first.click()
                    page.wait_for_timeout(900)
                    exp_opened = page.locator("[data-experiment-root]").count() > 0
                print("experiment_opened", exp_opened)
                if exp_opened:
                    print("experiment_brand_ok", brand_ok(page))
                    print("experiment_section_title_ge_16", font_px(page, ".exp-session-section h2") >= 16)
                    print("experiment_input_font_ge_15", font_px(page, "textarea") >= 15)
                    print("experiment_summary_font_ge_14", font_px(page, ".exp-brief-block p") >= 14)

        # compare/additive studio page brand check
        goto(page, "compare.html", 800)
        print("compare_brand_ok", brand_ok(page))
        goto(page, "additive-studio.html", 800)
        print("studio_brand_ok", brand_ok(page))

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
