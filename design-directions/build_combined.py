from pathlib import Path
import re

base = Path(__file__).parent
part1 = (base / "part1.html").read_text(encoding="utf-8")
part2 = (base / "no-sky.html").read_text(encoding="utf-8")
part3 = (base / "materials.html").read_text(encoding="utf-8")


def extract(src: str, sid: str, cls: str) -> str:
    marker = f'<section class="{cls}" id="{sid}">'
    start = src.find(marker)
    if start < 0:
        raise SystemExit(f"missing section {sid}")
    depth = 0
    for m in re.finditer(r"<section\b|</section>", src[start:]):
        if m.group() == "</section>":
            depth -= 1
            if depth == 0:
                return src[start:start + m.end()]
        else:
            depth += 1
    raise SystemExit(f"unbalanced section {sid}")


now = extract(part1, "now", "direction")
a = extract(part1, "matte", "direction")
b = extract(part1, "observatory", "direction")
c = extract(part1, "quiet", "direction")
d = extract(part2, "ledger", "direction")
e = extract(part2, "dossier", "direction")
f = extract(part2, "signage", "direction")
g = extract(part3, "vitrine", "direction")
h = extract(part3, "enamel", "direction")
i = extract(part3, "instrument", "direction")
anatomy = extract(part3, "anatomy", "anatomy")

def add_try(block: str, letter: str, slug: str) -> str:
    link = (
        f'<p class="try-live"><a href="prototypes/{slug}/">'
        f'Open the live {letter} prototype <span aria-hidden="true">&rarr;</span></a></p>'
    )
    end = block.rfind("</section>")
    if end < 0:
        raise SystemExit(f"no closing section for {letter}")
    return block[:end] + link + block[end:]


a = add_try(a, "A", "a-matte")
b = add_try(b, "B", "b-observatory")
c = add_try(c, "C", "c-quiet")
d = add_try(d, "D", "d-ledger")
e = add_try(e, "E", "e-dossier")
f = add_try(f, "F", "f-signage")
g = add_try(g, "G", "g-vitrine")
h = add_try(h, "H", "h-enamel")
i = add_try(i, "I", "i-instrument")

for name, block in [("now", now), ("a", a), ("b", b), ("c", c), ("d", d), ("e", e), ("f", f), ("g", g), ("h", h), ("i", i), ("anatomy", anatomy)]:
    page_links = re.findall(r'href="(?:index|no-sky|materials)\.html"', block)
    if page_links:
        raise SystemExit(f"cross-page link inside {name}: {page_links}")

html = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Nine directions — Kwabena Manu</title>
  <meta name="description" content="One document, nine buildable portfolio directions: three that keep the sky, three without it, and three material studies.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700&amp;family=IBM+Plex+Mono:wght@400;500&amp;family=Instrument+Serif:ital@0;1&amp;family=Inter:wght@400;500;600&amp;family=Newsreader:ital,opsz,wght@0,6..72,300;0,6..72,400;1,6..72,300&amp;family=Open+Sans:wght@400;500;600&amp;family=Quicksand:wght@500;600&amp;family=Space+Grotesk:wght@500;600;700&amp;display=swap" rel="stylesheet">
  <link rel="stylesheet" href="directions.css">
  <link rel="stylesheet" href="no-sky.css">
  <link rel="stylesheet" href="materials.css">
  <link rel="stylesheet" href="combined.css">
</head>
<body id="top">

