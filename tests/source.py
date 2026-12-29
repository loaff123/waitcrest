"""Optional check of the NYC DOT weekday AM column against a saved schedule page."""
import json
import re
import subprocess
import sys
from pathlib import Path

page = Path(sys.argv[1]).read_text(encoding='utf-8')
table = page.split('id="stgeorge"')[1].split('</table>')[0]
if 'Weekdays' not in table or 'AM' not in table:
    raise ValueError('Review weekday column')
rows = re.findall(r'<tr[^>]*>\s*<td>([\d:]+)', table)
times = [int(h) % 12 * 60 + int(m) for h,m in (s.split(':') for s in rows)]
real = [t for t in times if 360 <= t <= 630]
root = Path(__file__).resolve().parents[1]
sample = json.loads(subprocess.check_output(['node','cli.mjs','ferry'],cwd=root))
if len(real) != 15 or sample['config']['times'] != real:
    raise ValueError('St George schedule mismatch. Review source and date.')
print('NYC DOT St George weekday AM matches all 15 values', real)
