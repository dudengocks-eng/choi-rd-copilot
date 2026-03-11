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
        context = browser.new_context(viewport={"width": 1600, "height": 1200})
        page = context.new_page()
        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.evaluate('localStorage.removeItem("cerako_auth_session_v1"); localStorage.removeItem("cerako_goal_dashboard_v1");')
        page.reload(wait_until="networkidle")
        page.screenshot(path=str(SCREEN_DIR / "n18_home_locked.png"), full_page=True)

        page.fill("input[name='password']", "0000")
        page.click("button[type='submit']")
        page.wait_for_timeout(1200)
        page.screenshot(path=str(SCREEN_DIR / "n18_home_unlocked.png"), full_page=True)

        page.fill("[data-goal-form='today'] input[name='title']", "내열성 시편 1차 평가")
        page.click("[data-goal-form='today'] button[type='submit']")
        page.fill("[data-goal-form='week'] input[name='title']", "주간 원료별 스크리닝")
        page.click("[data-goal-form='week'] button[type='submit']")
        page.fill("[data-goal-form='month'] input[name='title']", "월간 배합 리팩터링")
        page.click("[data-goal-form='month'] button[type='submit']")
        page.wait_for_timeout(700)
        page.screenshot(path=str(SCREEN_DIR / "n18_home_goals_calendar.png"), full_page=True)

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
    print(SCREEN_DIR / "n18_home_locked.png")
    print(SCREEN_DIR / "n18_home_unlocked.png")
    print(SCREEN_DIR / "n18_home_goals_calendar.png")


if __name__ == "__main__":
    main()