<header class="masthead">
  <div class="wrap">
    <p class="eyebrow">Portfolio redesign · the complete study</p>
    <h1>Nine directions, one page.</h1>
    <p class="lede">
      One document for the whole portfolio study. It starts with the current
      shell, then three families of buildable directions for the same content:
      keep the sky, remove it, or make the surface itself the material. Nine
      mocks, one content spine, one place to compare them.
    </p>

    <p class="pick">
      <span class="pick__label">The short list</span>
      <span><strong>A &middot; Matte</strong> if the sky stays; <strong>D &middot; Ledger</strong> if it goes and the page should read like a document; <strong>G &middot; Vitrine</strong> if it goes and the surface is the idea.</span>
      <a href="#shortlist">See why &darr;</a>
    </p>

    <div class="meta-row">
      <span>9 directions</span>
      <span class="dot" aria-hidden="true"></span>
      <span>1 baseline</span>
      <span class="dot" aria-hidden="true"></span>
      <span>Built from the live CSS</span>
      <span class="dot" aria-hidden="true"></span>
      <a href="https://kmanu.github.io" target="_blank" rel="noopener">Open the live site &#8599;</a>
    </div>

    <div class="families">
      <a class="family-card" href="#part1">
        <span class="family-card__n">I</span>
        <span class="family-card__meta">With the sky</span>
        <p class="family-card__title">Keep the photograph, give it one job.</p>
        <p class="family-card__blurb">A framed subject, a full-bleed opening, or the current shell with the glass taken off.</p>
        <span class="family-card__range">A&ndash;C</span>
      </a>
      <a class="family-card" href="#part2">
        <span class="family-card__n">II</span>
        <span class="family-card__meta">Without the sky</span>
        <p class="family-card__title">Remove the photograph; carry the identity with type.</p>
        <p class="family-card__blurb">A warm document, an engineering dossier, a printed sign. No images anywhere.</p>
        <span class="family-card__range">D&ndash;F</span>
      </a>
      <a class="family-card" href="#part3">
        <span class="family-card__n">III</span>
        <span class="family-card__meta">Material studies</span>
        <p class="family-card__title">No photograph, but not a flat page either.</p>
        <p class="family-card__blurb">One smoked pane, a flat enamel sign, a brushed instrument. The surface is the atmosphere.</p>
        <span class="family-card__range">G&ndash;I</span>
      </a>
    </div>

    <nav class="proto-strip" aria-label="Live prototypes">
      <span class="proto-strip__label">Try them live</span>
      <a href="prototypes/a-matte/">A Matte</a>
      <a href="prototypes/b-observatory/">B Observatory</a>
      <a href="prototypes/c-quiet/">C Quiet side</a>
      <a href="prototypes/d-ledger/">D Ledger</a>
      <a href="prototypes/e-dossier/">E Dossier</a>
      <a href="prototypes/f-signage/">F Signage</a>
      <a href="prototypes/g-vitrine/">G Vitrine</a>
      <a href="prototypes/h-enamel/">H Enamel</a>
      <a href="prototypes/i-instrument/">I Instrument</a>
      <a class="proto-strip__all" href="prototypes/">All nine &rarr;</a>
    </nav>
  </div>
</header>

<nav class="jump jump--all" aria-label="Directions">
  <div class="wrap">
    <div class="jump__inner">
      <a href="#now"><span class="key key--now">Now</span>As shipped</a>
      <a href="#matte"><span class="key">A</span>Matte</a>
      <a href="#observatory"><span class="key">B</span>Observatory</a>
      <a href="#quiet"><span class="key">C</span>Quiet</a>
      <a href="#ledger"><span class="key">D</span>Ledger</a>
      <a href="#dossier"><span class="key">E</span>Dossier</a>
      <a href="#signage"><span class="key">F</span>Signage</a>
      <a href="#vitrine"><span class="key">G</span>Vitrine</a>
      <a href="#enamel"><span class="key">H</span>Enamel</a>
      <a href="#instrument"><span class="key">I</span>Instrument</a>
      <a href="#anatomy"><span class="key">&#9671;</span>Glass</a>
      <a href="#compare"><span class="key">&#8597;</span>Compare</a>
      <span class="spacer"></span>
      <a class="back" href="#top">Top</a>
    </div>
  </div>
</nav>

<main>

  <!-- ── Baseline ─────────────────────────────────────────────── -->
{{NOW}}

  <!-- ── Part I ───────────────────────────────────────────────── -->
  <section class="part" id="part1">
    <div class="wrap">
      <div class="part__meta">
        <span>Part I</span><span class="dot" aria-hidden="true"></span><span>With the sky</span>
        <span class="part__range">A&ndash;C</span>
      </div>
      <h2>The photograph needs a job.</h2>
      <p class="part__lede">
        Three ways to keep the sky without making it wallpaper: one framed
        moment, one full-bleed opening, or the current shell with the glass taken
        off.
      </p>
    </div>
  </section>

{{A}}

{{B}}

{{C}}

  <!-- ── Part II ──────────────────────────────────────────────── -->
  <section class="part" id="part2">
    <div class="wrap">
      <div class="part__meta">
        <span>Part II</span><span class="dot" aria-hidden="true"></span><span>Without the sky</span>
        <span class="part__range">D&ndash;F</span>
      </div>
      <h2>The page has to carry itself.</h2>
      <p class="part__lede">
        Three zero-image languages: a warm document, an engineering dossier, a
        printed sign. Type, grid, colour and one accent do the work.
      </p>
    </div>
  </section>

{{D}}

{{E}}

{{F}}

  <!-- ── Part III ─────────────────────────────────────────────── -->
  <section class="part" id="part3">
    <div class="wrap">
      <div class="part__meta">
        <span>Part III</span><span class="dot" aria-hidden="true"></span><span>Material studies</span>
        <span class="part__range">G&ndash;I</span>
      </div>
      <h2>The surface is the atmosphere.</h2>
      <p class="part__lede">
        No photograph, but not a flat page either: one smoked pane, a flat enamel
        sign, a brushed instrument. Material is a hierarchy, not a filter.
      </p>
    </div>
  </section>

