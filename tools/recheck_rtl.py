"""Re-run all bundled circuit cases, including their clock-edge evidence."""
import json
import sys
import tempfile
from pathlib import Path

from rtl import run


def main():
    sys.argv.append('--trace')
    fields = ['commit', 'firmware', 'imageHash', 'levels', 'edges']
    with tempfile.TemporaryDirectory() as folder:
        for name, word in [('rtl', 'BOAT'), ('pass-rtl', 'PASS'), ('writers-rtl', None)]:
            rows = json.loads(Path(f'public/{name}.json').read_text(encoding='utf-8'))
            if len(rows) != 75 or len({row['slots'] for row in rows}) != 75:
                raise ValueError(f'Expected 75 different groupings in {name}')
            outputs = ['jobs', 'reports', 'tail'] if word else ['queue', 'acks']
            for index, row in enumerate(rows, 1):
                fresh = run(word, row['slots'], Path(folder))
                for field in fields + outputs:
                    if fresh[field] != row[field]:
                        raise ValueError(f"{name} {row['slots']} changed {field}")
                if index % 25 == 0:
                    print(name, index, 'fresh simulation results and edge lists matched', flush=True)


if __name__ == '__main__':
    main()
