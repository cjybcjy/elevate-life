'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AmountDisplay } from '@/components/common/AmountDisplay';
import { createAsset, updateAsset, deleteAsset } from '@/lib/actions/assets';
import { AssetTable } from './AssetTable';
import { PriceRefresher } from '@/components/widgets/PriceRefresher';
import AccountViewLayer from '@/components/widgets/AccountViewLayer';
import { useAssets } from '@/hooks/useAssets';
import { useTransactions } from '@/hooks/useTransactions';
import { useToast } from '@/components/common/Toast';
import { useSWRConfig } from 'swr';
import {
  buildSpecialAssetGroups,
  parseSpecialAssetBalance,
} from '@/lib/asset-special-groups';
import {
  ASSET_TYPE_GROUPS,
  buildCreateAssetPayload,
  getAssetTypeGroupConfig,
  getDefaultCurrencyForMarket,
  getDefaultMarketForSecurityCategory,
  getSecurityMarketOptions,
  isBrokerCashFormCategory,
  type AssetTypeGroup,
} from '@/lib/asset-form';

type AssetFocus = 'liquidity' | 'prices' | null;

interface AssetRow {
  id: string;
  name: string;
  category?: string | null;
  balance?: string | null;
  currency?: string | null;
  liquidityTier?: string | null;
}

function parseAssetBalance(value: unknown) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

const liquidityTierRank: Record<string, number> = {
  tier1: 0,
  tier2: 1,
  tier3: 2,
  long_term: 2,
  illiquid: 3,
};

const categoryLiquidityRank: Record<string, number> = {
  cash: 0,
  current_deposit: 0,
  fund: 0,
  stock: 1,
  bond: 1,
  gold_paper: 1,
  gold_physical: 1,
  provident_fund: 2,
  pension: 2,
  real_estate: 3,
  vehicle: 3,
  other: 4,
};

const emptyAssets: AssetRow[] = [];

export const assetCurrencyOptions = [
  { value: 'CNY', name: '人民币', symbol: '¥' },
  { value: 'HKD', name: '港币', symbol: 'HK$' },
  { value: 'USD', name: '美元', symbol: '$' },
  { value: 'JPY', name: '日元', symbol: 'JP¥' },
] as const;

export function AssetCurrencySelect({
  value,
  onChange,
}: {
  value?: string;
  onChange?: (value: string) => void;
} = {}) {
  return (
    <div className="min-w-44">
      <label htmlFor="asset-currency" className="mb-1 block text-xs text-ledger-muted">币种</label>
      <select
        id="asset-currency"
        name="currency"
        aria-label="币种"
        {...(value !== undefined
          ? { value, onChange: (event) => onChange?.(event.target.value) }
          : { defaultValue: 'CNY' })}
        className="min-h-11 w-full rounded-md border border-ledger-bg bg-ledger-bg px-3 py-2 text-sm focus:border-ledger-accent focus:outline-none"
      >
        {assetCurrencyOptions.map((currency) => (
          <option key={currency.value} value={currency.value}>
            {currency.name}（{currency.value} {currency.symbol}）
          </option>
        ))}
      </select>
    </div>
  );
}

function getLiquidityRank(asset: AssetRow) {
  if (asset.liquidityTier && asset.liquidityTier in liquidityTierRank) {
    return liquidityTierRank[asset.liquidityTier];
  }
  if (asset.category && asset.category in categoryLiquidityRank) {
    return categoryLiquidityRank[asset.category];
  }
  return categoryLiquidityRank.other;
}

