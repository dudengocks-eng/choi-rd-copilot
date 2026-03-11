import re
import json
from pathlib import Path

from playwright.sync_api import sync_playwright


HOST = "127.0.0.1"
PORT = 4173
ROOT = Path(__file__).resolve().parents[1]
RECIPES_PATH = ROOT / "assets" / "recipes.full.json"


def extract_count(text):
    m = re.search(r"(\d+)", text or "")
    if not m:
        return 0
    return int(m.group(1))


def run():
    recipes = json.loads(RECIPES_PATH.read_text(encoding="utf-8"))
    searchable = [r for r in recipes if r.get("searchable")]

    def expected_counts(material_id):
        related = []
        for row in searchable:
            hits = row.get("materialHits") or []
            if any(h.get("materialId") == material_id for h in hits):
                related.append(row)
        success = 0
        for row in related:
            text = f"{row.get('outcome', '')} {row.get('outcomeReason', '')}".lower()
            if any(t in text for t in ["성공", "success", "pass", "합격", "ok", "양호"]):
                success += 1
        return len(related), success

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(500)

        page.goto(f"http://{HOST}:{PORT}/search.html#mode-material", wait_until="networkidle")
        page.select_option("[data-search-material-goal]", "water_resistance")
        page.wait_for_timeout(900)

        container = page.locator("[data-search-material-recommend]")
        panel = page.locator("[data-search-gold-shortlist]")

        gold_declared = int(container.get_attribute("data-gold-count") or "0")
        silver_declared = int(container.get_attribute("data-silver-count") or "0")
        bronze_declared = int(container.get_attribute("data-bronze-count") or "0")

        gold_cards = container.locator("[data-gold-card]")
        gold_displayed = gold_cards.count()
        silver_displayed = container.locator('[data-material-tier="silver"]').count()
        bronze_displayed = container.locator('[data-material-tier="bronze"]').count()

        summary_nodes = container.locator(".material-expand-block > summary")
        silver_summary = summary_nodes.nth(0).inner_text() if summary_nodes.count() > 0 else ""
        bronze_summary = summary_nodes.nth(1).inner_text() if summary_nodes.count() > 1 else ""
        silver_summary_count = extract_count(silver_summary)
        bronze_summary_count = extract_count(bronze_summary)

        print("gold_declared", gold_declared)
        print("gold_displayed", gold_displayed)
        print("silver_declared", silver_declared)
        print("silver_displayed", silver_displayed)
        print("silver_summary_count", silver_summary_count)
        print("bronze_declared", bronze_declared)
        print("bronze_displayed", bronze_displayed)
        print("bronze_summary_count", bronze_summary_count)

        for idx in range(gold_displayed):
            card = gold_cards.nth(idx)
            material_id = card.get_attribute("data-material-id") or ""
            material_label = card.locator("header h4").inner_text().strip()
            related_display = int(card.get_attribute("data-related-count") or "0")
            success_display = int(card.get_attribute("data-success-count") or "0")
            top3_attr = card.get_attribute("data-top3-codes") or ""

            btn = card.locator("[data-gold-shortlist-btn]")
            if btn.count():
                btn.click()
            else:
                card.click()
            page.wait_for_timeout(250)

            panel_material_id = panel.get_attribute("data-shortlist-material-id") or ""
            panel_top3_attr = panel.get_attribute("data-shortlist-top3-codes") or ""
            panel_rows = panel.locator("[data-shortlist-row]")
            panel_top3_codes = []
            for j in range(min(3, panel_rows.count())):
                code = panel_rows.nth(j).get_attribute("data-recipe-code") or ""
                panel_top3_codes.append(code)
            metric_nodes = panel.locator(".gold-quick-metric strong")
            panel_related = int(metric_nodes.nth(0).inner_text()) if metric_nodes.count() > 0 else 0
            panel_success = int(metric_nodes.nth(1).inner_text()) if metric_nodes.count() > 1 else 0
            expected_related, expected_success = expected_counts(material_id)

            print(
                "gold_card",
                idx + 1,
                "material_id",
                material_id,
                "material_label",
                material_label,
                "related_display",
                related_display,
                "panel_related",
                panel_related,
                "expected_related",
                expected_related,
                "success_display",
                success_display,
                "panel_success",
                panel_success,
                "expected_success",
                expected_success,
                "top3_card",
                top3_attr,
                "top3_panel_attr",
                panel_top3_attr,
                "top3_panel_rows",
                "|".join(panel_top3_codes),
                "panel_material_id",
                panel_material_id,
                "count_match",
                int(related_display == panel_related == expected_related and success_display == panel_success == expected_success),
            )

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
