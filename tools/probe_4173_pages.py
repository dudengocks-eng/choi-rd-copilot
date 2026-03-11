import urllib.request


URLS = [
    "http://127.0.0.1:4173/search.html",
    "http://127.0.0.1:4173/results.html",
    "http://127.0.0.1:4173/detail.html?code=NB03-R021",
    "http://127.0.0.1:4173/compare.html?codes=NB03-R021,NB07-R014",
]


def main():
    for url in URLS:
        try:
            with urllib.request.urlopen(url, timeout=3) as response:
                body = response.read()
                print(f"{url} | {response.status} | {len(body)}")
        except Exception as exc:
            print(f"{url} | ERROR | {exc}")


if __name__ == "__main__":
    main()
