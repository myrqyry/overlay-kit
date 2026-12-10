"""Local image containment and sanitization, using disposable cache data."""
import importlib.util
import io
import os
from pathlib import Path
import tempfile
import unittest
from PIL import Image

spec = importlib.util.spec_from_file_location("system_media", Path(__file__).resolve().parents[2] / "server/system-media.py")
provider = importlib.util.module_from_spec(spec)
spec.loader.exec_module(provider)


class ArtworkTest(unittest.TestCase):
    def test_containment_and_projection(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "cache"
            root.mkdir()
            art = root / "cover.png"
            Image.new("RGBA", (400, 300), (24, 120, 210, 255)).save(art)
            outside = Path(directory) / "private.png"
            Image.new("RGB", (10, 10)).save(outside)
            (root / "link.png").symlink_to(outside)
            (root / "linked").symlink_to(outside.parent, target_is_directory=True)
            os.mkfifo(root / "fifo")
            (root / "bad.png").write_text("not an image")
            (root / "large.png").write_bytes(b"x" * (4 * 1024 * 1024 + 1))
            with unittest.mock.patch.dict(os.environ, {"XDG_CACHE_HOME": str(root)}):
                result = provider.read_artwork(art.as_uri())
                self.assertTrue(result.startswith("data:image/jpeg;base64,"))
                import base64
                image = Image.open(io.BytesIO(base64.b64decode(result.split(",", 1)[1])))
                self.assertEqual(image.format, "JPEG")
                self.assertEqual(image.size, (192, 144))
                for url in [outside.as_uri(), (root / "link.png").as_uri(),
                            (root / "linked/private.png").as_uri(), (root / "fifo").as_uri(),
                            (root / "bad.png").as_uri(), (root / "large.png").as_uri(),
                            "https://example.invalid/art.jpg", "file://remote/tmp/image.png",
                            art.as_uri()+"?secret=1"]:
                    self.assertIsNone(provider.read_artwork(url), url)


if __name__ == "__main__":
    import unittest.mock
    unittest.main()
