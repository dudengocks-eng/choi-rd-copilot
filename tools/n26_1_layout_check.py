from __future__ import annotations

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


def prepare_goal(page: Page, goal_key: str) -> None:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(200)
    page.select_option("[data-search-material-goal]", goal_key)
    page.wait_for_timeout(1200)


def analyze_layout(page: Page) -> dict:
    return page.evaluate(
        """
        () => {
          const cards = Array.from(document.querySelectorAll('[data-gold-card]'));
          const rowNodes = Array.from(document.querySelectorAll('[data-search-material-recommend] > .tier-row'));
          const rowClasses = rowNodes.map(n => n.className);
          const hasRowOrder =
            rowClasses.length >= 3 &&
            /tier-row-gold/.test(rowClasses[0] || "") &&
            /tier-row-silver/.test(rowClasses[1] || "") &&
            /tier-row-bronze/.test(rowClasses[2] || "");
          const silverDetails = document.querySelector('.tier-row-silver details.material-expand-block');
          const bronzeDetails = document.querySelector('.tier-row-bronze details.material-expand-block');
          const silverPreview = document.querySelector('.tier-row-silver .tier-row-preview');
          const bronzePreview = document.querySelector('.tier-row-bronze .tier-row-preview');
          const rects = cards.map(card => {
            const r = card.getBoundingClientRect();
            const action = card.querySelector('.gold-card-actions');
            const reason = card.querySelector('.gold-card-reason');
            const top3 = card.querySelectorAll('.gold-top3-row');
            const metrics = card.querySelector('.gold-quick-grid');
            const btns = action ? action.querySelectorAll('button,a') : [];
            const btnHeights = Array.from(btns).map(b => b.getBoundingClientRect().height);
            return {
              left: r.left, top: r.top, right: r.right, bottom: r.bottom,
              w: r.width, h: r.height,
              hasReason: !!reason,
              hasMetrics: !!metrics,
              top3Count: top3.length,
              hasAction: !!action,
              btnCount: btns.length,
              btnHeights: btnHeights,
            };
          });
          let overlap = 0;
          for (let i = 0; i < rects.length; i += 1) {
            for (let j = i + 1; j < rects.length; j += 1) {
              const a = rects[i];
              const b = rects[j];
              const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
              const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
              if (ix * iy > 1) overlap += 1;
            }
          }
          const leftBuckets = Array.from(new Set(rects.map(r => Math.round(r.left / 10) * 10)));
          const hasBlocks = rects.every(r => r.hasReason && r.hasMetrics && r.top3Count >= 1 && r.hasAction && r.btnCount >= 2);
          const allBtnHeights = rects.flatMap(r => r.btnHeights || []);
          const baseH = allBtnHeights.length ? allBtnHeights[0] : 0;
          const actionAligned = rects.every(r => r.hasAction && r.btnCount >= 2 && (r.btnHeights || []).every(h => Math.abs(h - baseH) <= 4));
          const top3Readable = rects.every(r => r.top3Count >= 1);
          return {
            goldCount: rects.length,
            overlapCount: overlap,
            columns: leftBuckets.length,
            hasBlocks,
            actionAligned,
            top3Readable,
            rowOrderOk: hasRowOrder,
            silverFoldExists: !!silverDetails,
            bronzeFoldExists: !!bronzeDetails,
            silverFoldClosed: silverDetails ? !silverDetails.open : false,
            bronzeFoldClosed: bronzeDetails ? !bronzeDetails.open : false,
            silverPreview: !!silverPreview,
            bronzePreview: !!bronzePreview,
          };
        }
        """
    )


def run() -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login(page)

        for goal_key, goal_name in [("water_resistance", "내수성"), ("lightweight", "경량성")]:
            prepare_goal(page, goal_key)
            m = analyze_layout(page)
            print(f"{goal_name}_gold_count_ge_5", m["goldCount"] >= 5)
            print(f"{goal_name}_overlap_free", m["overlapCount"] == 0)
            print(f"{goal_name}_columns_ge_3", m["columns"] >= 3)
            print(f"{goal_name}_blocks_ok", bool(m["hasBlocks"]))
            print(f"{goal_name}_top3_readable", bool(m["top3Readable"]))
            print(f"{goal_name}_action_aligned", bool(m["actionAligned"]))
            print(f"{goal_name}_tier_row_order_ok", bool(m["rowOrderOk"]))
            print(f"{goal_name}_silver_fold_exists", bool(m["silverFoldExists"]))
            print(f"{goal_name}_bronze_fold_exists", bool(m["bronzeFoldExists"]))
            print(f"{goal_name}_silver_default_closed", bool(m["silverFoldClosed"]))
            print(f"{goal_name}_bronze_default_closed", bool(m["bronzeFoldClosed"]))
            print(f"{goal_name}_silver_preview_exists", bool(m["silverPreview"]))
            print(f"{goal_name}_bronze_preview_exists", bool(m["bronzePreview"]))

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
