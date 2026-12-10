"""Use a private D-Bus with a standards-shaped MPRIS fixture; no real desktop changes."""
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from gi.repository import Gio, GLib

NAME = "org.mpris.MediaPlayer2.overlay_fixture"
PLAYER = "org.mpris.MediaPlayer2.Player"
ROOT = Path(__file__).resolve().parents[2]
PROVIDER = ROOT / "server/system-media.py"
XML = """<node><interface name="org.mpris.MediaPlayer2.Player">
<property name="PlaybackStatus" type="s" access="read"/>
<property name="Metadata" type="a{sv}" access="read"/>
<property name="Position" type="x" access="read"/>
</interface></node>"""


def serve():
    bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    node = Gio.DBusNodeInfo.new_for_xml(XML)
    props = {
        "PlaybackStatus": GLib.Variant("s", "Playing"),
        "Position": GLib.Variant("x", 7000000),
        "Metadata": GLib.Variant("a{sv}", {
            "xesam:title": GLib.Variant("s", "<Literal title>"),
            "xesam:artist": GLib.Variant("as", ["Artist A", "Artist B"]),
            "xesam:album": GLib.Variant("s", "Album"),
            "mpris:length": GLib.Variant("x", 120000000),
            "mpris:artUrl": GLib.Variant("s", os.environ.get("NOW_PLAYING_TEST_ARTWORK", "file:///private/secret")),
        }),
    }
    bus.register_object("/org/mpris/MediaPlayer2", node.interfaces[0], None,
                        lambda _c, _s, _p, _i, prop: props.get(prop), None)
    bus.call_sync("org.freedesktop.DBus", "/org/freedesktop/DBus",
                  "org.freedesktop.DBus", "RequestName",
                  GLib.Variant("(su)", (NAME, 0)), None,
                  Gio.DBusCallFlags.NONE, 1000, None)
    print("ready", flush=True)
    GLib.MainLoop().run()


def read():
    return json.loads(subprocess.check_output([sys.executable, str(PROVIDER)], timeout=4))


if __name__ == "__main__":
    if "--serve" in sys.argv:
        serve()
    elif "--isolated" not in sys.argv:
        subprocess.run(["dbus-run-session", "--", sys.executable, __file__, "--isolated"],
                       check=True, timeout=15)
    else:
        assert read() == {"version": 1, "players": []}
        with subprocess.Popen([sys.executable, __file__, "--serve"], stdout=subprocess.PIPE,
                              text=True) as child:
            try:
                assert child.stdout.readline().strip() == "ready"
                assert read() == {"version": 1, "players": [{
                    "id": NAME, "title": "<Literal title>", "artist": "Artist A, Artist B",
                    "album": "Album", "status": "Playing", "positionMs": 7000,
                    "durationMs": 120000,
                }]}
            finally:
                child.terminate()
                child.wait(timeout=3)
        assert read() == {"version": 1, "players": []}
        print("MPRIS: empty bus, real DBus property decoding, removal, private URL omitted — passed")
