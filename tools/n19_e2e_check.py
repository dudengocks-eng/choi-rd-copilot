import contextlib
import http.server
import socketserver
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
HOST = "127.0.0.1"
PORT = 4173


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        return


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1600, "height": 1100})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.evaluate(
            """
            localStorage.removeItem('cerako_auth_session_v1');
            sessionStorage.removeItem('cerako_auth_session_v1_mem');
            localStorage.removeItem('cerako_recent_v5');
            localStorage.removeItem('cerako_log_v5');
            """
        )
        page.reload(wait_until="networkidle")

        # 1) 인증 전 차단
        page.goto(f"http://{HOST}:{PORT}/results.html", wait_until="networkidle")
        print("pre_auth_redirect_home", "home.html" in page.url)

        # 2) 인증
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(900)
        page.goto(f"http://{HOST}:{PORT}/search.html", wait_until="networkidle")
        print("post_auth_search_access", "search.html" in page.url)

        # 3) search -> results
        page.click("[data-search-mode='composite']")
        page.wait_for_timeout(200)
        page.click("[data-search-composite] button[type='submit']")
        page.wait_for_load_state("networkidle")
        print("results_access", "results.html" in page.url)
        total_line = page.locator("[data-result-total-line]").inner_text()
        print("results_total_line", total_line)

        # 4) results -> detail
        page.locator(".result-list .recipe-card .solid-link").first.click()
        page.wait_for_load_state("networkidle")
        print("detail_access", "detail.html" in page.url)
        detail_code = page.locator(".detail-code").inner_text()
        detail_title = page.locator(".detail-hero h1").inner_text()
        print("detail_code", detail_code)
        print("detail_title_exists", bool(detail_title.strip()))

        # 5) detail -> experiment
        page.click(".detail-hero .solid-link")
        page.wait_for_load_state("networkidle")
        print("experiment_access", "experiment-log.html" in page.url)
        selected_text = page.locator("select[name='recipeCode'] option:checked").inner_text()
        print("experiment_selected_contains_code", detail_code in selected_text)

        # 6) save log -> home reflect
        page.fill("textarea[name='observationMemo']", "N19 E2E 기록")
        page.click(".experiment-form button[type='submit']")
        page.wait_for_timeout(400)
        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        home_html = page.content()
        print("home_recent_recipe_reflect", detail_code in home_html)
        print("home_recent_log_reflect", "N19 E2E 기록" in home_html)
        task_text = page.locator("[data-widget-today-tasks]").inner_text()
        print("home_task_rule_after_log", "비교 또는 다음 개선 검토" in task_text)

        context.close()
        browser.close()


def main():
    with contextlib.ExitStack() as stack:
        httpd = socketserver.TCPServer((HOST, PORT), Handler)
        stack.callback(httpd.server_close)
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        time.sleep(0.2)
        run()
        httpd.shutdown()


if __name__ == "__main__":
    main()
