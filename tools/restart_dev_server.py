import os
import subprocess
import time
import urllib.request

import psutil


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PORT = 4173
URL = f"http://127.0.0.1:{PORT}/api/health"
LOG_PATH = os.path.join(ROOT, "ui_mvp", "server_4173.log")


def kill_port_holders(port):
    pids = set()
    for conn in psutil.net_connections(kind="tcp"):
        if conn.laddr and conn.laddr.port == port and conn.pid:
            pids.add(conn.pid)
    for pid in sorted(pids):
        try:
            psutil.Process(pid).terminate()
        except Exception:
            pass
    time.sleep(0.5)
    for pid in sorted(pids):
        if psutil.pid_exists(pid):
            try:
                psutil.Process(pid).kill()
            except Exception:
                pass


def start_server():
    with open(LOG_PATH, "w", encoding="utf-8") as log_file:
        process = subprocess.Popen(
            ["py", "-3", "server/dev_server.py", "--port", str(PORT)],
            cwd=ROOT,
            stdout=log_file,
            stderr=log_file,
        )
    return process.pid


def probe(url, retries=30, delay=0.3):
    last_error = None
    for _ in range(retries):
        try:
            with urllib.request.urlopen(url, timeout=3) as response:
                body = response.read()
                return response.status, len(body), None
        except Exception as exc:
            last_error = str(exc)
            time.sleep(delay)
    return None, 0, last_error


def main():
    kill_port_holders(PORT)
    pid = start_server()
    status, size, error = probe(URL)
    if status == 200:
        print(f"OK | pid={pid} | url={URL} | size={size}")
    else:
        print(f"FAIL | pid={pid} | url={URL} | error={error} | log={LOG_PATH}")


if __name__ == "__main__":
    main()
