from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
import json
ROOT = Path(__file__).resolve().parents[1]
class Page(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path, self.ids, self.links, self.h1, self.cards = path, [], [], 0, 0
        self.meta, self.canonicals, self.structured = {}, [], []
        self.in_json, self.json_text = False, ''
        self.feed(path.read_text(encoding='utf-8-sig'))
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        assert not any(key.startswith('on') for key in a), f'Inline event handler: {self.path}'
        if tag == 'meta': self.meta[a.get('name') or a.get('property')] = a.get('content', '')
        if tag == 'link' and a.get('rel') == 'canonical': self.canonicals.append(a['href'])
        if tag == 'script' and a.get('type') == 'application/ld+json':
            self.in_json, self.json_text = True, ''
        if 'id' in a: self.ids.append(a['id'])
        if tag == 'h1': self.h1 += 1
        if tag == 'article' and 'service-card' in a.get('class',''): self.cards += 1
        if tag in ('a','link') and 'href' in a: self.links.append(a['href'])
        if tag in ('img','script') and 'src' in a: self.links.append(a['src'])
        if tag == 'img':
            assert a.get('alt'), f'Missing alt: {self.path}'
            assert a.get('width') and a.get('height'), f'Missing image dimensions: {self.path}'
    def handle_data(self, data):
        if self.in_json: self.json_text += data
    def handle_endtag(self, tag):
        if tag == 'script' and self.in_json:
            self.structured.append(json.loads(self.json_text))
            self.in_json = False
pages = {p.name: Page(p) for p in ROOT.glob('*.html')}
for name, page in pages.items():
    assert page.h1 == 1, f'{name}: expected one H1'
    assert len(page.ids) == len(set(page.ids)), f'{name}: duplicate IDs'
    assert len(page.canonicals) == 1, f'{name}: canonical missing or duplicated'
    assert page.meta['og:url'] == page.canonicals[0]
    assert 100 <= len(page.meta['description']) <= 180
    assert page.meta['twitter:card'] == 'summary_large_image'
    cover = ROOT / urlsplit(page.meta['og:image']).path.lstrip('/')
    assert cover.exists(), f'{name}: missing share image'
    graph = page.structured[0]['@graph']
    assert any(node['@type'] == 'Organization' for node in graph)
    catalog = next(node for node in graph if node['@type'] == 'OfferCatalog')
    assert len(catalog['itemListElement']) == 8
    if name == 'contact.html': assert any(node['@type'] == 'BreadcrumbList' for node in graph)
    for link in page.links:
        u = urlsplit(link)
        if u.scheme or u.netloc: continue
        target = ROOT / unquote(u.path) if u.path else page.path
        assert target.exists(), f'{name}: missing {link}'
        if u.fragment:
            assert u.fragment in pages[target.name].ids, f'{name}: missing anchor {link}'
assert pages['index.html'].cards == 8
home = (ROOT/'index.html').read_text(encoding='utf-8')
assert '<section id="business-vision"' in home
assert '<details class="business-vision"' not in home
assert 'vision-plus' not in home
assert home.count('class="vision-rank-marker"') == 5
contact = (ROOT/'contact.html').read_text(encoding='utf-8')
assert contact.count('<option value=') == 11
assert 'handleNotify' not in (ROOT/'index.html').read_text(encoding='utf-8')
assert len(json.loads((ROOT/'inquiry-categories.json').read_text(encoding='utf-8'))) == 10
print('PASS: links, anchors, image dimensions/alt text, H1s, eight services, form categories, canonicals, social metadata and structured data')
