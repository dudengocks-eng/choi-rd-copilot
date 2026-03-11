import requests

BASE = "http://127.0.0.1:4173"

pages = [
    "/",
    "/results.html",
    "/recipe-graph.html",
    "/recipe-editor.html",
]

checks = {
    "/results.html": [
        "compare-panel",
        "research-workflow-panel",
    ],
    "/recipe-graph.html": [
        "graph-canvas",
        "graph-search",
    ],
    "/recipe-editor.html": [
        "recipe-code",
        "recipe-materials",
    ],
}


def check_page(path):
    url = BASE + path
    r = requests.get(url, timeout=10)
    print("CHECK:", url)
    if r.status_code != 200:
        print("HTTP FAIL")
        return False
    html = r.text
    if path in checks:
        for key in checks[path]:
            if key not in html:
                print("DOM FAIL:", key)
                return False
    print("PASS")
    return True


def run():
    ok = True
    for p in pages:
        if not check_page(p):
            ok = False
    if ok:
        print("UI_AUDIT PASS")
    else:
        print("UI_AUDIT FAIL")


if __name__ == "__main__":
    run()
