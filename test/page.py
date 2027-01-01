"""Walks the whole path in a real browser: answer, edit, copy out, paste in, share, reopen. Run: test/page.sh"""
import json, re, sys
from playwright.sync_api import sync_playwright
URL, OUT = sys.argv[1], sys.argv[2]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    c = b.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True); c.grant_permissions(["clipboard-read", "clipboard-write"], origin=URL.rstrip("/"))
    g = c.new_page(); errs, outside = [], []
    g.on("pageerror", lambda e: errs.append(str(e))); g.on("console", lambda m: errs.append(m.text) if m.type in ("error", "warning") and "frame-ancestors" not in m.text else None)
    g.on("request", lambda r: outside.append(r.url) if not r.url.startswith((URL, "blob:")) else None)
    cash = lambda: g.locator(".who .cash b").inner_text()
    g.goto(URL); g.wait_for_selector("#verdict h1"); assert "example" in g.inner_text("#note"); g.screenshot(path=OUT + "/w1.png", full_page=True)
    # answer the questions
    g.click("#t-conference"); g.select_option("#q-place", "newyork")
    for k, v in {"guests": "20", "fee": "1000", "team": "3", "price": "50", "fly": "0", "money": "9000"}.items(): g.fill("#q-" + k, v)
    g.click("#work"); g.wait_for_timeout(300); first = cash(); assert 15300 < int(re.sub(r"\D", "", first)) < 16950, first; assert g.inner_text("#note") == ""
    g.wait_for_timeout(700); g.screenshot(path=OUT + "/w2.png", full_page=True)
    # edit with the keyboard: focus moves on, total changes, undo restores
    g.wait_for_timeout(50); g.focus("#l0-each"); g.fill("#l0-each", "800"); g.keyboard.press("Tab"); g.wait_for_timeout(120); assert cash() != first; assert g.evaluate("document.activeElement.id") == "l0-by", g.evaluate("document.activeElement.id")
    # type a number, then click a button straight away: neither is lost
    g.fill("#d-money", "9500"); n = g.locator("tbody tr").count(); g.click("#l1-x"); g.wait_for_timeout(120); assert g.locator("tbody tr").count() == n - 1 and g.input_value("#d-money") == "9,500"
    for _ in range(3): g.click("#undo"); g.wait_for_timeout(60)
    assert cash() == first
    # each suggestion can be tried; bad input is refused
    before = g.inner_text("#verdict h1"); g.click("#tab-ideas"); g.screenshot(path=OUT + "/w5.png", full_page=True); g.click("#try-0"); g.wait_for_timeout(120); assert g.inner_text("#verdict h1") != before; one = cash(); assert "better" in g.inner_text("#say"), g.inner_text("#say"); assert g.evaluate("document.activeElement.id") == "ideas-h"
    # suggestions stack, and one can be taken back while the others stay
    g.click("#try-1"); g.wait_for_timeout(120); assert g.locator("[id^=drop-]").count() == 2; assert "short" in g.inner_text("#balance") or "works" in g.inner_text("#balance"); g.screenshot(path=OUT + "/w7.png"); g.click("#drop-1"); g.wait_for_timeout(120); assert cash() == one; g.click("#drop-0"); g.wait_for_timeout(120); assert cash() == first
    g.click("#combo"); g.wait_for_timeout(120); assert g.locator("[id^=drop-]").count() > 1
    while not g.is_disabled("#undo") and g.inner_text("#verdict h1") != before: g.click("#undo"); g.wait_for_timeout(60)
    g.keyboard.press("Escape"); g.focus("#tab-ideas"); g.keyboard.press("ArrowRight"); g.screenshot(path=OUT + "/w6.png", full_page=True); assert g.locator("#unsure").is_visible(); w = g.eval_on_selector_all("#real li", "a => a.map(x => [parseFloat(x.querySelector('b').textContent.replace(/[$,]/g, '')), x.querySelector('i').getBoundingClientRect().width])"); assert len(w) > 5 and w[0][1] > 300 and all(abs(x[1] / x[0] - w[0][1] / w[0][0]) < .1 for x in w), w; g.click("#tab-budget")
    # a new event is a draft: the budget follows the answers, and cancelling brings the plan back
    full, *parts = g.evaluate("['.full i', 'li i'].flatMap(q => [...document.querySelectorAll('.who ' + q)].map(e => e.getBoundingClientRect().width))"); assert abs(full - sum(parts)) < 8, (full, parts); g.click("#new"); g.click("#t-theater"); g.wait_for_timeout(80); assert cash() != first; g.click("#back"); g.wait_for_timeout(80); assert cash() == first
    # a residential class where the participants make the work: the swap shows, and beds cap the guests
    g.click("#new"); g.click("#t-retreat")
    for k, v in {"guests": "13", "dates": "9", "beds": "18", "price": "4000", "board": "950", "some": "6", "swap": "2", "hours": "40", "audience": "1"}.items(): g.fill("#q-" + k, v)
    g.keyboard.press("Tab"); g.wait_for_timeout(120); assert "40 hours" in g.inner_text("#swap"); assert g.evaluate("document.documentElement.scrollWidth <= innerWidth"); g.screenshot(path=OUT + "/w9.png", full_page=True)
    g.fill("#q-some", "13"); g.keyboard.press("Tab"); g.wait_for_timeout(120); assert "add up" in g.inner_text("#say"); g.click("#back"); g.wait_for_timeout(80); assert cash() == first and g.inner_text("#swap") == ""
    g.fill("#d-guests", "lots"); g.keyboard.press("Tab"); g.wait_for_timeout(80); assert g.input_value("#d-guests") == "20"
    # out to a spreadsheet and back
    g.click("#copy"); g.wait_for_timeout(100); tsv = g.evaluate("navigator.clipboard.readText()"); assert tsv.startswith("Item\tHow many\tFor\tPrice each\tTotal")
    g.click("#facts-h"); g.keyboard.press("Control+V"); g.wait_for_timeout(150); assert g.locator("#paste").evaluate("d => d.open"); g.screenshot(path=OUT + "/w3.png")
    g.click("#paste-swap"); g.wait_for_timeout(100); assert cash() == first, (cash(), first)
    g.click("#paste-open"); g.fill("#paste-text", "Item\tCost\nVenue rental\t$2,000\n<img src=x onerror=alert(1)>\t100"); g.click("#paste-add"); g.wait_for_timeout(100); assert g.locator("main img").count() == 0; g.click("#undo"); g.wait_for_timeout(60)
    # file and link
    with g.expect_download() as d: (g.click("#menu summary"), g.click("#save"))
    f = OUT + "/plan.whocovers.json"; d.value.save_as(f); json.load(open(f)); g.set_input_files("#file", f); g.wait_for_timeout(100); assert cash() == first; g.click("#menu summary"); g.wait_for_timeout(60); assert g.locator("#events button").count() == 2; g.click("#menu summary")
    with g.expect_download() as d: (g.click("#menu summary"), g.click("#csv"))
    g.click("#link"); g.click("#link-go"); g.wait_for_timeout(200); link = g.evaluate("navigator.clipboard.readText()"); assert "#p=" in link
    k = b.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark").new_page(); k.on("pageerror", lambda e: errs.append(str(e))); k.goto(link); k.wait_for_selector("#verdict h1"); k.wait_for_timeout(200)
    assert k.locator(".who .cash b").inner_text() == first; assert "#p=" not in k.url; assert k.evaluate("document.documentElement.scrollWidth") <= 390, k.evaluate("document.documentElement.scrollWidth"); assert k.evaluate("[...document.querySelectorAll('tfoot .total')].every(t => t.scrollWidth <= t.clientWidth + 1 && t.getBoundingClientRect().right <= innerWidth)"), "totals cut off"; assert k.locator("#l0-name").bounding_box()["width"] > 250 and k.evaluate("document.querySelector('.tabs').scrollWidth <= innerWidth"), "phone layout"; k.screenshot(path=OUT + "/w4.png", full_page=True)
    # keeping a second event on a phone lands on its answer and leaves the first one alone
    k.click("#new"); k.click("#t-workshop"); k.wait_for_timeout(80); k.click("#work"); k.wait_for_timeout(250); top = k.locator("#headline").bounding_box()["y"]; bar = k.locator(".bar").bounding_box(); assert bar["y"] + bar["height"] <= top < 500, (top, bar); k.screenshot(path=OUT + "/w8.png"); k.click("#menu summary"); k.wait_for_timeout(60); assert k.locator("#events button").count() == 2; k.click("#events button >> nth=1"); k.wait_for_timeout(120); assert k.locator(".who .cash b").inner_text() == first
    k.goto(URL + "#p=AAAA"); k.wait_for_timeout(250); assert "didn't open" in k.inner_text("#say") and k.locator(".who .cash b").inner_text() == first
    g.reload(); g.wait_for_selector("#verdict h1"); assert cash() == first
    ms = g.evaluate("""async () => { const E = await import("./engine.js"), p = Object.values(JSON.parse(localStorage.getItem("whocovers.plans")).all)[0]; const t = performance.now(); E.result(p); E.simulate(p); E.rank(p); E.levers(p); E.guestsFor(p); return performance.now() - t; }""")
    assert not errs, errs; assert not outside, outside
    print(f"page ok: {first} cash; link {len(link)} characters; sums take {ms:.0f} ms"); b.close()
