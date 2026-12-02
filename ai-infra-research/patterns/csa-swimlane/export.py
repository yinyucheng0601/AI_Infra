"""Compatibility entry for regenerating the bundled rank captures."""
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
legacy = Path.home() / 'PyPTO3-main/Data/DeepseekV4/_jit_l3_decode_csa_20260903_010617/dfx_outputs'
files = sys.argv[1:] or [str(next((legacy / f'rank{rank}/d0').glob('merged_swimlane*.json'))) for rank in range(2)]
subprocess.run(['rtk', 'node', str(root / 'export.cjs'), *files], check=True)
