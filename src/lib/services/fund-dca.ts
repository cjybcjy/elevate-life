import { prisma } from '@/lib/prisma';
import { fetchWithAntiCrawl, type AntiCrawlFetchOptions } from './price/anti-crawl';

type FundPosition = {
  id: string;
  quantity: string;
  cost: string;
  pending: string;
};

// Each purchase receives shares rounded to two decimals. Unpublished purchase
// dates keep their full cash value until an exact-date NAV is available.
export async function getFundPositions(userId: string) {
  const rows = await prisma.$queryRaw<FundPosition[]>`
    SELECT a.id,
      COALESCE(SUM(ROUND(t.amount / n.price, 2)), 0)::text AS quantity,
      COALESCE(SUM(t.amount), 0)::text AS cost,
      COALESCE(SUM(t.amount) FILTER (WHERE n.price IS NULL), 0)::text AS pending
    FROM "Asset" a
    LEFT JOIN "Transaction" t ON t.to_account_id = a.id AND t.user_id = a.user_id
      AND t.currency = a.currency
    LEFT JOIN "FundNav" n ON n.code = a.stock_code AND n.nav_date = t.occurred_at::date
    WHERE a.user_id = ${userId} AND a.valuation_method = 'fund_dca'
    GROUP BY a.id
  `;
  return new Map(rows.map(row => [row.id, row]));
}

export async function fillMissingFundNavs(code: string, latestDate: string, options?: AntiCrawlFetchOptions) {
  const [range] = await prisma.$queryRaw<{ first: string | null; last: string | null }[]>`
    SELECT min(t.occurred_at::date)::text AS first, max(t.occurred_at::date)::text AS last
    FROM "Asset" a JOIN "Transaction" t ON t.to_account_id = a.id AND t.user_id = a.user_id
    LEFT JOIN "FundNav" n ON n.code = a.stock_code AND n.nav_date = t.occurred_at::date
    WHERE a.valuation_method = 'fund_dca' AND a.stock_code = ${code}
      AND t.currency = a.currency
      AND t.occurred_at::date <= ${latestDate}::date AND n.price IS NULL
  `;
  const { first, last } = range;
  if (!first || !last) return;

  const params = new URLSearchParams({
    fundCode: code, startDate: first, endDate: last, pageSize: '20',
  });
  for (let page = 1; ; page++) {
    params.set('pageIndex', String(page));
    const response = await fetchWithAntiCrawl(
      `https://api.fund.eastmoney.com/f10/lsjz?${params}`,
      'https://fundf10.eastmoney.com/', options,
    );
    if (!response.ok) throw new Error(`无法更新基金 ${code} 的历史净值`);
    const result = JSON.parse(response.text);
    const rows: { FSRQ: string; DWJZ: string }[] = result.Data?.LSJZList;
    if (result.ErrCode !== 0 || !Array.isArray(rows) || !Number.isInteger(result.TotalCount)
      || !rows.every(row => /^\d{4}-\d{2}-\d{2}$/.test(row.FSRQ)
        && row.FSRQ >= first && row.FSRQ <= last && Number.isFinite(Number(row.DWJZ)) && Number(row.DWJZ) > 0)) {
      throw new Error(`基金 ${code} 的历史净值格式异常`);
    }
    if (rows.length) {
      await prisma.fundNav.createMany({
        data: rows.map(row => ({ code, navDate: new Date(row.FSRQ), price: row.DWJZ })),
        skipDuplicates: true,
      });
    }
    if (!rows.length || page * 20 >= result.TotalCount) return;
  }
}
