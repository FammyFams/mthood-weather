import { decodeEntities } from '../model/lib/text.ts';

/** One dated post from a resort's news page. */
export type NewsItem = { title: string; summary: string | null; date: string | null; url: string };

/** The feed Timberline's own news page loads. Meadows has no current news page: its blog stopped in 2023. */
export const NEWS_URL = 'https://timberlinelodge.com/list-json/?c=2868';
export const NEWS_PAGE = 'https://timberlinelodge.com/news-updates/';
const ORIGIN = 'https://timberlinelodge.com';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "November 27, 2026" as "2026-11-27". By hand, because phones differ in the dates they can read. */
function postDate(text: unknown): string | null {
  const m = typeof text === 'string' ? text.trim().match(/^([a-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})$/i) : null;
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].toLowerCase());
  const at = new Date(Date.UTC(Number(m[3]), month, Number(m[2])));
  return month >= 0 && at.getUTCMonth() === month ? at.toISOString().slice(0, 10) : null;
}

const plain = (value: unknown) => (typeof value === 'string' ? decodeEntities(value).trim() : '');

/** The posts in the feed's order. One without a title, or with a link that leaves the resort's site, is skipped. */
export function parseNews(input: unknown): NewsItem[] {
  const feed = input as { status?: unknown; items?: unknown } | null;
  if (feed?.status !== 'success' || !Array.isArray(feed.items)) throw new Error('Not a news feed');
  return (feed.items as (Record<string, unknown> | null)[]).flatMap(item => {
    const title = plain(item?.title);
    const path = item?.url;
    if (!title || typeof path !== 'string' || !/^\/(?!\/)/.test(path)) return [];
    return [{ title, summary: plain(item?.text) || null, date: postDate(item?.eyebrow), url: ORIGIN + path }];
  });
}
