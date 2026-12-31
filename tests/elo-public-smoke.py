"""Guard the retired public ELO integration; real UI coverage lives in browser-smoke."""
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parents[1]
main=(ROOT/'index.html').read_text()
html=(ROOT/'starlog/index.html').read_text()
app=(ROOT/'starlog/app.js').read_text()
schedule=(ROOT/'schedule-play-records.js').read_text()
worker=(ROOT/'starlog/sw.js').read_text()
assert not re.search(r'<script[^>]+src=[\"\'][^\"\']*(?:elo-public|tier-board|daily-elo-import|elo-sync-client)',main+html)
assert not re.search(r'<link[^>]+href=[\"\'][^\"\']*(?:tier-board|elo-public)',main+html)
assert 'StarlogElo' not in app and 'fetch(' not in schedule
assert 'elo-public.js' not in worker and 'elo-public.css' not in worker
assert 'JournalData.manualRecords(db.matches)' in app
assert 'journal.summarizeDay(records,date)' in schedule
assert "KEY='my-starlog-dorang-v1'" in app
assert 'localStorage.clear(' not in app
assert 'localStorage.removeItem(\'spawnNote.records.v1\')' not in app
print('PASS: ELO and tier UI dependencies retired; manual journal policy and original storage retained.')
