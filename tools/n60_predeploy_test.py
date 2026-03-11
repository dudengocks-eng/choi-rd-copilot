from urllib.error import URLError
from urllib.request import urlopen

BASE = "http://127.0.0.1:4173"
PAGES = [
    "/results.html",
    "/dataset-check.html",
    "/predeploy-check.html",
]


def check_page(path: str) -> bool:
    url = BASE + path
    try:
        with urlopen(url, timeout=8) as resp:
            code = getattr(resp, "status", 200)
            ok = int(code) == 200
    except URLError:
        ok = False
    print(path, "OK" if ok else "FAIL")
    return ok


def main() -> None:
    results = [check_page(path) for path in PAGES]
    if all(results):
        print("PREDEPLOY_HTTP PASS")
    else:
        print("PREDEPLOY_HTTP FAIL")


if __name__ == "__main__":
    main()
    import n70_ui_audit
    n70_ui_audit.run()
