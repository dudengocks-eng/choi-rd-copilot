import contextlib
import http.server
import os
import socketserver
import threading
import time

from playwright.sync_api import sync_playwright


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
HOST = "127.0.0.1"
PORT = 4173
OUTPUT_DIR = os.path.join(ROOT, "screenshots")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, format, *args):
        pass


def ensure_dir(path):
    if not os.path.isdir(path):
        os.makedirs(path, exist_ok=True)


def save_page_screenshot(page, url, filename):
    page.goto(url, wait_until="networkidle")
    page.set_viewport_size({"width": 1600, "height": 1000})
    page.screenshot(path=os.path.join(OUTPUT_DIR, filename), full_page=True)
    return page.evaluate(
        """() => {
            const style = getComputedStyle(document.body);
            return {
              backgroundImage: style.backgroundImage,
              fontFamily: style.fontFamily,
              hasRecipeCard: !!document.querySelector('.recipe-card, .hero-card, .detail-hero, .compare-shell'),
              recipeCards: document.querySelectorAll('.recipe-card').length,
              rawRecipes: Array.isArray(window.CERAKO_RECIPES) ? window.CERAKO_RECIPES.length : -1,
              apiRecipes: Array.isArray(window.CERAKO_RECIPES_API) ? window.CERAKO_RECIPES_API.length : -1
            };
        }"""
    )


def main():
    ensure_dir(OUTPUT_DIR)
    with contextlib.ExitStack() as stack:
        server = None
        selected_port = PORT
        for candidate in range(PORT, PORT + 10):
            try:
                server = socketserver.TCPServer((HOST, candidate), Handler)
                selected_port = candidate
                break
            except OSError:
                continue

        if server is None:
            raise RuntimeError("No available port in range 4173-4182 for screenshot server.")

        stack.callback(server.server_close)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        time.sleep(0.2)
        base_url = f"http://{HOST}:{selected_port}"

        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            page = browser.new_page()
            errors = []
            page.on("pageerror", lambda exc: errors.append(f"pageerror: {exc}"))
            page.on("console", lambda msg: errors.append(f"console:{msg.type}: {msg.text}") if msg.type == "error" else None)

            checks = {}
            checks["search"] = save_page_screenshot(page, base_url + "/search.html", "n14_search.png")
            checks["results"] = save_page_screenshot(page, base_url + "/results.html", "n14_results.png")
            checks["detail"] = save_page_screenshot(page, base_url + "/detail.html?code=NB03-R021", "n14_detail.png")
            checks["compare"] = save_page_screenshot(
                page,
                base_url + "/compare.html?codes=NB03-R021,NB07-R014,NB19-R029",
                "n14_compare.png",
            )
            checks["experiment"] = save_page_screenshot(
                page,
                base_url + "/experiment-log.html?code=NB03-R021",
                "n15_experiment.png",
            )

            browser.close()
        server.shutdown()

    for page_name, check in checks.items():
        print(
            f"{page_name} | hasRecipeCard={check['hasRecipeCard']} | "
            f"cards={check['recipeCards']} | raw={check['rawRecipes']} | api={check['apiRecipes']} | "
            f"font={check['fontFamily']} | bg={check['backgroundImage']}"
        )
    for err in errors:
        print(err)
    print(f"SCREENSHOT_SERVER_PORT={selected_port}")


if __name__ == "__main__":
    main()
