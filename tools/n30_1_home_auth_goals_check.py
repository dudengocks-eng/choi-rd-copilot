from __future__ import annotations

import re
from typing import Iterable

from playwright.sync_api import Dialog, Page, sync_playwright


HOST = "127.0.0.1"
PORT = 4173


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


def with_dialog_accept(page: Page, click_selector: str) -> None:
    def handler(dialog: Dialog) -> None:
        dialog.accept()

    page.on("dialog", handler)
    page.click(click_selector)
    page.wait_for_timeout(700)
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
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1720, "height": 1100})
        page = context.new_page()

        reset_home_state(page)

        root_text = page.locator("[data-home-root]").inner_text()
        print("removed_local_calendar", "로컬 캘린더" not in root_text)
        print("removed_weather_widget", "오늘 날씨" not in root_text)
        print("logout_button_label_ok", page.locator("[data-logout]").first.inner_text().strip() == "로그아웃")

        login(page, "dudengocks@gmail.com", "0000")
        print("login_success_with_fixed_account", page.locator("[data-auth-user-summary]").inner_text().find("dudengocks@gmail.com") >= 0)
        print("first_login_change_prompt_visible", page.locator("[data-auth-change-form]").is_visible())

        submit_password_change(page, "2468")
        print("password_change_success_message", page.locator("[data-auth-change-form]").is_hidden())

        time_text = page.locator("[data-home-time]").inner_text().strip()
        print("clock_seconds_removed", re.search(r"\\d{1,2}:\\d{2}:\\d{2}", time_text) is None)

        page.click("[data-logout]")
        page.wait_for_timeout(700)
        print("logout_success", "로그인 필요" in page.locator("[data-auth-user-summary]").inner_text())

        login(page, "dudengocks@gmail.com", "2468")
        print("relogin_with_new_password", page.locator("[data-auth-user-summary]").inner_text().find("dudengocks@gmail.com") >= 0)

        # Daily goal: add -> edit -> done -> delete
        add_goal(
            page,
            "daily",
            "일간 내수성 보수안 체크",
            "planned",
            "high",
            "2026-03-10",
            "recipe",
            "NB03",
            "초기 흡수율/균열 확인",
        )
        print("daily_goal_added", page.locator("[data-goal-item-id][data-goal-scope='daily']").count() >= 1)

        with_dialog_answers(
            page,
            ["일간 내수성 보수안 수정", "2026-03-11", "수정 메모"],
            "[data-goal-item-id][data-goal-scope='daily'] [data-goal-action='edit']",
        )
        print("daily_goal_edited", page.locator("[data-goal-item-id][data-goal-scope='daily']").count() >= 1 and page.locator("[data-goal-item-id][data-goal-scope='daily']").first.inner_text().find("일간 내수성 보수안 수정") >= 0)

        page.click("[data-goal-item-id][data-goal-scope='daily'] [data-goal-action='done']")
        page.wait_for_timeout(600)
        print("daily_goal_completed", page.locator("[data-goal-item-id][data-goal-scope='daily']").first.inner_text().find("완료") >= 0)

        with_dialog_accept(page, "[data-goal-item-id][data-goal-scope='daily'] [data-goal-action='delete']")
        print("daily_goal_deleted", page.locator("[data-goal-item-id][data-goal-scope='daily']").count() == 0)

        # Weekly goal: add -> search -> done
        add_goal(
            page,
            "weekly",
            "주간 경량성 배합 검토",
            "planned",
            "normal",
            "2026-03-14",
            "page",
            "search.html",
            "Silver 확장 후보와 비교",
        )
        page.fill("[data-goal-search]", "경량성")
        page.wait_for_timeout(500)
        print("weekly_goal_search", page.locator("[data-goal-item-id][data-goal-scope='weekly']").count() >= 1)
        page.click("[data-goal-item-id][data-goal-scope='weekly'] [data-goal-action='done']")
        page.wait_for_timeout(600)
        print("weekly_goal_completed", page.locator("[data-goal-item-id][data-goal-scope='weekly']").first.inner_text().find("완료") >= 0)
        page.fill("[data-goal-search]", "")
        page.wait_for_timeout(350)

        # Monthly goal: add -> pause
        add_goal(
            page,
            "monthly",
            "월간 PVA 재현 조건 정리",
            "planned",
            "low",
            "2026-03-28",
            "session",
            "exp_demo",
            "환산 불가 케이스 정리",
        )
        page.click("[data-goal-item-id][data-goal-scope='monthly'] [data-goal-action='pause']")
        page.wait_for_timeout(600)
        print("monthly_goal_paused", page.locator("[data-goal-item-id][data-goal-scope='monthly']").first.inner_text().find("보류") >= 0)

        progress_text = page.locator("[data-goal-progress-cards]").inner_text()
        print("goal_progress_reflects_completion", ("완료 1" in progress_text) and ("진행중" in progress_text))

        # Existing flow integration check: search -> results -> detail -> experiment
        results_opened = open_results_from_search(page, "water_resistance")
        print("flow_search_to_results", results_opened)
        detail_opened = False
        if results_opened and page.locator("[data-top5-list] a.solid-link").count():
            page.locator("[data-top5-list] a.solid-link").first.click()
            page.wait_for_timeout(950)
            detail_opened = page.locator("[data-detail-root]").count() > 0
        print("flow_results_to_detail", detail_opened)

        exp_opened = False
        if detail_opened and page.locator("[data-exp-start-detail]").count():
            page.locator("[data-exp-start-detail]").first.click()
            page.wait_for_timeout(1000)
            exp_opened = page.locator("[data-experiment-root]").count() > 0
        print("flow_detail_to_experiment", exp_opened)

        if exp_opened and page.locator("[data-session-save-draft]").count():
            page.click("[data-session-save-draft]")
            page.wait_for_timeout(700)

        goto(page, "home.html", 900)
        print("home_recent_logs_alive", page.locator("[data-home-logs] .list-link, [data-home-logs] a").count() >= 1)
        print("home_recent_recipes_alive", page.locator("[data-home-recent] .list-link, [data-home-recent] a").count() >= 1)
        print("home_today_tasks_alive", page.locator("[data-widget-today-tasks] .list-link, [data-widget-today-tasks] a").count() >= 1)

        context.close()
        browser.close()


if __name__ == "__main__":
    run()
