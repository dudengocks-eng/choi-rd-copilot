from __future__ import annotations

from urllib.parse import quote

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173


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


def recipe_counts_for_material(page: Page, material_id: str) -> tuple[int, int]:
    js = """
    async (mid) => {
      const res = await fetch('/assets/recipes.full.json');
      const rows = await res.json();
      const filtered = (rows || []).filter(r => {
        if (!r || !r.searchable) return false;
        const hits = Array.isArray(r.materialHits) ? r.materialHits : [];
        return hits.some(h => String(h.materialId || '') === String(mid || ''));
      });
      const success = filtered.filter(r => {
        const text = [r.outcome || '', r.outcomeReason || ''].join(' ').toLowerCase();
        return ['성공', 'success', 'pass', 'ok', '양호'].some(k => text.includes(k));
      }).length;
      return { related: filtered.length, success };
    }
    """
    out = page.evaluate(js, material_id)
    return int(out.get("related", 0)), int(out.get("success", 0))


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login(page)
        prepare_search_water(page)

        gold_cards = page.evaluate(
            """
            () => Array.from(document.querySelectorAll('[data-gold-card]')).map(card => {
              const id = card.getAttribute('data-material-id') || '';
              const label = (card.querySelector('h4')?.textContent || '').trim();
              const related = Number(card.getAttribute('data-related-count') || '0');
              const success = Number(card.getAttribute('data-success-count') || '0');
              const top3Codes = (card.getAttribute('data-top3-codes') || '').split('|').filter(Boolean);
              const top3EvidenceOk = Array.from(card.querySelectorAll('.gold-top3-row .gold-top-state')).every(el => (el.textContent || '').includes('/'));
              return { id, label, related, success, top3Codes, top3EvidenceOk };
            })
            """
        )
        gold_cards = gold_cards[:5]

        print("gold_count", len(gold_cards))
        print("gold_top3_evidence_all", all(bool(x.get("top3EvidenceOk")) for x in gold_cards))

        all_count_match = True
        all_top3_top5_match = True
        all_top5_results_match = True
        results_sections_ok = True
        detail_reason_ok = True
        compare_reason_ok = True

        for idx, card in enumerate(gold_cards):
            prepare_search_water(page)
            mid = card["id"]
            page.click(f"[data-gold-shortlist-btn='{mid}']")
            page.wait_for_timeout(350)

            top5_codes = page.evaluate(
                """
                () => Array.from(document.querySelectorAll('[data-search-gold-shortlist] [data-shortlist-row]'))
                  .map(a => a.getAttribute('data-recipe-code') || '')
                  .filter(Boolean)
                """
            )
            chip_ok = page.evaluate(
                """
                () => Array.from(document.querySelectorAll('[data-search-gold-shortlist] .shortlist-chip-line'))
                  .every(el => (el.textContent || '').includes('/'))
                """
            )
            related_real, success_real = recipe_counts_for_material(page, mid)

            count_match = (int(card["related"]) == related_real) and (int(card["success"]) == success_real)
            top3_match = card["top3Codes"] == top5_codes[:3]

            all_count_match = all_count_match and count_match
            all_top3_top5_match = all_top3_top5_match and top3_match and bool(chip_ok)

            href = page.locator("[data-search-gold-shortlist] .card-actions a.ghost-btn").first.get_attribute("href") or ""
            goto(page, href.lstrip("/"), 1000)

            results_top5_codes = page.evaluate(
                """
                () => Array.from(document.querySelectorAll('[data-top5-list] .recipe-code'))
                  .map(el => (el.textContent || '').trim())
                  .filter(Boolean)
                  .slice(0, 5)
                """
            )
            sections_text = page.locator("[data-recommend-root]").inner_text()
            focus_text = page.locator("[data-results-focus]").inner_text()
            sec_ok = all(
                x in sections_text
                for x in ["먼저 재현할 후보", "대안 후보", "주의 필요 후보"]
            )
            results_sections_ok = results_sections_ok and sec_ok and ("Search Gold 기준 추천" in focus_text)
            all_top5_results_match = all_top5_results_match and (top5_codes[:5] == results_top5_codes[:5])

            if idx == 0 and results_top5_codes:
                page.click("[data-top5-list] .card-actions a.solid-link")
                page.wait_for_load_state("networkidle")
                dtext = page.locator("[data-detail-root]").inner_text()
                detail_reason_ok = "Gold 숏리스트 포함 사유" in dtext
                goto(page, "results.html", 800)
                if page.locator("[data-top5-list] [data-compare]").count() >= 2:
                    page.locator("[data-top5-list] [data-compare]").nth(0).click()
                    page.wait_for_timeout(150)
                    page.locator("[data-top5-list] [data-compare]").nth(1).click()
                    page.wait_for_timeout(150)
                    goto(page, "compare.html", 900)
                    ctext = page.locator("[data-compare-root]").inner_text()
                    compare_reason_ok = "핵심 비교 근거" in ctext

        # Sparse case: Waterborne Polyurethane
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
        sparse_ok = False
        sparse_present = False
        if waterborne and waterborne.get("materialId"):
            sparse_present = True
            mid = waterborne["materialId"]
            label = waterborne.get("label", mid)
            url = (
                f"results.html?axis=material&mode=OR&materialGoal=water_resistance&materialIds={quote(mid)}"
                f"&fromShortlist=1&shortlistSource=search&shortlistTier=gold&shortlistMaterialId={quote(mid)}"
                f"&shortlistMaterial={quote(label)}&shortlistGoalKey=water_resistance"
            )
            goto(page, url, 1000)
            focus_text = page.locator("[data-results-focus]").inner_text()
            sparse_ok = ("확장 탐색 권장" in focus_text) or ("Silver 후보" in focus_text) or ("근거가 적어" in focus_text)

        print("count_match_all_gold", all_count_match)
        print("top3_top5_match_all_gold", all_top3_top5_match)
        print("top5_results_match_all_gold", all_top5_results_match)
        print("results_sections_ok", results_sections_ok)
        print("detail_shortlist_reason_ok", detail_reason_ok)
        print("compare_core_reason_ok", compare_reason_ok)
        print("waterborne_present", sparse_present)
        print("waterborne_sparse_fallback_ok", sparse_ok if sparse_present else False)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
