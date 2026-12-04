#!/usr/bin/env python3
"""Usage: python3 tools/check_sites.py [repo root], after npm run build."""
import io
import json
import os
import re
import subprocess
import sys
import tokenize
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Built paths under dist/<site>/; each site task adds its pages here.
REQUIRED_PAGES = {
    "hq": ["index.html", "about/index.html", "mission/index.html"],
    "technologies": ["index.html", "services/index.html", "contact/index.html"],
    "strategies": ["index.html", "services/index.html", "contact/index.html", "research/index.html"],
    "newsroom": ["index.html", "investigations/index.html", "investigations/east-palatka/index.html",
                 "commentary/index.html", "media/index.html", "stand/index.html", "standards/index.html"],
}
BRANCHES = ["technologies", "strategies", "newsroom"]
BRANCH_TOKENS = {
    "technologies": ["technologies"],
    "strategies": ["strategies"],
    "newsroom": ["newsroom", "lucideramedia", "lucidera-media"],
}
LOGOS = ["lucid-era-logo-main.png", "lucid-era-detective-mark.png"]
TEXT_EXT = {".html", ".css", ".js", ".json", ".txt", ".xml", ".svg", ".md", ".njk", ".yml"}
SOURCE_PATHS = ["src", "content", "worker.js", "README.md"]
BANNER_EXT = {".js", ".css", ".py", ".njk", ".yml"}
# Legacy trees deleted at the end of the migration; their replacements under src/ are scanned.
BANNER_SKIP = ("sites/", "assets/")

DASH_ENTITY = re.compile(r"&(?:mdash|ndash|#8212|#8211|#x2014|#x2013);", re.I)
BANNER = re.compile("\u2500\u2500|={3,}|-{3,}")
# Title used by temporary draft fixtures; seeing it in dist means a draft was published.
DRAFT_MARKER = "DRAFT-FIXTURE"
EMPTY_VALUE = re.compile(r"\bundefined\b|Invalid Date|>\s*null\s*<")

BANNED = [
    ("protonmail", re.compile(r"protonmail", re.I), None),
    ("FBI", re.compile(r"\bFBI\b"), None),
    ("A.C.T. League", re.compile(r"A\.C\.T\.\s*League", re.I), None),
] + [
    (w, re.compile(re.escape(w), re.I), {"technologies"})
    for w in ("progressive", "Democratic", "opposition research", "populism")
]

COMMENT_PATTERNS = {
    ".js": [re.compile(r"/\*[\s\S]*?\*/"), re.compile(r"(?<![:'\"\\])//[^\n]*")],
    ".css": [re.compile(r"/\*[\s\S]*?\*/")],
    ".njk": [re.compile(r"\{#[\s\S]*?#\}"), re.compile(r"<!--([\s\S]*?)-->"), re.compile(r"/\*[\s\S]*?\*/")],
    ".yml": [re.compile(r"(?:^|(?<=\s))#[^\n]*", re.M)],
}


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links = []
        self.title = None
        self._in_title = False
        self.description = None
        self.has_viewport = False
        self.has_icon = False
        self.lang = None
        self.redacts = []

    def handle_starttag(self, tag, attrs):
        a = {k: (v or "") for k, v in attrs}
        line = self.getpos()[0]
        if tag == "html":
            self.lang = a.get("lang")
        if tag == "title":
            self._in_title = True
            self.title = ""
        if tag == "meta":
            if a.get("name", "").lower() == "description":
                self.description = a.get("content", "")
            if a.get("name", "").lower() == "viewport":
                self.has_viewport = True
        if tag == "link" and "icon" in a.get("rel", "").lower().split():
            self.has_icon = True
        for attr in ("href", "src"):
            if attr in a:
                self.links.append((attr, a[attr], line))
        if "redact" in a.get("class", "").split():
            self.redacts.append((line, a.get("aria-hidden") == "true"))

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False

    def handle_data(self, data):
        if self._in_title and self.title is not None:
            self.title += data


def line_of(text: str, index: int) -> int:
    return text[:index].count("\n") + 1


