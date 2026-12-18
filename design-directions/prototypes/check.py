"""Static sanity check for the nine prototypes. Run from design-directions/prototypes."""
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).parent
SLUGS = [
    "a-matte", "b-observatory", "c-quiet",
    "d-ledger", "e-dossier", "f-signage",
    "g-vitrine", "h-enamel", "i-instrument",
]
MEDIA = {"lion.webp", "panorama.webp", "cosmic-ghost.webp", "relic.webp", "cathead.webp"}


def check(slug):
    d = ROOT / slug
    errors = []
    for name in ("index.html", "styles.css", "script.js"):
        if not (d / name).exists():
            errors.append(f"missing {name}")
    if errors:
        return errors, {}

    html = (d / "index.html").read_text(encoding="utf-8")
    css = (d / "styles.css").read_text(encoding="utf-8")
    js = (d / "script.js").read_text(encoding="utf-8")

    if "<title>" not in html:
        errors.append("no title")
    if "id=\"main\"" not in html and "id='main'" not in html:
        errors.append("no #main")
    routes = set(re.findall(r'data-route="([^"]+)"', html))
    if not routes:
        routes = {r for r in ("about", "work", "contact") if re.search(r'#/' + r + r'\b', html + js)}
    if not {"about", "work", "contact"} <= routes:
        errors.append(f"nav routes {sorted(routes)}")
    for asset in ("shared/base.css", "shared/content.js", "shared/proto.js", "vendor/gsap.min.js"):
        if asset not in html:
            errors.append(f"missing {asset}")
    if re.search(r'<script[^>]+src="https?://', html):
        errors.append("remote script")
    if "mailto:" not in html and "mailto:" not in js:
        errors.append("no mailto")
    if css.count("{") != css.count("}"):
        errors.append("css braces")
    if html.count("<div") != html.count("</div>"):
        errors.append("div balance")
    if not re.search(r"\bsite\.work\b", html + js, re.I):
        errors.append("does not use SITE.work")
    for m in re.findall(r"\.\./\.\./media/([A-Za-z0-9._-]+)", html + js):
        if m not in MEDIA:
            errors.append(f"unknown media {m}")

    r = subprocess.run(
        ["node", "--check", str(d / "script.js")],
        capture_output=True, text=True,
    )
    if r.returncode:
        errors.append("node --check: " + (r.stderr.strip().splitlines() or ["failed"])[-1])

    return errors, {
        "html": len(html),
        "css": len(css),
        "js": len(js),
        "routes": sorted(routes),
    }


bad = 0
for slug in SLUGS:
    errors, info = check(slug)
    status = "ok" if not errors else "FAIL"
    print(f"{slug:15s} {status:4s} {info}")
    for e in errors:
        print("   -", e)
    bad += bool(errors)
print(f"\n{len(SLUGS) - bad}/{len(SLUGS)} prototypes pass static checks")
raise SystemExit(1 if bad else 0)
