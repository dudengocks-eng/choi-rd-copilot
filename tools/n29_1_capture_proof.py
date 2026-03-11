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
    page.wait_for_timeout(1200)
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
        login(page)

        if open_results_from_search(page, "flexibility", "pva"):
            p1 = out_dir / "results_flex_pva_full.png"
            page.screenshot(path=str(p1), full_page=False)
            shots.append(str(p1))

            # 좌측 패널 강조 캡처
            panel = page.locator(".filter-panel")
            if panel.count():
                pbox = panel.bounding_box()
                if pbox:
                    p2 = out_dir / "results_flex_pva_sidebar.png"
                    page.screenshot(
                        path=str(p2),
                        clip={
                            "x": pbox["x"],
                            "y": pbox["y"],
                            "width": pbox["width"],
                            "height": min(pbox["height"], 760),
                        },
                    )
                    shots.append(str(p2))

            # 후보 재선택 후 상태 캡처
            toggle = page.locator("[data-sidebar-material-row] input[type='checkbox']").first
            if toggle.count():
                toggle.click()
                page.wait_for_timeout(900)
            p3 = out_dir / "results_flex_pva_after_toggle.png"
            page.screenshot(path=str(p3), full_page=False)
            shots.append(str(p3))

        if open_results_from_search(page, "water_resistance"):
            p4 = out_dir / "results_water_full.png"
            page.screenshot(path=str(p4), full_page=False)
            shots.append(str(p4))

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
