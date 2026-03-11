from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from playwright.sync_api import Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173
ROOT = Path(__file__).resolve().parents[2]
PROOF_ROOT = ROOT / "proofpacks"


def goto(page: Page, path: str, wait: int = 1000) -> None:
    page.goto(f"http://{HOST}:{PORT}/{path}", wait_until="networkidle")
    page.wait_for_timeout(wait)


def reset_auth(page: Page) -> None:
    goto(page, "home.html", 500)
    page.evaluate(
        """
        () => {
          const keys = [
            "cerako_auth_session_v1",
            "cerako_auth_session_v1_mem",
            "cerako_auth_profile_v1"
          ];
          keys.forEach((k) => localStorage.removeItem(k));
          if (window.sessionStorage) {
            sessionStorage.removeItem("cerako_auth_session_v1_mem");
          }
        }
        """
    )
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(700)


def login(page: Page) -> None:
    if page.locator("input[name='email']").count():
        page.fill("input[name='email']", "dudengocks@gmail.com")
    if page.locator("input[name='password']").count():
        page.fill("input[name='password']", "0000")
    if page.locator("[data-auth-form] button[type='submit']").count():
        page.click("[data-auth-form] button[type='submit']")
        page.wait_for_timeout(900)


def run_ai_query(page: Page, query: str) -> None:
    goto(page, "search.html", 900)
    page.click("[data-search-mode='ai']")
    page.wait_for_timeout(250)
    page.fill("[data-search-ai] textarea[name='aiQuery']", query)
    page.click("[data-search-ai] button[type='submit']")
    page.wait_for_timeout(2500)


def run() -> None:
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    pack_dir = PROOF_ROOT / stamp
    shot_dir = pack_dir / "screens"
    shot_dir.mkdir(parents=True, exist_ok=True)
    result: dict[str, object] = {"timestamp": stamp, "pack_dir": str(pack_dir.resolve()), "screenshots": {}}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()
        page.on("dialog", lambda d: d.accept())

        reset_auth(page)
        login(page)

        q1 = "pva로 유연성을 증가하기 위한 레시피 조사해줘"
        run_ai_query(page, q1)
        p1 = (shot_dir / "01_ai_query_flexibility.png").resolve()
        page.screenshot(path=str(p1), full_page=False)
        result["screenshots"] = {**result["screenshots"], "ai_query_flexibility": str(p1)}

        if page.locator("[data-ai-crosscheck-run]").count():
            page.click("[data-ai-crosscheck-run]")
            page.wait_for_timeout(1100)
        p2 = (shot_dir / "02_ai_crosscheck_to_material.png").resolve()
        page.screenshot(path=str(p2), full_page=False)
        result["screenshots"] = {**result["screenshots"], "ai_crosscheck_to_material": str(p2)}

        q2 = "내수성을 높이기 위해 실리콘계 첨가물이 들어간 후보를 찾고 싶다"
        run_ai_query(page, q2)
        p3 = (shot_dir / "03_ai_query_water_resistance.png").resolve()
        page.screenshot(path=str(p3), full_page=False)
        result["screenshots"] = {**result["screenshots"], "ai_query_water_resistance": str(p3)}

        q3 = "경량성과 단열성을 같이 노릴 수 있는 배합 방향을 알려줘"
        run_ai_query(page, q3)
        p4 = (shot_dir / "04_ai_query_lightweight_insulation.png").resolve()
        page.screenshot(path=str(p4), full_page=False)
        result["screenshots"] = {**result["screenshots"], "ai_query_lightweight_insulation": str(p4)}

        run_ai_query(page, "zzqv nmqx unknown lattice token")
        p5 = (shot_dir / "05_ai_sparse_fallback.png").resolve()
        page.screenshot(path=str(p5), full_page=False)
        result["screenshots"] = {**result["screenshots"], "ai_sparse_fallback": str(p5)}

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
