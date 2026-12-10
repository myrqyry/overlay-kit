"""One bounded, read-only MPRIS snapshot over the current session bus."""
import base64
import io
import json
import os
from pathlib import Path
import stat
from urllib.parse import urlsplit, unquote
import re
import sys
from gi.repository import Gio, GLib

PREFIX = "org.mpris.MediaPlayer2."
BUS = "org.freedesktop.DBus"
PROPS = "org.freedesktop.DBus.Properties"
PLAYER = "org.mpris.MediaPlayer2.Player"


def read_artwork(uri):
    """Only user-owned regular raster files in the desktop cache; no network,
    arbitrary file access, symlinks, original bytes, or embedded metadata."""
    if not isinstance(uri, str) or len(uri) > 4096:
        return None
    fd = None
    try:
        parts = urlsplit(uri)
        if parts.scheme != "file" or parts.netloc or parts.query or parts.fragment:
            return None
        root = Path(os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache")
        path = Path(unquote(parts.path, errors="strict"))
        if root == Path("/") or not root.is_absolute() or not path.is_absolute() or ".." in path.parts or ".." in root.parts:
            return None
        relative = path.relative_to(root)
        if not relative.parts:
            return None
        # Walk from / with no-follow descriptors, including cache root parents.
        fd = os.open("/", os.O_RDONLY | os.O_DIRECTORY)
        for component in (*root.parts[1:], *relative.parts[:-1]):
            next_fd = os.open(component, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = next_fd
        image_fd = os.open(relative.parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
        with os.fdopen(image_fd, "rb") as stream:
            info = os.fstat(stream.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or not 0 < info.st_size <= 4 * 1024 * 1024:
                return None
            raw = stream.read(4 * 1024 * 1024 + 1)
        if len(raw) > 4 * 1024 * 1024:
            return None
        from PIL import Image
        try:
            image_handle = Image.open(io.BytesIO(raw), formats=["JPEG", "PNG", "WEBP"])
        except Image.DecompressionBombError:
            return None
        with image_handle as image:
            if image.width * image.height > 16_000_000:
                return None
            image.thumbnail((192, 192))
            # Construct fresh RGB pixels so EXIF, ICC, comments, etc. do not travel.
            clean = Image.new("RGB", image.size, (20, 24, 30))
            rgba = image.convert("RGBA")
            clean.paste(rgba, mask=rgba.getchannel("A"))
            output = io.BytesIO()
            clean.save(output, format="JPEG", quality=78, optimize=True)
        data = output.getvalue()
        if len(data) > 32768:
            return None
        return "data:image/jpeg;base64," + base64.b64encode(data).decode("ascii")
    except (OSError, ValueError, ImportError, SyntaxError):
        return None
    finally:
        if fd is not None:
            os.close(fd)


def snapshot():
    bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)

    def call(dest, path, iface, method, args, timeout=300):
        return bus.call_sync(dest, path, iface, method, args, None,
                             Gio.DBusCallFlags.NO_AUTO_START, timeout, None).unpack()[0]

    names = call(BUS, "/org/freedesktop/DBus", BUS, "ListNames", None)
    players = []
    artwork_count = 0
    for name in sorted(n for n in names if n.startswith(PREFIX)
                       and len(n) <= 255 and re.fullmatch(r"[A-Za-z0-9_.-]+", n))[:16]:
        try:
            owner = call(BUS, "/org/freedesktop/DBus", BUS, "GetNameOwner",
                         GLib.Variant("(s)", (name,)))
            props = call(owner, "/org/mpris/MediaPlayer2", PROPS, "GetAll",
                         GLib.Variant("(s)", (PLAYER,)))
            # Avoid projecting a vanished/replaced instance under the old name.
            if owner != call(BUS, "/org/freedesktop/DBus", BUS, "GetNameOwner",
                             GLib.Variant("(s)", (name,))):
                continue
            meta = props.get("Metadata", {})
            if not isinstance(meta, dict):
                continue
            status = props.get("PlaybackStatus")
            if status not in ("Playing", "Paused", "Stopped"):
                continue

            def clean(value):
                return re.sub(r"[\x00-\x1f\x7f]", " ", value)[:256] if isinstance(value, str) else ""

            def millis(value):
                return value // 1000 if type(value) is int and 0 <= value <= 10**15 else None

            artists = meta.get("xesam:artist", [])
            artist = ", ".join(clean(x) for x in artists[:8])[:256] if isinstance(artists, list) else ""
            player = {"id": name, "title": clean(meta.get("xesam:title")),
                            "artist": artist, "album": clean(meta.get("xesam:album")),
                            "status": status, "positionMs": millis(props.get("Position")),
                            "durationMs": millis(meta.get("mpris:length"))}
            if status != "Stopped" and artwork_count < 4:
                artwork_count += 1
                artwork = read_artwork(meta.get("mpris:artUrl"))
                if artwork:
                    player["artwork"] = artwork
            players.append(player)
        except GLib.Error:
            continue
    return {"version": 1, "players": players}


if __name__ == "__main__":
    try:
        print(json.dumps(snapshot(), ensure_ascii=True))
    except GLib.Error:
        sys.exit(1)
