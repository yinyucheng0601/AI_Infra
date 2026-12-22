"""Inline the shared Range controls and the AIV Core glyph in offline investigations."""
from pathlib import Path

ROOT = Path(__file__).parent / 'range'
GLYPH = ROOT / 'aiv-core-object'
MODULES = ('ub.js', 'routes.js', 'regions.js', 'allocation.js', 'checks.js')
DEMOS = ('expand', 'case5', 'unpack', 'unpack-case3')


def with_range(html, demo):
    modules = '\n'.join((ROOT / file).read_text() for file in MODULES)
    code = (ROOT / 'extension.js').read_text().replace('/*RANGE_MODULES*/', modules)
    code = code.replace('/*DEMO_ID*/0', str(DEMOS.index(demo)))
    styles = (GLYPH / 'pattern.css').read_text() + '\n' + (ROOT / 'extension.css').read_text()
    script = (GLYPH / 'pattern.js').read_text() + '\n;'+ code
    assert html.count('</body>') == 1
    return html.replace('</body>', f'<style>{styles}</style><script data-range>{script}</script></body>')