def run(root: Path) -> list[str]:
    """Returns violation strings; empty means pass."""
    root = Path(root)
    out: list[str] = []

    def v(path: Path, rule: str, detail: str):
        out.append(f"{path.relative_to(root).as_posix()}: {rule}: {detail}")

    try:
        config = json.loads((root / "sites.config.json").read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        out.append(f"sites.config.json: config: unreadable ({e})")
        return out
    hub_url = config["hubUrl"]
    preview_prefixes = tuple(f"/_preview/{s}/" for s, c in config["sites"].items()
                             if s != "hq" and not c.get("url"))

    base = root / "src" / "_shared" / "base.css"
    if not base.is_file():
        out.append("src/_shared/base.css: reduced-motion: file missing")
    elif "prefers-reduced-motion" not in base.read_text(encoding="utf-8"):
        v(base, "reduced-motion", "no prefers-reduced-motion block")

    for site, required in REQUIRED_PAGES.items():
        sdir = root / "dist" / site
        titles: dict[str, Path] = {}

        for name in required:
            if not (sdir / name).is_file():
                v(sdir / name, "missing-page", f"required page not found in dist/{site}")

        pairs = [(sdir / "assets/css/base.css", base)]
        pairs += [(sdir / "assets/images" / n, root / "src/_shared/logos" / n) for n in LOGOS]
        for copy, src in pairs:
            if not copy.is_file():
                v(copy, "sync", "missing, run npm run build")
            elif src.is_file() and copy.read_bytes() != src.read_bytes():
                v(copy, "sync", f"differs from {src.relative_to(root).as_posix()}, run npm run build")

        for f in sorted(p for p in sdir.rglob("*") if p.is_file() and p.suffix.lower() in TEXT_EXT):
            text = f.read_text(encoding="utf-8", errors="replace")
            check_text(f, site, text, v)
            check_site_text(f, site, text, v)
            if f.suffix.lower() == ".html":
                check_html(f, site, sdir, text, titles, v, hub_url, preview_prefixes)

    dist = root / "dist"
    for f in sorted(p for p in dist.rglob("*") if p.is_file()) if dist.is_dir() else []:
        if DRAFT_MARKER.encode() in f.read_bytes():
            v(f, "draft-leak", f"contains {DRAFT_MARKER}")

    for f in source_files(root):
        rel = f.relative_to(root).parts
        site = rel[1] if len(rel) > 2 and rel[0] in ("src", "content") and rel[1] in REQUIRED_PAGES else None
        check_text(f, site, f.read_text(encoding="utf-8", errors="replace"), v)

    for f in tracked_files(root):
        if f.suffix.lower() in BANNER_EXT and not f.relative_to(root).as_posix().startswith(BANNER_SKIP):
            check_banner(f, f.read_text(encoding="utf-8", errors="replace"), v)

    return out


def source_files(root: Path) -> list[Path]:
    files = []
    for name in SOURCE_PATHS:
        p = root / name
        if p.is_file():
            files.append(p)
        elif p.is_dir():
            files += sorted(f for f in p.rglob("*") if f.is_file() and f.suffix.lower() in TEXT_EXT)
    return files


def tracked_files(root: Path) -> list[Path]:
    try:
        res = subprocess.run(["git", "-C", str(root), "ls-files", "-z"],
                             capture_output=True, check=True)
        names = [n for n in res.stdout.decode().split("\0") if n]
    except (OSError, subprocess.CalledProcessError):
        # Not a git checkout (the tests' temp trees): fall back to every file outside build output.
        skip = {".git", "node_modules", "dist", "dist-preview"}
        names = []
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in dirnames if d not in skip]
            names += [os.path.relpath(os.path.join(dirpath, n), root) for n in filenames]
    return sorted(root / n for n in names if (root / n).is_file())


