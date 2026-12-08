"""Optional Playwright checks: python tests/v3-browser.test.py [--screenshots /tmp/v3]."""

import argparse
import functools
import math
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
KEY = 'two-squares-infinity-v3'
VIEWPORTS = [(320, 568), (390, 844), (768, 1024), (1440, 900), (844, 390)]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def browser_page(context):
    page = context.new_page()
    page.set_default_timeout(7000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda response: errors.append(f'{response.status} {response.url}')
            if response.status >= 400 else None)
    page.route('https://telegram.org/js/telegram-web-app.js',
               lambda route: route.fulfill(status=200, content_type='text/javascript', body=''))
    return page, errors


def save(page):
    return page.evaluate('key => JSON.parse(localStorage.getItem(key))', KEY)


def screenshot(page, directory, name):
    if directory:
        page.screenshot(path=directory / f'{name}.png')


def hold_key(page, key, ms):
    page.keyboard.down(key)
    try:
        page.wait_for_timeout(ms)
    finally:
        page.keyboard.up(key)


def smoke(browser, url, directory):
    for width, height in VIEWPORTS:
        touch = width <= 844
        with browser.new_context(viewport={'width': width, 'height': height}, has_touch=touch,
                                 reduced_motion='reduce' if width == 320 else 'no-preference') as context:
            page, errors = browser_page(context)

            def press(selector):
                target = page.locator(selector)
                target.tap() if touch else target.click()

            page.goto(url)
            build = page.locator('.version').inner_text()
            press('#chooseBlack')
            press('#settingsOpen')
            for setting in ('sound', 'music', 'haptic', 'effects'):
                before = save(page)['world'][setting]
                press(f'#{setting}')
                assert save(page)['world'][setting] is not before, setting
            press('#settingsBack')
            press('#play')
            page.locator('#hud').wait_for()
            assert page.locator('#metric').inner_text() == 'ЭНЕРГИЯ'
            assert page.locator('#energyDots i').count() == 10
            canvas = page.locator('#scene').bounding_box()
            assert canvas == {'x': 0, 'y': 0, 'width': width, 'height': height}, canvas
            assert page.locator('#pauseBtn').bounding_box()['x'] < width / 2
            assert page.locator('#energyCard').bounding_box()['x'] > width / 2

            initial_x = save(page)['world']['x']
            hold_key(page, 'ArrowRight', 580)
            press('#pauseBtn')
            after_x = save(page)['world']['x']
            assert after_x > initial_x + 8, (initial_x, after_x, errors)
            press('#statsOpen')
            assert '/24' in page.locator('#statsText').inner_text()
            press('#galleryOpen')
            page.locator('#galleryCanvas').wait_for()
            press('#galleryBack')
            press('#statsBack')
            press('#resume')
            page.locator('#pause').wait_for(state='hidden')

            if touch:
                cdp = context.new_cdp_session(page)
                x, y = width / 2, height * .60
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x - 80, 'y': y}]})
                page.wait_for_timeout(650)
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                press('#pauseBtn')
                assert save(page)['world']['x'] < after_x - 8
            else:
                press('#pauseBtn')

            total = save(page)['world']['total']
            page.reload()
            assert page.locator('#chooseBlack').get_attribute('aria-pressed') == 'true'
            assert 'продолжить' in page.locator('#play').inner_text().lower()
            press('#play')
            page.locator('#hud').wait_for()
            assert int(page.locator('#value').inner_text()) >= total
            screenshot(page, directory, f'world-{width}x{height}')
            assert not errors, errors
            print(f'PASS {build} {width}×{height}: input, settings, statistics, gallery, pause and reload')


def locations(page):
    return page.evaluate('''() => {
      const result = {};
      for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) {
        const type = V3World.macroType(x, y, 0);
        if (type === 4 && !result.grid) {
          const plan = V3World.gridPlan(x, y, 0);
          result.grid = { start: plan.pockets[0], end: plan.pockets[1],
            phase: plan.gatePhase, period: plan.gatePeriod };
        }
        if (type === 8 && !result.fracture) {
          const throat = V3World.fracturePlan(x, y, 0).chokes[0];
          result.fracture = { start: throat.escapes[0], end: throat.escapes[1],
            phase: throat.phase, period: throat.length };
        }
      }
      for (let y = -34; y <= 34; y += 4) for (let x = -34; x <= 34; x += 4) {
        const portal = V3World.chunk(x, y, 0).portal;
        if (!portal || result[portal.mode]) continue;
        const world = V3Simulation.create({ x: portal.x - 115, y: portal.y, tutorial: true });
        const approach = Array.from({ length: 26 }, (_, i) => ({x: portal.x - 250 + i * 10, y: portal.y}));
        if (approach.every(point => V3Simulation.isSafe(world, point, false))) result[portal.mode] = portal;
      }
      return result;
    }''')