export default function AssetManager() {
  const searchParams = useSearchParams();
  const focusParam = searchParams.get('focus');
  const assetFocus: AssetFocus =
    focusParam === 'liquidity' || focusParam === 'prices'
      ? focusParam
      : null;
  const { data } = useAssets();
  const { data: transactionData } = useTransactions();
  const { mutate } = useSWRConfig();
  const toast = useToast();

  const assets: AssetRow[] = data?.data ?? emptyAssets;
  const sortedAssets = useMemo(() => (
    assets
      .map((asset, index) => ({ asset, index }))
      .sort((a, b) => getLiquidityRank(a.asset) - getLiquidityRank(b.asset) || a.index - b.index)
      .map(({ asset }) => asset)
  ), [assets]);
  const accountTransactions = transactionData?.data ?? [];
  const pricesStale = data?.pricesStale ?? false;

  const optimisticAssets = sortedAssets;
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [assetGroup, setAssetGroup] = useState<AssetTypeGroup>('cash_deposit');
  const [category, setCategory] = useState('current_deposit');
  const [market, setMarket] = useState('cn');
  const [currency, setCurrency] = useState('CNY');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showDepreciation, setShowDepreciation] = useState(false);

  const activeGroupConfig = getAssetTypeGroupConfig(assetGroup);
  const isBrokerCash = assetGroup === 'security' && isBrokerCashFormCategory(category);
  const securityMarketOptions = getSecurityMarketOptions(category);

  function selectAssetGroup(nextGroup: AssetTypeGroup) {
    const config = getAssetTypeGroupConfig(nextGroup);
    setAssetGroup(nextGroup);
    setCategory(config.defaultCategory);
    setShowDepreciation(false);
    setShowAdvanced(false);
    if (nextGroup === 'security') {
      const defaultMarket = getDefaultMarketForSecurityCategory(config.defaultCategory);
      setMarket(defaultMarket);
      setCurrency(getDefaultCurrencyForMarket(defaultMarket));
    } else {
      setCurrency('CNY');
    }
  }

  function handleCategoryChange(nextCategory: string) {
    setCategory(nextCategory);
    if (assetGroup === 'security') {
      if (isBrokerCashFormCategory(nextCategory)) {
        setShowAdvanced(false);
        setCurrency('CNY');
      } else {
        const nextMarket = getDefaultMarketForSecurityCategory(nextCategory);
        setMarket(nextMarket);
        setCurrency(getDefaultCurrencyForMarket(nextMarket));
      }
    }
  }

  function handleMarketChange(nextMarket: string) {
    setMarket(nextMarket);
    setCurrency(getDefaultCurrencyForMarket(nextMarket));
  }

  const tier1Categories = ['cash', 'current_deposit', 'stock'];
  const tier1Assets = optimisticAssets.filter((asset) => tier1Categories.includes(asset.category || ''));
  const tier1Total = tier1Assets.reduce((sum, asset) => sum + parseAssetBalance(asset.balance), 0);
  const marketPricedAssets = optimisticAssets.filter((asset) => (
    asset.category === 'stock' ||
    asset.category === 'fund' ||
    asset.category === 'gold_physical' ||
    asset.category === 'gold_paper'
  ));
  const assetFocusCopy = assetFocus === 'liquidity'
    ? {
        title: '补足一级流动性',
        detail: `当前一级流动性约 ${tier1Total.toLocaleString('zh-CN', { maximumFractionDigits: 0 })} 元，来自 ${tier1Assets.length} 个资金账户。优先新增现金、银行活期，或把可随时取用的资产整理到一级流动性。`,
        cta: '新增流动资金账户',
        href: '#create-form',
      }
    : {
        title: '刷新资产价格',
        detail: pricesStale
          ? `${marketPricedAssets.length} 个股票、基金或黄金资产可能使用了旧价格；先点右上角刷新价格，再检查资产列表。`
          : `${marketPricedAssets.length} 个市场定价资产当前没有明显过期价格；仍可手动刷新后复核。`,
        cta: '检查资产列表',
        href: '#asset-table',
      };
  const namePlaceholder = assetFocus === 'liquidity' && assetGroup === 'cash_deposit'
    ? '如：家庭备用金 / 招行活期'
    : isBrokerCash
      ? '如：华泰证券可用现金 / 富途美元现金'
      : activeGroupConfig.namePlaceholder;

  async function handleCreate(formData: FormData) {
    setError('');
    setSubmitting(true);
    try {
      const payload = buildCreateAssetPayload({
        group: assetGroup,
        name: (formData.get('name') as string) || '',
        category,
        currency,
        balance: (formData.get('balance') as string) || undefined,
        market,
        stockCode: (formData.get('stockCode') as string) || undefined,
        quantity: (formData.get('quantity') as string) || undefined,
        costUnitPrice: (formData.get('costUnitPrice') as string) || undefined,
        enableDepreciation: assetGroup === 'fixed' && showDepreciation,
        costPrice: (formData.get('costPrice') as string) || undefined,
        purchaseDate: (formData.get('purchaseDate') as string) || undefined,
        scrapDate: (formData.get('scrapDate') as string) || undefined,
        scrapValue: (formData.get('scrapValue') as string) || undefined,
      });

      const result = await createAsset(payload);
      if (result.success) {
        (document.getElementById('create-form') as HTMLFormElement)?.reset();
        setShowDepreciation(false);
        setShowAdvanced(false);
        mutate('assets');
        toast.success('资产已创建');
      } else if (result.error?.includes('会话密钥')) {
        window.location.href = '/login';
      } else {
        setError(result.error || '创建失败');
        mutate('assets');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdate(formData: FormData) {
    setError('');
    const id = formData.get('id') as string;
    const result = await updateAsset(id, {
      name: (formData.get('name') as string) || undefined,
      balance: (formData.get('balance') as string) || undefined,
      quantity: (formData.get('quantity') as string) || undefined,
      stockCode: (formData.get('stockCode') as string) || undefined,
      market: (formData.get('market') as string) || undefined,
      costUnitPrice: (formData.get('costUnitPrice') as string) || undefined,
      purchaseDate: (formData.get('purchaseDate') as string) || undefined,
      scrapDate: (formData.get('scrapDate') as string) || undefined,
      scrapValue: (formData.get('scrapValue') as string) || undefined,
    });
    if (result.success) {
      mutate('assets');
      toast.success('资产已更新');
    } else if (result.error?.includes('会话密钥')) {
      window.location.href = '/login';
    } else {
      setError(result.error || '更新失败');
    }
  }

  async function handleDelete(formData: FormData) {
    setError('');
    const id = formData.get('id') as string;
    const result = await deleteAsset(id);
    if (result.success) {
      mutate('assets');
      toast.success('资产已删除');
    } else if (result.error?.includes('会话密钥')) {
      window.location.href = '/login';
    } else {
      setError(result.error || '删除失败');
      mutate('assets');
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text-primary)' }}>资产管理</h1>
        <PriceRefresher pricesStale={pricesStale} />
      </div>

      {error && (
        <div className="mb-4 flex items-center justify-between rounded-lg bg-red-500/10 px-4 py-3 text-sm text-ledger-danger">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-ledger-muted hover:text-ledger-text">✕</button>
        </div>
      )}

      {assetFocus && (
        <section className="mb-6 rounded-xl border border-ledger-accent/20 bg-ledger-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-ledger-muted">资产行动</div>
              <h2 className="mt-1 text-lg font-bold" style={{ color: 'var(--color-text-primary)' }}>
                {assetFocusCopy.title}
              </h2>
              <p className="mt-1 text-sm text-ledger-muted">
                {assetFocusCopy.detail}
              </p>
            </div>
            <a href={assetFocusCopy.href} className="btn btn-outline btn-sm">
              {assetFocusCopy.cta}
            </a>
          </div>
        </section>
      )}

      <div className="hidden md:block">
        <AccountViewLayer assets={optimisticAssets} transactions={accountTransactions} />
      </div>

      {/* 专项账户总览 */}
      {(() => {
        const groups = buildSpecialAssetGroups(assets);
        if (Object.keys(groups).length === 0) return null;
        return (
          <div className="mb-6 rounded-xl bg-ledger-surface p-4">
            <h2 className="text-base font-bold mb-3">专项账户总览</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 sm:gap-4">
              {Object.entries(groups).map(([cat, g]) => (
                <div key={cat} className="bg-ledger-bg rounded-lg p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="min-w-0">
                      <span className="text-sm font-medium" style={{ color: 'var(--color-text-primary)' }}>{g.icon} {g.label}</span>
                      {cat === 'gold' && g.quantityTotal > 0 && (
                        <span className="ml-2 text-xs text-ledger-muted">{g.quantityTotal.toFixed(2)}克</span>
                      )}
                    </span>
                    <AmountDisplay amount={g.total} className="text-sm" />
                  </div>
                  {g.assets.map((a) => (
                    <div key={a.id} className="flex justify-between text-xs text-ledger-muted py-0.5">
                      <span className="truncate flex-1">{a.name}</span>
                      <AmountDisplay amount={parseSpecialAssetBalance(a.balance)} className="shrink-0" />
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-3 pt-3 border-t border-ledger-bg text-xs text-ledger-muted">
              小计 ¥{Object.values(groups).reduce((sum, group) => sum + group.total, 0).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
            </div>
          </div>
        );
      })()}

      <form
        id="create-form"
        action={handleCreate}
        className="management-create-form mb-8 rounded-xl bg-ledger-surface p-4 space-y-4"
      >
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-ledger-muted">第 1 步：选择要添加的资产类型</span>
            <span className="text-xs text-ledger-muted">{activeGroupConfig.shortDesc}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="资产类型">
            {ASSET_TYPE_GROUPS.map((group) => {
              const selected = assetGroup === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => selectAssetGroup(group.id)}
                  className={`rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors ${
                    selected
                      ? 'border-ledger-accent bg-ledger-accent/15 text-ledger-accent'
                      : 'border-ledger-bg bg-ledger-bg text-ledger-muted hover:text-ledger-text'
                  }`}
                >
                  {group.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-44 flex-1 sm:flex-none">
            <label className="block text-xs text-ledger-muted mb-1">
              名称 <span className="text-ledger-danger">*</span>
            </label>
            <input
              name="name"
              required
              className="w-full rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm placeholder-ledger-muted focus:outline-none focus:border-ledger-accent sm:w-52"
              placeholder={namePlaceholder}
            />
          </div>

          <div>
            <label className="block text-xs text-ledger-muted mb-1">
              分类 <span className="text-ledger-danger">*</span>
            </label>
            <select
              name="category"
              required
              value={category}
              onChange={(event) => handleCategoryChange(event.target.value)}
              className="rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm focus:outline-none focus:border-ledger-accent"
            >
              {activeGroupConfig.categories.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {assetGroup === 'cash_deposit' && (
            <div>
              <label className="block text-xs text-ledger-muted mb-1">
                当前余额 <span className="text-ledger-danger">*</span>
              </label>
              <input
                name="balance"
                type="text"
                inputMode="decimal"
                required
                className="w-40 rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm placeholder-ledger-muted focus:outline-none focus:border-ledger-accent"
                placeholder="0.00"
              />
            </div>
          )}

          {assetGroup === 'security' && isBrokerCash && (
            <>
              <div>
                <label className="block text-xs text-ledger-muted mb-1">
                  当前可用现金 <span className="text-ledger-danger">*</span>
                </label>
                <input
                  name="balance"
                  type="text"
                  inputMode="decimal"
                  required
                  className="w-40 rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm placeholder-ledger-muted focus:outline-none focus:border-ledger-accent"
                  placeholder="0.00"
                />
              </div>
              <AssetCurrencySelect value={currency} onChange={setCurrency} />
            </>
          )}

          {assetGroup === 'security' && !isBrokerCash && (
            <>
              <div>
                <label className="block text-xs text-ledger-muted mb-1">
                  市场 <span className="text-ledger-danger">*</span>
                </label>
                <select
                  name="market"
                  required
                  value={market}
                  onChange={(event) => handleMarketChange(event.target.value)}
                  className="rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm focus:outline-none focus:border-ledger-accent"
                >
                  {securityMarketOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-ledger-muted mb-1">
                  代码 <span className="text-ledger-danger">*</span>
                </label>
                <input
                  name="stockCode"
                  required
                  className="w-32 rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm placeholder-ledger-muted focus:outline-none focus:border-ledger-accent font-mono"
                  placeholder={market === 'us' ? 'AAPL' : market === 'hk' ? '00700' : '600519'}
                />
              </div>
              <div>
                <label className="block text-xs text-ledger-muted mb-1">
                  {category === 'fund' ? '持有份额' : '持有股数'} <span className="text-ledger-danger">*</span>
                </label>
                <input
                  name="quantity"
                  type="text"
                  inputMode="decimal"
                  required
                  className="w-32 rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm placeholder-ledger-muted focus:outline-none focus:border-ledger-accent"
                  placeholder={category === 'fund' ? '定投可填 0' : '如：100'}
                />
              </div>
            </>
          )}

          {assetGroup === 'gold' && (
            <div>
              <label className="block text-xs text-ledger-muted mb-1">
                持有克数（克） <span className="text-ledger-danger">*</span>
              </label>
              <input
                name="quantity"
                type="text"
                inputMode="decimal"
                required
                className="w-36 rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm placeholder-ledger-muted focus:outline-none focus:border-ledger-accent"
                placeholder="如：50"
              />
            </div>
          )}

          {assetGroup === 'fixed' && !showDepreciation && (
            <div>
              <label className="block text-xs text-ledger-muted mb-1">
                当前估值 <span className="text-ledger-danger">*</span>
              </label>
              <input
                name="balance"
                type="text"
                inputMode="decimal"
                required
                className="w-40 rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm placeholder-ledger-muted focus:outline-none focus:border-ledger-accent"
                placeholder="当前市价估算"
              />
            </div>
          )}

          {assetGroup === 'fixed' && showDepreciation && (
            <div>
              <label className="block text-xs text-ledger-muted mb-1">
                买入总价 <span className="text-ledger-danger">*</span>
              </label>
              <input
                name="costPrice"
                type="text"
                inputMode="decimal"
                required
                className="w-40 rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm placeholder-ledger-muted focus:outline-none focus:border-ledger-accent"
                placeholder="折旧前原价"
              />
            </div>
          )}

          {!isBrokerCash && (
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="h-10 rounded-md border border-ledger-bg bg-ledger-bg px-3 text-xs text-ledger-muted hover:text-ledger-text transition-colors"
            >
              {showAdvanced ? '收起更多选项 ▴' : '更多选项 ▾'}
            </button>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-ledger-accent text-[var(--color-text-inverse)] px-4 py-2 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {submitting ? '创建中...' : '创建'}
          </button>
        </div>

        {showAdvanced && !isBrokerCash && (
          <div className="flex flex-wrap items-end gap-3 border-t border-ledger-bg pt-3">
            {(assetGroup === 'security' || assetGroup === 'gold') && (
              <div>
                <label className="block text-xs text-ledger-muted mb-1">
                  {assetGroup === 'gold' ? '买入均价（元/克，选填）' : '成本单价（选填）'}
                </label>
                <input
                  name="costUnitPrice"
                  type="text"
                  inputMode="decimal"
                  className="w-40 rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm placeholder-ledger-muted focus:outline-none focus:border-ledger-accent"
                  placeholder="用于计算盈亏"
                />
              </div>
            )}

            <AssetCurrencySelect value={currency} onChange={setCurrency} />

            {assetGroup === 'fixed' && (
              <>
                <label className="flex h-10 items-center gap-2 rounded-md bg-ledger-bg px-3 text-sm text-ledger-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showDepreciation}
                    onChange={(event) => setShowDepreciation(event.target.checked)}
                    className="rounded"
                  />
                  启用直线折旧
                </label>
                {showDepreciation && (
                  <>
                    <div>
                      <label className="block text-xs text-ledger-muted mb-1">买入日期</label>
                      <input
                        name="purchaseDate"
                        type="date"
                        required
                        className="rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm focus:outline-none focus:border-ledger-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-ledger-muted mb-1">报废日期</label>
                      <input
                        name="scrapDate"
                        type="date"
                        required
                        className="rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm focus:outline-none focus:border-ledger-accent"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-ledger-muted mb-1">报废残值</label>
                      <input
                        name="scrapValue"
                        type="text"
                        inputMode="decimal"
                        defaultValue="0"
                        className="w-28 rounded-md bg-ledger-bg border border-ledger-bg px-3 py-2 text-sm placeholder-ledger-muted focus:outline-none focus:border-ledger-accent"
                        placeholder="0"
                      />
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}
      </form>

      <div id="asset-table">
        <AssetTable assets={optimisticAssets} handleDelete={handleDelete} handleUpdate={handleUpdate} />
      </div>
    </div>
  );
}
