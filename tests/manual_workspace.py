"""Browser regressions for the manually written journal and professional workspace."""
import asyncio
import functools
import http.server
import json
import os
from pathlib import Path
import threading
from playwright.async_api import async_playwright
from party_scoreboard import check_party_scoreboard

ROOT=Path(__file__).resolve().parents[1]
OUTPUT=ROOT/'test-results'/'schedule-play-smoke'
KEY='my-starlog-dorang-v1'
DAY='2026-12-31'

async def check_2027_holidays(page, mobile):
    # The fixture clock is on 2026-12-31. Use the actual month and day controls.
    await page.locator('.backup-details').evaluate('el => el.open = false')
    await page.locator('[data-act="schedule-today"]').click()
    next_month = page.locator('[data-act="schedule-next"]')
    for _ in range(5):
        await next_month.click()
    for month, days in [
        ('05', [('01', '노동절'), ('03', '노동절 대체공휴일')]),
        ('06', [('06', '현충일'), ('07', None)]),
        ('07', [('17', '제헌절'), ('19', '제헌절 대체공휴일')]),
    ]:
        if month != '05':
            await next_month.click()
        for day, name in days:
            date = f'2027-{month}-{day}'
            cell = page.locator(f'.calendar-day[data-date="{date}"]')
            labels = [name] if name else []
            assert await cell.locator('.calendar-holiday').all_text_contents() == labels, date
            await cell.click()
            detail = page.locator('.schedule-detail')
            assert await detail.is_visible(), date
            assert await detail.locator('.holiday-detail b').all_text_contents() == labels, date
            if mobile:
                await page.locator('[data-workspace-panel="calendar"]').click()
            classes = (await cell.get_attribute('class')).split()
            assert 'selected' in classes and ('holiday' in classes) == bool(name), date
            colors = await cell.locator('.calendar-number,.calendar-holiday').evaluate_all(
                'els => els.map(el => getComputedStyle(el).webkitTextFillColor || getComputedStyle(el).color)')
            # The 14th is a regular weekday in each of these three months.
            plain = page.locator(f'.calendar-day[data-date="2027-{month}-14"] .calendar-number')
            normal = await plain.evaluate('el => getComputedStyle(el).webkitTextFillColor || getComputedStyle(el).color')
            if name:
                assert len(colors) == 2 and colors[0] == colors[1] != normal, (date, colors)
            else:
                assert colors == [normal], (date, colors)

def journal():
    row={'id':'manual-one','date':DAY,'type':'스폰','opponent':'직접 상대','race':'Z','myRace':'P','map':'투혼','result':'W','build':'더블','enemyBuild':'12앞','memo':'직접 쓴 복기 메모','tags':'정찰','star':True}
    return {'version':1,'matches':[row,{**row,'id':'manual-two','opponent':'두번째 상대','result':'L','race':'T','type':'래더','memo':'다른 경기 메모'},
        {**row,'id':'automatic-old','opponent':'숨겨야 할 자동 상대','source':'eloboard','memo':'원본 보존 메모'}],
        'trash':[], 'settings':{'name':'최도랑','race':'P','maps':['투혼'],'builds':['더블']},'lastBackup':None}

