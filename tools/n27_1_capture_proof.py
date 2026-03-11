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


def open_results_from_search(page: Page, goal_key: str, keyword: str = "") -> bool:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(200)
    page.select_option("[data-search-material-goal]", goal_key)
    page.wait_for_timeout(1400)
    js = """
    (kw) => {
      const cards = Array.from(document.querySelectorAll('[data-gold-card]'));
      if (!cards.length) return '';
      const low = String(kw || '').toLowerCase();
      let target = cards[0];
      if (low) {
        const hit = cards.find(c => (c.innerText || '').toLowerCase().includes(low));
        if (hit) target = hit;
      }
      return target.querySelector('.gold-card-actions a.ghost-btn')?.getAttribute('href') || '';
    }
    """
    href = page.evaluate(js, keyword)
    if not href:
        return False
    page.goto(f"http://{HOST}:{PORT}/{str(href).lstrip('./')}", wait_until="networkidle")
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

        if open_results_from_search(page, "flexibility", "pva"):
            out["screenshots"]["results_flex_pva"] = str((shot_dir / "01_results_flex_pva.png").resolve())
            page.screenshot(path=out["screenshots"]["results_flex_pva"], full_page=True)

            if page.locator("[data-top5-list] a.solid-link").count():
                page.locator("[data-top5-list] a.solid-link").first.click()
                page.wait_for_timeout(900)
                out["screenshots"]["detail_flex_repro_pack"] = str((shot_dir / "02_detail_flex_repro_pack.png").resolve())
                page.screenshot(path=out["screenshots"]["detail_flex_repro_pack"], full_page=True)

            if open_results_from_search(page, "flexibility", "pva") and page.locator("[data-results-primary-start='primary']").count():
                page.locator("[data-results-primary-start='primary']").first.click()
                page.wait_for_timeout(1000)
                out["screenshots"]["experiment_repro_injected"] = str((shot_dir / "03_experiment_repro_injected.png").resolve())
                page.screenshot(path=out["screenshots"]["experiment_repro_injected"], full_page=True)

        goto(page, "detail.html?code=CER-STR-NB01-0001-v1", 1000)
        out["screenshots"]["detail_status_A"] = str((shot_dir / "04_detail_status_A_direct.png").resolve())
        page.screenshot(path=out["screenshots"]["detail_status_A"], full_page=True)

        goto(page, "detail.html?code=CER-REP-NB07-0001-v1", 1000)
        out["screenshots"]["detail_status_B"] = str((shot_dir / "05_detail_status_B_convertible.png").resolve())
        page.screenshot(path=out["screenshots"]["detail_status_B"], full_page=True)

        goto(page, "detail.html?code=CER-COT-NB20-0005-v1", 1000)
        out["screenshots"]["detail_status_C_warning"] = str((shot_dir / "06_detail_status_C_non_convertible_warning.png").resolve())
        page.screenshot(path=out["screenshots"]["detail_status_C_warning"], full_page=True)

        if open_results_from_search(page, "water_resistance"):
            out["screenshots"]["results_water_repro"] = str((shot_dir / "07_results_water_repro.png").resolve())
            page.screenshot(path=out["screenshots"]["results_water_repro"], full_page=True)

        if open_results_from_search(page, "lightweight"):
            out["screenshots"]["results_light_repro"] = str((shot_dir / "08_results_light_repro.png").resolve())
            page.screenshot(path=out["screenshots"]["results_light_repro"], full_page=True)

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
