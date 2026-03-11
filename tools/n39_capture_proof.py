from __future__ import annotations

import os
import time
from pathlib import Path


HOST = "127.0.0.1"
PORT = 4173
ROOT = Path(__file__).resolve().parents[2]
LATEST_DIR = ROOT / "proofpacks" / "latest"
OUTPUT_DIR = LATEST_DIR / "screens"

URLS = {
    "desktop_dashboard": f"http://{HOST}:{PORT}/index.html",
    "desktop_home": f"http://{HOST}:{PORT}/home.html",
    "desktop_search": f"http://{HOST}:{PORT}/search.html",
    "desktop_results": (
        f"http://{HOST}:{PORT}/results.html"
        "?axis=material&mode=OR&includePartial=1&materialGoal=water_resistance&materialIds=Polydimethylsiloxane"
    ),
    "desktop_detail": f"http://{HOST}:{PORT}/detail.html",
    "desktop_compare": f"http://{HOST}:{PORT}/compare.html",
    "desktop_recipe_graph": f"http://{HOST}:{PORT}/recipe-graph.html",
    "desktop_recipe_editor": f"http://{HOST}:{PORT}/recipe-editor.html",
}


def _ensure_dirs() -> None:
    os.makedirs(OUTPUT_DIR, exist_ok=True)


def _rel(path: Path) -> str:
    return path.resolve().as_posix().replace(ROOT.resolve().as_posix() + "/", "")


def _write_summary(saved_paths: list[Path]) -> None:
    lines = [
        "PROOF CAPTURE COMPLETE",
        "",
        "Screenshots created:",
        "",
    ]
    lines.extend(_rel(p) for p in saved_paths)
    lines.append("")
    summary = "\n".join(lines)
    (LATEST_DIR / "PROOF_CAPTURE.txt").write_text(summary, encoding="utf-8")


def _login_if_needed_selenium(driver) -> None:
    driver.get(f"http://{HOST}:{PORT}/home.html")
    time.sleep(1.2)
    auth_forms = driver.find_elements("css selector", "[data-auth-form]")
    if not auth_forms:
        return
    try:
        email = driver.find_element("css selector", "input[name='email']")
        password = driver.find_element("css selector", "input[name='password']")
        submit = driver.find_element("css selector", "[data-auth-form] button[type='submit']")
        email.clear()
        email.send_keys("dudengocks@gmail.com")
        password.clear()
        password.send_keys("0000")
        submit.click()
        time.sleep(1.2)
    except Exception:
        return
    try:
        change_form = driver.find_elements("css selector", "[data-auth-change-form]")
        if change_form:
            new_pw = driver.find_element("css selector", "[data-auth-change-form] input[name='newPassword']")
            confirm_pw = driver.find_element("css selector", "[data-auth-change-form] input[name='confirmPassword']")
            submit2 = driver.find_element("css selector", "[data-auth-change-form] button[type='submit']")
            new_pw.clear()
            new_pw.send_keys("0000")
            confirm_pw.clear()
            confirm_pw.send_keys("0000")
            submit2.click()
            time.sleep(1.2)
    except Exception:
        pass


def _fit_window_for_fullpage_selenium(driver) -> None:
    try:
        width = driver.execute_script(
            "return Math.max(document.body.scrollWidth, document.documentElement.scrollWidth,"
            "document.body.offsetWidth, document.documentElement.offsetWidth, 1920);"
        )
        height = driver.execute_script(
            "return Math.max(document.body.scrollHeight, document.documentElement.scrollHeight,"
            "document.body.offsetHeight, document.documentElement.offsetHeight, 1080);"
        )
        width = int(max(1280, min(3840, int(width) + 24)))
        height = int(max(900, min(12000, int(height) + 120)))
        driver.set_window_size(width, height)
        time.sleep(0.35)
    except Exception:
        pass


def _capture_with_selenium() -> list[Path]:
    from selenium import webdriver
    from selenium.webdriver.chrome.options import Options

    _ensure_dirs()
    options = Options()
    options.add_argument("--headless=new")
    options.add_argument("--window-size=1920,1080")
    options.add_argument("--disable-gpu")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")

    driver = webdriver.Chrome(options=options)
    saved: list[Path] = []
    try:
        _login_if_needed_selenium(driver)
        for name, url in URLS.items():
            driver.get(url)
            time.sleep(1.8)
            _fit_window_for_fullpage_selenium(driver)
            out = OUTPUT_DIR / f"{name}.png"
            driver.save_screenshot(str(out))
            saved.append(out)
            print(f"Saved: {_rel(out)}")
    finally:
        driver.quit()
    return saved


def _capture_with_playwright_fallback() -> list[Path]:
    from playwright.sync_api import sync_playwright

    _ensure_dirs()
    saved: list[Path] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1920, "height": 1080})
        page = context.new_page()

        page.goto(f"http://{HOST}:{PORT}/home.html", wait_until="networkidle")
        page.wait_for_timeout(900)
        if page.locator("[data-auth-form]").count():
            page.fill("input[name='email']", "dudengocks@gmail.com")
            page.fill("input[name='password']", "0000")
            page.click("[data-auth-form] button[type='submit']", no_wait_after=True)
            page.wait_for_timeout(1100)
            if page.locator("[data-auth-change-form]").count():
                page.fill("[data-auth-change-form] input[name='newPassword']", "0000")
                page.fill("[data-auth-change-form] input[name='confirmPassword']", "0000")
                page.click("[data-auth-change-form] button[type='submit']", no_wait_after=True)
                page.wait_for_timeout(1000)

        for name, url in URLS.items():
            page.goto(url, wait_until="networkidle")
            page.wait_for_timeout(1500)
            if name == "desktop_results":
                try:
                    page.locator(".result-shell").first.scroll_into_view_if_needed()
                    page.wait_for_timeout(700)
                except Exception:
                    pass
            out = OUTPUT_DIR / f"{name}.png"
            page.screenshot(path=str(out), full_page=False)
            saved.append(out)
            print(f"Saved: {_rel(out)}")

        context.close()
        browser.close()
    return saved


def capture() -> None:
    _ensure_dirs()
    try:
        saved = _capture_with_selenium()
    except ModuleNotFoundError:
        print("Selenium not installed. Fallback to Playwright capture.")
        saved = _capture_with_playwright_fallback()
    except Exception as exc:
        print(f"Selenium capture failed: {exc}. Fallback to Playwright capture.")
        saved = _capture_with_playwright_fallback()
    _write_summary(saved)
    print(f"Saved: {_rel(LATEST_DIR / 'PROOF_CAPTURE.txt')}")


if __name__ == "__main__":
    capture()
