import { fetchWithAntiCrawl, type AntiCrawlFetchOptions } from '../anti-crawl';

export async function fetchCnFundPrice(code: string, options?: AntiCrawlFetchOptions) {
  if (!/^\d{6}$/.test(code)) throw new Error('场外基金代码必须是 6 位数字');

  const { ok, text } = await fetchWithAntiCrawl(
    `https://hq.sinajs.cn/list=f_${code}`,
    'https://finance.sina.com.cn/',
    { ...options, encoding: 'gb18030' },
  );
  const quote = text.match(/^var hq_str_f_(\d{6})="([^"]*)";/m);
  const [name, unitNav, , , navDate] = quote?.[2].split(',') ?? [];
  const price = Number(unitNav);

  if (!ok || quote?.[1] !== code || !name || !Number.isFinite(price) || price <= 0
    || !/^\d{4}-\d{2}-\d{2}$/.test(navDate ?? '')) {
    throw new Error(`未取得基金 ${code} 的单位净值`);
  }

  return { code, name, price, navDate, market: 'cn_fund', currency: 'CNY', source: 'sina-fund-nav' };
}
