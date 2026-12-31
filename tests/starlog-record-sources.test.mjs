import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),JournalData=require('../starlog/journal-data.js');
const code=fs.readFileSync(new URL('../starlog/app.js',import.meta.url),'utf8');
const part=(from,to)=>code.slice(code.indexOf(from),code.indexOf(to));
const manual={id:'manual',date:'2026-12-31',type:'스폰',result:'W',race:'T',myRace:'P',opponent:'직접 쓴 상대',map:'투혼',build:'더블',enemyBuild:'투팩',memo:'보존할 메모',tags:'정찰',star:true};
function setup(){
 const nodes=new Map(['#records','#recordsTable','#resultCount'].map(key=>[key,{innerHTML:'',textContent:''}]));
 const initial={version:1,matches:[manual,{...manual,id:'automatic',opponent:'자동 수집 상대',source:'eloboard'},{...manual,id:'old-import',legacyRecord:{source:'eloboard'}}],trash:[{...manual,id:'trashed'}],settings:{name:'최도랑'}};
 const ctx=vm.createContext({nodes,initial:structuredClone(initial),window:{JournalData},structuredClone,document:{getElementById:id=>nodes.get('#'+id)}});
 vm.runInContext(`const $=s=>nodes.get(s);const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));let db=initial,page='records';let filters={q:'',type:'',race:'',result:'',from:'',to:''};${part('const sorted=','function toast(')}${part('function empty(','function drawHome(')}${part('// The journal is the only','function openSearchRecord(')}${part('function setFilter(','function reviewTier(')}`,ctx);
 return {nodes,initial,run:s=>vm.runInContext(s,ctx),db:()=>JSON.parse(vm.runInContext('JSON.stringify(db)',ctx))};
}
test('경기 목록은 직접 작성한 기록만 표시하고 자동 수집 원본은 보존한다',()=>{
 const app=setup();app.run('drawRecords()');assert.match(app.nodes.get('#resultCount').textContent,/^1경기 · 1승 0패$/);
 assert.match(app.nodes.get('#recordsTable').innerHTML,/직접 쓴 상대/);assert.doesNotMatch(app.nodes.get('#recordsTable').innerHTML,/자동 수집 상대|data-synced-record|data-elo-note/);assert.deepEqual(app.db(),app.initial);
});
test('검색·종족·유형·승패·날짜 필터는 직접 작성한 경기에서 작동한다',()=>{
 const app=setup();app.run('drawRecords();setFilter("q","보존할 메모");setFilter("type","스폰");setFilter("race","T");setFilter("result","W");setFilter("from","2026-12-31");setFilter("to","2026-12-31")');assert.match(app.nodes.get('#resultCount').textContent,/^1경기/);
 app.run('setFilter("q","자동 수집 상대")');assert.match(app.nodes.get('#resultCount').textContent,/^0경기/);assert.deepEqual(app.db(),app.initial);
});
test('오프라인과 빈 기록에서도 정상적인 0전과 직접 입력 안내를 표시한다',()=>{
 const app=setup();app.run('db.matches=[];drawRecords()');assert.match(app.nodes.get('#resultCount').textContent,/^0경기 · 0승 0패$/);assert.match(app.nodes.get('#recordsTable').innerHTML,/작성된 경기가 없습니다/);assert.doesNotMatch(app.nodes.get('#recordsTable').innerHTML,/조회|확인 중|연동/);
});
test('직접 기록의 추가·수정·휴지통 이동은 집계에 바로 반영된다',()=>{
 const app=setup();app.run('drawRecords();db.matches.push({...db.matches[0],id:"new",result:"L"});drawRecordRows()');assert.match(app.nodes.get('#resultCount').textContent,/^2경기 · 1승 1패$/);
 app.run('db.matches[0].result="L";drawRecordRows()');assert.match(app.nodes.get('#resultCount').textContent,/^2경기 · 0승 2패$/);
 app.run('db.trash.push(db.matches.shift());drawRecordRows()');assert.match(app.nodes.get('#resultCount').textContent,/^1경기 · 0승 1패$/);
});
test('같은 날짜·상대·맵의 직접 작성한 재경기는 합쳐서 잃어버리지 않는다',()=>{
 const app=setup();app.run('db.matches.push({...db.matches[0],id:"rematch",eloMatchId:100});drawRecords()');assert.match(app.nodes.get('#resultCount').textContent,/^2경기/);assert.equal(app.db().matches.length,4);
});
test('사용자가 적은 이름과 빌드의 HTML을 실행하지 않는다',()=>{
 const app=setup();app.run('db.matches[0].opponent="<img src=x onerror=alert(1)>";drawRecords()');const html=app.nodes.get('#recordsTable').innerHTML;assert.doesNotMatch(html,/<img/);assert.match(html,/&lt;img/);
});
test('스폰노트 진입·대시보드·경기 목록 어디에서도 ELO 모듈을 호출하지 않는다',()=>{
 const html=fs.readFileSync(new URL('../starlog/index.html',import.meta.url),'utf8'),sw=fs.readFileSync(new URL('../starlog/sw.js',import.meta.url),'utf8');
 assert.doesNotMatch(html,/src="elo-public\.js|href="elo-public\.css/);assert.doesNotMatch(code,/StarlogElo|mountRecent|mountStatistics|syncedRecords/);assert.doesNotMatch(sw,/elo-public\.js|elo-public\.css/);
});