{{G}}

{{H}}

{{I}}

{{ANATOMY}}

  <!-- ── Compare ──────────────────────────────────────────────── -->
  <section class="compare" id="compare">
    <div class="wrap">
      <div class="compare__head">
        <div>
          <p class="kicker">Across all nine</p>
          <h2>The whole wall, in one table</h2>
        </div>
        <p class="compare__intro">
          No scores. The constraints are the decision: what carries the page,
          what it costs, where it breaks. Read one row for a direction, one
          column for a trade-off.
        </p>
      </div>

      <div class="table-wrap">
        <table class="master-table">
          <thead>
            <tr>
              <th>Direction</th>
              <th>Surface</th>
              <th>Display</th>
              <th>Structure</th>
              <th>Images</th>
              <th>Build</th>
              <th>Main risk</th>
              <th>Best for</th>
            </tr>
          </thead>
          <tbody>
            <tr class="group"><th colspan="8">Part I &middot; With the sky</th></tr>
            <tr>
              <td><b>A</b> Matte</td>
              <td>Matte + graded plate</td>
              <td>Inter</td>
              <td>960 px column</td>
              <td>Plate + ambient</td>
              <td>High</td>
              <td>One photo does all the work</td>
              <td>A signature image</td>
            </tr>
            <tr>
              <td><b>B</b> Observatory</td>
              <td>Hero window + sheet</td>
              <td>Inter</td>
              <td>Hero + sheet</td>
              <td>Full-bleed hero</td>
              <td>Medium</td>
              <td>The hero image carries the page</td>
              <td>A visual-first portfolio</td>
            </tr>
            <tr>
              <td><b>C</b> Quiet side</td>
              <td>Framed plate + sheet</td>
              <td>Inter</td>
              <td>Sidebar + sheet</td>
              <td>Framed plate</td>
              <td>Low</td>
              <td>Nothing distinctive</td>
              <td>Shipping the current shell with less haze</td>
            </tr>
          </tbody>
          <tbody>
            <tr class="group"><th colspan="8">Part II &middot; Without the sky</th></tr>
            <tr>
              <td><b>D</b> Ledger</td>
              <td>Warm paper</td>
              <td>Newsreader</td>
              <td>Two-column document</td>
              <td>None</td>
              <td>Low</td>
              <td>Archival / overdone</td>
              <td>A point of view</td>
            </tr>
            <tr>
              <td><b>E</b> Dossier</td>
              <td>Graphite dossier</td>
              <td>Inter + Plex Mono</td>
              <td>Index rail + sheet</td>
              <td>None</td>
              <td>Medium</td>
              <td>Developer clich&eacute;</td>
              <td>Systems and platform work</td>
            </tr>
            <tr>
              <td><b>F</b> Signage</td>
              <td>White sign</td>
              <td>Archivo</td>
              <td>12-column wall</td>
              <td>None</td>
              <td>Low</td>
              <td>Cold / overdone</td>
              <td>A curated portfolio</td>
            </tr>
          </tbody>
          <tbody>
            <tr class="group"><th colspan="8">Part III &middot; Material studies</th></tr>
            <tr>
              <td><b>G</b> Vitrine</td>
              <td>Smoked-glass pane</td>
              <td>Instrument Serif</td>
              <td>One pane</td>
              <td>None</td>
              <td>Medium</td>
              <td>Fig / overdone</td>
              <td>A quiet signature</td>
            </tr>
            <tr>
              <td><b>H</b> Enamel</td>
              <td>Oxblood + cream sign</td>
              <td>Space Grotesk</td>
              <td>Printed sign</td>
              <td>None</td>
              <td>Low</td>
              <td>Loud / overdone</td>
              <td>A confident statement</td>
            </tr>
            <tr>
              <td><b>I</b> Instrument</td>
              <td>Brushed steel + faceplate</td>
              <td>Inter + Plex Mono</td>
              <td>Instrument face</td>
              <td>None</td>
              <td>High</td>
              <td>Costume / engineering-pretentious</td>
              <td>A tool-like portfolio</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>

  <!-- ── Short list ───────────────────────────────────────────── -->
  <section class="shortlist" id="shortlist">
    <div class="wrap">
      <p class="kicker">What I would actually build</p>
      <h2>The short list</h2>
      <p class="lede">
        One pick per family, because they answer different questions. These are
        not three versions of the same page; they are three different arguments
        about what a portfolio is for.
      </p>

      <div class="shortlist__grid">
        <article class="shortlist__card">
          <span class="shortlist__key">A</span>
          <p class="kicker">If the sky stays</p>
          <h3>Matte</h3>
          <p class="shortlist__copy">
            The photograph becomes one framed plate, and the page goes quiet
            around it. It is the only sky option that gives the image a subject
            role instead of a job as wallpaper.
          </p>
          <a href="#matte">See the mock &rarr;</a>
        </article>

        <article class="shortlist__card">
          <span class="shortlist__key">D</span>
          <p class="kicker">If the sky goes and the page is a document</p>
          <h3>Ledger</h3>
          <p class="shortlist__copy">
            Warm paper, a serif name and hairline rules. It is the least
            performative of the nine, and the cheapest to live with; the risk is
            that it can read as archival rather than current.
          </p>
          <a href="#ledger">See the mock &rarr;</a>
        </article>

        <article class="shortlist__card">
          <span class="shortlist__key">G</span>
          <p class="kicker">If the sky goes and the surface is the idea</p>
          <h3>Vitrine</h3>
          <p class="shortlist__copy">
            One pane of smoked glass over a colour field. It keeps the material
            you liked and gives up the haze; the glass becomes the page rather
            than a skin on five cards.
          </p>
          <a href="#vitrine">See the mock &rarr;</a>
        </article>
      </div>

      <p class="shortlist__note">
        A, D and G are family picks, not a single winner. A answers
        &ldquo;keep the photograph&rdquo;; D answers &ldquo;make it a
        document&rdquo;; G answers &ldquo;make the surface the idea.&rdquo; The
        comparison table is the tie-breaker.
      </p>
    </div>
  </section>

