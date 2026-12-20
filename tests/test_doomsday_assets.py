"""Run offline with: python -B -m unittest discover -s tests"""
import json
from pathlib import Path
from runpy import run_path
import sys
from types import ModuleType
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
MINI = "ui/doomsday-mini.webp"


class DoomsdayArtTests(unittest.TestCase):
    def test_desktop_art(self):
        # Use the real handler without starting the desktop, bridge, or a server.
        stubs = {name: ModuleType(name) for name in
                 ("bridge", "macos_extras", "skills_manager", "zeroscript_kit", "PyQt6")}
        with patch.dict(sys.modules, stubs), patch.object(sys, "path", sys.path.copy()):
            app = run_path(str(ROOT / "app.py"))

        class OfflineGet(app["AppHandler"]):
            def __init__(self, path):
                self.path = path
                self.do_GET()

            def _send_bytes(self, status, data, mime):
                self.response = status, data, mime

        with patch.object(app["mimetypes"], "guess_type", return_value=(None, None)):
            status, body, mime = OfflineGet("/doomsday-background.webp?v=1").response
        self.assertEqual((status, mime), (200, "image/webp"))
        self.assertEqual(body, (ROOT / "app_ui/doomsday-background.webp").read_bytes())
        self.assertEqual(body[:4] + body[8:12], b"RIFFWEBP")
        self.assertEqual(OfflineGet("/unlisted.webp").response[0], 404)

    def test_extension_art(self):
        folder = ROOT / "zeroscript-extension"
        manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8-sig"))
        composers = {host for s in manifest["content_scripts"]
                     if "ui/composer.js" in s["js"] for host in s["matches"]}
        allowed = {host for g in manifest["web_accessible_resources"]
                   if MINI in g["resources"] for host in g["matches"]}
        self.assertTrue(composers)
        self.assertEqual(allowed, composers)
        data = (folder / MINI).read_bytes()
        self.assertEqual(data[:4] + data[8:12], b"RIFFWEBP")
