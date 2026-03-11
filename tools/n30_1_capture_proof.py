from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Iterable

from playwright.sync_api import Dialog, Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173
ROOT = Path(__file__).resolve().parents[2]
PROOF_ROOT = ROOT / "proofpacks"


def goto(page: Page, path: str, wait: int = 900) -> None:
    page.goto(f"http://{HOST}:{PORT}/{path}", wait_until="networkidle")
    page.wait_for_timeout(wait)


def reset_home_state(page: Page) -> None:
    goto(page, "home.html", 500)
    page.evaluate(
        """
        () => {
          const keys = [
            "cerako_auth_session_v1",
            "cerako_auth_session_v1_mem",
            "cerako_auth_profile_v1",
            "cerako_goal_dashboard_v1",
            "cerako_exp_sessions_v1",
            "cerako_exp_session_last_v1",
            "cerako_recent_v5",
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


def login(page: Page, email: str, password: str) -> None:
    page.fill("input[name='email']", email)
    page.fill("input[name='password']", password)
    page.click("[data-auth-form] button[type='submit']")
    page.wait_for_timeout(800)


def submit_password_change(page: Page, new_password: str) -> None:
    page.fill("[data-auth-change-form] input[name='newPassword']", new_password)
    page.fill("[data-auth-change-form] input[name='confirmPassword']", new_password)
    page.click("[data-auth-change-form] button[type='submit']")
    page.wait_for_timeout(800)


def add_goal(
    page: Page,
    scope: str,
    title: str,
    status: str,
    priority: str,
    due_date: str,
    linked_type: str,
    linked_id: str,
    note: str,
) -> None:
    page.select_option("[data-goal-add-form] select[name='goalScope']", scope)
    page.fill("[data-goal-add-form] input[name='goalTitle']", title)
    page.select_option("[data-goal-add-form] select[name='goalStatus']", status)
    page.select_option("[data-goal-add-form] select[name='goalPriority']", priority)
    page.fill("[data-goal-add-form] input[name='goalDueDate']", due_date)
    page.select_option("[data-goal-add-form] select[name='goalLinkedType']", linked_type)
    page.fill("[data-goal-add-form] input[name='goalLinkedId']", linked_id)
    page.fill("[data-goal-add-form] textarea[name='goalNote']", note)
    page.click("[data-goal-add-form] button[type='submit']")
    page.wait_for_timeout(600)


def with_dialog_answers(page: Page, answers: Iterable[str], click_selector: str) -> None:
    queue = iter(answers)

    def handler(dialog: Dialog) -> None:
        try:
            answer = next(queue)
        except StopIteration:
            answer = ""
        dialog.accept(answer)

    page.on("dialog", handler)
    page.click(click_selector)
    page.wait_for_timeout(800)
    page.remove_listener("dialog", handler)


def open_results_from_search(page: Page, goal_key: str, keyword: str = "") -> bool:
    goto(page, "search.html", 900)
    if page.locator("[data-search-mode='material']").count():
        page.click("[data-search-mode='material']")
        page.wait_for_timeout(220)
    page.select_option("[data-search-material-goal]", goal_key)
    page.wait_for_timeout(1300)
    href = page.evaluate(
        """
        (kw) => {
          const cards = Array.from(document.querySelectorAll('[data-gold-card]'));
          if (!cards.length) return '';
          const low = String(kw || '').toLowerCase();
          let card = cards[0];
          if (low) {
            const hit = cards.find((x) => (x.innerText || '').toLowerCase().includes(low));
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
    page.wait_for_timeout(1000)
    return True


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

        reset_home_state(page)

        p1 = (shot_dir / "01_home_login_screen.png").resolve()
        page.screenshot(path=str(p1), full_page=True)
        result["screenshots"]["home_login_screen"] = str(p1)

        login(page, "dudengocks@gmail.com", "0000")
        p2 = (shot_dir / "02_home_first_login_change_prompt.png").resolve()
        page.screenshot(path=str(p2), full_page=True)
        result["screenshots"]["home_first_login_change_prompt"] = str(p2)

        submit_password_change(page, "2468")
        p3 = (shot_dir / "03_home_after_password_change.png").resolve()
        page.screenshot(path=str(p3), full_page=True)
        result["screenshots"]["home_after_password_change"] = str(p3)

        add_goal(page, "daily", "일간 내수성 보수안 체크", "in_progress", "high", "2026-03-10", "recipe", "NB03", "흡수율/균열 관찰")
        with_dialog_answers(
            page,
            ["일간 내수성 보수안 수정", "2026-03-11", "수정 메모"],
            "[data-goal-item-id][data-goal-scope='daily'] [data-goal-action='edit']",
        )
        add_goal(page, "weekly", "주간 경량성 배합 검토", "planned", "normal", "2026-03-14", "page", "search.html", "Silver와 비교")
        page.click("[data-goal-item-id][data-goal-scope='weekly'] [data-goal-action='done']")
        page.wait_for_timeout(600)
        add_goal(page, "monthly", "월간 PVA 재현 조건 정리", "planned", "low", "2026-03-28", "session", "exp_demo", "환산 불가 케이스 정리")
        page.click("[data-goal-item-id][data-goal-scope='monthly'] [data-goal-action='pause']")
        page.wait_for_timeout(600)

        p4 = (shot_dir / "04_home_goal_board_progress.png").resolve()
        page.screenshot(path=str(p4), full_page=True)
        result["screenshots"]["home_goal_board_progress"] = str(p4)

        if open_results_from_search(page, "water_resistance"):
            if page.locator("[data-top5-list] a.solid-link").count():
                page.locator("[data-top5-list] a.solid-link").first.click()
                page.wait_for_timeout(900)
                if page.locator("[data-detail-root]").count() and page.locator("[data-exp-start-detail]").count():
                    page.locator("[data-exp-start-detail]").first.click()
                    page.wait_for_timeout(1000)
                    if page.locator("[data-experiment-root]").count() and page.locator("[data-session-save-draft]").count():
                        page.click("[data-session-save-draft]")
                        page.wait_for_timeout(700)

        goto(page, "home.html", 900)
        p5 = (shot_dir / "05_home_recent_resume_cards.png").resolve()
        page.screenshot(path=str(p5), full_page=True)
        result["screenshots"]["home_recent_resume_cards"] = str(p5)

        page.click("[data-logout]")
        page.wait_for_timeout(700)
        p6 = (shot_dir / "06_home_logged_out.png").resolve()
        page.screenshot(path=str(p6), full_page=True)
        result["screenshots"]["home_logged_out"] = str(p6)

        context.close()
        browser.close()

    (pack_dir / "capture_result.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps({"timestamp": stamp, "pack_dir": str(pack_dir.resolve())}, ensure_ascii=False))


if __name__ == "__main__":
    run()
