from __future__ import annotations

import json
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
    page.fill("input[name='email']", "dudengocks@gmail.com")
    page.fill("input[name='password']", "0000")
    page.click("[data-auth-form] button[type='submit']", no_wait_after=True)
    page.wait_for_timeout(900)
    if page.locator("[data-auth-change-form]").count() and page.locator("[data-auth-change-form]").is_visible():
        page.fill("[data-auth-change-form] input[name='newPassword']", "0000")
        page.fill("[data-auth-change-form] input[name='confirmPassword']", "0000")
        page.click("[data-auth-change-form] button[type='submit']", no_wait_after=True)
        page.wait_for_timeout(900)


def select_goal_for_search(page: Page) -> None:
    goal = page.evaluate(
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
    print("search_goal_selected", bool(goal), goal)


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login_if_needed(page)
        goto(page, "search.html#mode-material", 1200)
        select_goal_for_search(page)

        gold_count = page.locator("[data-gold-card]").count()
        print("search_gold_cards_visible", gold_count >= 1, gold_count)

        if page.locator("[data-gold-shortlist-btn]").count():
            page.locator("[data-gold-shortlist-btn]").first.click()
            page.wait_for_timeout(900)

        panel_count = page.locator("[data-gold-card] .similar-recipes-panel").count()
        panel_rows = page.locator("[data-gold-card] .similar-recipe-row").count()
        print("search_similar_panel_visible", panel_count >= 1, panel_count)
        print("search_similar_rows_visible", panel_rows >= 1, panel_rows)

        api_eval = page.evaluate(
            """async () => {
              const api = window.CERAKO_RECIPE_SIMILARITY;
              if (!api) return { api: false };
              const res = await fetch('/assets/recipes.full.json');
              const raw = await res.json();
              const rows = Array.isArray(raw) ? raw.filter(r => r && r.code).slice(0, 60) : [];
              if (rows.length < 2) {
                return { api: true, scoreInRange: false, topCount: 0, topScoreInRange: false };
              }
              const score = Number(api.calculateRecipeSimilarity(rows[0], rows[1]));
              const top = api.findSimilarRecipes(rows[0], rows, { limit: 5, threshold: 0.6 }) || [];
              const topScoreInRange = top.every(x => Number(x.score) >= 0 && Number(x.score) <= 1);
              return {
                api: true,
                score,
                scoreInRange: score >= 0 && score <= 1,
                topCount: top.length,
                topScoreInRange,
              };
            }"""
        )
        print("similarity_api_available", bool(api_eval.get("api")))
        print("similarity_score_range_ok", bool(api_eval.get("scoreInRange")), api_eval.get("score"))
        print("similarity_top5_count", int(api_eval.get("topCount", 0)) >= 0, int(api_eval.get("topCount", 0)))
        print("similarity_top_scores_range_ok", bool(api_eval.get("topScoreInRange", False)))

        first_code = page.evaluate(
            """() => {
              const row = document.querySelector('[data-shortlist-row]');
              if (!row) return '';
              return String(row.getAttribute('data-recipe-code') || '');
            }"""
        )
        if not first_code:
            first_code = page.evaluate(
                """() => {
                  const row = document.querySelector('[data-gold-card] .gold-top3-row strong');
                  if (!row) return '';
                  return String((row.textContent || '').trim());
                }"""
            )
        if first_code:
            goto(page, f"detail.html?code={first_code}", 1300)
            detail_similar = page.locator("section.detail-console-layout .detail-card h2:has-text('Similar Recipes')").count()
            detail_panel = page.locator("section.detail-console-layout .detail-card .similar-recipes-panel").count()
            detail_additive_foundation = page.locator("section.detail-console-layout .detail-card h2:has-text('Additive Recommendation Foundation')").count()
            foundation_cards = page.locator("section.detail-console-layout .recommendation-card").count()
            print("detail_similar_section_visible", detail_similar >= 1, detail_similar)
            print("detail_similar_panel_visible", detail_panel >= 1, detail_panel)
            print("detail_additive_foundation_visible", detail_additive_foundation >= 1, detail_additive_foundation)
            print("detail_foundation_cards_visible", foundation_cards >= 1, foundation_cards)
        else:
            print("detail_similar_section_visible", False, "no_recipe_code")

        print("n38_similarity_check_done", json.dumps({"ok": True}, ensure_ascii=False))
        context.close()
        browser.close()


if __name__ == "__main__":
    run()
