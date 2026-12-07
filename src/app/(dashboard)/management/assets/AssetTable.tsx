'use client';

import { useState } from 'react';

const categoryLabel: Record<string, string> = {
  real_estate: '房产', cash: '现金', current_deposit: '银行活期', provident_fund: '公积金账户', pension: '养老账户',
  gold_physical: '实物黄金', gold_paper: '纸黄金',
  stock: '股票', fund: '基金', bond: '债券', vehicle: '车辆', other: '其他',
};
const marketLabel: Record<string, string> = { cn: 'A股', cn_fund: '场外基金', hk: '港股', us: '美股' };
const currencySymbol: Record<string, string> = { CNY: '¥', HKD: 'HK$', USD: '$' };
const cur = (c?: string | null) => currencySymbol[c || 'CNY'] || '¥';

export function AssetTable({
  assets,
  handleDelete,
  handleUpdate,
}: {
  assets: any[];
  handleDelete: (formData: FormData) => Promise<void>;
  handleUpdate: (formData: FormData) => Promise<void>;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showDepreciation, setShowDepreciation] = useState(false);
  const hasMobileVisibleAssets = assets.some((asset) => asset.category !== 'stock');

  return (
    <div className="rounded-xl bg-ledger-surface overflow-hidden overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ledger-bg text-left text-ledger-muted">
            <th className="px-4 py-3 font-medium">名称</th>
            <th className="px-4 py-3 font-medium">分类</th>
            <th className="px-4 py-3 font-medium">市场</th>
            <th className="px-4 py-3 font-medium">代码</th>
            <th className="px-4 py-3 font-medium text-right">持有数量</th>
            <th className="px-4 py-3 font-medium text-right">成本单价</th>
            <th className="px-4 py-3 font-medium text-right">当前单价</th>
            <th className="px-4 py-3 font-medium text-right">市场价值</th>
            <th className="px-4 py-3 font-medium text-right">盈亏</th>
            <th className="px-4 py-3 font-medium">操作</th>
          </tr>
        </thead>
        <tbody>
          {assets.length === 0 && (
            <tr>
              <td colSpan={10} className="px-4 py-8 text-center text-ledger-muted">暂无资产</td>
            </tr>
          )}
          {assets.length > 0 && !hasMobileVisibleAssets && (
            <tr className="md:hidden">
              <td colSpan={10} className="px-4 py-8 text-center text-ledger-muted">暂无非股票资产</td>
            </tr>
          )}
          {assets.map((asset: any) => {
            const marketValue = parseFloat(asset.currentValue || asset.balance || '0');
            const managedFund = asset.valuationMethod === 'fund_dca';
            const costBasis = !managedFund && asset.quantity && asset.costUnitPrice
              ? asset.quantity * asset.costUnitPrice
              : parseFloat(asset.costPrice || '0');
            const pnl = marketValue - costBasis;
            const pnlPct = costBasis > 0 ? (pnl / costBasis * 100) : 0;
            const isMarketPriced = ['gold_physical', 'gold_paper', 'stock', 'fund'].includes(asset.category);
            const fundPricePending = asset.category === 'fund' && asset.unitPrice == null;
            const unitPriceFormat = {
              minimumFractionDigits: 2,
              maximumFractionDigits: asset.category === 'fund' ? 4 : 3,
            };
            const priceSymbol = cur(asset.priceCurrency ?? asset.currency);
            const isEditing = editingId === asset.id;

            return (
              <tr
                key={asset.id}
                className={`border-b border-ledger-bg last:border-0 ${asset.category === 'stock' ? 'hidden md:table-row' : ''} ${isEditing ? 'bg-ledger-bg/30' : ''}`}
              >
                <td className="px-4 py-3" style={{ color: 'var(--color-text-primary)' }}>
                  {asset.name}
                  {asset.fundReconciliationError && (
                    <div className="text-xs text-ledger-danger">定投待补记：{asset.fundReconciliationError}</div>
                  )}
                </td>
                <td className="px-4 py-3 text-ledger-muted">{categoryLabel[asset.category] || asset.category}</td>
                <td className="px-4 py-3 text-ledger-muted">{asset.market ? (marketLabel[asset.market] || asset.market) : '-'}</td>
                <td className="px-4 py-3 text-ledger-muted font-mono">{asset.stockCode || '-'}</td>
                <td className="px-4 py-3 text-right" style={{ color: 'var(--color-text-primary)' }}>{asset.quantity ?? '-'}</td>
                <td className="px-4 py-3 text-right text-ledger-muted">{asset.costUnitPrice != null ? `${priceSymbol}${Number(asset.costUnitPrice).toLocaleString('zh-CN', unitPriceFormat)}` : '-'}</td>
                <td className="px-4 py-3 text-right" style={{ color: 'var(--color-text-primary)' }}>{asset.unitPrice != null ? `${priceSymbol}${asset.unitPrice.toLocaleString('zh-CN', unitPriceFormat)}` : '-'}</td>
                <td className="px-4 py-3 text-right font-medium">
                  {fundPricePending ? '待更新' : `${priceSymbol}${marketValue.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  {asset.pendingFundAmount > 0 && (
                    <div className="text-xs font-normal text-ledger-muted">含待确认 {priceSymbol}{asset.pendingFundAmount.toFixed(2)}</div>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  {isMarketPriced && !fundPricePending && costBasis > 0 ? (
                    <span className={pnl >= 0 ? 'text-green-400' : 'text-red-400'}>
                      {pnl >= 0 ? '+' : ''}{priceSymbol}{pnl.toLocaleString('zh-CN', { minimumFractionDigits: 2 })} ({pnlPct >= 0 ? '+' : ''}{pnlPct.toFixed(1)}%)
                    </span>
                  ) : (
                    <span className="text-ledger-muted">-</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) { setEditingId(null); setShowDepreciation(false); }
                        else { setEditingId(asset.id); setShowDepreciation(!managedFund && (!!asset.purchaseDate || !!asset.scrapDate)); }
                      }}
                      className={`text-xs px-2 py-1 rounded ${
                        isEditing ? 'bg-ledger-accent/20 text-ledger-accent' : 'bg-ledger-bg text-ledger-muted hover:text-ledger-text'
                      }`}
                    >
                      {isEditing ? '取消' : '编辑'}
                    </button>
                    <form action={handleDelete} className="inline">
                      <input type="hidden" name="id" value={asset.id} />
                      <button type="submit" className="text-ledger-danger hover:underline text-xs">删除</button>
                    </form>
                  </div>

                  {/* Inline Edit Form */}
                  {isEditing && (
                    <div className="mt-3 p-3 bg-ledger-bg rounded-lg border border-ledger-primary/20">
                      <form action={handleUpdate} className="flex flex-wrap gap-2 items-end">
                        <input type="hidden" name="id" value={asset.id} />
                        <div>
                          <label className="block text-xs text-ledger-muted mb-1">名称</label>
                          <input name="name" defaultValue={asset.name} className="rounded-md bg-ledger-surface border border-ledger-bg px-2 py-1.5 text-xs focus:outline-none focus:border-ledger-accent w-24" />
                        </div>
                        {!managedFund && ['gold_physical', 'gold_paper', 'stock', 'fund'].includes(asset.category) && (
                          <>
                            <div>
                              <label className="block text-xs text-ledger-muted mb-1">数量</label>
                              <input name="quantity" type="text" inputMode="decimal" defaultValue={asset.quantity} className="rounded-md bg-ledger-surface border border-ledger-bg px-2 py-1.5 text-xs focus:outline-none focus:border-ledger-accent w-20" />
                            </div>
                            <div>
                              <label className="block text-xs text-ledger-muted mb-1">成本单价</label>
                              <input name="costUnitPrice" type="text" inputMode="decimal" defaultValue={asset.costUnitPrice} className="rounded-md bg-ledger-surface border border-ledger-bg px-2 py-1.5 text-xs focus:outline-none focus:border-ledger-accent w-24" />
                            </div>
                          </>
                        )}
                        {asset.category === 'stock' || asset.category === 'fund' ? (
                          <>
                            <div>
                              <label className="block text-xs text-ledger-muted mb-1">市场</label>
                              <select name="market" disabled={managedFund} defaultValue={asset.market || ''} className="rounded-md bg-ledger-surface border border-ledger-bg px-2 py-1.5 text-xs focus:outline-none focus:border-ledger-accent">
                                <option value="cn">A股</option>
                                {asset.category === 'fund' && <option value="cn_fund">场外基金</option>}
                                <option value="hk">港股</option>
                                <option value="us">美股</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs text-ledger-muted mb-1">代码</label>
                              <input name="stockCode" disabled={managedFund} defaultValue={asset.stockCode || ''} className="rounded-md bg-ledger-surface border border-ledger-bg px-2 py-1.5 text-xs font-mono focus:outline-none focus:border-ledger-accent w-20" />
                            </div>
                          </>
                        ) : (
                          <div>
                            <label className="block text-xs text-ledger-muted mb-1">余额</label>
                            <input name="balance" type="text" inputMode="decimal" defaultValue={parseFloat(asset.balance || '0')} className="rounded-md bg-ledger-surface border border-ledger-bg px-2 py-1.5 text-xs focus:outline-none focus:border-ledger-accent w-28" />
                          </div>
                        )}
                        {!managedFund && <div>
                          <label className="flex items-center gap-2 text-sm text-ledger-muted cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showDepreciation}
                              onChange={e => setShowDepreciation(e.target.checked)}
                              className="rounded"
                            />
                            折旧
                          </label>
                        </div>}
                        {!managedFund && showDepreciation && (
                          <>
                            <div>
                              <label className="block text-xs text-ledger-muted mb-1">买入日期</label>
                              <input name="purchaseDate" type="date" defaultValue={asset.purchaseDate ? new Date(asset.purchaseDate).toISOString().slice(0,10) : ''} className="rounded-md bg-ledger-surface border border-ledger-bg px-2 py-1.5 text-xs focus:outline-none focus:border-ledger-accent" />
                            </div>
                            <div>
                              <label className="block text-xs text-ledger-muted mb-1">报废日期</label>
                              <input name="scrapDate" type="date" defaultValue={asset.scrapDate ? new Date(asset.scrapDate).toISOString().slice(0,10) : ''} className="rounded-md bg-ledger-surface border border-ledger-bg px-2 py-1.5 text-xs focus:outline-none focus:border-ledger-accent" />
                            </div>
                            <div>
                              <label className="block text-xs text-ledger-muted mb-1">报废残值</label>
                              <input name="scrapValue" type="text" inputMode="decimal" defaultValue={asset.scrapValue || 0} className="rounded-md bg-ledger-surface border border-ledger-bg px-2 py-1.5 text-xs focus:outline-none focus:border-ledger-accent w-24" />
                            </div>
                          </>
                        )}
                        <button type="submit" className="rounded-md bg-ledger-accent px-3 py-1.5 text-xs font-medium hover:opacity-90" style={{ color: 'var(--color-text-inverse)' }}>
                          保存
                        </button>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
