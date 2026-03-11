from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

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
        page.wait_for_timeout(600)


def prepare_search_water(page: Page) -> None:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(200)
    page.select_option("[data-search-material-goal]", "water_resistance")
    page.wait_for_timeout(1200)


def run() -> None:
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    pack_dir = PROOF_ROOT / stamp
    shot_dir = pack_dir / "screens"
    shot_dir.mkdir(parents=True, exist_ok=True)

    data = {"timestamp": stamp, "screenshots": {}, "notes": {}}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login(page)
        prepare_search_water(page)

        page.eval_on_selector_all(
            "[data-search-material-recommend] details",
            "els => els.forEach(el => { el.open = true; })",
        )
        page.wait_for_timeout(300)
        data["screenshots"]["search_gold_full"] = str((shot_dir / "01_search_gold_full.png").resolve())
        page.screenshot(path=data["screenshots"]["search_gold_full"], full_page=True)

        first_gold_mid = page.locator("[data-gold-card]").first.get_attribute("data-material-id") or ""
        first_gold_label = (page.locator("[data-gold-card] h4").first.inner_text() or "").strip()
        page.click(f"[data-gold-shortlist-btn='{first_gold_mid}']")
        page.wait_for_timeout(400)
        data["screenshots"]["search_top5_focus"] = str((shot_dir / "02_search_top5_focus.png").resolve())
        page.locator("[data-search-gold-shortlist]").screenshot(path=data["screenshots"]["search_top5_focus"])

        top5_codes = page.evaluate(
            """
            () => Array.from(document.querySelectorAll('[data-search-gold-shortlist] [data-shortlist-row]'))
              .map(a => a.getAttribute('data-recipe-code') || '')
              .filter(Boolean)
            """
        )
        data["notes"]["top5_codes_search"] = top5_codes
        href = page.locator("[data-search-gold-shortlist] .card-actions a.ghost-btn").first.get_attribute("href") or ""

        goto(page, href.lstrip("/"), 1100)
        data["screenshots"]["results_focus_top5"] = str((shot_dir / "03_results_focus_top5.png").resolve())
        page.screenshot(path=data["screenshots"]["results_focus_top5"], full_page=True)
        results_top5_codes = page.evaluate(
            """
            () => Array.from(document.querySelectorAll('[data-top5-list] .recipe-code'))
              .map(el => (el.textContent || '').trim())
              .filter(Boolean)
              .slice(0, 5)
            """
        )
        data["notes"]["top5_codes_results"] = results_top5_codes
        data["notes"]["top5_match"] = top5_codes[:5] == results_top5_codes[:5]
        data["notes"]["first_gold_material"] = first_gold_label

        page.click("[data-top5-list] .card-actions a.solid-link")
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(500)
        data["screenshots"]["detail_shortlist_reason"] = str((shot_dir / "04_detail_shortlist_reason.png").resolve())
        page.screenshot(path=data["screenshots"]["detail_shortlist_reason"], full_page=True)

        goto(page, "results.html", 900)
        if page.locator("[data-top5-list] [data-compare]").count() >= 2:
            page.locator("[data-top5-list] [data-compare]").nth(0).click()
            page.wait_for_timeout(150)
            page.locator("[data-top5-list] [data-compare]").nth(1).click()
            page.wait_for_timeout(150)
        goto(page, "compare.html", 900)
        data["screenshots"]["compare_core_reason"] = str((shot_dir / "05_compare_core_reason.png").resolve())
        page.screenshot(path=data["screenshots"]["compare_core_reason"], full_page=True)

        waterborne = page.evaluate(
            """
            async () => {
              const res = await fetch('/assets/materials.full.json');
              const rows = await res.json();
              const found = (rows || []).find(m => {
                const t = [m.standardName || '', m.aliases || ''].join(' ').toLowerCase();
                return t.includes('waterborne polyurethane');
              });
              if (!found) return null;
              return {
                materialId: String(found.materialId || ''),
                label: String(found.standardName || found.materialId || ''),
              };
            }
            """
        )
        if waterborne and waterborne.get("materialId"):
            sparse_url = (
                f"results.html?axis=material&mode=OR&materialGoal=water_resistance&materialIds={quote(waterborne['materialId'])}"
                f"&fromShortlist=1&shortlistSource=search&shortlistTier=gold&shortlistMaterialId={quote(waterborne['materialId'])}"
                f"&shortlistMaterial={quote(waterborne.get('label', waterborne['materialId']))}&shortlistGoalKey=water_resistance"
            )
            goto(page, sparse_url, 1100)
            data["screenshots"]["sparse_case"] = str((shot_dir / "06_sparse_case_waterborne.png").resolve())
            page.screenshot(path=data["screenshots"]["sparse_case"], full_page=True)
            data["notes"]["waterborne_present"] = True
        else:
            data["notes"]["waterborne_present"] = False

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
