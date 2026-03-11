from playwright.sync_api import sync_playwright


HOST = "127.0.0.1"
PORT = 4173


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1680, "height": 1050})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(500)

        page.goto(f"http://{HOST}:{PORT}/search.html#mode-material", wait_until="networkidle")
        page.select_option("[data-search-material-goal]", "water_resistance")
        page.wait_for_timeout(1000)

        top_cards = page.locator("[data-search-material-recommend] .material-priority-block .material-option-tile strong")
        top = []
        for i in range(top_cards.count()):
            top.append(top_cards.nth(i).inner_text().strip())

        expanded_summary = page.locator("[data-search-material-recommend] .material-expand-block > summary")
        expanded_count = expanded_summary.first.inner_text().strip() if expanded_summary.count() else ""

        # open expanded candidates and collect a sample list
        if expanded_summary.count():
            expanded_summary.first.click()
            page.wait_for_timeout(400)
        ext_cards = page.locator("[data-search-material-recommend] .material-expand-block .material-option-tile strong")
        ext = []
        for i in range(ext_cards.count()):
            ext.append(ext_cards.nth(i).inner_text().strip())

        print("top_count", len(top))
        for i, name in enumerate(top[:10], 1):
            print(f"top_{i}", name)
        print("expanded_summary", expanded_count)
        print("expanded_count", len(ext))
        for i, name in enumerate(ext, 1):
            print(f"ext_{i}", name)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
