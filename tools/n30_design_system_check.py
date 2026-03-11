from __future__ import annotations

from pathlib import Path
import re

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173
ROOT = Path(__file__).resolve().parents[2]


def goto(page: Page, path: str, wait: int = 800) -> None:
    page.goto(f"http://{HOST}:{PORT}/{path}", wait_until="networkidle")
    page.wait_for_timeout(wait)


def login(page: Page) -> None:
    goto(page, "home.html", 500)
    if page.locator("input[name='password']").count():
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(700)


def css(page: Page, selector: str, prop: str) -> str:
    if not page.locator(selector).count():
        return ""
    return str(
        page.evaluate(
            """([sel, key]) => {
                const el = document.querySelector(sel);
                if (!el) return "";
                return getComputedStyle(el)[key] || "";
            }""",
            [selector, prop],
        )
    )


def number_px(value: str) -> float:
    raw = (value or "").strip().lower().replace("px", "")
    try:
        return float(raw)
    except Exception:
        return 0.0


def open_results_from_search(page: Page, goal_key: str = "water_resistance", keyword: str = "") -> bool:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(180)
    page.select_option("[data-search-material-goal]", goal_key)
    page.wait_for_timeout(1200)
    href = page.evaluate(
        """
        (kw) => {
          const cards = Array.from(document.querySelectorAll('[data-gold-card]'));
          if (!cards.length) return '';
          const low = String(kw || '').toLowerCase();
          let card = cards[0];
          if (low) {
            const hit = cards.find((c) => (c.innerText || '').toLowerCase().includes(low));
            if (hit) card = hit;
          }
          const allBtn = Array.from(card.querySelectorAll('.gold-card-actions a.ghost-btn'))
            .find((a) => (a.textContent || '').includes('전체'));
          return allBtn ? (allBtn.getAttribute('href') || '') : '';
        }
        """,
        keyword,
    )
    if not href:
        return False
    page.goto(f"http://{HOST}:{PORT}/{href.lstrip('./')}", wait_until="networkidle")
    page.wait_for_timeout(900)
    return True


def nav_layout_probe(page: Page) -> dict[str, float | str | bool]:
    return page.evaluate(
        """
        () => {
          const nav = document.querySelector('.top-nav');
          const brand = document.querySelector('.brand');
          const links = document.querySelector('.nav-links');
          const util = document.querySelector('.compare-chip');
          if (!nav || !brand || !links || !util) return {};
          const navRect = nav.getBoundingClientRect();
          const brandRect = brand.getBoundingClientRect();
          const linksRect = links.getBoundingClientRect();
          const utilRect = util.getBoundingClientRect();
          const style = getComputedStyle(nav);
          const linkStyle = getComputedStyle(links);
          return {
            navDisplay: style.display,
            navTemplate: style.gridTemplateAreas || "",
            linksWrap: linkStyle.flexWrap,
            linksOverflowX: linkStyle.overflowX,
            navOverflowSafe: nav.scrollWidth <= nav.clientWidth + 2,
            linksStartsAfterHeaderRows: linksRect.top >= Math.max(brandRect.bottom, utilRect.bottom) - 2,
            navHeight: navRect.height,
            linksHeight: linksRect.height,
          };
        }
        """
    )


def local_brand_title_sanity() -> tuple[bool, bool]:
    html_files = [
        ROOT / "ui_mvp" / "home.html",
        ROOT / "ui_mvp" / "search.html",
        ROOT / "ui_mvp" / "results.html",
        ROOT / "ui_mvp" / "detail.html",
        ROOT / "ui_mvp" / "compare.html",
        ROOT / "ui_mvp" / "experiment-log.html",
        ROOT / "ui_mvp" / "additive-studio.html",
    ]
    all_ok = True
    typo_free = True
    for path in html_files:
        text = path.read_text(encoding="utf-8")
        if "CHOI's R&D Copilot" not in text:
            all_ok = False
        if re.search(r"Copilo(?!t)", text):
            typo_free = False
    return all_ok, typo_free


