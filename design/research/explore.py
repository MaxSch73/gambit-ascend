# Screenshots des Bestands (Single-Page-App), nicht Teil von src/. Aufruf: python explore.py (vite preview auf :4190)
from playwright.sync_api import sync_playwright

VP = {'desktop': {'width': 1440, 'height': 900}, 'mobil': {'width': 375, 'height': 812}}
URL = 'http://localhost:4190/?net=local'
OVERLAP = """(()=>{const b=[...document.querySelectorAll('button.primary')].find(x=>x.textContent.includes('Partie starten'));
const r=b.getBoundingClientRect();const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
return (e===b?'frei':e.className+'|'+e.tagName)+' y='+Math.round(r.y)+' vh='+innerHeight})()"""

with sync_playwright() as p:
    b = p.chromium.launch()
    for name, vp in VP.items():
        ctx = b.new_context(viewport=vp, device_scale_factor=1, has_touch=(name == 'mobil'), is_mobile=(name == 'mobil'))
        pg = ctx.new_page()
        pg.goto(URL); pg.wait_for_timeout(1200)
        pg.screenshot(path=f'bestand/app/01-start-{name}.png')
        pg.screenshot(path=f'bestand/app/01-start-{name}-voll.png', full_page=True)
        pg.get_by_text('Gegen den Computer').first.click(); pg.wait_for_timeout(900)
        pg.screenshot(path=f'bestand/app/02-botwahl-{name}.png')
        pg.screenshot(path=f'bestand/app/02-botwahl-{name}-voll.png', full_page=True)
        print(name, 'Startbutton:', pg.evaluate(OVERLAP))
        pg.locator('button.primary', has_text='Partie starten').dispatch_event('click'); pg.wait_for_timeout(2500)
        pg.screenshot(path=f'bestand/app/03-partie-{name}.png')
        pg.screenshot(path=f'bestand/app/03-partie-{name}-voll.png', full_page=True)
        pg.get_by_role('button', name='Aufgeben').click(); pg.wait_for_timeout(700)
        pg.get_by_role('button', name='Wirklich aufgeben?').click(); pg.wait_for_timeout(1200); pg.screenshot(path=f'bestand/app/04-ende-{name}.png'); pg.screenshot(path=f'bestand/app/04-ende-{name}-voll.png', full_page=True)
        print(name, [x.inner_text()[:25].replace('\n', '|') for x in pg.query_selector_all('button')][-8:])
        ctx.close()
    b.close()
