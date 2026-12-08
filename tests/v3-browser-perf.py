"""Measure live Chromium Canvas frame intervals on three seed-42 fixtures."""

import argparse
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import mean
from threading import Thread

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
FIXTURES = [('grid', 1568, 864, 'black'), ('fracture', 269, 2320, 'black'),
            ('synthesis', 7750, -7226, 'red')]
DIRECTIONS = ('Right', 'Down', 'Right', 'Up', 'Right', 'Down', 'Left', 'Up',
              'Right', 'Right', 'Up', 'Left')


class QuietServer(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def profile(browser, url, fixture, seconds):
    name, x, y, kind = fixture
    saved = {
        'schemaVersion': 3, 'worldGenVersion': 3,
        'world': {'x': x, 'y': y, 'seed': 42, 'kind': kind, 'worldGenVersion': 3,
                  'sound': False, 'music': False, 'haptic': False, 'tutorial': True},
    }
    with browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2) as context:
        page = context.new_page()
        page.route('https://telegram.org/js/telegram-web-app.js',
                   lambda route: route.fulfill(status=200, body=''))
        page.add_init_script('localStorage.setItem("two-squares-infinity-v3", ' +
                             json.dumps(json.dumps(saved)) + ')')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        page.click('#play')
        page.locator('#hud').wait_for()
        page.wait_for_timeout(600)
        page.evaluate('''() => {
          const frames = [];
          window.qaFrames = frames;
          let last;
          const frame = timestamp => {
            if (last !== undefined) frames.push(timestamp - last);
            last = timestamp;
            if (window.qaFrames) requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        }''')
        elapsed = 0
        while elapsed < seconds * 1000:
            direction = DIRECTIONS[(elapsed // 890) % len(DIRECTIONS)]
            duration = min(890, seconds * 1000 - elapsed)
            key = 'Arrow' + direction
            page.keyboard.down(key)
            try:
                page.wait_for_timeout(duration)
            finally:
                page.keyboard.up(key)
            elapsed += duration
        result = page.evaluate('''() => {
          const frames = window.qaFrames;
          window.qaFrames = null;
          const raw = localStorage.getItem('two-squares-infinity-v3');
          return {frames, bytes:new TextEncoder().encode(raw).length,
            distance:JSON.parse(raw).world.distance, heap:performance.memory?.usedJSHeapSize};
        }''')
        assert not errors, errors
        assert result['distance'] > 0
        frames = sorted(result['frames'])
        print(json.dumps({
            'case': name, 'frames': len(frames), 'fpsFromRAF': round(1000 / mean(frames), 2),
            'p95IntervalMs': round(frames[int(.95 * len(frames)) - 1], 2),
            'maxIntervalMs': round(max(frames), 2), 'saveBytes': result['bytes'],
            'heapMiB': round(result['heap'] / 1024**2, 1) if result['heap'] else None,
            'distance': round(result['distance']),
        }), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chromium', help='Use a system Chromium instead of the Playwright browser')
    parser.add_argument('--seconds', type=int, default=11, help='Run time per fixture')
    parser.add_argument('--area', choices=[case[0] for case in FIXTURES])
    args = parser.parse_args()
    if args.seconds < 3:
        parser.error('--seconds must be at least 3')
    handler = partial(QuietServer, directory=ROOT)
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(
                    executable_path=args.chromium, args=['--enable-precise-memory-info'])
                print(f'Chromium {browser.version}, 390 × 844, DPR 2, {args.seconds} s per case', flush=True)
                url = f'http://127.0.0.1:{server.server_port}/'
                for fixture in FIXTURES:
                    if args.area is None or fixture[0] == args.area:
                        profile(browser, url, fixture, args.seconds)
                browser.close()
        finally:
            server.shutdown()


if __name__ == '__main__':
    main()
