"""Real local animated-image fixtures, no network or provider credentials."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from PIL import Image, features

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/emote-atlas.py"


class EmoteAtlasTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def fixture(self, default_image=False):
        frames = []
        for color in ["red", "green", "blue", "yellow", "magenta"]:
            frame = Image.new("RGBA", (12, 8))
            frame.paste(color, (2, 2, 10, 6))
            frames.append(frame)
        source = self.root / "input.png"
        if default_image:
            poster = Image.new("RGBA", (12, 8), "white")
            poster.save(source, save_all=True, append_images=frames, default_image=True,
                        duration=[40, 70, 110, 30, 90], loop=2)
        else:
            frames[0].save(source, save_all=True, append_images=frames[1:],
                           duration=[40, 70, 110, 30, 90], loop=2)
        return source

    def run_tool(self, source, out, *args, success=True):
        result = subprocess.run([sys.executable, "-B", str(SCRIPT), str(source),
                                 str(out), *args], capture_output=True, text=True)
        if success:
            self.assertEqual(result.returncode, 0, result.stderr)
            return json.loads((out / "atlas.json").read_text())
        self.assertNotEqual(result.returncode, 0)
        return result

    def test_real_alpha_and_variable_timing(self):
        out = self.root / "full"
        manifest = self.run_tool(self.fixture(), out, "--size", "12")
        self.assertEqual(manifest["version"], 1)
        self.assertEqual(manifest["durationMs"], 340)
        self.assertEqual(manifest["loop"], 2)
        self.assertEqual([f["durationMs"] for f in manifest["frames"]], [40, 70, 110, 30, 90])
        with Image.open(out / "atlas.png") as atlas:
            self.assertEqual(atlas.mode, "RGBA")
            self.assertEqual(atlas.size, (manifest["width"], manifest["height"]))
            for frame, color in zip(manifest["frames"], [(255,0,0),(0,128,0),(0,0,255),(255,255,0),(255,0,255)]):
                x, y = frame["x"], frame["y"]
                self.assertEqual(atlas.getpixel((x,y))[3], 0)
                self.assertEqual(atlas.getpixel((x+3,y+3)), (*color,255))

    def test_half_frames_keep_total_time_and_skip_apng_poster(self):
        out = self.root / "half"
        manifest = self.run_tool(self.fixture(True), out, "--size", "6", "--half-frames")
        self.assertEqual(manifest["frameWidth"], 6)
        self.assertEqual(manifest["frameHeight"], 4)
        self.assertEqual(manifest["sourceFrames"], 5)
        self.assertEqual([f["durationMs"] for f in manifest["frames"]], [110, 140, 90])
        self.assertEqual(manifest["durationMs"], 340)
        with Image.open(out / "atlas.png") as atlas:
            first = manifest["frames"][0]
            self.assertGreater(atlas.getpixel((first["x"]+2,first["y"]+2))[0], 200)
            self.assertLess(atlas.getpixel((first["x"]+2,first["y"]+2))[1], 20)

    def test_static_and_non_overwrite_and_invalid(self):
        source = self.root / "static.png"
        Image.new("RGBA", (9, 5), (1,2,3,255)).save(source)
        out = self.root / "static"
        manifest = self.run_tool(source, out, "--size", "32")
        self.assertEqual((manifest["frameWidth"], manifest["frameHeight"]), (9,5))
        self.assertEqual(manifest["sourceFrames"], 1)
        original = (out / "atlas.json").read_bytes()
        self.run_tool(source, out, success=False)
        self.assertEqual((out / "atlas.json").read_bytes(), original)
        invalid = self.root / "invalid.png"
        invalid.write_text("not an image")
        bad = self.root / "bad"
        self.run_tool(invalid, bad, success=False)
        self.assertFalse(bad.exists())

    @unittest.skipUnless(features.check("webp_anim"), "Pillow lacks animated WebP")
    def test_webp_durations_are_current_frame_not_previous_frame(self):
        source = self.root / "animated.webp"
        frames = [Image.new("RGBA", (8,8), c) for c in ["red", "blue", "green"]]
        frames[0].save(source, save_all=True, append_images=frames[1:],
                       duration=[45, 90, 180], lossless=True, loop=0)
        manifest = self.run_tool(source, self.root / "webp")
        self.assertEqual([f["durationMs"] for f in manifest["frames"]], [45,90,180])
        self.assertEqual(manifest["loop"], 0)

    def test_gif_disposal_and_timing(self):
        source = self.root / "animated.gif"
        frames = []
        for x in [0,4,8]:
            frame = Image.new("RGBA", (12,8))
            frame.paste("red", (x,0,x+4,4))
            frames.append(frame)
        frames[0].save(source, save_all=True, append_images=frames[1:],
                       duration=[40,70,90], disposal=2, loop=0)
        out = self.root / "gif"
        manifest = self.run_tool(source, out)
        self.assertEqual([f["durationMs"] for f in manifest["frames"]], [40,70,90])
        with Image.open(source) as original, Image.open(out / "atlas.png") as atlas:
            for i, f in enumerate(manifest["frames"]):
                original.seek(i)
                x,y=f["x"],f["y"]
                self.assertEqual(atlas.crop((x,y,x+12,y+8)).tobytes(), original.convert("RGBA").tobytes())

    def test_reject_oversized_atlas_before_output(self):
        source = self.root / "large.png"
        frames = [Image.new("RGBA", (512,512), c) for c in ["red","green","blue","yellow","magenta"]]
        frames[0].save(source, save_all=True, append_images=frames[1:], duration=50)
        out = self.root / "too-big"
        self.run_tool(source, out, "--size", "512", "--atlas-limit", "1024", success=False)
        self.assertFalse(out.exists())


if __name__ == "__main__":
    unittest.main()
