from __future__ import annotations

import re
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
    page.wait_for_timeout(1200)
    return True


def parse_focus_material(text: str) -> str:
    m = re.search(r"현재 기준 물질:\s*([^\n/]+)", text)
    return (m.group(1).strip() if m else "")


def run_case(page: Page, goal_key: str, keyword: str = "") -> dict[str, bool]:
    ok = open_results_from_search(page, goal_key, keyword)
    out = {
        "results_opened": ok,
    }
    if not ok:
        return out

    sidebar = page.locator("[data-filter-material-recommend]")
    out["sidebar_compact_exists"] = page.locator("[data-results-sidebar-compact]").count() > 0
    out["sidebar_no_gold_card_dom"] = sidebar.locator("[data-gold-card]").count() == 0
    out["sidebar_rows_exist"] = sidebar.locator("[data-sidebar-material-row]").count() >= 3
    out["sidebar_row_has_tier"] = sidebar.locator("[data-sidebar-tier]").count() >= 1
    out["sidebar_row_has_related"] = sidebar.locator("[data-sidebar-related]").count() >= 1
    out["sidebar_row_has_success"] = sidebar.locator("[data-sidebar-success]").count() >= 1

    focus_text = page.locator("[data-results-focus]").inner_text() if page.locator("[data-results-focus]").count() else ""
    sidebar_material = page.locator("[data-sidebar-current-material]").inner_text() if page.locator("[data-sidebar-current-material]").count() else ""
    focus_material = parse_focus_material(focus_text)
    out["context_material_match"] = bool(sidebar_material) and bool(focus_material) and (sidebar_material in focus_material or focus_material in sidebar_material)

    partial_chip = page.locator("[data-sidebar-current-partial]").inner_text() if page.locator("[data-sidebar-current-partial]").count() else ""
    include_checked = page.locator("[data-filter-include-partial]").is_checked() if page.locator("[data-filter-include-partial]").count() else False
    out["context_partial_match"] = (("포함" in partial_chip) == include_checked)

    # 본문 폭이 비정상적으로 좁아지지 않는지 확인
    aside_box = page.locator(".filter-panel").bounding_box()
    main_box = page.locator(".result-shell").bounding_box()
    out["main_not_collapsed"] = bool(aside_box and main_box and main_box["width"] > aside_box["width"] * 1.5)

    # 후보 재선택 시 결과 라인이 갱신되는지 확인
    before = page.locator("[data-result-filtered-line]").inner_text()
    toggle = sidebar.locator("[data-sidebar-material-row] input[type='checkbox']").first
    if toggle.count():
        toggle.click()
        page.wait_for_timeout(900)
    after = page.locator("[data-result-filtered-line]").inner_text()
    out["selection_updates_results"] = before != after

    return out


def print_case(prefix: str, data: dict[str, bool]) -> None:
    for k, v in data.items():
        print(f"{prefix}_{k}", v)


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()
        login(page)

        flex = run_case(page, "flexibility", "pva")
        print_case("flex", flex)

        water = run_case(page, "water_resistance")
        print_case("water", water)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
