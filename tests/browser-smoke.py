"""Read-only UI regression checks against an isolated, locally served app."""
import asyncio
import functools
import http.server
import json
from pathlib import Path
import threading

from playwright.async_api import async_playwright
from party_scoreboard import check_party_scoreboard
from manual_workspace import check_viewport as check_manual_viewport

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "test-results" / "browser-smoke"
VIEWPORTS = [
    ("desktop", 1440, 900, False),
    ("laptop", 1024, 768, False),
    ("short-desktop", 1280, 600, False),
    ("desktop-breakpoint", 961, 800, False),
    ("tablet-breakpoint", 960, 800, True),
    ("tablet-landscape", 1180, 820, True),
    ("tablet-portrait", 820, 1180, True),
    ("phone", 390, 844, True),
]


async def check_screen_mode(browser, origin, label, width, height):
    context = await browser.new_context(viewport={"width": width, "height": height},
                                        is_mobile=True, has_touch=True)
    async def route(request):
        if request.request.url.startswith(origin):
            await request.continue_()
        else:
            await request.abort()
    await context.route("**/*", route)
    page = await context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    async def tap_visual(locator, scroll=True):
        # Renders replace the header, and WebKit can report a zero viewport
        # scale during that transition. Reacquire a visible target before tap.
        for attempt in range(5):
            await locator.wait_for(state='visible')
            if scroll:
                await locator.evaluate("el => el.scrollIntoView({block:'center',inline:'center',behavior:'instant'})")
            await page.wait_for_timeout(100)
            point = await locator.evaluate('''el => {
              const r=el.getBoundingClientRect(),v=visualViewport;
              if(!el.isConnected || !r.width || !r.height || !v.scale)return null;
              const x=(r.left+r.width/2-v.offsetLeft)*v.scale;
              const y=(r.top+r.height/2-v.offsetTop)*v.scale;
              return x>0 && y>0 ? {x,y} : null;
            }''')
            if point:
                await page.touchscreen.tap(point['x'], point['y'])
                return point
        raise AssertionError('Mobile tap target did not stabilize')
    try:
        await page.goto(origin, wait_until='networkidle')
        # Startup deliberately schedules a player DB render after 1.2 seconds
        # on WebKit. Network-idle alone precedes that render.
        await page.wait_for_function("window.HARINA_MASTER_SYNC_STATUS?.status==='ok'")
        assert await page.locator('html').get_attribute('data-screen-mode') == 'mobile'
        if width<=760: await page.locator('[data-workspace-panel=edit]').click()
        await page.locator('#schedule-title').fill('화면 전환 중 작성 내용')
        await page.locator('.workspace-utilities').evaluate('(el)=>el.open=true')
        await page.locator('.screen-mode-controls [data-screen-mode="pc"]').click()
        await page.wait_for_function("matchMedia('(min-width:1200px)').matches")
        assert await page.locator('#schedule-title').input_value() == '화면 전환 중 작성 내용'
        assert await page.evaluate("visualViewport.scale") > 0
        assert await page.evaluate("document.documentElement.scrollWidth") >= 1280
        assert 'maximum-scale' not in await page.locator('meta[name="viewport"]').get_attribute('content')
        columns = await page.locator('.schedule-main-layout').evaluate("el => getComputedStyle(el).gridTemplateColumns.split(' ').length")
        assert columns == 2, columns
        # Mobile pans the visual viewport inside the wide layout viewport;
        # window.scrollTo only moves the latter and cannot simulate a swipe.
        geometry = await page.evaluate('({visual:visualViewport.width, layout:document.documentElement.clientWidth, scale:visualViewport.scale})')
        # WebKit may initially fit the desktop viewport to the phone; zoom
        # remains unrestricted, while Chromium keeps initial-scale=1.
        assert geometry['layout'] >= geometry['visual'] - 1, geometry
        if browser.browser_type.name == 'chromium':
            session = await context.new_cdp_session(page)
            await session.send('Input.dispatchTouchEvent', {
                'type':'touchStart','touchPoints':[{'x':340,'y':80}]})
            for x in [300,260,220,180,140,100,60]:
                await session.send('Input.dispatchTouchEvent', {
                    'type':'touchMove','touchPoints':[{'x':x,'y':80}]})
                await page.wait_for_timeout(40)
            await session.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
            await page.wait_for_timeout(200)
            assert await page.evaluate('scrollX + visualViewport.offsetLeft') > 0, geometry
            await session.detach()
        await page.screenshot(path=str(OUTPUT / f'{label}-pc-panned.png'))
        back_geometry = await page.locator('.screen-mode-return').evaluate('''el => {
          const r=el.getBoundingClientRect(),v=visualViewport;
          return {visible:r.left>=v.offsetLeft && r.right<=v.offsetLeft+v.width &&
            r.top>=v.offsetTop && r.bottom<=v.offsetTop+v.height,
            left:r.left,top:r.top,visualWidth:v.width,visualHeight:v.height};
        }''')
        assert back_geometry['visible'], back_geometry
        await tap_visual(page.locator('.screen-mode-return'), scroll=False)
        await page.wait_for_function("document.documentElement.dataset.screenMode==='mobile'")
        assert await page.locator('#schedule-title').input_value() == '화면 전환 중 작성 내용'
        await page.locator('.workspace-utilities').evaluate('(el)=>el.open=true')
        await page.locator('.screen-mode-controls [data-screen-mode="pc"]').click()
        await page.reload(wait_until='networkidle')
        await page.wait_for_function("window.HARINA_MASTER_SYNC_STATUS?.status==='ok'")
        assert await page.locator('html').get_attribute('data-screen-mode') == 'pc'
        assert await page.evaluate("matchMedia('(min-width:1200px)').matches")
        for tab_name in await page.locator('.app-tabs [data-tab]').evaluate_all('els => els.map(el => el.dataset.tab)'):
            tab = page.locator(f'.app-tabs [data-tab="{tab_name}"]')
            point = await tap_visual(tab)
            await page.wait_for_function("name => document.querySelector('.app-tabs [data-tab=\"'+name+'\"]')?.classList.contains('active')", arg=tab_name, timeout=5000)
            assert 'active' in (await tab.get_attribute('class') or ''), (tab_name, point)
            assert await page.locator('.screen-mode-controls').count() == 1
            assert await page.locator('.screen-mode-controls [data-screen-mode="pc"]').get_attribute('aria-pressed') == 'true'
        # Return from the final tab using the always-visible control.
        await page.locator('.app-tabs [data-tab="schedule"]').evaluate('el => el.click()')
        await tap_visual(page.locator('.screen-mode-return'), scroll=False)
        await page.wait_for_function("document.documentElement.dataset.screenMode==='mobile'")
        await page.reload(wait_until='networkidle')
        await page.wait_for_function("window.HARINA_MASTER_SYNC_STATUS?.status==='ok'")
        assert await page.locator('html').get_attribute('data-screen-mode') == 'mobile'
        assert await page.evaluate('document.documentElement.scrollWidth') <= width + 1
        assert await page.locator('.screen-mode-return').is_hidden()
        await page.screenshot(path=str(OUTPUT / f'{label}-mobile-restored.png'), full_page=True)
        # A saved PC preference must never alter the broadcast-only viewport.
        await page.evaluate("localStorage.setItem('dorang.screenMode.v1','pc')")
        await page.goto(origin + '?broadcast=1', wait_until='networkidle')
        assert await page.locator('html').get_attribute('data-screen-mode') is None
        assert await page.locator('.screen-mode-controls').count() == 0
        assert not errors, errors
        return {"screenMode": label, "pcColumns": columns, "persistence": True, "pageErrors": errors}
    except Exception:
        await page.screenshot(path=str(OUTPUT / f'{label}-mode-failure.png'), full_page=True)
        raise
    finally:
        await context.close()