async def check_viewport(browser,origin,label,width,height,touch):
    OUTPUT.mkdir(parents=True,exist_ok=True)
    ctx=await browser.new_context(viewport={'width':width,'height':height},has_touch=touch,is_mobile=touch,
        locale='ko-KR',timezone_id='Asia/Seoul',service_workers='block',accept_downloads=True)
    requests=[];errors=[]
    async def route(req):
        requests.append(req.request.url)
        if req.request.url.startswith(origin): await req.continue_()
        else: await req.abort()
    await ctx.route('**/*',route)
    raw=json.dumps(journal(),ensure_ascii=False)
    main={'title':'기록 QA','mode':'CK','playersA':[],'playersB':[],'matches':[],'setGames':[1],
        'schedules':[{'id':'fixture','date':DAY,'title':'연말 기록 정리','time':'20:00','type':'etc','note':'보존할 일정'}],
        'scheduleDate':DAY,'scheduleView':DAY[:7]}
    await ctx.add_init_script("""(() => {
      const OriginalDate=Date,time=OriginalDate.parse('2026-12-31T01:00:00Z');
      window.Date=class extends OriginalDate{constructor(...args){super(...(args.length?args:[time]))}static now(){return time}};
      if(!localStorage.getItem('my-starlog-dorang-v1'))localStorage.setItem('my-starlog-dorang-v1',__JOURNAL__);
      if(!localStorage.getItem('star-match-manager-v1'))localStorage.setItem('star-match-manager-v1',__MAIN__);
    })();""".replace('__JOURNAL__',json.dumps(raw)).replace('__MAIN__',json.dumps(json.dumps(main,ensure_ascii=False))))
    page=await ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda dialog:asyncio.create_task(dialog.accept()))
    try:
        await page.goto(origin,wait_until='networkidle')
        await page.wait_for_selector('.workspace-overview')
        assert await page.locator('[data-tab="tier"],[data-tab="tiers"],[data-starlog-tier]').count()==0
        assert await page.locator('script[src*="tier-board"],link[href*="tier-board"],script[src*="elo-public"]').count()==0
        assert await page.locator('.workspace-overview article').count()==3
        assert '2경기' in await page.locator('.workspace-overview article').nth(0).text_content()
        assert '2' in await page.locator('.workspace-overview article').nth(1).inner_text()
        day=page.locator('[data-date="2026-12-31"][data-act="schedule-date"]')
        assert '2전 1승 1패' in await day.inner_text()
        assert '자동 상대' not in await page.locator('.schedule-view').inner_text()
        fit=await page.evaluate('''() => ({height:innerHeight,doc:document.documentElement.scrollHeight,backup:document.querySelector('.backup-details').getBoundingClientRect().bottom,calendar:document.querySelector('.calendar').getBoundingClientRect().bottom})''')
        assert fit['doc']<=fit['height']+1,fit
        assert fit['backup']<=fit['height']+1 and fit['calendar']<=fit['height']+1,fit
        bounds=await page.locator('.calendar-day').last.evaluate('(el)=>({bottom:el.getBoundingClientRect().bottom,limit:el.closest(".calendar").getBoundingClientRect().bottom})')
        assert bounds['bottom']<=bounds['limit']+1,bounds
        if width<=760: await page.locator('[data-workspace-panel=edit]').click()
        size=await page.evaluate('''() => {const h=document.querySelector('#app>.head').getBoundingClientRect();return {w:innerWidth,scroll:document.documentElement.scrollWidth,headTop:h.top,left:h.left,right:h.right}}''')
        assert size['scroll']<=size['w']+1,size
        assert size['left']>=-1 and size['right']<=size['w']+1,size
        assert size['headTop']>=0,size
        header_height=await page.locator('#app>.head').evaluate('(el)=>el.getBoundingClientRect().height')
        assert header_height<=55,header_height
        assert await page.locator('#schedule-title').is_visible()
        await page.locator('#schedule-title').fill('입력 중인 일정 유지')
        await page.evaluate("window.dispatchEvent(new Event('dorang:schedule-play-updated'))")
        assert await page.locator('#schedule-title').input_value()=='입력 중인 일정 유지'
        if width<=760: await page.locator('[data-workspace-panel=detail]').click()
        label_heights=await page.locator('.spawn-race-card span').evaluate_all('nodes=>nodes.map(node=>node.getBoundingClientRect().height)')
        assert all(height<30 for height in label_heights),label_heights
        race_colors=await page.locator('.spawn-race-card').evaluate_all("nodes=>nodes.map(n=>({text:getComputedStyle(n.querySelector('b')).color,background:getComputedStyle(n).backgroundColor}))")
        import re
        def luminance(rgb):
            values=[int(v)/255 for v in re.findall(r'\d+',rgb)[:3]]
            values=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in values]
            return sum(v*w for v,w in zip(values,[.2126,.7152,.0722]))
        for colors in race_colors:
            light,dark=sorted([luminance(colors['text']),luminance(colors['background'])],reverse=True)
            assert (light+.05)/(dark+.05)>=4.5,colors
        if width<=760:
            await page.screenshot(path=str(OUTPUT/f'{label}-detail.png'),full_page=True)
            await page.locator('[data-workspace-panel=calendar]').click()
        await page.screenshot(path=str(OUTPUT/f'{label}-schedule.png'),full_page=True)
        await page.locator('[data-journal-new]').click()
        frame=page.frame_locator('[data-spwn-native-host] iframe')
        await frame.locator('#editor[open]').wait_for()
        assert await frame.locator('script[src*="elo-public"],[data-elo-refresh],#recordSyncStatus').count()==0
        form=frame.locator('#matchForm')
        await form.locator('[name="opponent"]').fill('새로 쓴 상대')
        await form.locator('[name="map"]').fill('투혼')
        await form.locator('[name="result"]').select_option('W')
        await form.locator('[name="memo"]').fill('새 경기 복기 내용')
        await form.locator('button[type="submit"]').click()
        await frame.locator('#editor[open]').wait_for(state='hidden')
        await frame.locator('#nav a[href="#records"]').click()
        await frame.locator('#resultCount').filter(has_text='3경기').wait_for()
        assert await frame.locator('[data-manual-record]').count()==3
        assert '숨겨야 할 자동 상대' not in await frame.locator('#records').inner_text()
        await frame.locator('#nav a[href="#home"]').click()
        await frame.locator('.metrics').wait_for()
        assert await frame.locator('.metrics .metric').count()==4
        assert '3경기' in await frame.locator('.metrics .metric').first.inner_text()
        assert await frame.locator('.race-summary-card').count()==3
        race_fit=await frame.locator('.race-summary-card').last.evaluate('(el)=>({bottom:el.getBoundingClientRect().bottom,limit:el.closest(".race-summary").getBoundingClientRect().bottom})')
        assert race_fit['bottom']<=race_fit['limit']+1,race_fit
        journal_fit=await frame.locator('html').evaluate('(el)=>({height:innerHeight,doc:el.scrollHeight})')
        assert journal_fit['doc']<=journal_fit['height']+1,journal_fit
        journal_bottom=await frame.locator('.home-statistics').evaluate('(el)=>el.getBoundingClientRect().bottom')
        assert journal_bottom<=journal_fit['height']+1,(journal_fit,journal_bottom)
        await page.screenshot(path=str(OUTPUT/f'{label}-journal.png'),full_page=True)
        await page.locator('[data-tab="schedule"]').click()
        assert '3전 2승 1패' in await page.locator('[data-date="2026-12-31"][data-act="schedule-date"]').inner_text()
        await page.locator('[data-open-search]').click()
        await page.locator('[data-integrated-search-input]').fill('직접 쓴 복기 메모')
        await page.locator('[data-search-result]').filter(has_text='직접 상대').wait_for()
        assert await page.locator('[data-search-result]').count()==1
        await page.locator('[data-search-result]').click()
        await frame.locator('#records.active [data-manual-record="manual-one"]').wait_for()
        assert await frame.locator('#records [data-manual-record]').count()==3
        await frame.locator('[data-manual-record="manual-one"] button[onclick="removeMatch(\'manual-one\')"]').click()
        await frame.locator('#resultCount').filter(has_text='2경기').wait_for()
        saved=await page.evaluate("JSON.parse(localStorage.getItem('my-starlog-dorang-v1'))")
        assert any(row['id']=='manual-one' for row in saved['trash'])
        automatic=next(row for row in saved['matches'] if row['id']=='automatic-old')
        assert automatic==journal()['matches'][2],automatic
        await frame.locator('#nav a[href="#settings"]').click()
        await frame.locator('button[onclick="recover(\'manual-one\')"]').click()
        saved=await page.evaluate("JSON.parse(localStorage.getItem('my-starlog-dorang-v1'))")
        assert any(row['id']=='manual-one' for row in saved['matches'])
        # Unrelated tools still mount, including the prediction module and scoreboard.
        await page.locator('[data-tab="prediction"]').click()
        await page.locator('[data-prediction-native-host]').locator('button').first.wait_for()
        if width>=1180:
            await check_party_scoreboard(page,width)
        await page.locator('[data-tab="schedule"]').click()
        await page.locator('[data-backup-export]').wait_for(state='attached')
        await page.locator('.backup-details').evaluate('(node)=>node.open=true')
        async with page.expect_download() as pending:
            await page.locator('[data-backup-export]').click()
        backup=await pending.value
        content=json.loads(Path(await backup.path()).read_text())
        data=json.loads(content['data'][KEY])
        assert any(row['id']=='automatic-old' for row in data['matches'])
        assert any(row.get('memo')=='새 경기 복기 내용' for row in data['matches'])
        if label in ('desktop', 'phone', 'iphone-webkit'):
            await check_2027_holidays(page, width <= 760)
        assert not [url for url in requests if '/api/elo/' in url or 'eloboard.' in url or 'api-channel.sooplive' in url],requests
        assert not errors,errors
        return {'label':label,'width':width,'height':height,'manualRecords':3,'eloRequests':0,'errors':errors}
    except Exception:
        await page.screenshot(path=str(OUTPUT/f'{label}-failure.png'),full_page=True)
        print(json.dumps({'failedViewport':label,'geometry':await page.evaluate("() => {const f=document.querySelector('iframe');return {scrollY,docHeight:document.documentElement.scrollHeight,frame:f?f.getBoundingClientRect().toJSON():null,editorActive:document.body.classList.contains('journal-editor-active')}}")}),flush=True)
        raise
    finally:
        await ctx.close()

async def main():
    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*args):pass
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    results=[]
    try:
        async with async_playwright() as p:
            browser=await p.chromium.launch(executable_path=os.environ.get('PLAYWRIGHT_CHROMIUM_EXECUTABLE'))
            try:
                for viewport in [('desktop',1440,900,False),('tablet',1180,820,True),('phone',390,844,True)]:
                    result=await check_viewport(browser,f'http://127.0.0.1:{server.server_port}/',*viewport)
                    results.append(result);print(json.dumps(result,ensure_ascii=False),flush=True)
            finally:await browser.close()
    finally:
        server.shutdown();OUTPUT.mkdir(parents=True,exist_ok=True);(OUTPUT/'results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))

if __name__=='__main__':asyncio.run(main())
