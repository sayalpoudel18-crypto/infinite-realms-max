"""Run against npm start, or set BASE_URL to a deployed preview."""
import os
from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("BASE_URL", "http://127.0.0.1:3000")
STEPS = [
    ("Try to find out what your roots are", 1, "star-shaped fracture"),
    ("What do you recommend I should do", 1, "Choices you can act on"),
    ("Find out what your roots are", 2, "folio seven"),
    ("Story direction: What do I do next then?", 2, "GM guidance"),
    ("I’m confused on what I should be doing", 2, "One step you can take now"),
    ("H", 2, "What would you like to try"),
    ("Cultivate", 3, "88/100 Qi"),
    ("Show me my stats", 3, "XP: 1"),
]


def exercise(browser, device):
    context = browser.new_context(**device)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text)
            if message.type == "error" and "ERR_" not in message.text else None)

    def turn(value):
        expect(page.locator(".sub")).to_contain_text(f"Turn {value}")

    def open_world(name):
        page.get_by_role("button", name=name).click()
        expect(page.get_by_role("textbox", name="Your message")).to_be_visible()

    def send(text):
        page.get_by_role("textbox", name="Your message").fill(text)
        page.get_by_role("button", name="Send", exact=True).click()

    def check_layout():
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "horizontal overflow"
        assert page.locator("button").evaluate_all(
            "buttons => buttons.every(b => b.getBoundingClientRect().height >= 44 && b.getBoundingClientRect().width >= 44)"
        ), "undersized button"

    page.goto(BASE)
    expect(page.locator(".card")).to_have_count(6)
    check_layout()
    open_world("Play Path of the Hollow Star")
    for text, expected_turn, narration in STEPS:
        send(text)
        expect(page.locator(".gm").last).to_contain_text(narration)
        turn(expected_turn)

    check_layout()
    page.get_by_role("button", name="Cultivate", exact=True).click()
    expect(page.get_by_role("textbox", name="Your message")).to_have_value("Cultivate")

    # Fail the connection after the real server has saved the action.
    def lose_response(route):
        response = route.fetch()
        assert response.status == 200
        route.abort()

    page.route("**/api/story", lose_response, times=1)
    page.get_by_role("button", name="Send", exact=True).click()
    expect(page.get_by_role("alert")).to_contain_text("Connection interrupted")
    page.get_by_role("button", name="Retry send").click()
    turn(4)
    expect(page.locator(".you").filter(has_text="Cultivate")).to_have_count(2)

    # Hold a request while navigating away, then release it in another world.
    held = []
    page.route("**/api/story", lambda route: held.append(route), times=1)
    send("Rest")
    page.get_by_role("button", name="Worlds", exact=True).click()
    open_world("Play Neon City Detective")
    turn(0)
    assert held, "expected in-flight request"
    held[0].continue_()
    page.get_by_role("button", name="Worlds", exact=True).click()
    open_world("Continue Path of the Hollow Star")
    turn(5)

    # A second tab with a stale revision must display the current save.
    other = context.new_page()
    other.goto(BASE)
    other.get_by_role("button", name="Continue Path of the Hollow Star").click()
    expect(other.locator(".sub")).to_contain_text("Turn 5")
    send("Rest")
    turn(6)
    other.get_by_role("textbox", name="Your message").fill("Cultivate")
    other.get_by_role("button", name="Send", exact=True).click()
    expect(other.get_by_role("alert")).to_contain_text("Campaign changed in another tab")
    expect(other.locator(".sub")).to_contain_text("Turn 6")
    expect(other.get_by_role("textbox", name="Your message")).to_have_value("Cultivate")
    page.bring_to_front()
    page.reload()
    open_world("Continue Path of the Hollow Star")
    turn(6)
    assert not errors, errors
    context.close()


with sync_playwright() as playwright:
    engine = os.getenv("BROWSER", "chromium")
    if engine == "webkit":
        browser = playwright.webkit.launch()
    else:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
    try:
        for label, profile in [("desktop", {"viewport": {"width": 1440, "height": 900}}),
                               ("iPhone 13", playwright.devices["iPhone 13"])]:
            exercise(browser, profile)
            print(f"{engine} {label}: regression, navigation, retry, multi-tab and layout passed")
    finally:
        browser.close()