async def check_compact_broadcast(browser, origin, width, height):
    context = await browser.new_context(viewport={"width": width, "height": height})
    # Isolated five-game set with completed, current, and waiting states.
    await context.add_init_script("""(() => {
      if (location.origin === 'null') return;
      const matches=Array.from({length:5},(_,i)=>({
        id:'game-'+i,set:1,a:'a'+i,b:'b'+i,map:'실피드',
        winner:i<2?'A':null
      }));
      localStorage.setItem('star-match-manager-v1',JSON.stringify({
        title:'6회차 아이렌즈',mode:'CK',teamA:'도랑팀',teamB:'너거팀',
        playersA:matches.map((_,i)=>({id:'a'+i,name:'도재욱'+i,race:'P'})),
        playersB:matches.map((_,i)=>({id:'b'+i,name:'박성균'+i,race:'T'})),
        matches,setGames:[5],setModes:['normal'],aces:[],activeTab:'match',
        broadcast:{bg:'dark',size:'480x270'}
      }));
    })()""")
    page = await context.new_page()
    try:
        await page.goto(origin + '?broadcast=1', wait_until='networkidle')
        assert await page.locator('.broadcast-set-row').count() == 5
        assert await page.locator('.broadcast-set-row i').all_text_contents() == [
            '도랑팀 승','도랑팀 승','진행 중','대기','대기']
        boxes = await page.locator('.broadcast-set-row').evaluate_all("""rows => rows.map(row => {
          const box=row.getBoundingClientRect();
          const children=[...row.children].map(el=>el.getBoundingClientRect());
          return {top:box.top,bottom:box.bottom,left:box.left,right:box.right,
            columnsFit:children.every(c=>c.left>=box.left-1&&c.right<=box.right+1)};
        })""")
        assert all(b['columnsFit'] for b in boxes), boxes
        assert boxes[0]['top'] < boxes[-1]['top'], boxes
        assert boxes[-1]['bottom'] <= height + 1, boxes
        assert await page.evaluate("document.documentElement.scrollWidth") <= width + 1
        await page.screenshot(path=str(OUTPUT / f'broadcast-{width}x{height}.png'))
    finally:
        await context.close()