def open_fixture(page, position, modes=None):
    # Stage in sessionStorage so pagehide cannot replace the fixture before the new boot.
    written = page.evaluate('''([world, modes]) => V3Save.write({
      setItem: (key, raw) => sessionStorage.setItem('v3-test-fixture', raw)
    }, {
      world: { kind: 'black', sound: false, music: false, haptic: false,
        effects: true, tutorial: true, seed: 0, ...world }, modes: modes || {}
    })''', [position, modes])
    assert written, position
    page.reload()
    page.click('#play')
    world = save(page)['world']
    assert (world['x'], world['y']) == (position['x'], position['y']), world
    page.locator('#hud').wait_for()


def wall_retreat(browser, url):
    for device in ('touch', 'mouse', 'keyboard'):
        viewport = {'width': 390, 'height': 844}
        with browser.new_context(viewport=viewport, has_touch=device == 'touch') as context:
            page, errors = browser_page(context)
            install_fixture_staging(page)
            page.goto(url)
            session = context.new_cdp_session(page)

            def touch(event, x=None):
                points = [] if x is None else [{'x': x, 'y': 420}]
                session.send('Input.dispatchTouchEvent', {'type': event, 'touchPoints': points})

            for hero in ('red', 'black'):
                open_fixture(page, {'x': 1480, 'y': 500, 'kind': hero})
                # Observe the square without pausing or clearing live input.
                page.evaluate('''() => {
                  const step = V3Simulation.step;
                  V3Simulation.step = (world, dt, direction) => {
                    const result = step(world, dt, direction);
                    window.wallProbe = world.x;
                    return result;
                  };
                }''')
                if device == 'touch':
                    touch('touchStart', 45)
                    touch('touchMove', 320)
                else:
                    page.mouse.move(45, 420)
                    page.mouse.down()
                    page.mouse.move(320, 420)
                try:
                    page.wait_for_function('window.wallProbe > 1514')
                    if device == 'touch':
                        touch('touchMove', 245)
                    elif device == 'mouse':
                        page.mouse.move(245, 420)
                    else:
                        page.keyboard.down('ArrowLeft')
                    page.wait_for_function('window.wallProbe < 1498', timeout=1500)
                finally:
                    if device == 'touch':
                        touch('touchEnd')
                    else:
                        page.mouse.up()
                    if device == 'keyboard':
                        page.keyboard.up('ArrowLeft')
                print(f'PASS grid wall retreat: {hero}, {device}')
            assert not errors, errors


def current_position(page):
    page.click('#pauseBtn')
    position = save(page)['world']
    page.click('#resume')
    return position['x'], position['y']


def passages(page, cases, directory):
    for name, closed, closed_ms, open_ms in (('grid', 3.49, 400, 700), ('fracture', 4.30, 590, 1750)):
        case = cases[name]
        start, end = case['start'], case['end']
        middle = (start['x'] + end['x']) / 2
        for label, phase, duration in (('closed', closed, closed_ms), ('open', .08, open_ms)):
            open_fixture(page, {**start, 'time': (phase - case['phase']) % case['period']})
            screenshot(page, directory, f'{name}-{label}')
            hold_key(page, 'ArrowRight', duration)
            x, y = current_position(page)
            if label == 'closed':
                assert start['x'] - 60 < x < middle - 6, (name, x, y, middle)
            else:
                assert x > middle + 12, (name, x, y, middle)
            print(f'PASS {name} {label}: x={x:.2f} at gate x={middle:.2f}')

    case = cases['grid']
    start = case['start']
    middle = (start['x'] + case['end']['x']) / 2
    phase = (3.60 - case['phase']) % case['period']
    for hero in ('red', 'black'):
        open_fixture(page, {**start, 'kind': hero, 'time': phase})
        hold_key(page, 'ArrowRight', 2800)
        x, y = current_position(page)
        assert x > middle + 12 and abs(y - start['y']) < 6, (hero, x, y, start)
        print(f'PASS grid gate reopening under continuous input: {hero}, x={x:.2f}, y={y:.2f}')


