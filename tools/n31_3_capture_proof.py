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


def shot(page: Page, path: Path) -> str:
    page.screenshot(path=str(path.resolve()), full_page=False)
    return str(path.resolve())


def session_id_from_url(url: str) -> str:
    q = parse_qs(urlparse(url).query)
    return (q.get("sessionId") or [""])[0]


def click_record_result(page: Page, selector: str, result: str, notes: str, operator: str) -> None:
    page.evaluate(
        """(payload) => {
          const queue = [payload.result, payload.notes, payload.operator];
          window.prompt = function () { return queue.length ? String(queue.shift()) : ""; };
        }""",
        {"result": result, "notes": notes, "operator": operator},
    )
    page.eval_on_selector(selector, "el => el.click()")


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
        context = browser.new_context(viewport={"width": 1720, "height": 1100}, accept_downloads=True)
        page = context.new_page()

        login_if_needed(page)
        goto(page, "data-admin.html", 1200)

        p1 = shot_dir / "01_create_experiment_session.png"
        result["screenshots"]["01_create_experiment_session"] = shot(page, p1)

        page.locator("[data-admin-recipe-action='create-session']").first.click()
        page.wait_for_timeout(1300)

        p2 = shot_dir / "02_experiment_session_list.png"
        result["screenshots"]["02_experiment_session_list"] = shot(page, p2)

        sid = session_id_from_url(page.url)
        click_record_result(
            page,
            f"[data-exp-record-result='{sid}']",
            "success",
            "N31.3 capture success note",
            "operator_capture",
        )
        page.wait_for_timeout(1200)

        p3 = shot_dir / "03_record_result_success.png"
        result["screenshots"]["03_record_result_success"] = shot(page, p3)

        code = page.evaluate(
            """(sessionId) => {
              const rows = JSON.parse(localStorage.getItem('cerako_exp_sessions_v1') || '[]');
              const hit = rows.find((x) => String(x.sessionId || '') === String(sessionId || ''));
              return (hit && (hit.recipeCode || hit.baseRecipeCode)) || '';
            }""",
            sid,
        )
        goto(page, f"data-admin.html?code={code}", 1100)
        p4 = shot_dir / "04_quality_status_update.png"
        result["screenshots"]["04_quality_status_update"] = shot(page, p4)

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
