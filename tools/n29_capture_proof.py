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

        # PVA 케이스
        if open_results_from_search(page, "flexibility", "pva") and open_first_detail_from_results(page):
            p1 = out_dir / "detail_pva_top.png"
            page.screenshot(path=str(p1), full_page=False)
            shots.append(str(p1))

            # 접힘 섹션 확장 상태 1장
            if page.locator(".detail-fold").count():
                page.locator(".detail-fold").first.click()
                page.wait_for_timeout(500)
            p2 = out_dir / "detail_pva_fold_open.png"
            page.screenshot(path=str(p2), full_page=False)
            shots.append(str(p2))

        # 내수성 케이스
        if open_results_from_search(page, "water_resistance") and open_first_detail_from_results(page):
            p3 = out_dir / "detail_water_top.png"
            page.screenshot(path=str(p3), full_page=False)
            shots.append(str(p3))

        # C 상태 compact warning
        goto(page, "detail.html?code=CER-COT-NB20-0005-v1", 1000)
        p4 = out_dir / "detail_c_warning.png"
        page.screenshot(path=str(p4), full_page=False)
        shots.append(str(p4))

        # detail -> experiment 이동 캡처
        if page.locator("[data-exp-start-detail]").count():
            page.locator("[data-exp-start-detail]").first.click()
            page.wait_for_timeout(900)
            p5 = out_dir / "detail_to_experiment.png"
            page.screenshot(path=str(p5), full_page=False)
            shots.append(str(p5))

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
