from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173
ROOT = Path(__file__).resolve().parents[2]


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
    page.wait_for_timeout(1100)
    return True


def run() -> None:
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_dir = ROOT / "proofpacks" / ts
    out_dir.mkdir(parents=True, exist_ok=True)
    shots: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()
        page.on("dialog", lambda d: d.accept())

        login(page)

        # home
        goto(page, "home.html", 700)
        p1 = out_dir / "home_brand_typography.png"
        page.screenshot(path=str(p1), full_page=False)
        shots.append(str(p1))

        # search
        goto(page, "search.html", 900)
        page.select_option("[data-search-material-goal]", "water_resistance")
        page.wait_for_timeout(1200)
        p2 = out_dir / "search_gold_typography.png"
        page.screenshot(path=str(p2), full_page=False)
        shots.append(str(p2))

        # results
        if open_results_from_search(page, "flexibility", "pva"):
            p3 = out_dir / "results_sidebar_typography.png"
            page.screenshot(path=str(p3), full_page=False)
            shots.append(str(p3))

            if page.locator("[data-top5-list] a.solid-link").count():
                page.locator("[data-top5-list] a.solid-link").first.click()
                page.wait_for_timeout(1000)
                p4 = out_dir / "detail_typography.png"
                page.screenshot(path=str(p4), full_page=False)
                shots.append(str(p4))

                if page.locator("[data-exp-start-detail]").count():
                    page.locator("[data-exp-start-detail]").first.click()
                    page.wait_for_timeout(900)
                    p5 = out_dir / "experiment_typography.png"
                    page.screenshot(path=str(p5), full_page=False)
                    shots.append(str(p5))

        # narrow width safety
        narrow = browser.new_context(viewport={"width": 760, "height": 1100})
        narrow_page = narrow.new_page()
        login(narrow_page)
        open_results_from_search(narrow_page, "water_resistance")
        p6 = out_dir / "results_narrow_safety.png"
        narrow_page.screenshot(path=str(p6), full_page=False)
        shots.append(str(p6))
        narrow.close()

        context.close()
        browser.close()

    payload = {
        "timestamp": ts,
        "proofpack_dir": str(out_dir),
        "screenshots": shots,
    }
    (out_dir / "capture_result.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(payload, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    run()
