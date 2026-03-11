from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173
ROOT = Path(__file__).resolve().parents[2]


def goto(page: Page, path: str, wait: int = 850) -> None:
    page.goto(f"http://{HOST}:{PORT}/{path}", wait_until="networkidle")
    page.wait_for_timeout(wait)


def login(page: Page) -> None:
    goto(page, "home.html", 500)
    if page.locator("input[name='password']").count():
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(700)


def open_results_from_search(page: Page, goal_key: str = "water_resistance", keyword: str = "") -> bool:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(180)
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
          return allBtn ? (allBtn.getAttribute('href') || '') : '';
        }
        """,
        keyword,
    )
    if not href:
        return False
    page.goto(f"http://{HOST}:{PORT}/{href.lstrip('./')}", wait_until="networkidle")
    page.wait_for_timeout(950)
    return True


def run() -> None:
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_dir = ROOT / "proofpacks" / ts
    out_dir.mkdir(parents=True, exist_ok=True)
    shots: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # Desktop capture set
        desktop = browser.new_context(viewport={"width": 1680, "height": 1060})
        page = desktop.new_page()
        page.on("dialog", lambda d: d.accept())
        login(page)

        goto(page, "home.html", 800)
        p1 = out_dir / "n30_home_shell_desktop.png"
        page.screenshot(path=str(p1), full_page=False)
        shots.append(str(p1))

        goto(page, "search.html", 900)
        page.select_option("[data-search-material-goal]", "water_resistance")
        page.wait_for_timeout(1200)
        p2 = out_dir / "n30_search_shell_desktop.png"
        page.screenshot(path=str(p2), full_page=False)
        shots.append(str(p2))

        if open_results_from_search(page, "water_resistance"):
            p3 = out_dir / "n30_results_shell_desktop.png"
            page.screenshot(path=str(p3), full_page=False)
            shots.append(str(p3))

            moved_detail = False
            if page.locator("[data-top5-list] a.solid-link").count():
                page.locator("[data-top5-list] a.solid-link").first.click()
                page.wait_for_timeout(1000)
                moved_detail = page.locator("[data-detail-root]").count() > 0
            if moved_detail:
                p4 = out_dir / "n30_detail_shell_desktop.png"
                page.screenshot(path=str(p4), full_page=False)
                shots.append(str(p4))

                if page.locator("[data-exp-start-detail]").count():
                    page.locator("[data-exp-start-detail]").first.click()
                    page.wait_for_timeout(1000)
                    if page.locator("[data-experiment-root]").count():
                        p5 = out_dir / "n30_experiment_shell_desktop.png"
                        page.screenshot(path=str(p5), full_page=False)
                        shots.append(str(p5))

        desktop.close()

        # Mid width capture
        mid = browser.new_context(viewport={"width": 980, "height": 1060})
        mid_page = mid.new_page()
        mid_page.on("dialog", lambda d: d.accept())
        login(mid_page)
        goto(mid_page, "search.html", 950)
        mid_page.select_option("[data-search-material-goal]", "lightweight")
        mid_page.wait_for_timeout(1200)
        p6 = out_dir / "n30_search_shell_mid.png"
        mid_page.screenshot(path=str(p6), full_page=False)
        shots.append(str(p6))
        mid.close()

        # Narrow capture set
        narrow = browser.new_context(viewport={"width": 560, "height": 1100})
        m = narrow.new_page()
        m.on("dialog", lambda d: d.accept())
        login(m)

        goto(m, "home.html", 900)
        p7 = out_dir / "n30_home_shell_narrow.png"
        m.screenshot(path=str(p7), full_page=False)
        shots.append(str(p7))

        goto(m, "search.html", 950)
        m.select_option("[data-search-material-goal]", "water_resistance")
        m.wait_for_timeout(1200)
        p8 = out_dir / "n30_search_shell_narrow.png"
        m.screenshot(path=str(p8), full_page=False)
        shots.append(str(p8))

        if open_results_from_search(m, "water_resistance"):
            p9 = out_dir / "n30_results_shell_narrow.png"
            m.screenshot(path=str(p9), full_page=False)
            shots.append(str(p9))
            if m.locator("[data-top5-list] a.solid-link").count():
                m.locator("[data-top5-list] a.solid-link").first.click()
                m.wait_for_timeout(950)
                if m.locator("[data-detail-root]").count():
                    p10 = out_dir / "n30_detail_shell_narrow.png"
                    m.screenshot(path=str(p10), full_page=False)
                    shots.append(str(p10))
                    if m.locator("[data-exp-start-detail]").count():
                        m.locator("[data-exp-start-detail]").first.click()
                        m.wait_for_timeout(900)
                        if m.locator("[data-experiment-root]").count():
                            p11 = out_dir / "n30_experiment_shell_narrow.png"
                            m.screenshot(path=str(p11), full_page=False)
                            shots.append(str(p11))

        narrow.close()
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
