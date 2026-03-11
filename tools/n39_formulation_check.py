from __future__ import annotations

import json
from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173
GOAL_TEXT = "flexible board low density insulation"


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


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login_if_needed(page)
        goto(page, "search.html#mode-ai", 1100)
        page.fill("[name='formulationGoalInput']", GOAL_TEXT)
        page.click("[data-search-formulation] button[type='submit']", no_wait_after=True)
        page.wait_for_timeout(1400)
        page.wait_for_url("**/results.html**", timeout=30000)
        page.wait_for_timeout(1000)

        parser_eval = page.evaluate(
            """() => {
              const api = window.CERAKO_FORMULATION_ENGINE;
              if (!api) return { api: false };
              const parsed = api.parseGoalInput('flexible board low density insulation');
              const profile = api.buildConstraintProfile(parsed || {});
              const estimated = api.estimateProperties({ targetProperty: '유연성', keyIngredientsRaw: 'PVA fiber' }, profile, 'Balanced');
              return {
                api: true,
                parsed,
                profile,
                estimated,
              };
            }"""
        )
        parsed = parser_eval.get("parsed", {}) if isinstance(parser_eval, dict) else {}
        est = parser_eval.get("estimated", {}) if isinstance(parser_eval, dict) else {}
        print("goal_parser_available", bool(parser_eval.get("api")) if isinstance(parser_eval, dict) else False)
        print("goal_parser_flexibility", bool(parsed.get("flexibility")))
        print("goal_parser_low_density", bool(parsed.get("low_density")))
        print("goal_parser_insulation", bool(parsed.get("insulation")))
        print("property_estimation_range_ok", all(
            0 <= int(est.get(k, -1)) <= 100
            for k in ["flexibility_score", "density_estimate", "insulation_score", "strength_index"]
        ))

        panel_visible = page.locator("[data-results-formulation-panel]").is_visible() if page.locator("[data-results-formulation-panel]").count() else False
        cards = page.locator("[data-formulation-card]").count()
        bars = page.locator(".formulation-card .property-bar").count()
        print("formulation_panel_visible", panel_visible)
        print("candidate_recipe_3_created", cards >= 3, cards)
        print("property_bars_visible", bars >= 4, bars)

        base_href = page.evaluate(
            """() => {
              const link = document.querySelector('[data-formulation-card] a[href*=\"detail.html?code=\"]');
              return link ? String(link.getAttribute('href') || '') : '';
            }"""
        )
        detail_ok = False
        variant_ok = False
        if base_href:
            goto(page, base_href.lstrip("./"), 1300)
            detail_ok = page.locator("[data-detail-generate-variant]").count() > 0
            print("detail_generate_variant_button_visible", detail_ok)
            if detail_ok:
                page.locator("[data-detail-generate-variant]").first.click()
                page.wait_for_timeout(1300)
                variant_ok = ("variantCode=" in page.url) or (page.locator("[data-variant-history]").count() > 0)
        print("detail_generate_variant_action_ok", variant_ok)

        print("n39_formulation_check_done", json.dumps({"ok": True}, ensure_ascii=False))
        context.close()
        browser.close()


if __name__ == "__main__":
    run()
