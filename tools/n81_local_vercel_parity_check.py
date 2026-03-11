import hashlib
import json
import urllib.request
from urllib.error import URLError, HTTPError


LOCAL_BASE = "http://127.0.0.1:4173"
REMOTE_BASE = "https://chois-rd-copilot.vercel.app"

PATH_PAIRS = [
    ("/index.html", "/"),
    ("/home.html", "/home.html"),
    ("/search.html", "/search.html"),
    ("/results.html", "/results"),
    ("/detail.html", "/detail.html"),
    ("/compare.html", "/compare.html"),
    ("/additive-studio.html", "/additive-studio.html"),
    ("/experiment-log.html", "/experiment-log.html"),
    ("/recipe-graph.html", "/graph"),
    ("/recipe-editor.html", "/recipe-editor.html"),
    ("/assets/app.js", "/assets/app.js"),
    ("/assets/styles.css", "/assets/styles.css"),
]


def fetch_bytes(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": "n81-parity-check"})
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(req, timeout=30) as resp:
        return resp.getcode(), resp.read()


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main():
    results = []
    all_pass = True

    for local_path, remote_path in PATH_PAIRS:
        local_url = f"{LOCAL_BASE}{local_path}"
        remote_url = f"{REMOTE_BASE}{remote_path}"
        row = {
            "local_url": local_url,
            "remote_url": remote_url,
            "status": "PASS",
            "reason": "",
            "local_status": None,
            "remote_status": None,
            "local_sha256": None,
            "remote_sha256": None,
            "local_size": None,
            "remote_size": None,
        }

        try:
            l_status, l_bytes = fetch_bytes(local_url)
            r_status, r_bytes = fetch_bytes(remote_url)
            row["local_status"] = l_status
            row["remote_status"] = r_status
            row["local_size"] = len(l_bytes)
            row["remote_size"] = len(r_bytes)
            row["local_sha256"] = sha256(l_bytes)
            row["remote_sha256"] = sha256(r_bytes)

            if l_status != 200 or r_status != 200:
                row["status"] = "FAIL"
                row["reason"] = "HTTP status mismatch/non-200"
                all_pass = False
            elif row["local_sha256"] != row["remote_sha256"]:
                row["status"] = "FAIL"
                row["reason"] = "Content hash mismatch"
                all_pass = False
        except (URLError, HTTPError, TimeoutError) as exc:
            row["status"] = "FAIL"
            row["reason"] = f"Fetch error: {exc}"
            all_pass = False
        except Exception as exc:  # broad guard for CI-style reporting
            row["status"] = "FAIL"
            row["reason"] = f"Unexpected error: {exc}"
            all_pass = False

        results.append(row)

    print("N81_LOCAL_VERCEL_PARITY", "PASS" if all_pass else "FAIL")
    for row in results:
        print(
            f"[{row['status']}] {row['local_url']} <=> {row['remote_url']} | "
            f"local={row['local_status']} remote={row['remote_status']} "
            f"lsize={row['local_size']} rsize={row['remote_size']}"
        )
        if row["status"] != "PASS":
            print(f"  - reason: {row['reason']}")

    print("\nJSON_REPORT_START")
    print(json.dumps(results, ensure_ascii=False, indent=2))
    print("JSON_REPORT_END")


if __name__ == "__main__":
    main()