def comments(suffix: str, text: str):
    if suffix == ".py":
        try:
            for tok in tokenize.generate_tokens(io.StringIO(text).readline):
                if tok.type == tokenize.COMMENT:
                    yield tok.start[0], tok.string
            return
        except (tokenize.TokenError, SyntaxError, IndentationError):
            pass
        for m in re.finditer(r"#[^\n]*", text):
            yield line_of(text, m.start()), m.group(0)
        return
    for pat in COMMENT_PATTERNS.get(suffix, []):
        for m in pat.finditer(text):
            yield line_of(text, m.start()), m.group(m.lastindex or 0)


def check_banner(f: Path, text: str, v):
    for line, body in comments(f.suffix.lower(), text):
        if BANNER.search(body):
            v(f, "banner-comment", f"divider inside comment on line {line}")


def check_text(f: Path, site, text: str, v):
    """Dash and banned-term rules; site is None for files that belong to no single site."""
    for ch, name in (("\u2014", "em dash"), ("\u2013", "en dash")):
        if ch in text:
            v(f, "dash", f"{name} on line {line_of(text, text.index(ch))}")
    m = DASH_ENTITY.search(text)
    if m:
        v(f, "dash", f"dash entity {m.group(0)} on line {line_of(text, m.start())}")
    for label, pat, only in BANNED:
        if (only is None or site in only) and pat.search(text):
            v(f, "banned-term", label)


def check_site_text(f: Path, site: str, text: str, v):
    if site != "newsroom" and "ecb.77" in text:
        v(f, "signal", "Signal handle ecb.77 outside dist/newsroom")
    if site not in ("hq", "newsroom") and "Ethan Bradley" in text:
        v(f, "owner-name", f"'Ethan Bradley' not allowed in dist/{site}")


def check_html(f: Path, site: str, sdir: Path, text: str, titles: dict, v, hub_url: str,
               preview_prefixes: tuple):
    p = PageParser()
    p.feed(text)

    if not (p.title or "").strip():
        v(f, "meta", "missing or empty <title>")
    else:
        t = p.title.strip()
        if t in titles:
            v(f, "meta", f"duplicate title also used by {titles[t].relative_to(sdir).as_posix()}")
        titles[t] = f
    if not (p.description or "").strip():
        v(f, "meta", "missing or empty meta description")
    if not p.lang:
        v(f, "meta", "missing lang on <html>")
    if not p.has_viewport:
        v(f, "meta", "missing viewport meta")
    if not p.has_icon:
        v(f, "meta", "missing rel=icon link")

    if "<!--" in text:
        v(f, "html-comment", f"<!-- on line {line_of(text, text.index('<!--'))}")
    m = EMPTY_VALUE.search(text)
    if m:
        v(f, "empty-value", f"{m.group(0)!r} on line {line_of(text, m.start())}")

    for line, ok in p.redacts:
        if not ok:
            v(f, "redact", f'class="redact" without aria-hidden="true" on line {line}')

    if site in BRANCHES and not any(val == hub_url for _, val, _ in p.links):
        v(f, "hub-link", f'missing href="{hub_url}"')

    site_root = sdir.resolve()
    for attr, val, line in p.links:
        val = val.strip()
        if site in BRANCHES:
            for other in BRANCHES:
                if other != site and any(t in val.lower() for t in BRANCH_TOKENS[other]):
                    v(f, "cross-link", f"{attr}={val!r} points at {other} (line {line})")
        if val.startswith("#") or val == "":
            continue
        if val.startswith(("http:", "https:", "mailto:", "tel:", "data:", "javascript:")):
            continue
        if val.startswith("/"):
            if site == "hq" and val.startswith(preview_prefixes):
                continue
            v(f, "relative-path", f"{attr}={val!r} is root-absolute (line {line})")
            continue
        path_part = re.split(r"[?#]", val)[0]
        target = (f.parent / path_part).resolve()
        if target != site_root and site_root not in target.parents:
            v(f, "relative-path", f"{attr}={val!r} leaves dist/{site} (line {line})")
            continue
        if path_part.endswith("/") or path_part in ("", "."):
            target = target / "index.html"
        if not target.exists():
            v(f, "missing-file", f"{attr}={val!r} not found (line {line})")


def main() -> int:
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT
    violations = run(root)
    if violations:
        print("\n".join(violations))
        return 1
    print("ALL CHECKS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
