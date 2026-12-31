import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url),mod=require('../schedule-play-records.js'),journal=require('../starlog/journal-data.js');
const rows=[{id:'one',date:'2026-12-31',type:'스폰',race:'Z',result:'W'},
 {id:'two',date:'2026.12.31',type:'래더',race:'T',result:'L'},
 {id:'three',date:'2026-12-31',type:'CK',race:'P',result:'W',eloMatchId:123},
 {id:'auto',date:'2026-12-31',race:'Z',result:'W',source:'eloboard'},
 {id:'legacy-auto',date:'2026-12-31',race:'Z',result:'W',legacyRecord:{source:'eloboard'}},
 {id:'old',date:'2026-12-30',race:'T',result:'W'}];
test('달력은 직접 쓴 모든 경기 유형을 포함하고 자동 수집 전적을 제외한다',()=>{
 const original=JSON.stringify(rows),s=mod.summarizeDay(rows,'2026-12-31',{matches:[{result:'W'}]});
 assert.deepEqual(s.total,{games:3,wins:2,losses:1});
 assert.deepEqual(s.races.Z,{games:1,wins:1,losses:0});assert.deepEqual(s.races.T,{games:1,wins:0,losses:1});assert.deepEqual(s.races.P,{games:1,wins:1,losses:0});
 assert.equal(s.complete,true);assert.equal(s.source,'manual');assert.equal(JSON.stringify(rows),original);
});
test('집계할 직접 기록이 없으면 0전을 표시하고 네트워크 로딩이나 갱신 버튼이 없다',()=>{
 const html=mod.panelHTML(mod.summarizeDay([], '2026-12-31'),true);
 assert.match(html,/0전 0승 0패/);assert.match(html,/직접 작성한/);assert.doesNotMatch(html,/연동|확인 중|확인 범위|data-schedule-play-refresh|다시 확인/);
});
test('추가·수정·휴지통 이동을 원본 변경이나 외부 조회 없이 즉시 반영한다',()=>{
 const data={version:1,matches:structuredClone(rows),trash:[]},storage={getItem:key=>key===journal.KEYS[0]?JSON.stringify(data):null};
 assert.equal(mod.summarizeStorage('2026-12-31',storage).total.games,3);
 data.matches[0].result='L';assert.equal(mod.summarizeStorage('2026-12-31',storage).total.losses,2);
 data.trash.push(data.matches.shift());assert.equal(mod.summarizeStorage('2026-12-31',storage).total.games,2);
 assert.equal(mod.recordsForDate('2026-12-31',storage).length,2);assert.equal(data.matches.length,5);
 const source=fs.readFileSync(new URL('../schedule-play-records.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/fetch\(|setInterval|StarlogElo|elo-public\.js|api\/elo/);
});
test('현재 빈 저장소와 휴지통이 이전 기록을 다시 살리지 않는다',()=>{
 const values={[journal.KEYS[0]]:JSON.stringify({version:1,matches:[],trash:rows}),[journal.KEYS[1]]:JSON.stringify({version:1,matches:rows})};
 assert.deepEqual(journal.readRecords({getItem:k=>values[k]??null}),[]);
 values[journal.KEYS[0]]='{broken';assert.deepEqual(journal.readRecords({getItem:k=>values[k]??null}),[]);
});
test('자동 수집 여부는 출처로 구분하며 수동 기록의 공식전 참조 ID를 오인하지 않는다',()=>{
 assert.equal(journal.isManualRecord(rows[2]),true);assert.equal(journal.isManualRecord(rows[3]),false);assert.equal(journal.isManualRecord(rows[4]),false);
 const groups=journal.groupBy(rows,'race');assert.equal(groups.reduce((sum,g)=>sum+g.games,0),4);
 assert.deepEqual(journal.summarize(rows),{games:4,wins:3,losses:1,winRate:75});
});
test('통계는 로컬 기록만 읽으며 입력 중인 일정 폼은 재생성하지 않는다',()=>{
 const source=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const handler=source.slice(source.indexOf('function refreshSchedulePlayView(){'),source.indexOf("window.addEventListener('dorang:schedule-play-updated'"));
 assert.match(handler,/\[data-schedule-play-details\]/);assert.doesNotMatch(handler,/\brender\s*\(|scheduleForm\(/);
});
test('달력 모듈이 비동기로 먼저 로드돼도 외부 조회나 초기화 순서 오류가 없다',()=>{
 const window={JournalData:journal,localStorage:{getItem:()=>null},document:{},addEventListener(){}};
 vm.runInNewContext(fs.readFileSync(new URL('../schedule-play-records.js',import.meta.url),'utf8'),{window});
 assert.equal(window.SchedulePlayRecords.summarizeDay(rows,'2026-12-31').total.games,3);
});
