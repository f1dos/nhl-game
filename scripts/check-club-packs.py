"""Audit club-specific graphics in built Windows packs without installing them."""
import argparse
import json
import struct
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("content", type=Path, help="Shipped Content directory")
parser.add_argument("clubs", type=Path, help="Full clubs.json exported by asset-clubs.ts")
args = parser.parse_args()
clubs = json.loads(args.clubs.read_bytes())
ids = {c['id'] for c in clubs}
if not ids or len(ids) != len(clubs):
    raise ValueError("Empty club list or duplicate IDs")
manifest = json.loads((args.content/'manifest.json').read_bytes())
resources = {
    'Ice': ['{}.bin'],
    'Rinks': ['{}-ice.jpg', '{}-led.png'],
    'Banners': ['{}.jpg', 'silver-{}.jpg', 'honour-{}.jpg'],
    'Gear': ['keeper/{}.png'],
}


def read_index(pack):
    path = args.content/(pack+'.hmp')
    length = path.stat().st_size
    if length != manifest[pack]['bytes']:
        raise ValueError(f"{pack} size differs from manifest")
    entries = {}
    with path.open('rb') as f:
        magic, count = struct.unpack('<4sI', f.read(8))
        if magic != b'HMP1' or count != manifest[pack]['files']:
            raise ValueError(f"Bad {pack} header")
        for _ in range(count):
            key = f.read(struct.unpack('<H', f.read(2))[0]).decode('utf-8')
            offset, size = struct.unpack('<qI', f.read(12))
            if key in entries or not 1 <= size <= 67108864 or offset+size > length:
                raise ValueError(f"Invalid entry in {pack} at {key}")
            entries[key] = (offset, size)
        if min(p for p, _ in entries.values()) != f.tell() or max(p+n for p,n in entries.values()) != length:
            raise ValueError(f"Incorrect data boundaries for {pack}")
    return entries


total = 0
for pack, patterns in resources.items():
    expected = {pack.lower()+'/'+pattern.format(i) for i in ids for pattern in patterns}
    missing = expected.difference(read_index(pack))
    if missing:
        raise ValueError(f"Missing {len(missing)} graphics in {pack} including {sorted(missing)[:10]}")
    total += len(expected)
    print(pack, len(expected))
print(len(ids), "clubs,", total, "specific resources")
