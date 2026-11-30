#!/usr/bin/env python3
"""Real native Channel -> SSE -> built Overlay Kit DOM. Requires the
Chatterino linked test fixture, Chromium, requests, websocket-client, and
an Overlay Kit server on localhost:5219. Never uses real chat credentials."""
import json, os, pathlib, re, subprocess, sys, tempfile, time, urllib.parse
import requests
import websocket

fixture=pathlib.Path(sys.argv[1]).resolve(strict=True)
base="http://127.0.0.1:5219"
with tempfile.TemporaryDirectory(prefix="overlay-chatterino-browser-") as root:
    path=pathlib.Path(root)
    with (path/"fixture.log").open("w+") as log:
        native=subprocess.Popen([str(fixture),"--serve-browser-fixture"],env={**os.environ,"QT_QPA_PLATFORM":"offscreen"},stdout=log,stderr=log)
        browser=None
        ws=None
        try:
            until=time.monotonic()+8
            port=None
            while time.monotonic()<until:
                log.seek(0)
                if match:=re.search(r"FIXTURE_READY (\d+)",log.read()):
                    port=int(match.group(1));break
                if native.poll() is not None:break
                time.sleep(.05)
            assert port, "Native event fixture did not start"
            endpoint=f"http://127.0.0.1:{port}/events?token="+("a"*64)
            url=base+"/chat.html?source=twitch%3Aroom#chatterino="+urllib.parse.quote(endpoint,safe="")
            with (path/"chromium.log").open("wb") as output:
                browser=subprocess.Popen(["chromium","--headless=new","--disable-gpu","--no-first-run","--no-default-browser-check",
                    "--disable-background-networking","--remote-debugging-port=0","--user-data-dir="+str(path/"chrome"),"about:blank"],stdout=output,stderr=output)
                debug=path/"chrome"/"DevToolsActivePort"
                until=time.monotonic()+8
                while time.monotonic()<until and not debug.exists():
                    if browser.poll() is not None:break
                    time.sleep(.05)
                assert debug.exists(),"Chromium did not start"
                devport=int(debug.read_text().splitlines()[0])
                pages=requests.get(f"http://127.0.0.1:{devport}/json/list",timeout=3).json()
                ws=websocket.create_connection(next(p["webSocketDebuggerUrl"] for p in pages if p["type"]=="page"),timeout=3,suppress_origin=True)
                next_id=0; networks=[]; errors=[]
                def call(method,params=None):
                    global next_id
                    next_id+=1
                    cid=next_id
                    ws.send(json.dumps({"id":cid,"method":method,"params":params or {}}))
                    while True:
                        response=json.loads(ws.recv())
                        if response.get("method")=="Network.requestWillBeSent":
                            networks.append(response["params"]["request"]["url"])
                        if response.get("method")=="Runtime.exceptionThrown":
                            errors.append(response["params"]["exceptionDetails"].get("text"))
                        if response.get("id")==cid:
                            assert "error" not in response,response.get("error")
                            return response.get("result",{})
                call("Network.enable");call("Runtime.enable");call("Page.enable")
                call("Page.navigate",{"url":url})
                until=time.monotonic()+10
                count=0
                saw_v3=False
                saw_v4=False
                saw_exact=False
                saw_media=False
                saw_late_paint=False
                saw_late_remove=False
                while time.monotonic()<until:
                    result=call("Runtime.evaluate",{"expression":"""JSON.stringify({rows:[...document.querySelectorAll('.overlay-chat-message')].map(x=>x.textContent),body:document.body?.textContent??'',paint:[...document.querySelectorAll('[data-username]')].map(n=>n.style.backgroundImage),flip:!!document.querySelector('[data-ffz-effect=flip][data-flip=x]'),media:!!document.querySelector('img[data-media-type=gif][src*="Abc123.webp"]') && !!document.querySelector('[data-cheer-value="10"]'),late:(()=>{const row=document.querySelector('[data-message-id="twitch:room:browser-late-paint"]');if(!row)return null;globalThis.__fixtureLateRow??=row;return {same:globalThis.__fixtureLateRow===row,paint:row.querySelector('[data-username]')?.style.backgroundImage??''}})(),exact:[...document.querySelectorAll('.overlay-message-content')].some(n=>n.textContent==='Kappa 😀 !' && n.querySelectorAll('.overlay-emote').length===1 && n.querySelector('img')?.src.includes('/25/') && n.lastChild?.textContent==='!'),layers:[...document.querySelectorAll('[data-name-paint-layer]')].map(n=>({background:n.style.backgroundImage,opacity:n.style.opacity}))})""","returnByValue":True})
                    value=result.get("result",{}).get("value")
                    if value:
                        state=json.loads(value)
                        assert "PRIVATE_AUTOMOD_FIXTURE" not in state["body"]
                        saw_exact |= state["exact"]
                        saw_media |= state["media"]
                        if state["late"]:
                            assert state["late"]["same"],"Late paint row was replaced"
                            if "linear-gradient" in state["late"]["paint"]:saw_late_paint=True
                            if saw_late_paint and not state["late"]["paint"]:saw_late_remove=True
                        if any("Chatterino native bridge browser fixture" in row for row in state["rows"]) and state["flip"]:
                            saw_v3 |= any("linear-gradient" in v and "255, 0, 0" in v and "0, 0, 255" in v for v in state["paint"])
                            saw_v4 |= any("255, 0, 0" in v["background"] and v["opacity"]=="0.5" for v in state["layers"]) and any("0, 0, 255" in v["background"] and v["opacity"]=="1" for v in state["layers"])
                            if saw_v3 and saw_v4 and saw_exact and saw_media and saw_late_remove:
                                count=len(state["rows"]);break
                    time.sleep(.15)
                assert count>0,"Missing native media, exact position, late paint/removal, V3/V4 paint or FFZ flip in actual browser DOM"
                assert any(urllib.parse.urlsplit(u).port==port and urllib.parse.urlsplit(u).path=="/events" for u in networks),"Missing real native stream request"
                assert not any(any(h in (urllib.parse.urlsplit(u).hostname or "") for h in ("irc-ws.chat.twitch.tv","pusher.com","centrifugo")) for u in networks),"Unexpected direct chat connection"
                assert not errors,errors
                print("REAL_CHROMIUM_NATIVE_CHAT_RENDERED",count,flush=True)
                print("REAL_NATIVE_PAINT_RED_BLUE_RENDERED",flush=True)
                print("REAL_NATIVE_V4_LAYERS_RENDERED",flush=True)
                print("REAL_NATIVE_EXACT_EMOTE_POSITION",flush=True)
                print("REAL_NATIVE_GIF_AND_CHEERMOTE_RENDERED",flush=True)
                print("REAL_NATIVE_LATE_PAINT_AND_REMOVAL_SAME_ROW",flush=True)
                print("REAL_NATIVE_FFZ_FLIP_RENDERED",flush=True)
                print("REAL_NATIVE_STREAM_NO_DIRECT_PROVIDER_SOCKET",flush=True)
        finally:
            if ws:ws.close()
            if browser and browser.poll() is None:
                browser.terminate()
                try:browser.wait(timeout=5)
                except subprocess.TimeoutExpired:browser.kill();browser.wait()
            if native.poll() is None:
                # The fixture normally exits itself; terminate only the test
                # subprocess if a failure occurs before its deadline.
                try:native.wait(timeout=21)
                except subprocess.TimeoutExpired:native.terminate();native.wait(timeout=5)
