#!/usr/bin/env python3
"""Compile the supported subset of public ABP lists into Chrome MV3 data."""
import collections
import hashlib
import gzip
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / 'filter-sources'
RULES = ROOT / 'extension/rules'
TYPES = {'script':'script', 'image':'image', 'stylesheet':'stylesheet', 'object':'object',
         'xmlhttprequest':'xmlhttprequest', 'subdocument':'sub_frame', 'font':'font',
         'media':'media', 'ping':'ping', 'websocket':'websocket', 'other':'other'}
RESOURCES = sorted(TYPES.values())
HOST = re.compile(r'(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$', re.I)
HOST_RULE = re.compile(r'^\|\|([^/|^*]+)\^$')


def source_bytes(path):
    if path.exists():
        return path.read_bytes()
    return gzip.decompress(path.with_suffix(path.suffix+'.gz').read_bytes())

def source_text(path):
    return source_bytes(path).decode('utf-8')


def domains(value, separator):
    included, excluded = [], []
    for item in value.split(separator):
        target = excluded if item.startswith('~') else included
        host = item.lstrip('~').lower()
        if not HOST.fullmatch(host):
            raise ValueError('unsupported domain')
        target.append(host)
    return sorted(set(included)), sorted(set(excluded))


def network(line):
    allow = line.startswith('@@')
    body = line[2:] if allow else line
    pattern, sep, options = body.partition('$')
    if not pattern or len(pattern) < 3 or len(pattern) > 1024 or pattern.startswith('/') and pattern.endswith('/') or not pattern.isascii():
        return None
    if any(c.isspace() for c in pattern) or '#' in pattern or '||' in pattern[2:] or pattern.startswith(('||*','||^','||/','|||')):
        return None
    condition = {}
    positive, negative = set(), set()
    document = False
    for opt in options.split(',') if sep else []:
        if opt in TYPES:
            positive.add(TYPES[opt])
        elif opt.startswith('~') and opt[1:] in TYPES:
            negative.add(TYPES[opt[1:]])
        elif opt in ('third-party', '~third-party'):
            condition['domainType'] = 'firstParty' if opt.startswith('~') else 'thirdParty'
        elif opt.startswith('domain='):
            try:
                inc, exc = domains(opt[7:], '|')
            except ValueError:
                return None
            if inc: condition['initiatorDomains'] = inc
            if exc: condition['excludedInitiatorDomains'] = exc
        elif opt == 'match-case':
            condition['isUrlFilterCaseSensitive'] = True
        elif opt == 'document' and allow:
            document = True
        elif opt == '~document':
            pass
        else:
            # Never weaken a rule by silently discarding an unsupported modifier.
            return None
    if document:
        if positive or negative:
            return None
        condition['resourceTypes'] = ['main_frame', 'sub_frame']
        action = 'allowAllRequests'
    else:
        types = sorted((positive or set(RESOURCES)) - negative)
        if not types:
            return None
        condition['resourceTypes'] = types
        action = 'allow' if allow else 'block'
    host = HOST_RULE.fullmatch(pattern)
    if host and HOST.fullmatch(host[1]) and not condition.get('isUrlFilterCaseSensitive'):
        condition['requestDomains'] = [host[1].lower()]
    else:
        condition['urlFilter'] = pattern
    return {'priority': 10 if allow else 1, 'action': {'type': action}, 'condition': condition}


def cosmetic(line):
    for marker in ('#@#', '##'):
        if marker not in line:
            continue
        scope, selector = line.split(marker, 1)
        # Only standard CSS rules. No procedural selectors, scriptlets or CSS declarations.
        if not selector or len(selector) > 1500 or any(c in selector for c in '{}\n\r') or re.search(r':(?:-abp-|has-text\(|matches-|contains\(|upward\(|xpath\(|style\()', selector):
            return None
        try:
            inc, exc = domains(scope, ',') if scope else ([], [])
        except ValueError:
            return None
        return marker, selector, inc, exc
    return None


