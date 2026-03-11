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


def capture():
    SCREEN_DIR.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1600, "height": 1100})
        page = context.new_page()
        page.add_init_script(
            """
            localStorage.setItem("cerako_auth_session_v1", JSON.stringify({ ts: Date.now() }));
            """
        )

        page.goto(f"http://{HOST}:{PORT}/search.html", wait_until="networkidle")
        page.click("[data-search-mode='composite']")
        page.screenshot(path=str(SCREEN_DIR / "n18_search_mode_composite.png"), full_page=True)

        page.click("[data-search-mode='material']")
        page.wait_for_timeout(200)
        page.screenshot(path=str(SCREEN_DIR / "n18_search_mode_material.png"), full_page=True)

        page.click("[data-search-mode='ai']")
        page.wait_for_timeout(200)
        page.fill("[data-mode-panel='ai'] textarea[name='aiQuery']", "내열성 저밀도 목표")
        page.wait_for_timeout(500)
        page.screenshot(path=str(SCREEN_DIR / "n18_search_mode_ai.png"), full_page=True)

        page.goto(f"http://{HOST}:{PORT}/results.html?axis=ai&aiQuery=%EB%82%B4%EC%97%B4%EC%84%B1&includePartial=0", wait_until="networkidle")
        page.screenshot(path=str(SCREEN_DIR / "n18_results_ai.png"), full_page=True)

        context.close()
        browser.close()


def main():
    with contextlib.ExitStack() as stack:
        httpd = socketserver.TCPServer((HOST, PORT), Handler)
        stack.callback(httpd.server_close)
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        time.sleep(0.2)
        capture()
        httpd.shutdown()

    print("captured:")
    for name in [
        "n18_search_mode_composite.png",
        "n18_search_mode_material.png",
        "n18_search_mode_ai.png",
        "n18_results_ai.png",
    ]:
        print(SCREEN_DIR / name)


if __name__ == "__main__":
    main()
