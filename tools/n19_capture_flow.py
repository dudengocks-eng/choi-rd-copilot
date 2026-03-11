import contextlib
import http.server
import socketserver
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SCREEN_DIR = ROOT / "screenshots"
HOST = "127.0.0.1"
PORT = 4173


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        return


def run():
    SCREEN_DIR.mkdir(parents=True, exist_ok=True)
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
        page.screenshot(path=str(SCREEN_DIR / "n19_home_pre_auth.png"), full_page=True)

        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(900)
        page.goto(f"http://{HOST}:{PORT}/search.html", wait_until="networkidle")
        page.screenshot(path=str(SCREEN_DIR / "n19_search.png"), full_page=True)

        page.click("[data-search-mode='composite']")
        page.click("[data-search-composite] button[type='submit']")
        page.wait_for_load_state("networkidle")
        page.screenshot(path=str(SCREEN_DIR / "n19_results.png"), full_page=True)

        page.locator(".result-list .recipe-card .solid-link").first.click()
        page.wait_for_load_state("networkidle")
        page.screenshot(path=str(SCREEN_DIR / "n19_detail.png"), full_page=True)

        page.click(".detail-hero .solid-link")
        page.wait_for_load_state("networkidle")
        page.fill("textarea[name='observationMemo']", "N19 캡처용 로그")
        page.click(".experiment-form button[type='submit']")
        page.wait_for_timeout(400)
        page.screenshot(path=str(SCREEN_DIR / "n19_experiment.png"), full_page=True)

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.screenshot(path=str(SCREEN_DIR / "n19_home_post_log.png"), full_page=True)

        context.close()
        browser.close()


def main():
    with contextlib.ExitStack() as stack:
        httpd = socketserver.TCPServer((HOST, PORT), Handler)
        stack.callback(httpd.server_close)
        th = threading.Thread(target=httpd.serve_forever, daemon=True)
        th.start()
        time.sleep(0.2)
        run()
        httpd.shutdown()

    print("captured")
    for name in [
        "n19_home_pre_auth.png",
        "n19_search.png",
        "n19_results.png",
        "n19_detail.png",
        "n19_experiment.png",
        "n19_home_post_log.png",
    ]:
        print(SCREEN_DIR / name)


if __name__ == "__main__":
    main()