def compile_lists(paths, filename, cosmetic_data):
    entries, grouped, counters = {}, collections.defaultdict(set), collections.Counter()
    all_lines = [line.strip() for path in paths for line in source_text(path).splitlines()]
    disabled = set()
    for line in all_lines:
        if '$' in line and 'badfilter' in line.rsplit('$',1)[1].split(','):
            body, options = line.rsplit('$',1)
            rest = [item for item in options.split(',') if item != 'badfilter']
            disabled.add(body + ('$'+','.join(rest) if rest else ''))
    for path in paths:
        for raw in source_text(path).splitlines():
            line = raw.strip()
            if not line or line.startswith(('!', '[')) or line in disabled:
                continue
            if any(mark in line for mark in ('##', '#@#', '#?#', '#$#', '#%#', '#@$#')):
                result = cosmetic(line)
                if result and '#?#' not in line and cosmetic_data is not None:
                    marker, selector, inc, exc = result
                    target = cosmetic_data['exceptions' if marker == '#@#' else 'hide']
                    for host in inc or ['*']:
                        target[host].append([selector, exc] if exc else selector)
                    counters['cosmetic'] += 1
                else:
                    counters['unsupported_cosmetic'] += 1
                continue
            if line.startswith('@@') and '$' in line:
                pattern, options = line[2:].split('$', 1)
                match = HOST_RULE.fullmatch(pattern)
                if match and HOST.fullmatch(match[1]) and cosmetic_data is not None:
                    if options == 'generichide':
                        cosmetic_data['genericOff'].add(match[1].lower())
                    if options in ('elemhide', 'document'):
                        cosmetic_data['allOff'].add(match[1].lower())
            rule = network(line)
            if rule is None:
                counters['unsupported_network'] += 1
                continue
            counters['network_input'] += 1
            condition = rule['condition']
            # Merge only exact host rules with identical conditions and action.
            if 'requestDomains' in condition and 'initiatorDomains' not in condition and 'excludedInitiatorDomains' not in condition:
                host = condition.pop('requestDomains')[0]
                grouped[json.dumps(rule, sort_keys=True)].add(host)
            else:
                entries[json.dumps(rule, sort_keys=True)] = rule
    for key, hosts in sorted(grouped.items()):
        ordered = sorted(hosts)
        for start in range(0, len(ordered), 200):
            rule = json.loads(key)
            rule['condition']['requestDomains'] = ordered[start:start+200]
            entries[json.dumps(rule, sort_keys=True)] = rule
    rules = sorted(entries.values(), key=lambda rule: json.dumps(rule, sort_keys=True))
    for index, rule in enumerate(rules, 1):
        rule['id'] = index
    (RULES / filename).write_text(json.dumps(rules, ensure_ascii=True, separators=(',', ':'))+'\n')
    counters['compiled_rules'] = len(rules)
    counters['first_block_id'] = next((r['id'] for r in rules if r['action']['type']=='block'), len(rules)+1)
    return dict(counters)


def main():
    def new_data():
        return {'hide':collections.defaultdict(list), 'exceptions':collections.defaultdict(list), 'genericOff':set(), 'allOff':set()}
    data = new_data()
    advanced = new_data()
    ads = [SOURCES/'easylist.txt', SOURCES/'easylistspanish.txt']
    privacy = [SOURCES/'easyprivacy.txt']
    anti = [SOURCES/'anti-circumvention.txt']
    report = {'ads':compile_lists(ads,'easylist.json',data), 'privacy':compile_lists(privacy,'easyprivacy.json',None), 'advanced':compile_lists(anti,'advanced.json',advanced)}
    for dataset in (data, advanced):
        for key in ('genericOff','allOff'):
            dataset[key] = sorted(dataset[key])
        for key in ('hide','exceptions'):
            dataset[key] = {host:list({json.dumps(v,ensure_ascii=True):v for v in rows}.values()) for host,rows in dataset[key].items()}
    for variable,filename,dataset in [('AEND_COSMETIC_LISTS','cosmetic-lists.js',data),('AEND_ADVANCED_COSMETIC','cosmetic-advanced.js',advanced)]:
        (ROOT/'extension/src'/filename).write_text('/* Generated filter data. See THIRD_PARTY_NOTICES.md. */\n'+'globalThis.'+variable+' = '+json.dumps(dataset,ensure_ascii=True,separators=(',',':'))+';\n')
    report['sources'] = {p.name:{'sha256':hashlib.sha256(source_bytes(p)).hexdigest(),'header':source_text(p).splitlines()[:8]} for p in ads+privacy+anti}
    total = sum(v['compiled_rules'] for v in (report['ads'], report['privacy'], report['advanced'])) + 50
    if total > 30000:
        raise SystemExit(f'Static rule budget exceeded: {total}')
    thresholds = {name: report[key]['first_block_id'] for name,key in [('easylist','ads'),('easyprivacy','privacy'),('advanced','advanced')]}
    (ROOT/'extension/src/ruleset-info.js').write_text('/* Generated by build-filters.py */\nexport const FIRST_BLOCK_ID = '+json.dumps(thresholds)+';\n')
    (ROOT/'docs/FILTER_BUILD.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps({k:v for k,v in report.items() if k != 'sources'},indent=2))

if __name__ == '__main__':
    main()