</main>

<footer class="wrap">
  <div class="sources">
    <div>
      <h3>Principles used</h3>
      <p>
        One through-line across the three families: a surface is a hierarchy,
        not a decoration. The sky options follow Carbon&rsquo;s layer model and
        Microsoft&rsquo;s acrylic guidance &mdash; glass belongs on small,
        transient surfaces, not large backgrounds. The type-led options carry the
        same layer logic in type and rules. The material options apply it
        literally: one pane with a job, one sign with a border, one faceplate with
        screws.
      </p>
      <p>
        The tint and the inner bevel carry legibility; WCAG&rsquo;s contrast floor
        still applies. The strongest move in all nine is subtraction: one image,
        one pane, one accent.
      </p>
    </div>
    <div>
      <h3>References</h3>
      <ul>
        <li><a href="https://carbondesignsystem.com/building-blocks/foundations/color/guidelines" target="_blank" rel="noopener">IBM Carbon &mdash; colour layers and themes</a></li>
        <li><a href="https://github.com/material-components/material-components-android/blob/master/docs/theming/Dark.md" target="_blank" rel="noopener">Material &mdash; dark theme elevation</a></li>
        <li><a href="https://learn.microsoft.com/en-us/windows/apps/design/style/acrylic" target="_blank" rel="noopener">Microsoft &mdash; Acrylic usage guidance</a></li>
        <li><a href="https://calmtech.com/" target="_blank" rel="noopener">Calm Technology &mdash; principles</a></li>
        <li><a href="https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide" target="_blank" rel="noopener">WCAG 2.2 &mdash; Pause, Stop, Hide</a></li>
      </ul>
    </div>
  </div>

  <div class="foot-note">
    <span>Mockups are hand-built HTML/CSS, not screenshots. The photographed directions use one NASA/ESA/CSA image each; the rest use no images.</span>
    <span>Prepared for Kwabena Manu &middot; December 2026</span>
  </div>
</footer>

</body>
</html>
"""

replacements = {
    "{{NOW}}": now,
    "{{A}}": a,
    "{{B}}": b,
    "{{C}}": c,
    "{{D}}": d,
    "{{E}}": e,
    "{{F}}": f,
    "{{G}}": g,
    "{{H}}": h,
    "{{I}}": i,
    "{{ANATOMY}}": anatomy,
}

for key, value in replacements.items():
    if key not in html:
        raise SystemExit(f"placeholder missing: {key}")
    html = html.replace(key, value)

if "{{" in html or "}}" in html:
    raise SystemExit("unreplaced placeholder remains")

ids = re.findall(r'\bid="([^"]+)"', html)
dupes = sorted({x for x in ids if ids.count(x) > 1})
if dupes:
    raise SystemExit(f"duplicate ids: {dupes}")

if html.count("<section") != html.count("</section>"):
    raise SystemExit(f"section count: {html.count('<section')}/{html.count('</section>')}")

if html.count("<div") != html.count("</div>"):
    raise SystemExit(f"div count: {html.count('<div')}/{html.count('</div>')}")

(base / "combined.html").write_text(html, encoding="utf-8")
print(f"wrote combined.html: {len(html):,} bytes, {len(ids)} ids, {html.count('<section')} sections")
