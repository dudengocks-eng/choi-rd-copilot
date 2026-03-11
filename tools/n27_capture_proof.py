from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173
ROOT = Path(__file__).resolve().parents[2]
PROOF_ROOT = ROOT / "proofpacks"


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


def run() -> None:
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    pack_dir = PROOF_ROOT / stamp
    shot_dir = pack_dir / "screens"
    shot_dir.mkdir(parents=True, exist_ok=True)
    out = {"timestamp": stamp, "screenshots": {}}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login(page)

        if open_results_from_search(page, "water_resistance"):
            out["screenshots"]["results_water_primary"] = str((shot_dir / "01_results_water_primary_pick.png").resolve())
            page.screenshot(path=out["screenshots"]["results_water_primary"], full_page=True)

            if page.locator(".primary-pick-card").count():
                out["screenshots"]["results_primary_focus"] = str((shot_dir / "02_results_primary_card_focus.png").resolve())
                page.locator(".primary-pick-card").first.screenshot(path=out["screenshots"]["results_primary_focus"])

            page.locator("[data-top5-list] a.solid-link").first.click()
            page.wait_for_timeout(900)
            out["screenshots"]["detail_primary"] = str((shot_dir / "03_detail_primary_pick.png").resolve())
            page.screenshot(path=out["screenshots"]["detail_primary"], full_page=True)

            goto(page, "results.html", 900)
            btns = page.locator("[data-top5-list] [data-compare]")
            if btns.count() >= 2:
                btns.nth(0).click()
                page.wait_for_timeout(120)
                btns.nth(1).click()
                page.wait_for_timeout(120)
            goto(page, "compare.html", 900)
            out["screenshots"]["compare_primary"] = str((shot_dir / "04_compare_primary_pick.png").resolve())
            page.screenshot(path=out["screenshots"]["compare_primary"], full_page=True)

            if page.locator("[data-compare-primary-start='primary']").count():
                page.locator("[data-compare-primary-start='primary']").first.click()
                page.wait_for_timeout(1000)
                out["screenshots"]["experiment_prefill"] = str((shot_dir / "05_experiment_prefill_from_primary.png").resolve())
                page.screenshot(path=out["screenshots"]["experiment_prefill"], full_page=True)

        if open_results_from_search(page, "lightweight"):
            out["screenshots"]["results_light_primary"] = str((shot_dir / "06_results_lightweight_primary_pick.png").resolve())
            page.screenshot(path=out["screenshots"]["results_light_primary"], full_page=True)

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
                  return a ? a.getAttribute('href') : '';
                }
              }
              return '';
            }
            """
        )
        if sparse:
            page.goto(f"http://{HOST}:{PORT}/{str(sparse).lstrip('./')}", wait_until="networkidle")
            page.wait_for_timeout(900)
            out["screenshots"]["results_sparse"] = str((shot_dir / "07_results_sparse_exploratory_pick.png").resolve())
            page.screenshot(path=out["screenshots"]["results_sparse"], full_page=True)

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
