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


def login_if_needed(page: Page) -> None:
    goto(page, "home.html", 700)
    if page.locator("[data-auth-form]").count() == 0:
        return
    page.fill("input[name='email']", "dudengocks@gmail.com")
    page.fill("input[name='password']", "0000")
    page.click("[data-auth-form] button[type='submit']", no_wait_after=True)
    page.wait_for_timeout(900)
    if page.locator("[data-auth-change-form]").count() and page.locator("[data-auth-change-form]").is_visible():
        page.fill("[data-auth-change-form] input[name='newPassword']", "0000")
        page.fill("[data-auth-change-form] input[name='confirmPassword']", "0000")
        page.click("[data-auth-change-form] button[type='submit']", no_wait_after=True)
        page.wait_for_timeout(900)


def select_goal(page: Page) -> str:
    val = page.evaluate(
        """() => {
          const sel = document.querySelector('[data-search-material-goal]');
          if (!sel) return '';
          const opts = Array.from(sel.options || []);
          const target = opts.find(o => String(o.value || '').includes('water_resistance'))
            || opts.find(o => String(o.value || '').includes('flexibility'))
            || opts.find(o => String(o.value || '').trim() !== '');
          if (!target) return '';
          sel.value = target.value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          return target.value;
        }"""
    )
    page.wait_for_timeout(1100)
    return str(val or "")


def run() -> None:
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    pack_dir = PROOF_ROOT / stamp
    shot_dir = pack_dir / "screens"
    shot_dir.mkdir(parents=True, exist_ok=True)

    result: dict[str, object] = {
        "timestamp": stamp,
        "pack_dir": str(pack_dir.resolve()),
        "screenshots": {},
    }

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login_if_needed(page)
        goto(page, "search.html#mode-material", 1200)
        goal_key = select_goal(page)

        if page.locator("[data-gold-shortlist-btn]").count():
            page.locator("[data-gold-shortlist-btn]").first.click()
            page.wait_for_timeout(900)

        p1 = shot_dir / "01_similarity_engine.png"
        page.screenshot(path=str(p1.resolve()), full_page=False)
        result["screenshots"]["01_similarity_engine"] = str(p1.resolve())
        result["goal"] = goal_key

        panel = page.locator("[data-gold-card] .similar-recipes-panel").first
        p2 = shot_dir / "02_similar_recipes_panel.png"
        if panel.count():
            panel.scroll_into_view_if_needed()
            page.wait_for_timeout(250)
            panel.screenshot(path=str(p2.resolve()))
        else:
            page.screenshot(path=str(p2.resolve()), full_page=False)
        result["screenshots"]["02_similar_recipes_panel"] = str(p2.resolve())

        first_code = page.evaluate(
            """() => {
              const row = document.querySelector('[data-shortlist-row]');
              if (row) return String(row.getAttribute('data-recipe-code') || '');
              const codeNode = document.querySelector('[data-gold-card] .gold-top3-row strong');
              return codeNode ? String((codeNode.textContent || '').trim()) : '';
            }"""
        )
        if first_code:
            goto(page, f"detail.html?code={first_code}", 1300)
        else:
            goto(page, "detail.html", 1300)
        result["detail_code"] = first_code

        similar_card = page.locator("section.detail-console-layout .detail-card:has(h2:has-text('Similar Recipes'))").first
        p3 = shot_dir / "03_recipe_detail_similar.png"
        if similar_card.count():
            similar_card.scroll_into_view_if_needed()
            page.wait_for_timeout(250)
            similar_card.screenshot(path=str(p3.resolve()))
        else:
            page.screenshot(path=str(p3.resolve()), full_page=False)
        result["screenshots"]["03_recipe_detail_similar"] = str(p3.resolve())

        additive_card = page.locator("section.detail-console-layout .detail-card:has(h2:has-text('Additive Recommendation Foundation'))").first
        p4 = shot_dir / "04_additive_recommendation.png"
        if additive_card.count():
            additive_card.scroll_into_view_if_needed()
            page.wait_for_timeout(250)
            additive_card.screenshot(path=str(p4.resolve()))
        else:
            page.screenshot(path=str(p4.resolve()), full_page=False)
        result["screenshots"]["04_additive_recommendation"] = str(p4.resolve())

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
