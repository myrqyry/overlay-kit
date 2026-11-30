#!/usr/bin/env python3
"""Native fixture + built Pages assets served at the actual HTTPS origin via
CDP response interception, followed by a paired local HTML file. No production
Pages deployment, provider credentials, or disabled browser security flags."""
import base64, html, json, mimetypes, os, pathlib, re, subprocess, sys, tempfile, time, urllib.parse
import requests
import websocket

fixture=pathlib.Path(sys.argv[1]).resolve(strict=True)
assets=pathlib.Path(sys.argv[2] if len(sys.argv)>2 else "dist-pages").resolve(strict=True)
origin="https://myrqyry.github.io"
prefix=origin+"/overlay-kit/"
with tempfile.TemporaryDirectory(prefix="overlay-native-discovery-") as root:
    path=pathlib.Path(root)
    with (path/"native.log").open("w+") as log, (path/"chromium.log").open("wb") as output:
        native=subprocess.Popen([str(fixture),"--serve-browser-fixture"],env={**os.environ,"QT_QPA_PLATFORM":"offscreen","C7_DISCOVERY_FIXTURE_PORT":"5220"},stdout=log,stderr=log)
        browser=None
        ws=None
        try:
            deadline=time.monotonic()+8
            while time.monotonic()<deadline:
                log.seek(0)
                if "FIXTURE_READY 5220" in log.read():break
                if native.poll() is not None:raise AssertionError("native fixture exited")
                time.sleep(.05)
            else:raise AssertionError("native fixture unavailable (is port 5220 in use?)")
            browser=subprocess.Popen(["chromium","--headless=new","--disable-gpu","--no-first-run","--no-default-browser-check","--disable-background-networking","--remote-debugging-port=0","--user-data-dir="+str(path/"chrome"),"about:blank"],stdout=output,stderr=output)
            debug=path/"chrome"/"DevToolsActivePort"
            deadline=time.monotonic()+8
            while not debug.exists() and time.monotonic()<deadline:
                time.sleep(.05)
            assert debug.exists(),"Chromium did not start"
            port=int(debug.read_text().splitlines()[0])
            pages=requests.get(f"http://127.0.0.1:{port}/json/list",timeout=3).json()
            ws=websocket.create_connection(next(p["webSocketDebuggerUrl"] for p in pages if p["type"]=="page"),timeout=5,suppress_origin=True)
            next_id=0; network=[]; errors=[]
            def send(method,params=None):
                global next_id
                next_id+=1
                ws.send(json.dumps({"id":next_id,"method":method,"params":params or {}}))
                return next_id
            def call(method,params=None):
                cid=send(method,params)
                while True:
                    event=json.loads(ws.recv())
                    if event.get("method")=="Fetch.requestPaused":
                        req=event["params"];url=req["request"]["url"]
                        if url.startswith(prefix):
                            relative=urllib.parse.unquote(urllib.parse.urlsplit(url).path.removeprefix("/overlay-kit/"))
                            candidate=(assets/relative).resolve()
                            if candidate.is_relative_to(assets) and candidate.is_file():
                                mime=mimetypes.guess_type(candidate)[0] or "application/octet-stream"
                                if candidate.suffix==".js":mime="application/javascript"
                                send("Fetch.fulfillRequest",{"requestId":req["requestId"],"responseCode":200,"responseHeaders":[{"name":"Content-Type","value":mime}],"body":base64.b64encode(candidate.read_bytes()).decode()})
                            else:send("Fetch.failRequest",{"requestId":req["requestId"],"errorReason":"Failed"})
                        else:send("Fetch.failRequest",{"requestId":req["requestId"],"errorReason":"BlockedByClient"})
                    elif event.get("method")=="Network.requestWillBeSent":
                        network.append(event["params"]["request"]["url"])
                    elif event.get("method")=="Runtime.exceptionThrown":
                        errors.append(event["params"]["exceptionDetails"].get("text"))
                    if event.get("id")==cid:
                        if "error" in event:raise RuntimeError(event["error"])
                        return event.get("result",{})
            call("Network.enable");call("Runtime.enable");call("Page.enable")
            call("Fetch.enable",{"patterns":[{"urlPattern":prefix+"*"},{"urlPattern":"wss://*"},{"urlPattern":"https://*.pusher.com/*"}]})
            # Simulate granting the normal browser local-network permission.
            # Do not disable local-network checks or mixed-content checks.
            granted=[]
            for name in ("local-network-access","loopback-network","local-network"):
                try:
                    call("Browser.setPermission",{"permission":{"name":name},"setting":"granted","origin":origin})
                    granted.append(name)
                except RuntimeError:pass
            print("CHROMIUM_LOCAL_ACCESS_PERMISSION",granted,flush=True)
            call("Page.navigate",{"url":prefix+"chat.html?source=twitch%3Aroom"})
            def wait_for_message():
                deadline=time.monotonic()+6
                while time.monotonic()<deadline:
                    result=call("Runtime.evaluate",{"expression":"document.body?.textContent?.includes('Chatterino native bridge browser fixture') && !!document.querySelector('.overlay-chat-message')","returnByValue":True})
                    if result.get("result",{}).get("value") is True:return
                    time.sleep(.15)
                raise AssertionError("native message did not render")
            wait_for_message()
            assert any("/discover?channel=twitch%3Aroom" in u for u in network),network
            assert any("127.0.0.1:5220/events?" in u for u in network),network
            assert not any(any(x in u for x in ("irc-ws.chat.twitch.tv","pusher.com","centrifugo")) for u in network),network
            print("REAL_PAGES_ORIGIN_AUTO_DISCOVERY_RENDERED",flush=True)
            # Pair through the browser's actual same-origin request, not by
            # copying the master token or disabling CORS.
            value=call("Runtime.evaluate",{"expression":"fetch('http://127.0.0.1:5220/discover?channel=twitch%3Aroom&portable=1',{credentials:'omit',cache:'no-store'}).then(r=>r.json())","awaitPromise":True,"returnByValue":True})["result"]["value"]
            assert value["channel"]=="twitch:room"
            endpoint=value["endpoint"]
            assert not endpoint.endswith("a"*64),"master token exposed"
            query=urllib.parse.urlencode([("source","twitch:room"),("chatProvider","chatterino"),("nativeLocal",json.dumps({"channel":"twitch:room","endpoint":endpoint},separators=(",",":")))])
            local=path/"paired.html"
            local.write_text((assets/"portable-overlay.html").read_text().replace('data-view="__OVERLAY_VIEW__" data-portable-query="__OVERLAY_QUERY__"','data-view="chat" data-portable-query="'+html.escape(query,quote=True)+'"'))
            network.clear();errors.clear()
            call("Page.navigate",{"url":local.as_uri()})
            wait_for_message()
            assert not any("/discover?" in u for u in network),"opaque local file attempted discovery"
            assert any("127.0.0.1:5220/events?" in u for u in network),network
            assert not any(any(x in u for x in ("irc-ws.chat.twitch.tv","pusher.com","centrifugo")) for u in network),network
            assert not errors,errors
            print("REAL_PAIRED_LOCAL_HTML_RENDERED",flush=True)
        finally:
            if ws:ws.close()
            if browser and browser.poll() is None:
                browser.terminate()
                try:browser.wait(timeout=4)
                except subprocess.TimeoutExpired:browser.kill();browser.wait()
            if native.poll() is None:
                native.terminate();native.wait(timeout=5)
