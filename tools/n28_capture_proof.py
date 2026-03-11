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


def login(page: Page) -> None:
    goto(page, "home.html", 500)
    if page.locator("input[name='password']").count():
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(700)


def open_results_from_search(page: Page, goal_key: str) -> bool:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(200)
    page.select_option("[data-search-material-goal]", goal_key)
    page.wait_for_timeout(1400)
    if not page.locator("[data-gold-card]").count():
        return False
    href = page.locator("[data-gold-card]").first.locator(".gold-card-actions a.ghost-btn").first.get_attribute("href")
    if not href:
        return False
    page.goto(f"http://{HOST}:{PORT}/{href.lstrip('./')}", wait_until="networkidle")
    page.wait_for_timeout(1000)
    return True


def session_id(page: Page) -> str:
    return (parse_qs(urlparse(page.url).query).get("sessionId") or [""])[0]


def run() -> None:
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    pack_dir = PROOF_ROOT / stamp
    shot_dir = pack_dir / "screens"
    shot_dir.mkdir(parents=True, exist_ok=True)
    out = {"timestamp": stamp, "screenshots": {}}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        login(page)

        if open_results_from_search(page, "water_resistance"):
            out["screenshots"]["results_primary_pick"] = str((shot_dir / "01_results_primary_pick.png").resolve())
            page.screenshot(path=out["screenshots"]["results_primary_pick"], full_page=True)

            if page.locator("[data-results-primary-start='primary']").count():
                page.locator("[data-results-primary-start='primary']").first.click()
                page.wait_for_timeout(1200)

            out["screenshots"]["experiment_sections"] = str((shot_dir / "02_experiment_sections.png").resolve())
            page.screenshot(path=out["screenshots"]["experiment_sections"], full_page=True)

            page.select_option("select[name='sessionStatus']", "in_progress")
            page.fill("textarea[name='processMemo']", "N28 캡처용 진행중 메모")
            page.fill("textarea[name='nextActionMemo']", "N28 캡처용 다음 액션")
            page.click("[data-session-save-draft]")
            page.wait_for_timeout(700)
            sid1 = session_id(page)

            out["screenshots"]["experiment_saved_inprogress"] = str((shot_dir / "03_experiment_saved_inprogress.png").resolve())
            page.screenshot(path=out["screenshots"]["experiment_saved_inprogress"], full_page=True)

            goto(page, "home.html", 900)
            out["screenshots"]["home_recent_progress"] = str((shot_dir / "04_home_recent_progress.png").resolve())
            page.screenshot(path=out["screenshots"]["home_recent_progress"], full_page=True)

            if sid1:
                page.click(f"[data-home-logs] a[href*='sessionId={sid1}']")
                page.wait_for_timeout(1000)
                out["screenshots"]["experiment_resumed"] = str((shot_dir / "05_experiment_resumed.png").resolve())
                page.screenshot(path=out["screenshots"]["experiment_resumed"], full_page=True)

            page.click("[data-session-clone]")
            page.wait_for_timeout(700)
            page.select_option("select[name='sessionStatus']", "done")
            page.fill("textarea[name='nextActionMemo']", "완료 상태 캡처")
            page.click("[data-session-save-draft]")
            page.wait_for_timeout(700)
            out["screenshots"]["experiment_done"] = str((shot_dir / "06_experiment_done.png").resolve())
            page.screenshot(path=out["screenshots"]["experiment_done"], full_page=True)

            page.click("[data-session-clone]")
            page.wait_for_timeout(700)
            page.select_option("select[name='sessionStatus']", "paused")
            page.fill("textarea[name='holdReasonMemo']", "보류 상태 캡처")
            page.click("[data-session-save-draft]")
            page.wait_for_timeout(700)
            out["screenshots"]["experiment_paused"] = str((shot_dir / "07_experiment_paused.png").resolve())
            page.screenshot(path=out["screenshots"]["experiment_paused"], full_page=True)

            goto(page, "home.html", 900)
            out["screenshots"]["home_recent_done_paused"] = str((shot_dir / "08_home_recent_done_paused.png").resolve())
            page.screenshot(path=out["screenshots"]["home_recent_done_paused"], full_page=True)

        if open_results_from_search(page, "lightweight"):
            if page.locator("[data-results-primary-start='primary']").count():
                page.locator("[data-results-primary-start='primary']").first.click()
                page.wait_for_timeout(1000)
            page.select_option("select[name='sessionStatus']", "in_progress")
            page.fill("textarea[name='processMemo']", "경량성 세션 캡처")
            page.click("[data-session-save-draft]")
            page.wait_for_timeout(700)
            out["screenshots"]["lightweight_session_saved"] = str((shot_dir / "09_lightweight_session_saved.png").resolve())
            page.screenshot(path=out["screenshots"]["lightweight_session_saved"], full_page=True)

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
