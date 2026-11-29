import type { Stargazer, StarSeries } from "../model.ts";

export interface StarPage {
  at: string | null;
  login: string;
}

/**
 * 古い順に並ぶ stargazer ページから累積推移を標本抽出する。
 * fetchPage(n) は n ページ目(1 始まり)の配列を返す。
 */
export async function sampleStars(
  fetchPage: (n: number) => Promise<StarPage[]>,
  total: number,
  perPage: number,
  maxPages: number,
  recentLimit: number,
): Promise<StarSeries> {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const want = new Set<number>([1, pages]);
  const extra = Math.max(0, maxPages - want.size);
  for (let i = 1; i <= extra; i++) want.add(Math.max(1, Math.min(pages, Math.round(1 + ((pages - 1) * i) / (extra + 1)))));
  const got = new Map<number, StarPage[]>();
  let failed = 0;
  let firstErr: unknown;
  await Promise.all(
    [...want].map(async (p) => {
      try {
        got.set(p, await fetchPage(p));
      } catch (e) {
        failed++;
        firstErr ??= e;
      }
    }),
  );
  if (!got.size) throw firstErr;
  const points: { date: string; count: number }[] = [];
  for (const p of [...got.keys()].sort((a, b) => a - b)) {
    const items = got.get(p)!;
    items.forEach((it, i) => {
      if (!it.at) return;
      // ページ全体を使えるときは全点、標本ページは先頭・末尾のみ
      if (pages <= 1 || i === 0 || i === items.length - 1) points.push({ date: it.at, count: (p - 1) * perPage + i + 1 });
    });
  }
  let recentItems: StarPage[] = got.get(pages) ?? [];
  const prev = got.get(pages - 1);
  if (prev && recentItems.length < recentLimit) recentItems = [...prev, ...recentItems];
  const recent: Stargazer[] = recentItems
    .slice()
    .reverse()
    .slice(0, recentLimit)
    .map((s) => ({ login: s.login, at: s.at }));
  const sampled = pages > 1;
  return { total, points, recent, sampled, note: failed ? "一部のページを取得できず、推移は概算です" : undefined };
}
