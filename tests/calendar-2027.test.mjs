import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import JournalData from '../starlog/journal-data.js';
import SchedulePlayRecords from '../schedule-play-records.js';

// 우주항공청 2027년 월력요항 및 한국천문연구원 국경일과 공휴일 표
// https://astro.kasi.re.kr/life/post/calendardata?year=2027
const holidays = {
  '01-01':'신정',
  '02-06':'설날 연휴', '02-07':'설날', '02-08':'설날 연휴', '02-09':'설날 대체공휴일',
  '03-01':'3·1절',
  '05-01':'노동절', '05-03':'노동절 대체공휴일', '05-05':'어린이날', '05-13':'부처님오신날',
  '06-06':'현충일',
  '07-17':'제헌절', '07-19':'제헌절 대체공휴일',
  '08-15':'광복절', '08-16':'광복절 대체공휴일',
  '09-14':'추석 연휴', '09-15':'추석', '09-16':'추석 연휴',
  '10-03':'개천절', '10-04':'개천절 대체공휴일', '10-09':'한글날', '10-11':'한글날 대체공휴일',
  '12-25':'기독탄신일', '12-27':'기독탄신일 대체공휴일'
};

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const source = html.slice(html.indexOf('const scheduleNow='), html.indexOf('const renderWithSchedule='));
function calendar(schedules = [], matches = []) {
  const s = {schedules};
  const journal = JSON.stringify({version:1, matches});
  const context = {
    s, window:{JournalData, SchedulePlayRecords}, esc:String, APP_VERSION:'test',
    localStorage:{getItem:key => key === JournalData.KEYS[0] ? journal : null}
  };
  vm.runInNewContext(source, context);
  return context;
}

test('2027년 월력요항과 365일 대조 · 대체공휴일 7일, 일요일 포함 72일', () => {
  const {koreanHoliday} = calendar();
  const actual = {};
  let redDays = 0;
  for (let i=0; i<365; i++) {
    const day = new Date(Date.UTC(2027, 0, i+1));
    const date = day.toISOString().slice(0,10);
    const holiday = koreanHoliday(date);
    if (holiday) actual[date.slice(5)] = holiday;
    if (holiday || day.getUTCDay() === 0) redDays++;
  }
  assert.deepEqual(actual, holidays);
  assert.equal(Object.keys(actual).length, 24);
  assert.equal(Object.values(actual).filter(name => name.endsWith('대체공휴일')).length, 7);
  assert.equal(redDays, 72);
});

test('매일 달력 강조·이름, 월간 목록, 선택일 상세가 월력요항과 일치한다', () => {
  const {s, schedulePanel} = calendar();
  for (let i=0; i<365; i++) {
    const date = new Date(Date.UTC(2027, 0, i+1)).toISOString().slice(0,10);
    const expected = holidays[date.slice(5)];
    s.scheduleView = date.slice(0,7);
    s.scheduleDate = date;
    const panel = schedulePanel();
    const buttons = [...panel.matchAll(/<button class="([^"]*)" data-act="schedule-(?:agenda-)?date" data-date="([^"]+)">([\s\S]*?)<\/button>/g)]
      .filter(([, , key]) => key === date);
    const cell = buttons.find(([, cls]) => cls.includes('calendar-day'));
    const agenda = buttons.find(([, cls]) => cls.includes('schedule-agenda-row'));
    assert.ok(cell?.[1].includes('selected'), date);
    assert.equal(cell[1].split(/\s+/).includes('holiday'), !!expected, date);
    assert.equal(cell[3].match(/class="calendar-holiday">([^<]+)/)?.[1], expected, date);
    assert.equal(agenda?.[3].match(/class="agenda-holiday">공휴일 · ([^<]+)/)?.[1], expected, date);
    assert.equal(panel.match(/class="holiday-detail">.*?<b>([^<]+)/)?.[1], expected, date);
  }
});

test('최도랑 기념일 및 공휴일과 겹친 일정·직접 작성 전적을 유지한다', () => {
  const date = '2027-05-03';
  const schedules = [{id:'one', date, title:'뉴캣슬 CK', type:'etc', note:'보존할 메모'}];
  const initial = structuredClone(schedules);
  const matches = [{date, opponent:'직접 기록', race:'Z', result:'W'}];
  const {s, schedulePanel} = calendar(schedules, matches);
  for (const [day, label] of [['2027-01-24','세상에 도랑이가 온 날'], ['2027-02-22','도랑이 방송이 시작된 날']]) {
    s.scheduleView = day.slice(0,7);
    s.scheduleDate = day;
    assert.ok(schedulePanel().includes(label));
  }
  s.scheduleView = date.slice(0,7);
  s.scheduleDate = date;
  const panel = schedulePanel();
  for (const text of ['노동절 대체공휴일', '뉴캣슬 CK', '보존할 메모', '직접 기록', '1전 1승 0패']) {
    assert.ok(panel.includes(text), text);
  }
  assert.deepEqual(s.schedules, initial);
});
