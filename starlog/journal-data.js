/* Local journal policy shared by the notebook, calendar and search. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.JournalData = api;
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';
  const KEYS = ['my-starlog-dorang-v1','my-starlog-spwn-note-v1','spawnNote.records.v1','newcatsleSpawnNote.records.v1'];
  const automated = value => /^(?:elo(?:board)?|elo-board|automatic|auto-import)(?:$|[:/_-])/i.test(String(value || '').trim());
  function isManualRecord(row) {
    if (!row || typeof row !== 'object') return false;
    return ![row.source,row.origin,row.importedFrom,row.legacyRecord?.source,row.legacyRecord?.origin].some(automated) &&
      row.autoImported !== true && row.legacyRecord?.autoImported !== true;
  }
  const manualRecords = rows => (Array.isArray(rows) ? rows : []).filter(isManualRecord);
  const normalizeDate=value=>{
    const found=String(value||'').match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
    return found?`${found[1]}-${found[2].padStart(2,'0')}-${found[3].padStart(2,'0')}`:'';
  };
  const normalizeResult=value=>({W:'W',WIN:'W',WON:'W',승:'W',승리:'W',L:'L',LOSS:'L',LOSE:'L',LOST:'L',패:'L',패배:'L'})[String(value||'').toUpperCase()]||'';
  const normalizeRace=value=>({Z:'Z',ZERG:'Z',저그:'Z',T:'T',TERRAN:'T',테란:'T',P:'P',PROTOSS:'P',토스:'P',프로토스:'P'})[String(value||'').toUpperCase()]||'R';
  function summarizeDay(records,date) {
    date=normalizeDate(date);
    const rows=manualRecords(records).filter(row=>normalizeDate(row.date)===date&&normalizeResult(row.result));
    const empty=()=>({games:0,wins:0,losses:0}),total=empty(),races={Z:empty(),T:empty(),P:empty(),R:empty()};
    for(const row of rows){const field=normalizeResult(row.result)==='W'?'wins':'losses',race=normalizeRace(row.race);total.games++;total[field]++;races[race].games++;races[race][field]++;}
    return {date,total,races,hasRecords:total.games>0,records:rows,complete:true,source:'manual'};
  }
  function readRecords(storage) {
    try {
      for (const key of KEYS) {
        const raw = storage?.getItem(key);
        if (raw == null) continue;
        const data = JSON.parse(raw);
        // An empty or damaged current store must never resurrect an older store.
        if (key.startsWith('my-starlog-')) return data?.version === 1 && Array.isArray(data.matches) ? manualRecords(data.matches) : [];
        return manualRecords(data);
      }
    } catch {}
    return [];
  }
  function summarize(rows) {
    const records = manualRecords(rows).filter(row => ['W','L','승','패','승리','패배','win','loss'].includes(row.result));
    const wins = records.filter(row => ['W','승','승리','win'].includes(row.result)).length;
    return {games:records.length,wins,losses:records.length-wins,winRate:records.length?Math.round(wins/records.length*100):0};
  }
  function groupBy(rows, field) {
    const groups = new Map();
    for (const row of manualRecords(rows)) {
      const label = String(row[field] || (field === 'build' ? row.myBuild : '') || '미입력');
      if (!groups.has(label)) groups.set(label,[]);
      groups.get(label).push(row);
    }
    return [...groups].map(([label,records])=>({label,...summarize(records),latest:records.reduce((date,row)=>row.date>date?row.date:date,'')}))
      .sort((a,b)=>b.games-a.games||b.latest.localeCompare(a.latest)||a.label.localeCompare(b.label,'ko'));
  }
  return {KEYS,isManualRecord,manualRecords,readRecords,summarize,groupBy,normalizeDate,normalizeResult,normalizeRace,summarizeDay};
});
