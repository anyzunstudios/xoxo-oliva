#!/usr/bin/env python3
"""Reproducibly build the unpacked Chrome ZIP and unsigned Firefox XPI."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

ROOT=Path(__file__).resolve().parents[1]

def run(script):subprocess.run([sys.executable,str(ROOT/'scripts'/script)],check=True)

def pack(source,target):
    with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED,compresslevel=7) as z:
        for path in sorted(source.rglob('*')):
            if path.is_file() and not any(part in ('_metadata','__pycache__','.DS_Store') for part in path.relative_to(source).parts):
                z.write(path,path.relative_to(source))
    with zipfile.ZipFile(target) as z:
        assert z.testzip() is None

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--output',type=Path,default=ROOT/'build');args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    run('build-filters.py')
    extension=ROOT/'extension';shutil.copy2(ROOT/'THIRD_PARTY_NOTICES.md',extension/'THIRD_PARTY_NOTICES.md');shutil.copy2(ROOT/'COPYRIGHT.md',extension/'COPYRIGHT.md')
    shutil.copytree(ROOT/'licenses',extension/'licenses',dirs_exist_ok=True)
    run('build-firefox.py')
    version=json.loads((extension/'manifest.json').read_text())['version_name']
    pack(extension,args.output/f'xoxo-oliva_Chrome_v{version}.zip')
    pack(ROOT/'extension-firefox',args.output/f'xoxo-oliva_Firefox_v{version}_unsigned.xpi')
    files=sorted(p for p in args.output.iterdir() if p.suffix in ('.zip','.xpi','.crx') and (f'_v{version}.' in p.name or p.name.endswith(f'_v{version}_unsigned.xpi')))
    (args.output/'SHA256SUMS.txt').write_text(''.join(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n' for p in files))
    print('Packages:',*[str(p) for p in files],sep='\n')

if __name__=='__main__':main()
