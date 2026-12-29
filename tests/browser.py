"""Run after npm run build with Playwright, pypdf and local Chrome."""
import functools
import threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pypdf import PdfReader
from playwright.sync_api import sync_playwright, expect


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def ready(p):
    expect(p.locator("#status")).to_have_attribute("aria-busy", "false")
    expect(p.locator("#report")).to_be_enabled()


def pdf(p, name):
    with p.expect_popup() as popup:
        p.click("#" + name)
    out = popup.value
    out.wait_for_load_state()
    out.evaluate("Promise.all([...document.images].map(img=>img.decode()))")
    out.wait_for_function("window.requestedPrint")
    document = PdfReader(BytesIO(out.pdf(prefer_css_page_size=True)))
    text = " ".join(page.extract_text() for page in document.pages)
    src = out.locator("img").get_attribute("src") if out.locator("img").count() else None
    out.close()
    if name != "teacherReport":
        assert len(document.pages) == 1, (name,len(document.pages))
        assert 594 < float(document.pages[0].mediabox.width) < 597
        assert "Possible answers" not in text and "witness" not in text.lower()
    return text, src


def local(browser,url,hosted=False):
    ctx=browser.new_context()
    if not hosted:
        ctx.route("**/amplify_outputs.json", lambda r:r.fulfill(status=404))
    p=ctx.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(url)
    if hosted:
        expect(p.locator("#cloud-signin")).to_be_visible(timeout=30000)
    p.evaluate("window.opens=0; const openWindow=window.open.bind(window);window.open=(...args)=>{window.opens++;const w=openWindow(...args);w.print=()=>{w.requestedPrint=true};return w};void 0")
    ready(p)
    expect(p.locator("#count")).to_have_text("16")
    expect(p.locator(".metric span")).to_have_text("matching assignments")
    assert p.locator("#fix").evaluate("b=>getComputedStyle(b).backgroundColor")=="rgb(7, 89, 76)"
    proof,original=pdf(p,"proof")
    assert "PROOF" in proof and "unordered" in proof
    p.click("#sum")
    expect(p.locator("#twin")).to_be_disabled()
    text,_=pdf(p,"teacherReport")
    assert "13" in text and "4 or 9" not in text and "Swap the series" not in text
    p.check("#confirm")
    expect(p.locator("#print")).to_be_enabled()
    p.select_option("#row","0")
    ready(p)
    expect(p.locator("#print")).to_be_disabled()
    p.evaluate("document.querySelector('#print').onclick()")
    assert p.evaluate("window.opens")==2
    for selector in ["#fix","#undo","#reset"]:
        p.check("#confirm")
        p.click(selector)
        ready(p)
        expect(p.locator("#confirm")).not_to_be_checked()
    p.click("#fix")
    ready(p)
    p.check("#confirm")
    text,repaired=pdf(p,"print")
    assert original!=repaired and "Values by series" in text
    p.click("#sum")
    expect(p.locator("#confirm")).not_to_be_checked()
    data=f"Period\t{'W'*19}A\t{'W'*19}B\n"+"\n".join(f"{'W'*19}{i}\t2\t7" for i in range(8))
    p.fill("#csv",data)
    p.click("#import")
    ready(p)
    pdf(p,"proof")
    p.click("#save")
    p.click("#reset")
    ready(p)
    p.click("#load")
    ready(p)
    expect(p.locator("#csv")).to_have_value(data.replace("\t",","))
    p.click("#import")
    ready(p)
    p.click("#lookup")
    p.check("#confirm")
    text,_=pdf(p,"print")
    assert "WWWW" in text
    p.set_viewport_size({"width":320,"height":740})
    assert p.evaluate("document.documentElement.scrollWidth<=320")
    p.eval_on_selector("#c0","el=>{el.value='#ffffff';el.dispatchEvent(new Event('change'))}")
    expect(p.locator("#c0")).to_have_value("#0072b2")
    p.evaluate("""()=>{
        window.started=0;
        const Native=window.Worker;
        window.Worker=class extends Native {
            constructor(...args){super(...args);window.started++;}
        };
        for(let i=0;i<13;i++)document.querySelectorAll('[data-profile]')[i%3].click();
    }""")
    ready(p)
    assert p.evaluate("window.started")==1
    p.evaluate("window.OriginalWorker=Worker; window.Worker=class {constructor(){throw Error()}};void 0")
    p.click("#reset")
    expect(p.locator("#retry")).to_be_visible()
    expect(p.locator("#table")).to_be_empty()
    expect(p.locator("#print")).to_be_disabled()
    p.evaluate("window.Worker=OriginalWorker;void 0")
    p.click("#retry")
    ready(p)
    p.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    p.wait_for_function("!!navigator.serviceWorker.controller")
    ctx.set_offline(True)
    p.reload()
    ready(p)
    expect(p.locator("#count")).to_have_text("16")
    p.click("#fix")
    ready(p)
    expect(p.locator("#count")).to_have_text("1")
    expect(p.locator(".metric span")).to_have_text("matching assignment")
    if hosted:
        expect(p.locator("#cloud-status")).to_contain_text("unavailable")
        ctx.set_offline(False)
        expect(p.locator("#cloud-signin")).to_be_visible(timeout=20000)
        expect(p.locator("#count")).to_have_text("1")
    assert not errors,errors
    ctx.close()
    print("Local editor, repair, print PDFs, approval, worker recovery, draft, mobile and offline passed")


