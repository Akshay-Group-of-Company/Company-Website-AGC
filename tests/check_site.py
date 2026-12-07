from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
import json
ROOT = Path(__file__).resolve().parents[1]
class Page(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path, self.ids, self.links, self.h1, self.cards = path, [], [], 0, 0
        self.feed(path.read_text(encoding='utf-8-sig'))
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a: self.ids.append(a['id'])
        if tag == 'h1': self.h1 += 1
        if tag == 'article' and 'service-card' in a.get('class',''): self.cards += 1
        if tag in ('a','link') and 'href' in a: self.links.append(a['href'])
        if tag in ('img','script') and 'src' in a: self.links.append(a['src'])
        if tag == 'img': assert a.get('alt'), f'Missing alt: {self.path}'
pages = {p.name: Page(p) for p in ROOT.glob('*.html')}
for name, page in pages.items():
    assert page.h1 == 1, f'{name}: expected one H1'
    assert len(page.ids) == len(set(page.ids)), f'{name}: duplicate IDs'
    for link in page.links:
        u = urlsplit(link)
        if u.scheme or u.netloc: continue
        target = ROOT / unquote(u.path) if u.path else page.path
        assert target.exists(), f'{name}: missing {link}'
        if u.fragment:
            assert u.fragment in pages[target.name].ids, f'{name}: missing anchor {link}'
assert pages['index.html'].cards == 8
contact = (ROOT/'contact.html').read_text(encoding='utf-8')
assert contact.count('<option value=') == 11
assert 'handleNotify' not in (ROOT/'index.html').read_text(encoding='utf-8')
assert len(json.loads((ROOT/'inquiry-categories.json').read_text(encoding='utf-8'))) == 10
print('PASS: local links, anchors, image alt text, unique IDs, H1s, eight service cards, ten categories, no fake waitlist')
