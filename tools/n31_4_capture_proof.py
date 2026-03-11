from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from urllib.parse import parse_qs, urlparse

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
    page.click("[data-auth-form] button[type='submit']")
    page.wait_for_timeout(900)
    if page.locator("[data-auth-change-form]").count() and page.locator("[data-auth-change-form]").is_visible():
        page.fill("[data-auth-change-form] input[name='newPassword']", "0000")
        page.fill("[data-auth-change-form] input[name='confirmPassword']", "0000")
        page.click("[data-auth-change-form] button[type='submit']")
        page.wait_for_timeout(900)


def ensure_data_admin_ready(page: Page) -> None:
    goto(page, "data-admin.html", 1100)
    if page.locator("[data-admin-recipe-action='create-session']").count() > 0:
        return
    if page.locator("[data-auth-form]").count() > 0:
        page.fill("input[name='email']", "dudengocks@gmail.com")
        page.fill("input[name='password']", "0000")
        page.click("[data-auth-form] button[type='submit']")
        page.wait_for_timeout(900)
    goto(page, "data-admin.html", 1200)
    page.wait_for_selector("[data-admin-recipe-action='create-session']", timeout=60000)


def shot(page: Page, path: Path) -> str:
    page.screenshot(path=str(path.resolve()), full_page=False)
    return str(path.resolve())


def qs(url: str, key: str) -> str:
    return (parse_qs(urlparse(url).query).get(key) or [""])[0]


def click_record_result(page: Page, session_id: str, result: str, note: str, operator: str) -> None:
    selector = f"[data-exp-record-result='{session_id}']"
    page.wait_for_selector(selector, timeout=20000)
    page.evaluate(
        """(payload) => {
          const queue = [payload.result, payload.note, payload.operator];
          window.prompt = function () { return queue.length ? String(queue.shift()) : ""; };
        }""",
        {"result": result, "note": note, "operator": operator},
    )
    page.eval_on_selector(selector, "el => el.click()")
    page.wait_for_timeout(900)


def create_session_and_record(page: Page, recipe_code: str, result: str) -> str:
    print(f"[capture] create_session_and_record start: {recipe_code} / {result}")
    goto(page, "data-admin.html", 900)
    if page.locator("[data-admin-scope]").count():
        page.select_option("[data-admin-scope]", "recipe")
        page.wait_for_timeout(500)
    btn = page.locator(f"[data-admin-panel='recipe'] [data-admin-recipe-action='create-session'][data-code='{recipe_code}']").first
    page.wait_for_selector(f"[data-admin-panel='recipe'] [data-admin-recipe-action='create-session'][data-code='{recipe_code}']", timeout=20000)
    btn.scroll_into_view_if_needed()
    btn.click(timeout=20000)
    page.wait_for_timeout(1200)
    sid = qs(page.url, "sessionId")
    print(f"[capture] session created: {sid}")
    click_record_result(page, sid, result, f"N31.4 capture {result}", f"capture_{result}")
    print(f"[capture] result recorded: {sid} / {result}")
    return sid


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
        print("[capture] login done")
        ensure_data_admin_ready(page)
        print("[capture] data-admin ready")
        recipe_code = page.locator("[data-admin-recipe-action='create-session']").first.get_attribute("data-code") or ""
        print(f"[capture] recipe_code={recipe_code}")

        create_session_and_record(page, recipe_code, "success")
        create_session_and_record(page, recipe_code, "fail")

        goto(page, "data-admin.html", 1000)
        if page.locator("[data-admin-scope]").count():
            page.select_option("[data-admin-scope]", "recipe")
            page.wait_for_timeout(400)
        p1 = shot_dir / "01_repro_analytics_table.png"
        result["screenshots"]["01_repro_analytics_table"] = shot(page, p1)
        print("[capture] shot 01 done")

        page.locator(f"[data-analytics-score='{recipe_code}']").first.scroll_into_view_if_needed()
        page.wait_for_timeout(400)
        p2 = shot_dir / "02_repro_score_column.png"
        result["screenshots"]["02_repro_score_column"] = shot(page, p2)
        print("[capture] shot 02 done")

        goto(page, f"detail.html?code={recipe_code}", 1100)
        page.locator(f"[data-detail-reliability='{recipe_code}']").first.scroll_into_view_if_needed()
        page.wait_for_timeout(500)
        p3 = shot_dir / "03_detail_reliability_panel.png"
        result["screenshots"]["03_detail_reliability_panel"] = shot(page, p3)
        print("[capture] shot 03 done")

        goto(page, "data-admin.html", 1000)
        if page.locator("[data-admin-scope]").count():
            page.select_option("[data-admin-scope]", "recipe")
            page.wait_for_timeout(400)
        row = page.locator(f"[data-admin-set-quality='{recipe_code}']").first
        row.scroll_into_view_if_needed()
        page.wait_for_timeout(400)
        p4 = shot_dir / "04_quality_auto_adjust.png"
        result["screenshots"]["04_quality_auto_adjust"] = shot(page, p4)
        print("[capture] shot 04 done")

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
