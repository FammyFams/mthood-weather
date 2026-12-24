import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseNews } from './news.ts';

const item = (over = {}) => ({ url: '/news-updates/cyber-sale/', title: 'Cyber Sale &amp; More', eyebrow: 'November 27, 2026', text: ' Four days. ', imageUrl: '/x.webp', ...over });
const feed = (...items: unknown[]) => ({ status: 'success', totalPages: 1, items });

test('reads a post', () => assert.deepEqual(parseNews(feed(item())), [{ title: 'Cyber Sale & More', summary: 'Four days.', date: '2026-11-27', url: 'https://timberlinelodge.com/news-updates/cyber-sale/' }]));
test('dates', () => {
  const date = (eyebrow: unknown) => parseNews(feed(item({ eyebrow })))[0]!.date;
  assert.equal(date('March 5, 2026'), '2026-03-05');
  assert.equal(date('Sept 1, 2026'), '2026-09-01');
  assert.equal(date('Mountain News'), null);
  assert.equal(date('February 31, 2026'), null);
  assert.equal(date(undefined), null);
});
test('a post without a summary is kept', () => {
  assert.equal(parseNews(feed(item({ text: '' })))[0]!.summary, null);
  assert.equal(parseNews(feed(item({ text: undefined })))[0]!.summary, null);
});
test('a post without a title or with an outside address is left out', () => {
  assert.deepEqual(parseNews(feed(item({ title: ' ' }), item({ url: '//evil.example/x' }), item({ url: 'javascript:alert(1)' }), item({ url: null }), null, 'x')), []);
});
test('keeps the order', () => assert.deepEqual(parseNews(feed(item({ title: 'B' }), item({ title: 'A' }))).map(n => n.title), ['B', 'A']));
test('anything else is refused', () => {
  for (const bad of [null, 'x', {}, { status: 'error', items: [] }, { status: 'success' }]) assert.throws(() => parseNews(bad), /Not a news feed/);
});
