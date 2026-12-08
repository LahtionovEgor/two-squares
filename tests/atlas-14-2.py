"""Capture live Canvas for all 24 regions, both heroes. Requires Playwright Chromium.
Run from the repository root: python tests/atlas-14-2.py --out /tmp/atlas-14-2
"""
import argparse
import json
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
KEY = 'two-squares-infinity-v3'
def run(out):
    out.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            with browser.new_context(viewport={'width':390,'height':844}, device_scale_factor=2) as context:
                page = context.new_page()
                page.route('https://telegram.org/js/telegram-web-app.js', lambda r:r.fulfill(status=200,content_type='text/javascript',body=''))
                errors = []
                page.on('pageerror', lambda e:errors.append(str(e)))
                url = f'http://127.0.0.1:{server.server_port}/'
                page.goto(url)
                locations = page.evaluate("""() => {
                    const seen = new Map(), W=V3World, S=V3Simulation;
                    for(let y=-24;y<=24;y++)for(let x=-24;x<=24;x++){
                      const c=W.chunk(x,y,0);
                      if(seen.has(c.z)||c.portal)continue;
                      for(const [u,v] of [[192,192],[160,160],[96,192],[192,96],[224,224]]){
                        const pos={x:x*W.CHUNK+u,y:y*W.CHUNK+v};
                        if(W.area(pos.x,pos.y,0)!==c.z)continue;
                        const s=S.create({...pos,seed:0,time:.5});
                        if(Math.hypot(s.x-pos.x,s.y-pos.y)>1||!S.isSafe(s,s))continue;
                        seen.set(c.z,{...pos,z:c.z,name:W.names[c.z]});break;
                      }
                    }
                    return [...seen.values()].sort((a,b)=>a.z-b.z);
                }""")
                assert len(locations)==24, locations
                for loc in locations:
                    for kind in ('red','black'):
                        page.evaluate("""([key,loc,kind])=>localStorage.setItem(key,JSON.stringify({
                          schemaVersion:3,worldGenVersion:4,mode:'world',world:{...loc,seed:0,kind,time:.5,total:20,tutorial:true,sound:false,music:false,haptic:false}
                        }))""",[KEY,loc,kind])
                        page.reload()
                        page.locator('#play').click()
                        page.locator('#hud').wait_for()
                        page.wait_for_timeout(240)
                        page.screenshot(path=out / f"{loc['z']+1:02d}-{kind}.png")
                assert not errors, errors
                (out/'locations.json').write_text(json.dumps(locations,ensure_ascii=False,indent=2),encoding='utf-8')
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--out',type=Path,required=True)
    run(parser.parse_args().out)
