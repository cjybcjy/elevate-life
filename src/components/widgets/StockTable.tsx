'use client';

import { type FormEvent, useState } from 'react';
import { updateAsset } from '@/lib/actions/assets';
import { useRouter } from 'next/navigation';
import { useSWRConfig } from 'swr';
import SerenityAnalysisPanel, { type SerenityAnalysisMessage } from '@/components/widgets/SerenityAnalysisPanel';
import {
  DEFAULT_FINANCE_AI_CONFIG,
  FINANCE_AI_CONFIG_STORAGE_KEY,
  FINANCE_AI_PROVIDER_PRESETS,
  hasCompleteFinanceAiConfig,
  type FinanceAiConfig,
} from '@/lib/finance-ai';
import type { SerenityStockSnapshot } from '@/lib/serenity-stock-ai';
import {
  DEFAULT_STOCK_CURRENCY,
  getStockUnitCost,
  summarizeStockHoldings,
  type StockForexRates,
  type StockSummaryAsset,
} from '@/lib/stock-summary';

const marketLabel: Record<string, string> = { cn: 'A股', hk: '港股', us: '美股' };
const currencySymbol: Record<string, string> = { CNY: '¥', USD: '$', HKD: 'HK$', JPY: 'JP¥' };

const fmt = (val: number, cur?: string | null) => {
  const c = cur || DEFAULT_STOCK_CURRENCY;
  return `${currencySymbol[c] || c}${Math.abs(val).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

type Stock = StockSummaryAsset;

function CostCell({ stock }: { stock: Stock }) {
  const c = stock.priceCurrency || stock.currency || DEFAULT_STOCK_CURRENCY;
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);

  const qty = stock.quantity || 0;
  const cup = getStockUnitCost(stock);
  const cost = cup * qty;

  async function save() {
    const num = parseFloat(value);
    if (isNaN(num) || num <= 0) return;
    setSaving(true);
    const result = await updateAsset(stock.id, { costUnitPrice: value });
    setSaving(false);
    if (!result.success) return;
    setEditing(false);
    await mutate('assets');
    router.refresh();
  }

  if (editing) {
    return (
      <td className="py-2 px-3 text-right">
        <div className="inline-flex items-center gap-1">
          <input
            type="text"
            inputMode="decimal"
            value={value}
            onChange={e => setValue(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
            className="w-24 rounded-md bg-ledger-bg border border-ledger-accent px-2 py-1 text-xs text-[var(--color-text-primary)] focus:outline-none"
            autoFocus
          />
          <button onClick={save} disabled={saving} className="text-xs text-green-400 hover:text-green-300 shrink-0">
            {saving ? '...' : '✓'}
          </button>
          <button onClick={() => setEditing(false)} className="text-xs text-ledger-muted hover:text-[var(--color-text-primary)] shrink-0">✕</button>
        </div>
      </td>
    );
  }

  return (
    <td
      className="py-2 px-3 text-right text-ledger-muted cursor-pointer hover:text-[var(--color-text-primary)] hover:bg-ledger-bg/50 transition-colors"
      onClick={() => { setValue(cup > 0 ? cup.toString() : ''); setEditing(true); }}
      title="点击修改成本价"
    >
      {cup > 0 ? (
        <div>
          <div>{fmt(cost, c)}</div>
          <div className="text-xs text-ledger-muted/60">单价 {fmt(cup, c)}</div>
        </div>
      ) : (
        <span className="text-xs text-ledger-muted/50">点击设置成本</span>
      )}
    </td>
  );
}

function readStoredAiConfig(): FinanceAiConfig {
  if (typeof window === 'undefined') return DEFAULT_FINANCE_AI_CONFIG;

  try {
    const raw = localStorage.getItem(FINANCE_AI_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_FINANCE_AI_CONFIG;
    const parsed = JSON.parse(raw) as Partial<FinanceAiConfig>;

    return {
      provider: parsed.provider || DEFAULT_FINANCE_AI_CONFIG.provider,
      endpoint: parsed.endpoint || DEFAULT_FINANCE_AI_CONFIG.endpoint,
      apiKey: parsed.apiKey || '',
      model: parsed.model || DEFAULT_FINANCE_AI_CONFIG.model,
    };
  } catch {
    return DEFAULT_FINANCE_AI_CONFIG;
  }
}

export default function StockTable({
  stocks,
  forexRates,
  pricesStale = false,
}: {
  stocks: Stock[];
  forexRates?: StockForexRates;
  pricesStale?: boolean;
}) {
  const {
    marketStocks,
    holdings,
    totalValueCny,
    totalCostCny,
    totalPnlCny,
    totalPnlRate,
    idleCashCny,
    accountTotalCny,
    toCny,
  } = summarizeStockHoldings(stocks, forexRates);

  const [aiConfig, setAiConfig] = useState<FinanceAiConfig>(() => readStoredAiConfig());
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessages, setAiMessages] = useState<SerenityAnalysisMessage[]>([]);
  const [aiDraft, setAiDraft] = useState('');
  const [aiStatus, setAiStatus] = useState('');

  const aiProviderLabel = FINANCE_AI_PROVIDER_PRESETS[aiConfig.provider as keyof typeof FINANCE_AI_PROVIDER_PRESETS]?.label ?? '自定义模型';

  function buildSerenitySnapshot(): SerenityStockSnapshot {
    return {
      currentDate: new Date().toISOString().slice(0, 10),
      totalValueCny,
      totalCostCny,
      totalPnlCny,
      totalPnlRate: totalCostCny > 0 ? totalPnlRate : null,
      accountTotalCny,
      idleCashCny,
      pricesStale,
      holdings,
    };
  }

  async function analyzeHoldings() {
    if (aiLoading) return;

    const latestConfig = readStoredAiConfig();
    setAiConfig(latestConfig);
    setAiOpen(true);

    if (!hasCompleteFinanceAiConfig(latestConfig)) {
      setAiMessages([]);
      setAiStatus('请先在右下角 AI 助手里保存 API 配置');
      return;
    }

    setAiStatus('');
    setAiLoading(true);

    try {
      const response = await fetch('/api/serenity-stock-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: latestConfig, snapshot: buildSerenitySnapshot() }),
      });
      const result = await response.json().catch(() => ({ success: false, error: 'AI 请求失败' }));

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'AI 请求失败');
      }

      setAiMessages([{ role: 'assistant', content: result.content }]);
      setAiDraft('');
    } catch (error) {
      setAiStatus(error instanceof Error ? error.message : 'AI 请求失败');
    } finally {
      setAiLoading(false);
    }
  }

  async function askFollowUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = aiDraft.trim();
    if (!question || aiLoading) return;

    const latestConfig = readStoredAiConfig();
    setAiConfig(latestConfig);

    if (!hasCompleteFinanceAiConfig(latestConfig)) {
      setAiStatus('请先在右下角 AI 助手里保存 API 配置');
      return;
    }

    const history = aiMessages;
    const nextMessages: SerenityAnalysisMessage[] = [...history, { role: 'user', content: question }];

    setAiMessages(nextMessages);
    setAiDraft('');
    setAiStatus('');
    setAiLoading(true);

    try {
      const response = await fetch('/api/serenity-stock-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: latestConfig,
          snapshot: buildSerenitySnapshot(),
          question,
          messages: history,
        }),
      });
      const result = await response.json().catch(() => ({ success: false, error: 'AI 请求失败' }));

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'AI 请求失败');
      }

      setAiMessages([...nextMessages, { role: 'assistant', content: result.content }]);
    } catch (error) {
      setAiStatus(error instanceof Error ? error.message : 'AI 请求失败');
    } finally {
      setAiLoading(false);
    }
  }

  if (marketStocks.length === 0) {
    return <div className="py-8 text-center text-ledger-muted">暂无股票持仓，请在资产管理中添加股票资产并填写代码和市场</div>;
  }

  return (
    <div>
      {/* Title bar with account total when unquoted stock cash exists in DB */}
      {accountTotalCny !== null && (
        <div className="flex items-center mb-2">
          <span className="text-sm text-ledger-muted">
            账户总额 <span className="text-[var(--color-text-primary)] font-bold text-base">{fmt(accountTotalCny, 'CNY')}</span>
          </span>
        </div>
      )}
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-3 text-sm flex-wrap">
          <span className="text-ledger-muted">
            本金 <span className="text-[var(--color-text-primary)] font-medium">{fmt(totalCostCny, 'CNY')}</span>
          </span>
          <span className="text-ledger-muted/30">|</span>
          <span className="text-ledger-muted">市值 <span className="text-ledger-success font-medium">{fmt(totalValueCny, 'CNY')}</span></span>
          {idleCashCny !== null && (
            <>
              <span className="text-ledger-muted/30">|</span>
              <span className="text-ledger-muted">
                闲置现金 <span className="text-[var(--color-text-primary)] font-medium">{fmt(idleCashCny, 'CNY')}</span>
              </span>
            </>
          )}
          <span className="text-ledger-muted/30">|</span>
          <span className="text-ledger-muted">浮动盈亏 <span className={`font-medium ${totalPnlCny >= 0 ? 'text-green-400' : 'text-red-400'}`}>{totalPnlCny >= 0 ? '+' : ''}{fmt(totalPnlCny, 'CNY')} ({totalPnlRate >= 0 ? '+' : ''}{totalPnlRate.toFixed(2)}%)</span></span>
        </div>
        <button
          type="button"
          onClick={analyzeHoldings}
          disabled={aiLoading}
          className="btn btn-outline btn-sm shrink-0"
          aria-label="用 Serenity AI 分析股票持仓"
        >
          {aiLoading ? '分析中...' : aiMessages.length > 0 ? '重新分析' : 'Serenity AI 分析'}
        </button>
      </div>
      {aiOpen && (
        <SerenityAnalysisPanel
          providerLabel={aiProviderLabel}
          messages={aiMessages}
          status={aiStatus}
          loading={aiLoading}
          draft={aiDraft}
          onDraftChange={setAiDraft}
          onSubmit={askFollowUp}
          onClose={() => setAiOpen(false)}
        />
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-ledger-primary/10 text-ledger-muted">
              <th className="text-left py-2 px-3">名称</th>
              <th className="text-left py-2 px-3">市场</th>
              <th className="text-left py-2 px-3">代码</th>
              <th className="text-right py-2 px-3">数量</th>
              <th className="text-right py-2 px-3">现价</th>
              <th className="text-right py-2 px-3">市值</th>
              <th className="text-right py-2 px-3">本金</th>
              <th className="text-right py-2 px-3">盈亏</th>
            </tr>
          </thead>
          <tbody>
            {marketStocks.map((s) => {
              const value = parseFloat(s.currentValue || s.balance || '0');
              const qty = s.quantity || 0;
              const cup = getStockUnitCost(s);
              const cost = cup * qty;
              const pnl = value - cost;
              const pnlRate = cost > 0 ? (pnl / cost) * 100 : 0;
              const market = s.market || 'cn';
              const priceCurrency = s.priceCurrency || s.currency || DEFAULT_STOCK_CURRENCY;
              return (
                <tr key={s.id} className="border-b border-ledger-primary/5 hover:bg-ledger-bg/30">
                  <td className="py-2 px-3 text-[var(--color-text-primary)]">{s.name}</td>
                  <td className="py-2 px-3"><span className="text-xs px-1.5 py-0.5 rounded bg-ledger-bg text-ledger-muted">{marketLabel[market] || market}</span></td>
                  <td className="py-2 px-3 text-ledger-muted font-mono">{s.stockCode || '-'}</td>
                  <td className="py-2 px-3 text-right text-[var(--color-text-primary)]">{qty || '-'}</td>
                  <td className="py-2 px-3 text-right text-[var(--color-text-primary)]">{s.unitPrice ? fmt(s.unitPrice, priceCurrency) : '-'}</td>
                  <td className="py-2 px-3 text-right text-[var(--color-text-primary)] font-medium">
                    {fmt(value, priceCurrency)}
                    {priceCurrency !== 'CNY' && (
                      <div className="text-xs text-ledger-muted">≈ ¥{toCny(value, priceCurrency).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</div>
                    )}
                  </td>
                  <CostCell stock={s} />
                  <td className="py-2 px-3 text-right">
                    {cost > 0 ? (
                      <div>
                        <span className={pnl >= 0 ? 'text-green-400' : 'text-red-400'}>
                          {pnl >= 0 ? '+' : ''}{fmt(pnl, priceCurrency)} ({pnlRate >= 0 ? '+' : ''}{pnlRate.toFixed(1)}%)
                        </span>
                        {priceCurrency !== 'CNY' && (
                          <div className="text-xs text-ledger-muted">≈ ¥{toCny(pnl, priceCurrency).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-ledger-muted/50 text-xs">需设置成本</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
