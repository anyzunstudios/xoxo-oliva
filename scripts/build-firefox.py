#!/usr/bin/env python3
"""Generate the Firefox variant from the Chrome-compatible source."""
import json
from pathlib import Path
import shutil
ROOT=Path(__file__).resolve().parents[1]
source=ROOT/'extension';target=ROOT/'extension-firefox'
if target.exists():shutil.rmtree(target)
shutil.copytree(source,target,ignore=shutil.ignore_patterns('_metadata','__pycache__','.DS_Store'))
manifest=json.loads((target/'manifest.json').read_text());manifest.pop('minimum_chrome_version',None);manifest.pop('key',None);manifest['background']={'scripts':['src/worker.js'],'type':'module'};manifest['browser_specific_settings']={'gecko':{'id':'xoxo-oliva@aend-tech.com','strict_min_version':'128.0','data_collection_permissions':{'required':['none']}}};(target/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('Built',target)
