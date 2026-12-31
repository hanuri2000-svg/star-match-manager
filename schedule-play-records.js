/* Calendar totals come exclusively from the local, manually written journal. */
(function (global, factory) {
  const journal = global.JournalData || (typeof require === 'function' ? require('./starlog/journal-data.js') : null);
  const api = factory(global,journal);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else global.SchedulePlayRecords = api;
})(typeof window === 'object' ? window : globalThis, function (global,journal) {
  'use strict';
  const EVENT='dorang:schedule-play-updated';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function summarizeDay(records,date) {
    return journal.summarizeDay(records,date);
  }
  const summarizeStorage=(date,storage=global.localStorage)=>summarizeDay(journal.readRecords(storage),date);
  const recordsForDate=(date,storage=global.localStorage)=>summarizeStorage(date,storage).records;
  const recordText=summary=>`${summary.total.games}전 ${summary.total.wins}승 ${summary.total.losses}패`;
  function panelHTML(summary,isToday) {
    return `<div class="spawn-day-summary ${summary.hasRecords?'has-records':'no-records'}" data-schedule-play-summary><div class="spawn-day-head"><div><span>SPAWN NOTE</span><b>${isToday?'오늘':'선택한 날짜'} 전적</b></div><strong>${esc(recordText(summary))}</strong></div>`+
      (summary.hasRecords?'<div class="spawn-race-grid">'+[['Z','저그전'],['T','테란전'],['P','토스전']].map(([race,label])=>{const row=summary.races[race];return `<div class="spawn-race-card race-${race}"><span>${label}</span><b>${row.games}전 ${row.wins}승 ${row.losses}패</b></div>`}).join('')+'</div>':'<p>이 날짜에 직접 작성한 경기 기록이 없습니다.</p>')+
      '<small>직접 작성한 스폰노트 기준 · 경기 추가·수정·삭제 시 자동 반영</small></div>';
  }
  if(global.document) {
    const notify=()=>global.dispatchEvent(new CustomEvent(EVENT));
    global.addEventListener('storage',event=>{if(event.key===null||journal.KEYS.includes(event.key))notify()});
    global.addEventListener('journal:changed',notify);
  }
  return {summarizeDay,summarizeStorage,recordsForDate,recordText,panelHTML,EVENT};
});
