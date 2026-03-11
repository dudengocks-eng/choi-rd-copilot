import contextlib
import http.server
import os
import socketserver
import threading
import time
import urllib.request


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
HOST = "127.0.0.1"
PORT = 4173


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, format, *args):
        pass


def fetch(url):
    with urllib.request.urlopen(url, timeout=5) as response:
        body = response.read()
        return response.status, response.getheader("Content-Type"), len(body)


def run_checks():
    paths = [
        "/search.html",
        "/results.html",
        "/detail.html",
        "/compare.html",
        "/experiment-log.html",
        "/assets/styles.css",
        "/assets/data.js",
        "/assets/app.js",
        "/assets/materials.full.json",
    ]
    base = f"http://{HOST}:{PORT}"
    rows = []
    for path in paths:
        status, content_type, size = fetch(base + path)
        rows.append((path, status, content_type, size))
    return rows


def main():
    with contextlib.ExitStack() as stack:
        httpd = socketserver.TCPServer((HOST, PORT), Handler)
        stack.callback(httpd.server_close)
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        time.sleep(0.2)
        rows = run_checks()
        httpd.shutdown()

    for path, status, content_type, size in rows:
        print(f"{path} | {status} | {content_type} | {size}")


if __name__ == "__main__":
    main()