async def check_prediction_participant_scroll(browser, origin, screen_mode):
    """A long prediction roster stays reachable by ordinary wheel scrolling."""
    context = await browser.new_context(viewport={"width": 1440, "height": 900})
    await context.add_init_script("""(() => {
      const mode = __SCREEN_MODE__;
      if (mode) localStorage.setItem('dorang.screenMode.v1', mode);
      localStorage.setItem('starPredictionManager_v31', JSON.stringify({
        tournament:'스크롤 점검', participants:Array.from({length:80},(_,i)=>`참가자 ${i+1}`),
        matches:[{id:'scroll-match',p1:'선수 A',p2:'선수 B',picks:{},locked:false,winner:null}],
        current:0,version:32
      }));
    })()""".replace('__SCREEN_MODE__', json.dumps(screen_mode)))
    async def route(request):
        if request.request.url.startswith(origin):
            await request.continue_()
        else:
            await request.abort()
    await context.route("**/*", route)
    page = await context.new_page()
    try:
        await page.goto(origin, wait_until="networkidle")
        await page.locator('[data-tab="prediction"]').click()
        await page.wait_for_function("document.querySelector('[data-prediction-native-host]')?.shadowRoot?.querySelectorAll('.pred').length===80")
        last = page.locator('.prediction-native-host .pred').last
        assert '참가자 80' in await last.inner_text()
        await page.mouse.move(600, 500)
        await page.mouse.wheel(0, 12000)
        await page.wait_for_timeout(150)
        box = await last.bounding_box()
        assert box and 0 <= box['y'] and box['y'] + box['height'] <= 901, (screen_mode, box)
        await page.get_by_role('button', name='참가자', exact=True).click()
        dialog = page.locator('.prediction-native-host .dialog')
        assert '참가자 80' in await dialog.locator('textarea').input_value()
        assert await dialog.get_by_role('button', name='저장').is_visible()
    finally:
        await context.close()


async def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}/'
    results = []
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch()
            try:
                await check_prediction_participant_scroll(browser, origin, None)
                await check_prediction_participant_scroll(browser, origin, 'pc')

                for popup_width,popup_height in [(320,180),(480,270)]:
                    await check_compact_broadcast(browser, origin, popup_width, popup_height)
                results.append(await check_screen_mode(browser, origin, 'phone-chromium', 390, 844))
                for viewport in VIEWPORTS:
                    results.append(await check_manual_viewport(browser, origin, *viewport))
                    print(json.dumps(results[-1], ensure_ascii=False), flush=True)
            finally:
                await browser.close()
            # Check the complete app on Safari's engine too, not just a phone-
            # sized Chromium viewport or the isolated tier-link fixture.
            browser = await playwright.webkit.launch()
            try:
                results.append(await check_screen_mode(browser, origin, 'iphone-webkit', 390, 844))
                results.append(await check_screen_mode(browser, origin, 'ipad-webkit', 820, 1180))
                for viewport in [
                    ('iphone-webkit', 390, 844, True),
                    ('ipad-webkit', 1180, 820, True),
                ]:
                    results.append(await check_manual_viewport(browser, origin, *viewport))
                    print(json.dumps(results[-1], ensure_ascii=False), flush=True)
            finally:
                await browser.close()
    finally:
        server.shutdown()
        (OUTPUT / 'results.json').write_text(json.dumps(results, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    asyncio.run(main())

