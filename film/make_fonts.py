"""Inline the app's own fonts for the motion scenes (writes fonts.css next to this file)."""
import base64, pathlib
root = pathlib.Path(__file__).resolve().parents[1] / 'node_modules'
d = (root / '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2').read_bytes()
g = (root / '@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2').read_bytes()
css = "@font-face{font-family:'DM Sans';src:url(data:font/woff2;base64,%s) format('woff2');font-weight:100 1000}@font-face{font-family:'Space Grotesk';src:url(data:font/woff2;base64,%s) format('woff2');font-weight:300 700}" % (base64.b64encode(d).decode(), base64.b64encode(g).decode())
(pathlib.Path(__file__).parent / 'fonts.css').write_text(css)
