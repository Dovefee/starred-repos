import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

from scripts.sync_stars import (
    CATEGORY_ORDER,
    classify_repository,
    export_stars_json,
    load_overrides,
    render_markdown,
)


class ClassifyRepositoryTests(unittest.TestCase):
    def test_overrides_take_precedence(self):
        overrides = {
            "slayedkaito/smoothcam-web": "Media, Audio & Streaming",
            "craxid/mousike": "Media, Audio & Streaming",
            "mrk9091/SmartBypass": "Jaringan, Server & Keamanan",
        }
        for name, expected in overrides.items():
            with self.subTest(repository=name):
                self.assertEqual(classify_repository({"full_name": name}, overrides), expected)

    def test_specific_categories_win_over_general_keywords(self):
        cases = [
            (
                {"full_name": "someone/obs-plugin", "description": "OBS streaming plugin"},
                "Media, Audio & Streaming",
            ),
            (
                {"full_name": "rokartur/rscode", "description": "Visual Studio Code, rebuilt in Rust"},
                "Dev Tool, Library & Desain",
            ),
            (
                {
                    "full_name": "Kurohiko-id/Kurodock",
                    "description": "OBS plugin with scene organizer",
                },
                "Media, Audio & Streaming",
            ),
            (
                {"full_name": "someone/awesome-benchmark", "description": "A benchmark list"},
                "Lainnya",
            ),
        ]
        for repository, expected in cases:
            with self.subTest(repository=repository["full_name"]):
                self.assertEqual(classify_repository(repository), expected)

    def test_application_and_media_categories_are_distinct(self):
        self.assertEqual(
            classify_repository({"full_name": "someone/music-player"}),
            "Media, Audio & Streaming",
        )
        self.assertEqual(
            classify_repository({"full_name": "someone/file-manager"}),
            "Aplikasi & Utilitas",
        )

    def test_application_category_precedes_uncategorized(self):
        self.assertLess(CATEGORY_ORDER.index("Aplikasi & Utilitas"), CATEGORY_ORDER.index("Lainnya"))

    def test_invalid_override_category_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "overrides.json"
            path.write_text(json.dumps({"owner/repo": "Unknown"}), encoding="utf-8")
            with self.assertRaises(ValueError):
                load_overrides(path)


class RenderMarkdownTests(unittest.TestCase):
    def test_recent_stars_and_back_to_top_links_are_rendered(self):
        repositories = [
            {
                "starred_at": f"2026-01-{day:02d}T00:00:00Z",
                "repo": {
                    "full_name": f"owner/repo-{day}",
                    "description": "A file manager",
                    "language": "Rust",
                },
            }
            for day in range(1, 18)
        ]

        markdown = render_markdown("Dovefee", repositories)
        preview = markdown.split("## Baru Di-star (15 Terbaru)", 1)[1].split("## ", 1)[0]
        self.assertEqual(preview.count("](https://github.com/"), 15)
        self.assertIn("[↑ Kembali ke atas](#starred-repositories)", markdown)
        self.assertIn("| Repository | Description | Language | Starred (UTC) |", markdown)
        self.assertLess(markdown.index("owner/repo-17]"), markdown.index("owner/repo-1]"))


class ExportStarsJsonTests(unittest.TestCase):
    def test_json_export_contains_metadata_and_structured_repository_fields(self):
        repositories = [
            {
                "starred_at": "2026-01-02T12:00:00Z",
                "repo": {
                    "full_name": "owner/file-manager",
                    "html_url": "https://github.com/owner/file-manager",
                    "description": "A file manager",
                    "language": "Rust",
                    "stargazers_count": 1234,
                },
            },
            {
                "starred_at": "2026-01-03T12:00:00Z",
                "repo": {
                    "full_name": "owner/empty",
                    "description": None,
                    "language": None,
                },
            },
        ]

        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "data" / "stars.json"
            payload = export_stars_json(
                repositories,
                path=path,
                last_updated=datetime.fromisoformat("2026-01-04T00:00:00+00:00"),
            )

            self.assertEqual(payload["metadata"]["total_repositories"], 2)
            self.assertEqual(payload["metadata"]["last_updated"], "2026-01-04T00:00:00Z")
            self.assertEqual(payload["repositories"][0]["full_name"], "owner/empty")
            self.assertEqual(
                set(payload["repositories"][0]),
                {"full_name", "url", "description", "language", "category", "starred_at", "stars"},
            )
            self.assertEqual(payload["repositories"][0]["url"], "https://github.com/owner/empty")
            self.assertEqual(payload["repositories"][0]["category"], "Lainnya")
            self.assertEqual(payload["repositories"][0]["stars"], 0)
            self.assertEqual(payload["repositories"][1]["stars"], 1234)
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), payload)


if __name__ == "__main__":
    unittest.main()