def run() -> None:
    files_brand_ok, typo_free = local_brand_title_sanity()
    print("local_brand_string_ok", files_brand_ok)
    print("local_title_typo_free", typo_free)

    pages = ["home.html", "search.html", "results.html", "detail.html", "experiment-log.html"]
    desktop_summary_style: dict[str, str] = {}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # Desktop
        context = browser.new_context(viewport={"width": 1600, "height": 1040})
        page = context.new_page()
        page.on("dialog", lambda d: d.accept())
        login(page)

        for idx, path in enumerate(pages):
            if path == "results.html":
                opened = open_results_from_search(page, "water_resistance")
                print("desktop_results_opened_from_search", opened)
                if not opened:
                    goto(page, path, 800)
            else:
                goto(page, path, 800)
            title = page.title()
            brand = page.locator(".brand").first.inner_text() if page.locator(".brand").count() else ""
            nav_display = css(page, ".top-nav", "display")
            print(f"{path}_title_ok", "CHOI's R&D Copilot" in title)
            print(f"{path}_brand_ok", "CHOI's" in brand and "Copilot" in brand)
            print(f"{path}_top_nav_grid", nav_display == "grid")
            if idx == 0:
                desktop_summary_style = {
                    "font": css(page, ".counter-bar", "fontSize"),
                    "radius": css(page, ".counter-bar", "borderRadius"),
                    "padTop": css(page, ".counter-bar", "paddingTop"),
                    "padLeft": css(page, ".counter-bar", "paddingLeft"),
                }
            else:
                print(f"{path}_counter_font_consistent", css(page, ".counter-bar", "fontSize") == desktop_summary_style.get("font", ""))
                print(f"{path}_counter_radius_consistent", css(page, ".counter-bar", "borderRadius") == desktop_summary_style.get("radius", ""))

        # style checks on results page (chip/panel-title assured)
        opened = open_results_from_search(page, "water_resistance")
        print("desktop_results_reopen_for_style_checks", opened)
        goto(page, "search.html", 800)
        print("desktop_primary_btn_min_h_ge_40", number_px(css(page, ".primary-btn", "minHeight")) >= 40)
        goto(page, "home.html", 800)
        print("desktop_secondary_btn_min_h_ge_40", number_px(css(page, ".secondary-btn", "minHeight")) >= 40)
        if opened:
            open_results_from_search(page, "water_resistance")
        print("desktop_chip_font_ge_12", number_px(css(page, ".chip", "fontSize")) >= 12)
        print("desktop_input_font_ge_15", number_px(css(page, "input[type='text']", "fontSize")) >= 15)
        print("desktop_section_title_ge_17", number_px(css(page, ".panel-title", "fontSize")) >= 17)
        desktop_nav_probe = nav_layout_probe(page)
        print("desktop_nav_probe", desktop_nav_probe)

        context.close()

        # Narrow / mobile-like
        narrow = browser.new_context(viewport={"width": 560, "height": 1080})
        m = narrow.new_page()
        m.on("dialog", lambda d: d.accept())
        login(m)
        for path in ["home.html", "search.html"]:
            goto(m, path, 900)
            probe = nav_layout_probe(m)
            print(f"{path}_narrow_nav_display_grid", probe.get("navDisplay") == "grid")
            print(f"{path}_narrow_links_nowrap", probe.get("linksWrap") == "nowrap")
            print(f"{path}_narrow_links_overflow_auto", probe.get("linksOverflowX") in ("auto", "scroll"))
            print(f"{path}_narrow_row_separation_ok", bool(probe.get("linksStartsAfterHeaderRows")))

        opened = open_results_from_search(m, "water_resistance")
        print("narrow_results_opened_from_search", opened)
        if opened:
            probe = nav_layout_probe(m)
            print("results_narrow_nav_display_grid", probe.get("navDisplay") == "grid")
            print("results_narrow_row_separation_ok", bool(probe.get("linksStartsAfterHeaderRows")))
            print("results_narrow_links_overflow_auto", probe.get("linksOverflowX") in ("auto", "scroll"))

            # results -> detail -> experiment flow check
            moved_detail = False
            if m.locator("[data-top5-list] a.solid-link").count():
                m.locator("[data-top5-list] a.solid-link").first.click()
                m.wait_for_timeout(900)
                moved_detail = m.locator("[data-detail-root]").count() > 0
            print("flow_results_to_detail_ok", moved_detail)

            moved_exp = False
            if moved_detail and m.locator("[data-exp-start-detail]").count():
                m.locator("[data-exp-start-detail]").first.click()
                m.wait_for_timeout(900)
                moved_exp = m.locator("[data-experiment-root]").count() > 0
            print("flow_detail_to_experiment_ok", moved_exp)
            if moved_exp:
                cols = m.evaluate(
                    """() => {
                        const el = document.querySelector('.session-action-grid');
                        if (!el) return 0;
                        const raw = (getComputedStyle(el).gridTemplateColumns || '').trim();
                        if (!raw) return 0;
                        return raw.split(' ').filter(Boolean).length;
                    }"""
                )
                print("experiment_narrow_button_grid_single_col", cols == 1)

        narrow.close()
        browser.close()


if __name__ == "__main__":
    run()