def portal_cycles(page, cases, directory):
    for mode, label, checkpoint, metric, minimum in (
        ('speed', 'СКОРОСТЬ', {'score': 9, 'rowIndex': 9, 'lives': 3}, 'score', 9),
        ('proun', 'ПРОУН', {'level': 2, 'completed': 1, 'hit': [True, False, True]}, 'completed', 1),
    ):
        portal = cases[mode]
        x, y = portal['x'], portal['y']
        open_fixture(page, {'x': x - 105, 'y': y, 'total': 33, 'energy': 6}, {mode: checkpoint})
        screenshot(page, directory, f'portal-{mode}')
        hold_key(page, 'ArrowLeft', 260)
        assert current_position(page)[0] < x - 105
        assert page.locator('#metric').inner_text() == 'ЭНЕРГИЯ'
        for cycle in range(2):
            page.keyboard.down('ArrowRight')
            try:
                page.wait_for_function("label => document.querySelector('#metric').textContent.startsWith(label)", arg=label)
            finally:
                page.keyboard.up('ArrowRight')
            assert save(page)['mode'] == mode
            page.click('#pauseBtn')
            if cycle == 0:
                frozen = save(page)
                image = page.locator('#scene').evaluate('canvas => canvas.toDataURL()')
                page.wait_for_timeout(250)
                assert save(page) == frozen
                assert page.locator('#scene').evaluate('canvas => canvas.toDataURL()') == image
                page.reload()
                page.click('#play')
                assert page.locator('#metric').inner_text().startswith(label)
                page.click('#pauseBtn')
            active_portal = save(page)['portal']
            assert active_portal[metric] >= minimum
            if mode == 'proun':
                assert active_portal['hit'] == checkpoint['hit']
            page.click('#returnWorld')
            page.wait_for_function("document.querySelector('#metric').textContent === 'ЭНЕРГИЯ'")
            returned = current_position(page)
            assert math.hypot(returned[0] - x, returned[1] - y) >= 105
            assert save(page)['world']['total'] >= 33
            if cycle == 0:
                # Go just outside the field; nearby geometry can steer the square farther out.
                for _ in range(6):
                    hold_key(page, 'ArrowLeft', 150)
                    page.wait_for_timeout(140)
                    if current_position(page)[0] < x - 195:
                        break
                page.wait_for_timeout(2050)
                outside = current_position(page)
                assert outside[0] < x - 195 and abs(outside[1] - y) < 14, (mode, outside, portal)
        print(f'PASS {mode}: retreat, two entries and returns, pause/reload and checkpoint retained')


def install_fixture_staging(page):
    page.add_init_script('''(() => {
      const fixture = sessionStorage.getItem('v3-test-fixture');
      if (!fixture) return;
      localStorage.setItem('two-squares-infinity-v3', fixture);
      sessionStorage.removeItem('v3-test-fixture');
    })()''')


def webapp_lifecycle(browser, url, portal):
    with browser.new_context(viewport={'width': 390, 'height': 844}) as context:
        page, errors = browser_page(context)
        install_fixture_staging(page)
        page.add_init_script('''(() => {
          const events = new Map(), noop = () => {};
          const sdk = {
            initData: 'fixture', platform: 'android', isActive: true,
            safeAreaInset: {top: 20, bottom: 10}, contentSafeAreaInset: {top: 15},
            ready: noop, expand: noop, setHeaderColor: noop, setBackgroundColor: noop,
            disableVerticalSwipes: noop, requestFullscreen: noop, lockOrientation: noop,
            BackButton: {show: noop, hide: noop, onClick: fn => events.set('back',fn)},
            onEvent: (name,fn) => events.set(name,fn),
          };
          window.Telegram = {WebApp: sdk};
          window.qaWebappEvent = name => {
            if (name === 'deactivated') sdk.isActive = false;
            if (name === 'activated') sdk.isActive = true;
            events.get(name)?.();
          };
        })()''')
        page.goto(url)
        open_fixture(page, {'x': portal['x'] - 56, 'y': portal['y'], 'total': 33, 'energy': 6})
        assert page.locator('#exit').bounding_box()['y'] >= 47
        page.evaluate("qaWebappEvent('back')")
        assert page.locator('#pause').is_visible()
        page.click('#resume')
        page.evaluate('''() => {
          const advance = V3BlackHole.advance;
          V3BlackHole.advance = (state,dt) => {
            const done = advance(state,dt);
            window.qaTransition = {type:state.type,time:state.time};
            return done;
          };
        }''')
        page.keyboard.down('ArrowRight')
        try:
            page.wait_for_function("window.qaTransition?.type === 'enter'")
        finally:
            page.keyboard.up('ArrowRight')
        page.evaluate("qaWebappEvent('deactivated')")
        frozen = page.evaluate('window.qaTransition')
        page.wait_for_timeout(350)
        assert page.evaluate('window.qaTransition') == frozen
        page.evaluate("qaWebappEvent('activated')")
        assert page.locator('#pause').is_visible()
        saved = save(page)
        assert saved['mode'] == 'world'
        assert math.hypot(saved['world']['x'] - portal['x'], saved['world']['y'] - portal['y']) >= 110
        page.reload()
        page.click('#play')
        assert page.locator('#metric').inner_text() == 'ЭНЕРГИЯ'
        assert int(page.locator('#value').inner_text()) >= 33
        assert not errors, errors
        print('PASS mocked WebApp: safe areas, BackButton, freeze during entry, resume and atomic reload')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chromium', help='Use a system Chromium instead of the Playwright browser')
    parser.add_argument('--screenshots', type=Path, help='Directory for screenshots')
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    handler = functools.partial(QuietHandler, directory=ROOT)
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}/'
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=args.chromium)
                print(f'Chromium {browser.version}')
                smoke(browser, url, args.screenshots)
                wall_retreat(browser, url)
                with browser.new_context(viewport={'width': 390, 'height': 844}) as context:
                    page, errors = browser_page(context)
                    install_fixture_staging(page)
                    page.goto(url)
                    cases = locations(page)
                    passages(page, cases, args.screenshots)
                    portal_cycles(page, cases, args.screenshots)
                    assert not errors, errors
                webapp_lifecycle(browser, url, cases['speed'])
                browser.close()
        finally:
            server.shutdown()


if __name__ == '__main__':
    main()
