"""Usage: python3 -m unittest tools/test_check_sites.py"""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_sites  # noqa: E402

REAL_HQ_PAGES = list(check_sites.REQUIRED_PAGES["hq"])

HUB = '<a href="https://lucideragroup.com">Part of The Lucid Era Group</a>'
CSS = "body{color:red}\n@media (prefers-reduced-motion: reduce){.cursor{animation:none}}\n"
LOGOS = ["lucid-era-logo-main.png", "lucid-era-detective-mark.png"]
CONFIG = {
    "hubUrl": "https://lucideragroup.com",
    "cms": {"repo": "x/y", "branch": "main", "baseUrl": ""},
    "sites": {
        "hq": {"hosts": ["lucideragroup.com"], "url": "https://lucideragroup.com"},
        "technologies": {"hosts": ["tech.test"], "url": "https://tech.test"},
        "strategies": {"hosts": [], "url": ""},
        "newsroom": {"hosts": [], "url": ""},
    },
}
PAGES = {
    "hq": ["index.html", "about/index.html"],
    "technologies": ["index.html", "services/index.html", "contact/index.html"],
    "strategies": ["index.html", "services/index.html", "contact/index.html"],
    "newsroom": ["index.html", "investigations/index.html", "investigations/east-palatka/index.html",
                 "media/index.html", "stand/index.html", "standards/index.html"],
}
# Built at runtime so this file's own source never contains a divider run.
DIVIDER_EQ = "=" * 3
DIVIDER_DASH = "-" * 3
DIVIDER_BOX = "\u2500" * 2


def page(title, body="", hub=True, up=""):
    return (
        '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="UTF-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
        f'<title>{title}</title>\n<meta name="description" content="About {title}">\n'
        f'<link rel="icon" href="{up}assets/images/lucid-era-detective-mark.png">\n'
        f'<link rel="stylesheet" href="{up}assets/css/base.css">\n</head>\n<body>\n'
        f'{body}\n{HUB if hub else ""}\n</body>\n</html>\n'
    )


class CheckSitesTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)
        patcher = mock.patch.dict(check_sites.REQUIRED_PAGES, PAGES, clear=True)
        patcher.start()
        self.addCleanup(patcher.stop)
        (self.root / "sites.config.json").write_text(json.dumps(CONFIG))
        shared = self.root / "src" / "_shared"
        (shared / "logos").mkdir(parents=True)
        (shared / "base.css").write_text(CSS)
        for logo in LOGOS:
            (shared / "logos" / logo).write_bytes(b"png")
        for site, pages in PAGES.items():
            sdir = self.root / "dist" / site
            (sdir / "assets" / "css").mkdir(parents=True)
            (sdir / "assets" / "images").mkdir(parents=True)
            (sdir / "assets" / "css" / "base.css").write_text(CSS)
            for logo in LOGOS:
                (sdir / "assets" / "images" / logo).write_bytes(b"png")
            for p in pages:
                self.write(f"{site}/{p}", page(f"{site} {p}", hub=(site != "hq"), up=self.up(p)))

    @staticmethod
    def up(rel_page):
        return "../" * rel_page.count("/")

    def write(self, rel, text):
        path = self.root / "dist" / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def write_src(self, rel, text):
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def assertRule(self, rule, violations=None):
        violations = check_sites.run(self.root) if violations is None else violations
        self.assertTrue(any(f": {rule}: " in v for v in violations),
                        f"expected rule {rule!r} in {violations}")

    def assertClean(self):
        self.assertEqual(check_sites.run(self.root), [])

    def test_clean_tree_passes(self):
        self.assertClean()

    def test_em_dash_flagged(self):
        self.write("hq/index.html", page("About", "<p>a \u2014 b</p>", hub=False))
        self.assertRule("dash")

    def test_en_dash_in_css_flagged(self):
        (self.root / "dist/hq/assets/css/site.css").write_text("a::after{content:'\u2013'}")
        self.assertRule("dash")

    def test_dash_entities_flagged(self):
        for ent in ("&mdash;", "&ndash;", "&#8212;", "&#8211;"):
            self.write("hq/index.html", page("About", f"<p>a {ent} b</p>", hub=False))
            self.assertRule("dash")
        self.write("hq/index.html", page("About", "<p>a - b &amp; c &rarr; d</p>", hub=False))
        self.assertClean()

    def test_dash_in_sources_flagged(self):
        for rel in ("src/hq/index.njk", "content/newsroom/data/home.json", "worker.js", "README.md"):
            with self.subTest(rel=rel):
                self.write_src(rel, "a \u2014 b")
                self.assertRule("dash")
                (self.root / rel).unlink()
        self.assertClean()

    def test_branch_cross_link_flagged(self):
        self.write("technologies/index.html",
                   page("T", '<a href="../strategies/index.html">x</a>'))
        self.assertRule("cross-link")
        self.write("technologies/index.html",
                   page("T", '<a href="https://strategies.example.com">x</a>'))
        self.assertRule("cross-link")

    def test_root_absolute_path_flagged(self):
        self.write("strategies/index.html", page("S", '<img src="/assets/x.png">'))
        self.assertRule("relative-path")

    def test_parent_path_inside_site_allowed(self):
        self.write("newsroom/investigations/east-palatka/index.html",
                   page("EP", '<a href="../../">home</a><a href="../">list</a>', up="../../"))
        self.assertClean()

    def test_path_leaving_site_flagged(self):
        self.write("strategies/index.html", page("S", '<a href="../hq/index.html">x</a>'))
        self.assertRule("relative-path")
        self.write("strategies/index.html", page("S"))
        self.write("hq/index.html", page("G", '<a href="../newsroom/">x</a>', hub=False))
        self.assertRule("relative-path")

    def test_hq_may_link_preview_paths_from_config(self):
        self.write("hq/index.html", page(
            "G", '<a href="/_preview/newsroom/">n</a><a href="/_preview/newsroom/standards/">s</a>'
                 '<a href="/_preview/strategies/">s</a><a href="https://tech.test">t</a>', hub=False))
        self.assertClean()

    def test_hq_preview_path_for_live_site_flagged(self):
        self.write("hq/index.html", page("G", '<a href="/_preview/technologies/">t</a>', hub=False))
        self.assertRule("relative-path")

    def test_preview_path_outside_hq_flagged(self):
        self.write("strategies/index.html", page("S", '<a href="/_preview/strategies/">x</a>'))
        self.assertRule("relative-path")

    def test_missing_local_file_flagged(self):
        self.write("hq/index.html", page("G", '<a href="nope/">x</a>', hub=False))
        self.assertRule("missing-file")

    def test_signal_outside_newsroom_flagged(self):
        self.write("strategies/index.html", page("S", "<p>Signal ecb.77</p>"))
        self.assertRule("signal")
        self.write("strategies/index.html", page("S"))
        self.write("newsroom/stand/index.html", page("Stand", "<p>Signal ecb.77</p>", up="../"))
        self.assertClean()

    def test_name_outside_allowed_flagged(self):
        self.write("technologies/index.html", page("T", "<p>Ethan Bradley</p>"))
        self.assertRule("owner-name")
        self.write("technologies/index.html", page("T"))
        self.write("hq/about/index.html", page("A", "<p>Ethan Bradley</p>", hub=False, up="../"))
        self.assertClean()

    def test_banned_terms_flagged(self):
        cases = [
            ("hq/index.html", "protonmail", False),
            ("hq/index.html", "the FBI said", False),
            ("hq/index.html", "A.C.T. League", False),
            ("technologies/index.html", "progressive", True),
        ]
        for rel, text, hub in cases:
            with self.subTest(text=text):
                self.write(rel, page("X", f"<p>{text}</p>", hub=hub))
                self.assertRule("banned-term")
                self.write(rel, page(rel, hub=hub))

    def test_banned_terms_in_sources_flagged(self):
        self.write_src("content/technologies/data/home.json", '{"t": "progressive"}')
        self.assertRule("banned-term")
        (self.root / "content/technologies/data/home.json").unlink()
        self.write_src("content/strategies/data/home.json", '{"t": "progressive"}')
        self.assertClean()
        self.write_src("README.md", "the FBI")
        self.assertRule("banned-term")

    def test_banned_term_word_match_for_fbi(self):
        self.write("hq/index.html", page("About", "<p>fbiology</p>", hub=False))
        self.assertClean()

    def test_progressive_allowed_outside_technologies(self):
        self.write("strategies/index.html", page("S", "<p>progressive</p>"))
        self.assertClean()

    def test_hub_link_required(self):
        self.write("strategies/contact/index.html", page("C", hub=False, up="../"))
        self.assertRule("hub-link")

    def test_meta_required(self):
        self.write("hq/index.html",
                   '<html lang="en"><head><meta name="viewport" content="x">'
                   '<meta name="description" content="d">'
                   '<link rel="icon" href="assets/images/lucid-era-detective-mark.png">'
                   '</head><body></body></html>')
        self.assertRule("meta")
        self.write("hq/index.html", page("About", hub=False).replace('content="About About"', 'content=""'))
        self.assertRule("meta")

    def test_duplicate_titles_flagged(self):
        self.write("technologies/services/index.html", page("Same", up="../"))
        self.write("technologies/contact/index.html", page("Same", up="../"))
        self.assertRule("meta")

    def test_redact_needs_aria_hidden(self):
        self.write("newsroom/media/index.html", page("M", '<span class="redact">x</span>', up="../"))
        self.assertRule("redact")
        self.write("newsroom/media/index.html",
                   page("M", '<span class="redact" aria-hidden="true">x</span>', up="../"))
        self.assertClean()

    def test_synced_copy_drift_flagged(self):
        (self.root / "dist/hq/assets/css/base.css").write_text(CSS + "body{}")
        self.assertRule("sync")

    def test_synced_copy_missing_flagged(self):
        (self.root / "dist/strategies/assets/images" / LOGOS[0]).unlink()
        self.assertRule("sync")

    def test_reduced_motion_required(self):
        (self.root / "src/_shared/base.css").write_text("body{}")
        self.assertRule("reduced-motion")

    def test_absent_site_folder_reports_missing_pages(self):
        shutil.rmtree(self.root / "dist" / "hq")
        vs = check_sites.run(self.root)
        self.assertIn("dist/hq/index.html: missing-page: required page not found in dist/hq", vs)
        self.assertEqual(sum("missing-page" in x for x in vs), len(PAGES["hq"]))

    def test_missing_required_page_flagged(self):
        (self.root / "dist/newsroom/standards/index.html").unlink()
        self.assertRule("missing-page")

    def test_html_comment_flagged(self):
        self.write("hq/index.html", page("G", "<!-- NAV -->", hub=False))
        self.assertRule("html-comment")

    def test_empty_value_flagged(self):
        for body in ("<p>Updated undefined</p>", "<time>Invalid Date</time>", "<span>null</span>",
                     '<a href="undefined">x</a>'):
            with self.subTest(body=body):
                self.write("newsroom/index.html", page("N", body))
                self.assertRule("empty-value")
        self.write("newsroom/index.html", page("N", "<p>nullify the undefinable</p>"))
        self.assertClean()

    def test_double_escape_flagged(self):
        for body in ("<p>Media&amp;#39;s</p>", "<p>A &amp;amp; B</p>", "<p>&amp;quot;x&amp;quot;</p>",
                     "<p>&amp;lt;b&amp;gt;</p>", "<p>it&amp;#x27;s</p>"):
            with self.subTest(body=body):
                self.write("newsroom/index.html", page("N", body))
                self.assertRule("double-escape")
        self.write("newsroom/index.html", page("N", "<p>Media&#39;s &amp; more</p>"))
        self.assertClean()

    def test_draft_marker_in_dist_flagged(self):
        self.write("newsroom/media/index.html", page("E", "<h1>DRAFT-FIXTURE</h1>", up="../"))
        self.assertRule("draft-leak")
        self.write("newsroom/media/index.html", page("E", "<h1>Episode</h1>", up="../"))
        self.assertClean()

    def test_banner_comment_flagged_per_language(self):
        cases = {
            "src/a.js": f"// {DIVIDER_EQ} Section {DIVIDER_EQ}\nconst a = 1;\n",
            "src/b.js": f"/* {DIVIDER_DASH} */\n",
            "src/c.css": f"/* {DIVIDER_BOX} Hero {DIVIDER_BOX} */\nbody{{}}\n",
            "tools/d.py": f"x = 1\n# {DIVIDER_DASH}{DIVIDER_DASH}\n",
            "src/e.njk": f"{{# {DIVIDER_EQ} #}}\n<p>x</p>\n",
            "src/f.yml": f"backend: x # {DIVIDER_DASH}\n",
        }
        for rel, text in cases.items():
            with self.subTest(rel=rel):
                self.write_src(rel, text)
                self.assertRule("banner-comment")
                (self.root / rel).unlink()
        self.assertClean()

    def test_banner_rule_ignores_code_and_plain_comments(self):
        self.write_src("src/a.js", f'// one line reason\nif (a {DIVIDER_EQ} "https://x") {{}}\n')
        self.write_src("tools/b.py", f'# why this exists\nRULE = "{DIVIDER_DASH}"\n')
        self.write_src("src/c.yml", f"{DIVIDER_DASH}\nbackend: x\n")
        self.write_src("src/d.css", "/* a - b == c */\n")
        self.assertClean()

    def test_banner_rule_covers_root_assets(self):
        self.write_src("assets/css/styles.css", f"/* {DIVIDER_BOX} */\n")
        self.assertRule("banner-comment")

    def write_cms(self, collections):
        self.write("hq/admin/config.yml", json.dumps({"backend": {"name": "test-repo"}, "collections": collections}))

    def test_admin_pages_required(self):
        self.assertIn("admin/index.html", REAL_HQ_PAGES)
        self.assertIn("admin/config.yml", REAL_HQ_PAGES)

    def test_admin_page_needs_no_hub_link(self):
        # hub-link applies to branch sites only; the admin page lives under hq and has no footer.
        self.write("hq/admin/resize-uploads.js", "(() => {})();\n")
        self.write("hq/admin/index.html", page(
            "Lucid Era Admin",
            '<script src="resize-uploads.js"></script>\n'
            '<script src="https://unpkg.com/decap-cms@3.18.0/dist/decap-cms.js"></script>',
            hub=False, up="../"))
        self.assertClean()

    def test_cms_folder_field_must_be_front_matter_or_documented(self):
        folder = {"name": "c", "folder": "content/newsroom/commentary",
                  "fields": [{"name": "title"}, {"name": "body", "widget": "markdown"}]}
        self.write_cms([folder])
        self.assertClean()
        folder["fields"].append({"name": "subtitle"})
        self.write_cms([folder])
        self.assertRule("cms-fields")
        self.write_src("content/newsroom/commentary/a.md", "---\ntitle: A\nsubtitle: B\n---\nText\n")
        self.assertClean()

    def test_cms_undocumented_folder_flagged(self):
        self.write_cms([{"name": "x", "folder": "content/hq/notes", "fields": [{"name": "title"}]}])
        self.assertRule("cms-fields")

    def test_cms_file_fields_match_json_shape(self):
        self.write_src("content/hq/data/home.json", json.dumps(
            {"title": "T", "tags": ["a"], "rows": [{"label": "l", "status": "s"}, {"label": "m"}],
             "tips": {"signal": {"text": "x"}}}))
        fields = [
            {"name": "title"},
            {"name": "tags", "widget": "list", "field": {"name": "tag"}},
            {"name": "rows", "widget": "list", "fields": [{"name": "label"}, {"name": "status", "required": False}]},
            {"name": "tips", "widget": "object", "fields": [
                {"name": "signal", "widget": "object", "fields": [{"name": "text", "widget": "text"}]}]},
        ]
        coll = {"name": "p", "files": [{"name": "home", "file": "content/hq/data/home.json", "fields": fields}]}
        self.write_cms([coll])
        self.assertClean()
        broken = {
            "extra key": fields[:-1],
            "unused field": fields + [{"name": "kicker", "required": False}],
            "list subfield": fields[:2] + [{"name": "rows", "widget": "list", "fields": [{"name": "label"}]}] + fields[3:],
            "required in some items": fields[:2] + [{"name": "rows", "widget": "list",
                                                     "fields": [{"name": "label"}, {"name": "status"}]}] + fields[3:],
            "scalar for object": fields[:3] + [{"name": "tips"}],
        }
        for case, bad in broken.items():
            with self.subTest(case=case):
                coll["files"][0]["fields"] = bad
                self.write_cms([coll])
                self.assertRule("cms-fields")

    def test_cms_missing_data_file_flagged(self):
        self.write_cms([{"name": "p", "files": [{"name": "x", "file": "content/hq/data/none.json", "fields": []}]}])
        self.assertRule("cms-fields")

    def test_cms_unreadable_config_flagged(self):
        self.write("hq/admin/config.yml", "backend:\n  name: github\n")
        self.assertRule("cms-fields")


if __name__ == "__main__":
    unittest.main()
