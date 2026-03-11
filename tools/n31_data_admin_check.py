from __future__ import annotations

import re
from typing import List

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
    if page.locator("input[name='email']").count():
        page.fill("input[name='email']", "dudengocks@gmail.com")
    if page.locator("input[name='password']").count():
        page.fill("input[name='password']", "0000")
    page.click("[data-auth-form] button[type='submit']")
    page.wait_for_timeout(900)
    if page.locator("[data-auth-change-form]").count() and page.locator("[data-auth-change-form]").is_visible():
        page.fill("[data-auth-change-form] input[name='newPassword']", "0000")
        page.fill("[data-auth-change-form] input[name='confirmPassword']", "0000")
        page.click("[data-auth-change-form] button[type='submit']")
        page.wait_for_timeout(900)


def extract_quality_set(page: Page) -> List[str]:
    values = page.evaluate(
        """
        () => Array.from(document.querySelectorAll('[data-admin-set-quality]'))
          .map((n) => String(n.value || '').trim())
          .filter(Boolean)
        """
    )
    return sorted(set(values))


def extract_queue_impacts(page: Page) -> List[int]:
    texts = page.locator("[data-admin-queue-list] .admin-row-meta").all_inner_texts()
    out: List[int] = []
    for txt in texts:
        m = re.search(r"impact:\s*(\d+)", txt)
        if m:
            out.append(int(m.group(1)))
    return out


def page_alive(page: Page, path: str, selector: str) -> bool:
    goto(page, path, 950)
    return page.locator(selector).count() > 0


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login_if_needed(page)
        goto(page, "data-admin.html", 1200)

        print("data_admin_enter_ok", page.locator("[data-data-admin-root]").count() > 0)

        recipe_rows = page.locator("[data-admin-recipe-table] tr").count()
        print("recipe_rows_ge_10", recipe_rows >= 10, recipe_rows)

        quality_set = extract_quality_set(page)
        print("quality_status_ready", "ready" in quality_set)
        print("quality_status_partial", "partial" in quality_set)
        print("quality_status_weak", "weak" in quality_set)
        print("quality_status_blocked", "blocked" in quality_set)

        gap_chip_count = page.locator("[data-admin-gap-list] .admin-chip.issue").count()
        print("repro_gap_chip_visible", gap_chip_count > 0, gap_chip_count)

        alias_inputs = page.locator("[data-admin-alias-input]")
        alias_updated = False
        alias_removed = False
        if alias_inputs.count() > 0:
            first_input = alias_inputs.first
            material_id = first_input.get_attribute("data-admin-alias-input") or ""
            probe_alias = "N31_ALIAS_TEST"
            first_input.fill(probe_alias)
            page.click(f"[data-admin-alias-add='{material_id}']")
            page.wait_for_timeout(700)
            alias_updated = page.locator(f"[data-admin-alias-del='{material_id}'][data-admin-alias-value='{probe_alias}']").count() > 0
            if alias_updated:
                page.click(f"[data-admin-alias-del='{material_id}'][data-admin-alias-value='{probe_alias}']")
                page.wait_for_timeout(700)
                alias_removed = page.locator(f"[data-admin-alias-del='{material_id}'][data-admin-alias-value='{probe_alias}']").count() == 0
        print("alias_add_save_ok", alias_updated)
        print("alias_delete_ok", alias_removed)

        impacts = extract_queue_impacts(page)
        print("priority_queue_rows", page.locator("[data-admin-queue-list] .admin-row-card").count())
        queue_sorted = True
        if len(impacts) >= 2:
            queue_sorted = impacts[0] >= impacts[1]
        print("priority_queue_sorted", queue_sorted, impacts[:5])

        print("public_search_alive", page_alive(page, "search.html", "[data-search-root]"))
        print("public_results_alive", page_alive(page, "results.html", "[data-results-root]"))
        print("public_detail_alive", page_alive(page, "detail.html", "[data-detail-root]"))
        print("public_experiment_alive", page_alive(page, "experiment-log.html", "[data-experiment-root]"))

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
