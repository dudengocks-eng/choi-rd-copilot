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
        page.wait_for_timeout(900)

        page.goto(f"http://{HOST}:{PORT}/results.html", wait_until="networkidle")
        page.wait_for_timeout(600)

        top5_cards = page.locator("[data-top5-list] .top5-card")
        print("top5_card_count_is_5_or_less", 1 <= top5_cards.count() <= 5)
        print("top5_title_visible", page.locator("text=우선 재현 추천 Top 5").count() > 0)

        first_card = page.locator("[data-top5-list] .recipe-card").first
        print("card_has_two_reason_lines", first_card.locator(".recommend-reason").count() >= 2)
        card_text = first_card.inner_text()
        print("default_sort_top_is_A", "A: 재현 가능" in card_text)
        print("card_reason_has_score", "추천점수" in card_text)
        print("card_has_rank", "우선 재현 순위" in card_text)

        first_card.locator(".solid-link").click()
        page.wait_for_load_state("networkidle")
        detail_text = page.locator("[data-detail-root]").inner_text()
        print("detail_has_reproduction_basis", "재현 판단 근거" in detail_text)
        print("detail_basis_has_3_sections", all(
            x in detail_text for x in [
                "왜 재현 가능인지",
                "왜 참고용인지",
                "어떤 정보가 부족한지",
            ]
        ))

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
