from playwright.sync_api import sync_playwright


HOST = "127.0.0.1"
PORT = 4173
GOALS = [
    "flexibility",
    "lightweight",
    "fire_resistance",
    "flame_retardant",
    "water_resistance",
    "acid_resistance",
    "surface_hardness",
    "insulation",
    "adsorption",
    "high_strength",
]


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1600, "height": 1000})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(500)

        page.goto(f"http://{HOST}:{PORT}/search.html#mode-material", wait_until="networkidle")
        for key in GOALS:
            page.select_option("[data-search-material-goal]", key)
            page.wait_for_timeout(700)
            top_count = page.locator("[data-search-material-recommend] .material-priority-block .material-option-tile").count()
            expanded_summary = page.locator("[data-search-material-recommend] .material-expand-block > summary").first
            expanded_text = expanded_summary.inner_text().strip() if expanded_summary.count() else ""
            print(key, "top", top_count, "expanded", bool(expanded_text))

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
