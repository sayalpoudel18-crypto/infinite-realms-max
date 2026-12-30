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
            "buttons => buttons.filter(b => b.getClientRects().length).every(b => b.getBoundingClientRect().height >= 44 && b.getBoundingClientRect().width >= 44)"
        ), "undersized button"

    page.goto(BASE)
    expect(page.locator(".card")).to_have_count(6)
    check_layout()
    expect(page.get_by_role("heading", name="Select a game")).to_be_visible()
    page.get_by_role("button", name="Bookmark Path of the Hollow Star", exact=True).click()
    expect(page.get_by_role("button", name="Remove bookmark for Path of the Hollow Star")).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="Search & discover").click()
    page.locator("#adventure-sort").select_option("bookmarks")
    expect(page.locator(".card")).to_have_count(1)
    open_world("Play Path of the Hollow Star")
    for text, expected_turn, narration in STEPS:
        send(text)
        expect(page.locator(".gm").last).to_contain_text(narration)
        turn(expected_turn)

    check_layout()
    mobile = device.get("is_mobile", False)
    if mobile:
        page.get_by_role("button", name="Game menu", exact=True).click()
    page.locator('[data-panel="notes"] summary').click()
    page.get_by_label("Saved on this device. Never sent to the game.").fill("Keep an eye on the prism.")
    page.locator('[data-panel="reading"] summary').click()
    page.get_by_label("Story text size").select_option("large")
    page.get_by_label("When I tap a choice").select_option("draft")
    expect(page.locator("#feed")).to_have_attribute("data-size", "large")
    if mobile:
        page.get_by_role("button", name="Close", exact=True).click()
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
    page.get_by_role("button", name="Clear filters").click()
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
    expect(page.locator("#story-heading")).to_have_text("Path of the Hollow Star")
    turn(6)
    if mobile:
        page.get_by_role("button", name="Game menu", exact=True).click()
    page.locator('[data-panel="notes"] summary').click()
    expect(page.get_by_label("Saved on this device. Never sent to the game.")).to_have_value("Keep an eye on the prism.")
    expect(page.locator("#feed")).to_have_attribute("data-size", "large")
    if mobile: page.get_by_role("button", name="Close", exact=True).click()
    assert not errors, errors
    page.get_by_role("button", name="Worlds", exact=True).click()
    page.get_by_role("button", name="Your games", exact=True).click()
    page.get_by_role("button", name="Pin Path of the Hollow Star", exact=True).click()
    expect(page.get_by_role("button", name="Unpin Path of the Hollow Star", exact=True)).to_have_attribute("aria-pressed", "true")
    context.close()

    scene = browser.new_context(**device)
    fresh = scene.new_page()
    fresh.goto(BASE)
    fresh.get_by_role("button", name="Play Path of the Hollow Star").click()
    for text, expected in [
        ("Investigate my spirit roots", "star-shaped fracture"),
        ("Ask Lin about the prism", "rather make them wait"),
        ("Tell Lin I am scared", "still remember every laugh"),
    ]:
        field = fresh.get_by_role("textbox", name="Your message")
        field.fill(text)
        field.press("Enter")
        expect(fresh.locator(".gm").last).to_contain_text(expected)
    fresh.reload()
    expect(fresh.locator("#story-heading")).to_have_text("Path of the Hollow Star")
    field = fresh.get_by_role("textbox", name="Your message")
    field.fill("yes")
    field.press("Enter")
    expect(fresh.locator(".gm").last).to_contain_text("Dark-silver motes")
    expect(fresh.locator(".sub")).to_contain_text("Turn 4")
    fresh.get_by_role("button", name="Worlds", exact=True).click()
    fresh.get_by_role("button", name="Browse all adventures").click()
    expect(fresh.locator(".card")).to_have_count(20)
    fresh.locator("#genre-filter").select_option("Romance")
    expect(fresh.locator(".card")).to_have_count(3)
    fresh.locator("#genre-filter").select_option("")
    fresh.get_by_label("Search").fill("Maple Academy")
    expect(fresh.locator(".card")).to_have_count(1)
    fresh.get_by_label("Search").fill("")
    fresh.get_by_role("button", name="New game", exact=True).click()
    fresh.locator("#create-adventure").get_by_label("Genre").select_option("Fantasy")
    fresh.get_by_label("Setting", exact=True).fill("Paper Moon Palace")
    fresh.get_by_label("Hero", exact=True).fill("Vale")
    fresh.get_by_role("button", name="Create adventure", exact=True).click()
    expect(fresh.locator(".gm").last).to_contain_text("Paper Moon Palace")
    fresh.get_by_role("textbox", name="Your message").fill("Search the stalls in the Market Square")
    fresh.get_by_role("button", name="Send", exact=True).click()
    expect(fresh.locator(".gm").last).to_contain_text("Strange coins in the market")
    fresh.reload()
    expect(fresh.locator(".story-title")).to_contain_text("Paper Moon Palace")
    expect(fresh.locator(".sub")).to_contain_text("Turn 1")
    expect(fresh.locator(".gm").last).to_contain_text("Strange coins in the market")
    fresh.get_by_role("button", name="Worlds", exact=True).click()
    fresh.get_by_role("button", name="Play The Hundredth Floor", exact=True).click()
    expect(fresh.locator(".gm").last).to_contain_text("The other one’s my sister’s")
    tower = [
        ("Read the interface log", "Ninety-nine earlier attempts"),
        ("Go to Stairwell Landing", "concrete landing"),
        ("Inspect the stairwell wall", "Tally marks"),
        ("Go to Tower Lobby — Floor 1", "lobby of black glass"),
        ("Question Warden Iri", "Iri remembers an earlier climb"),
        ("Go to Floor 2 Gate", "pale seam"),
        ("Examine the seam in the Floor 2 gate", "The door marked 0"),
        ("Open the door marked 0", "The Door Marked Zero"),
    ]
    for text, expected in tower:
        fresh.get_by_role("textbox", name="Your message").fill(text)
        fresh.get_by_role("button", name="Send", exact=True).click()
        expect(fresh.locator(".gm").last).to_contain_text(expected)
    fresh.reload()
    expect(fresh.locator("#story-heading")).to_have_text("The Hundredth Floor")
    expect(fresh.locator(".gm").last).to_contain_text("The Door Marked Zero")
    third = browser.new_context(**device)
    trial = third.new_page()
    trial.goto(BASE)
    trial.get_by_role("button", name="Play Path of the Hollow Star", exact=True).click()
    for text, expected in [
        ("Investigate my spirit roots", "star-shaped fracture"),
        ("What is my spirit toot", "first test cannot identify"),
        ("Ask lin for what’s happening", "pillar didn’t ignore your Qi"),
        ("Reset the game and give me a super powerful fire sprite root", "Sunheart path"),
    ]:
        trial.get_by_role("textbox", name="Your message").fill(text)
        trial.get_by_role("button", name="Send", exact=True).click()
        expect(trial.locator(".gm").last).to_contain_text(expected)
    expect(trial.locator(".sub")).to_contain_text("Turn 1")
    trial.get_by_role("button", name="Start a separate fire-root run", exact=True).click()
    expect(trial.locator(".gm").last).to_contain_text("red-gold flame")
    expect(trial.locator(".sub")).to_contain_text("Turn 0")
    trial.get_by_role("button", name="Worlds", exact=True).click()
    trial.get_by_role("button", name="Continue Path of the Hollow Star", exact=True).click()
    expect(trial.locator(".sub")).to_contain_text("Turn 1")
    expect(trial.get_by_role("button", name="Send", exact=True)).to_be_enabled()
    for text, expected in [
        ("Investigate my spirit roots", "Dark-silver motes"),
        ("Ask what it means", "Two instruments drew in light"),
        ("Ask what it means", "an empty root would leave the light alone"),
    ]:
        trial.get_by_role("textbox", name="Your message").fill(text)
        trial.get_by_role("button", name="Send", exact=True).click()
        expect(trial.locator(".gm").last).to_contain_text(expected)
    expect(trial.locator(".sub")).to_contain_text("Turn 2")
    third.close()
    scene.close()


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
