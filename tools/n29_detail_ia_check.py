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


def open_results_from_search(page: Page, goal_key: str, keyword: str = "") -> bool:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(220)
    page.select_option("[data-search-material-goal]", goal_key)
    page.wait_for_timeout(1300)
    href = page.evaluate(
        """
        (kw) => {
          const cards = Array.from(document.querySelectorAll('[data-gold-card]'));
          if (!cards.length) return '';
          const low = String(kw || '').toLowerCase();
          let card = cards[0];
          if (low) {
            const hit = cards.find((x) => (x.innerText || '').toLowerCase().includes(low));
            if (hit) card = hit;
          }
          const a = card.querySelector('.gold-card-actions a.ghost-btn');
          return a ? a.getAttribute('href') || '' : '';
        }
        """
        ,
        keyword,
    )
    if not href:
        return False
    page.goto(f"http://{HOST}:{PORT}/{href.lstrip('./')}", wait_until="networkidle")
    page.wait_for_timeout(1000)
    return True


def open_first_detail_from_results(page: Page) -> bool:
    if not page.locator("[data-top5-list] a.solid-link").count():
        return False
    page.locator("[data-top5-list] a.solid-link").first.click()
    page.wait_for_timeout(1000)
    return page.locator("[data-detail-root]").count() > 0


def in_first_two_screens(page: Page, selector: str) -> bool:
    box = page.locator(selector).first.bounding_box()
    if not box:
        return False
    vp = page.viewport_size or {"height": 1100}
    return box["y"] < vp["height"] * 2


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()
        page.on("dialog", lambda d: d.accept())

        login(page)

        # 1) 유연성 + PVA 계열
        flex_opened = open_results_from_search(page, "flexibility", "pva")
        print("flex_results_opened", flex_opened)
        pva_detail_opened = False
        if flex_opened:
            pva_detail_opened = open_first_detail_from_results(page)
        print("pva_detail_opened", pva_detail_opened)

        if pva_detail_opened:
            detail_text = page.locator("[data-detail-root]").inner_text()
            print("above_fold_recipe_info", in_first_two_screens(page, "h2:has-text('선택 레시피 정보')"))
            print("above_fold_top_reason", in_first_two_screens(page, "h2:has-text('Top 추천 근거')"))
            print("above_fold_primary_pick", in_first_two_screens(page, "h2:has-text('먼저 실험할 1안')"))
            print("above_fold_repro_pack", in_first_two_screens(page, "h2:has-text('재현 패키지')"))
            print("above_fold_cta", page.locator("[data-exp-start-detail]").count() >= 1)
            print("sticky_rail_visible", page.locator(".detail-rail-sticky").count() > 0)
            print(
                "sticky_rail_is_sticky",
                page.evaluate(
                    "() => getComputedStyle(document.querySelector('.detail-rail-sticky')).position"
                )
                == "sticky",
            )
            print("fold_sections_default_collapsed", page.locator(".detail-fold[open]").count() == 0)
            print("fold_related_additives_title", "관련 추가 배합물질 제안" in detail_text)
            print("fold_followup_title", "실험 후속안 생성" in detail_text)

            # detail -> experiment-log CTA
            page.locator("[data-exp-start-detail]").first.click()
            page.wait_for_timeout(1000)
            print("detail_to_experiment_ok", page.locator("[data-experiment-root]").count() > 0)

            # detail -> compare CTA (alert)
            goto(page, "detail.html", 900)
            compare_clicked = False
            if page.locator("[data-cmp]").count():
                page.locator("[data-cmp]").first.click()
                page.wait_for_timeout(300)
                compare_clicked = True
            print("detail_compare_cta_ok", compare_clicked)

        # 2) 내수성 detail
        water_opened = open_results_from_search(page, "water_resistance")
        print("water_results_opened", water_opened)
        water_detail_ok = False
        if water_opened:
            water_detail_ok = open_first_detail_from_results(page)
        print("water_detail_opened", water_detail_ok)
        if water_detail_ok:
            water_text = page.locator("[data-detail-root]").inner_text()
            print("water_primary_pick_visible", "먼저 실험할 1안" in water_text)
            print("water_repro_visible", "재현 패키지" in water_text)

        # 3) 환산 불가(C) detail
        goto(page, "detail.html?code=CER-COT-NB20-0005-v1", 1000)
        c_text = page.locator("[data-detail-root]").inner_text()
        print("c_compact_alert_visible", "재현 상태 C" in c_text)
        print("c_compact_alert_reason_visible", "1kg 환산 불가" in c_text)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
