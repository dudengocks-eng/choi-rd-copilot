from __future__ import annotations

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
    page.click("[data-auth-form] button[type='submit']")
    page.wait_for_timeout(900)
    if page.locator("[data-auth-change-form]").count() and page.locator("[data-auth-change-form]").is_visible():
        page.fill("[data-auth-change-form] input[name='newPassword']", "0000")
        page.fill("[data-auth-change-form] input[name='confirmPassword']", "0000")
        page.click("[data-auth-change-form] button[type='submit']")
        page.wait_for_timeout(900)


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login_if_needed(page)
        goto(page, "data-admin.html", 1200)
        rec_indicator_count = page.locator("[data-queue-recommend]").count()
        print("queue_recommend_indicator_visible", rec_indicator_count > 0, rec_indicator_count)
        recipe_code = page.locator("[data-admin-recipe-action='create-session']").first.get_attribute("data-code") or ""
        print("recipe_code_for_detail", bool(recipe_code), recipe_code)

        goto(page, f"detail.html?code={recipe_code}", 1200)
        rec_root = page.locator(f"[data-detail-recommendations='{recipe_code}']")
        print("detail_recommend_section_visible", rec_root.count() > 0)

        all_cards = page.locator("[data-recommend-strategy]")
        print("recommend_card_count_3", all_cards.count() == 3, all_cards.count())

        strategies = ["Conservative", "Balanced", "Aggressive"]
        for s in strategies:
            card = page.locator(f"[data-recommend-strategy='{s}']")
            print(f"strategy_{s.lower()}_visible", card.count() > 0)
            if card.count():
                text = card.first.inner_text()
                print(f"strategy_{s.lower()}_has_additive", "Additive:" in text)
                print(f"strategy_{s.lower()}_has_effect", "Effect:" in text)
                print(f"strategy_{s.lower()}_has_risk", "Risk:" in text)
                print(f"strategy_{s.lower()}_has_difficulty", "Difficulty:" in text)

        # at least one strategy should resolve a concrete additive
        non_empty = page.evaluate(
            """() => Array.from(document.querySelectorAll('[data-recommend-strategy]'))
              .map((el) => el.textContent || '')
              .some((txt) => /Additive:\\s*(?!-\\b)/.test(txt));"""
        )
        print("at_least_one_additive_matched", bool(non_empty))

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
