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
            """
        )
        page.reload(wait_until="networkidle")
        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(700)

        page.goto(f"http://{HOST}:{PORT}/results.html", wait_until="networkidle")
        card_text = page.locator(".result-list .recipe-card").first.inner_text()
        print("results_has_code", "CER-" in card_text)
        print("results_has_title", len(page.locator(".result-list .recipe-card .recipe-title").first.inner_text()) > 0)
        print("results_has_key_ing", "핵심 원료" in card_text)
        print("results_has_ab", "A/B 상태" in card_text)
        print("results_has_repro", "재현 가능 여부" in card_text)

        page.locator(".result-list .recipe-card .solid-link").first.click()
        page.wait_for_load_state("networkidle")
        detail_text = page.locator("[data-detail-root]").inner_text()
        print("detail_has_code", "레시피 코드" in detail_text)
        print("detail_has_title", "제목" in detail_text)
        print("detail_has_key_ing", "핵심 원료" in detail_text)
        print("detail_has_ab", "A/B 상태" in detail_text)
        print("detail_has_repro", "재현 가능 여부" in detail_text)

        page.click(".detail-hero .solid-link")
        page.wait_for_load_state("networkidle")
        exp_text = page.locator("[data-exp-context]").inner_text()
        print("exp_has_code", "레시피 코드" in exp_text)
        print("exp_has_title", "제목" in exp_text)
        print("exp_has_key_ing", "핵심 원료" in exp_text)
        print("exp_has_ab", "A/B 상태" in exp_text)
        print("exp_has_repro", "재현 가능 여부" in exp_text)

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
