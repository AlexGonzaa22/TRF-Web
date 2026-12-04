"""Browser smoke test of /modern against tests/fakehost.py.

    python tests/fakehost.py 2323 &
    python backend/main.py -H 127.0.0.1 -p 2323 --listen-port 8077 &
    python tests/ui_smoke.py [base_url] [out_dir]

Walks login -> branch -> menu -> form (error + ok) -> list, asserting the
screen kind at each step and saving screenshots. Needs `pip install playwright`
and `python -m playwright install chromium` (or a local Chrome).
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8077"
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "tmp/ui-smoke")
OUT.mkdir(parents=True, exist_ok=True)


def kind(page, expected, timeout=4000):
    page.wait_for_function(f"document.getElementById('screen').dataset.kind === '{expected}'", timeout=timeout)
    page.wait_for_timeout(250)


def shot(page, name):
    page.screenshot(path=str(OUT / f"{name}.png"))


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome") if "--chrome" in sys.argv else p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 412, "height": 860}, device_scale_factor=2, has_touch=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/modern")

    kind(page, "prompt"); shot(page, "01-login")
    page.fill("#m-cmd-t", "operario"); page.keyboard.press("Enter")
    kind(page, "prompt")
    assert page.locator("#m-cmd-s").get_attribute("type") == "password"
    shot(page, "02-password")
    page.fill("#m-cmd-s", "secreto"); page.keyboard.press("Enter")

    kind(page, "pointer"); shot(page, "03-branch")
    page.locator(".m-list-row").nth(1).click()            # tap = DOWN
    page.wait_for_function("document.querySelectorAll('.m-list-row')[1].classList.contains('is-selected')")
    page.locator(".m-list-row.is-selected").click()       # tap selected = ENTER

    kind(page, "menu"); shot(page, "04-menu")
    page.locator(".m-tile").first.click()                 # "1"

    kind(page, "form"); shot(page, "05-form")
    assert page.evaluate("document.activeElement.dataset.row") == "5", "Ubic field must get focus"
    assert page.locator('input[aria-label="Cant"]').get_attribute("inputmode") == "numeric"
    page.keyboard.type("X99"); page.keyboard.press("Enter")
    page.wait_for_selector(".m-message:not([hidden])")
    shot(page, "06-form-error")
    page.keyboard.type("A-01-02"); page.locator('.m-key[data-key="ENTER"]').click()
    page.wait_for_selector(".m-actions:not([hidden])")  # host cleared the error
    assert page.locator('input[data-row="5"]').input_value() == "A-01-02"
    page.wait_for_timeout(600)
    shot(page, "07-form-ok")

    page.locator('.m-action[data-key="ESC"]').click()
    kind(page, "menu")
    page.locator(".m-tile").nth(2).click()                # "3"
    kind(page, "list")
    page.locator('.m-key[data-key="DOWN"]').click()
    page.wait_for_function("document.querySelectorAll('.m-list-row')[1].classList.contains('is-selected')")
    shot(page, "08-list")

    page.click("#settings-open"); page.wait_for_timeout(200); shot(page, "09-settings")
    page.click('[data-theme-value="light"]'); page.click("#settings-close")
    page.wait_for_timeout(200); shot(page, "10-list-light")

    assert not errors, errors
    print("UI smoke OK ->", OUT)
    browser.close()
