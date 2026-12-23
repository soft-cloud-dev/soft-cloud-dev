#!/usr/bin/env python3
"""Unit tests verifying FreeIPA account menu and calendar page integration."""

from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
TOOLS_DIR = ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

import build_locales as bl  # noqa: E402
import render_overview_pages as rop  # noqa: E402
from i18n_utils import load_locales_config, load_yaml_file  # noqa: E402


class TestAccountAndCalendarIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.locales_cfg = load_locales_config(ROOT)
        cls.base_myst = load_yaml_file(ROOT / "myst.yml")

    def test_static_assets_exist_and_have_no_data_uris(self) -> None:
        for rel in (
            "assets/static/account.css",
            "assets/static/calendar.css",
            "assets/static/softcloud-account-config.json",
            "widgets/auth-client.mjs",
            "widgets/account-menu.mjs",
            "widgets/calendar-time.mjs",
            "widgets/ics-codec.mjs",
            "widgets/calendar-store.mjs",
            "widgets/calendar-app.mjs",
            "calendar.md",
            "scripts/mock-account-server.mjs",
            "docs/freeipa-calendar-api-contract.md",
        ):
            path = ROOT / rel
            self.assertTrue(path.is_file(), f"Missing file: {rel}")
            if path.suffix in (".css",):
                self.assertNotIn("data:", path.read_text(encoding="utf-8"))

    def test_overview_renders_account_host_and_calendar_link(self) -> None:
        with tempfile.TemporaryDirectory(prefix="test_acc_ov_") as td:
            out_dir = Path(td)
            manifest = bl.build_route_manifest(ROOT, self.locales_cfg, self.base_myst, outer_base_url="/sub")
            with mock.patch.dict(os.environ, {"SOFTCLOUD_API_BASE_URL": "https://auth.example.test"}):
                rop.render_overview_pages(
                    root=ROOT,
                    output_html_dir=out_dir,
                    route_manifest=manifest,
                    locales_cfg=self.locales_cfg,
                    base_myst=self.base_myst,
                    outer_base_url="/sub",
                )

            soup = BeautifulSoup((out_dir / "index.html").read_text(encoding="utf-8"), "html.parser")
            self.assertIsNotNone(soup.select_one('link[href="/sub/static/account.css"]'))
            self.assertEqual(
                soup.select_one('meta[name="sc-api-base"]').get("content"),
                "https://auth.example.test",
            )
            host = soup.select_one("header.toolbar #softcloud-account-menu-root[data-sc-account-menu='1']")
            self.assertIsNotNone(host)
            self.assertEqual(host.get("data-sc-base-url"), "/sub")
            cal_link = soup.select_one('#sidebar a[href="/sub/calendar/"]')
            self.assertIsNotNone(cal_link)
            self.assertTrue((out_dir / "static" / "account.css").is_file())
            self.assertTrue((out_dir / "static" / "calendar.css").is_file())
            self.assertTrue((out_dir / "static" / "softcloud-account-config.json").is_file())

    def test_inject_account_menu_into_myst_pages(self) -> None:
        with tempfile.TemporaryDirectory(prefix="test_acc_myst_") as td:
            out_dir = Path(td)
            guide_dir = out_dir / "guides"
            cal_dir = out_dir / "calendar"
            guide_dir.mkdir(parents=True)
            cal_dir.mkdir(parents=True)
            sample = "<!doctype html><html><head><title>T</title></head><body><main>hi</main></body></html>"
            (guide_dir / "index.html").write_text(sample, encoding="utf-8")
            (cal_dir / "index.html").write_text(sample, encoding="utf-8")

            count = bl.inject_account_menu_into_html(out_dir, outer_base_url="/docs")
            self.assertEqual(count, 2)

            guide_soup = BeautifulSoup((guide_dir / "index.html").read_text(encoding="utf-8"), "html.parser")
            self.assertIsNotNone(guide_soup.select_one('link[href="/docs/static/account.css"]'))
            self.assertIsNone(guide_soup.select_one('link[href="/docs/static/calendar.css"]'))
            self.assertIsNotNone(guide_soup.select_one('script[data-softcloud-account-menu="1"]'))

            cal_soup = BeautifulSoup((cal_dir / "index.html").read_text(encoding="utf-8"), "html.parser")
            self.assertIsNotNone(cal_soup.select_one('link[href="/docs/static/account.css"]'))
            self.assertIsNotNone(cal_soup.select_one('link[href="/docs/static/calendar.css"]'))
            self.assertIsNotNone(cal_soup.select_one('script[data-softcloud-account-menu="1"]'))


if __name__ == "__main__":
    unittest.main()