def cloud(browser,url):
    ctx=browser.new_context(service_workers="block")
    ctx.route("**/amplify_outputs.json",lambda r:r.fulfill(json={}))
    ctx.route("**/cloud.js",lambda r:r.fulfill(path=str(Path(__file__).with_name("cloud.fixture.js")),content_type="text/javascript"))
    p=ctx.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(url)
    p.evaluate("window.opens=0; const openWindow=window.open.bind(window);window.open=(...args)=>{window.opens++;const w=openWindow(...args);w.print=()=>{w.requestedPrint=true};return w};void 0")
    ready(p)
    p.click("#cloud-save")
    expect(p.locator("#cloud-status")).to_have_text("Saving changes…")
    p.evaluate("document.getElementById('cloud-save').onclick()")
    p.click("#sum")
    p.evaluate("window.resumeCreate()")
    expect(p.locator("#cloud-items")).to_contain_text("revision-1")
    assert p.evaluate("creates===1 && saved.question===0 && saved.expected.complete")
    p.click("#projects")
    p.get_by_role("button",name="My project").click()
    expect(p.locator("#cloud-items")).to_contain_text("revision-1")
    p.fill("#cloud-reviewer","reviewer")
    p.get_by_role("button",name="Grant review").click()
    expect(p.locator("#cloud-grants")).to_contain_text("Reproduced")
    p.evaluate("window.delay=true")
    p.click("#cloud-list")
    p.wait_for_function("!!window.finishList")
    p.click("#cloud-signout")
    expect(p.locator("#cloud-items")).to_be_empty()
    expect(p.locator("#cloud-grants")).to_be_empty()
    expect(p.locator("#cloud-reviewer")).to_have_value("")
    p.fill("#cloud-email","reviewer")
    p.click("#cloud-signin")
    p.evaluate("window.finishList()")
    expect(p.locator("#cloud-grants")).to_contain_text("Cannot verify")
    expect(p.locator("#cloud-grants")).to_contain_text("Mismatch")
    expect(p.locator("#cloud-grants")).to_contain_text("Reproduced")
    expect(p.locator("#cloud-items")).not_to_contain_text("revision-1")
    controls=p.get_by_role("button",name="Agree",exact=True)
    expect(controls.first).to_be_disabled()
    controls.last.click()
    expect(p.locator("#cloud-status")).to_have_text("Decision recorded.")
    assert p.evaluate("window.decision==='agree'")
    assert not errors,errors
    ctx.close()
    print("Mock cloud, delayed save, navigation, account switch, replay and decision passed")


if __name__=="__main__":
    root=Path(__file__).resolve().parents[1]/"dist"
    server=ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Quiet,directory=str(root)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}/"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",headless=True)
        try:
            local(browser,url)
            cloud(browser,url)
        finally:
            browser.close()
            server.shutdown()
