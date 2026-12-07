export type AssetTypeGroup = 'cash_deposit' | 'security' | 'gold' | 'fixed';

export interface AssetCategoryOption {
  value: string;
  label: string;
}

export interface AssetTypeGroupConfig {
  id: AssetTypeGroup;
  label: string;
  shortDesc: string;
  defaultCategory: string;
  namePlaceholder: string;
  categories: readonly AssetCategoryOption[];
}

export const ASSET_TYPE_GROUPS: readonly AssetTypeGroupConfig[] = [
  {
    id: 'cash_deposit',
    label: '💵 现金 / 存款',
    shortDesc: '活期、现金、公积金、养老、债券等',
    defaultCategory: 'current_deposit',
    namePlaceholder: '如：招行活期 / 微信零钱 / 证券可用现金',
    categories: [
      { value: 'current_deposit', label: '💳 银行活期' },
      { value: 'cash', label: '💰 现金' },
      { value: 'provident_fund', label: '🏦 公积金账户' },
      { value: 'pension', label: '🏛️ 养老账户' },
      { value: 'bond', label: '📜 债券' },
      { value: 'other', label: '📦 其他' },
    ],
  },
  {
    id: 'security',
    label: '📈 股票 / 基金',
    shortDesc: '支持行情持仓、场外基金净值与证券账户闲置现金',
    defaultCategory: 'stock',
    namePlaceholder: '如：贵州茅台 / 沪深300联接 / 券商可用现金',
    categories: [
      { value: 'stock', label: '📈 股票' },
      { value: 'fund', label: '📊 基金' },
      { value: 'stock_cash', label: '💵 证券账户闲置现金' },
    ],
  },
  {
    id: 'gold',
    label: '🟡 黄金',
    shortDesc: '按克重与实时金价自动估值',
    defaultCategory: 'gold_physical',
    namePlaceholder: '如：银行金条 / 积存金',
    categories: [
      { value: 'gold_physical', label: '🟡 实物黄金' },
      { value: 'gold_paper', label: '📄 纸黄金' },
    ],
  },
  {
    id: 'fixed',
    label: '🏠 房产 / 车辆',
    shortDesc: '支持按估值记录或开启直线折旧',
    defaultCategory: 'real_estate',
    namePlaceholder: '如：自住房产 / 家用轿车',
    categories: [
      { value: 'real_estate', label: '🏠 房产' },
      { value: 'vehicle', label: '🚗 车辆' },
    ],
  },
] as const;

export const SECURITY_MARKET_OPTIONS = {
  stock: [
    { value: 'cn', label: 'A股' },
    { value: 'hk', label: '港股' },
    { value: 'us', label: '美股' },
  ],
  fund: [
    { value: 'cn_fund', label: '场外基金（按净值）' },
    { value: 'cn', label: '场内 ETF（A股）' },
    { value: 'hk', label: '港股 ETF' },
    { value: 'us', label: '美股 ETF' },
  ],
} as const;

export const BROKER_CASH_FORM_CATEGORY = 'stock_cash';
export const DEFAULT_BROKER_CASH_ASSET_NAME = '股票账户闲置现金';

export function isBrokerCashFormCategory(category: string): boolean {
  return category === BROKER_CASH_FORM_CATEGORY;
}

export function getAssetTypeGroupConfig(group: AssetTypeGroup): AssetTypeGroupConfig {
  return ASSET_TYPE_GROUPS.find((item) => item.id === group) ?? ASSET_TYPE_GROUPS[0];
}

export function getDefaultMarketForSecurityCategory(category: string): string {
  return category === 'fund' ? 'cn_fund' : 'cn';
}

export function getSecurityMarketOptions(category: string) {
  return category === 'fund' ? SECURITY_MARKET_OPTIONS.fund : SECURITY_MARKET_OPTIONS.stock;
}

export function getDefaultCurrencyForMarket(market: string): 'CNY' | 'HKD' | 'USD' {
  if (market === 'hk') return 'HKD';
  if (market === 'us') return 'USD';
  return 'CNY';
}

export interface CreateAssetFormDraft {
  group: AssetTypeGroup;
  name: string;
  category: string;
  currency: string;
  balance?: string;
  market?: string;
  stockCode?: string;
  quantity?: string;
  costUnitPrice?: string;
  enableDepreciation?: boolean;
  costPrice?: string;
  purchaseDate?: string;
  scrapDate?: string;
  scrapValue?: string;
}

export interface CreateAssetPayload {
  name: string;
  category: string;
  balance?: string;
  currency: string;
  quantity?: string;
  stockCode?: string;
  market?: string;
  costUnitPrice?: string;
  costPrice?: string;
  purchaseDate?: string;
  scrapDate?: string;
  scrapValue?: string;
}

export function buildCreateAssetPayload(
  draft: CreateAssetFormDraft,
  nowMs = Date.now(),
): CreateAssetPayload {
  const name = draft.name.trim();
  const category = draft.category;
  const currency = draft.currency || 'CNY';

  if (draft.group === 'security') {
    if (isBrokerCashFormCategory(category)) {
      return {
        name,
        category: 'stock',
        currency,
        balance: draft.balance?.trim() || '0',
      };
    }

    const market = draft.market || getDefaultMarketForSecurityCategory(category);
    return {
      name,
      category,
      currency,
      market,
      stockCode: draft.stockCode?.trim() || undefined,
      quantity: draft.quantity?.trim() || '0',
      costUnitPrice: draft.costUnitPrice?.trim() || undefined,
    };
  }

  if (draft.group === 'gold') {
    return {
      name,
      category,
      currency,
      quantity: draft.quantity?.trim() || undefined,
      costUnitPrice: draft.costUnitPrice?.trim() || undefined,
    };
  }

  if (draft.group === 'fixed' && draft.enableDepreciation) {
    const costPrice = draft.costPrice?.trim() || undefined;
    const purchaseDate = draft.purchaseDate?.trim() || undefined;
    const scrapDate = draft.scrapDate?.trim() || undefined;
    const scrapValue = draft.scrapValue?.trim() || '0';
    let balance = costPrice;

    if (costPrice && purchaseDate && scrapDate) {
      const purchaseMs = new Date(purchaseDate).getTime();
      const scrapMs = new Date(scrapDate).getTime();
      const totalDays = (scrapMs - purchaseMs) / (1000 * 60 * 60 * 24);
      const elapsedDays = (nowMs - purchaseMs) / (1000 * 60 * 60 * 24);
      const purchaseVal = Number.parseFloat(costPrice);
      const scrapVal = Number.parseFloat(scrapValue || '0');
      if (Number.isFinite(totalDays) && totalDays > 0 && Number.isFinite(purchaseVal)) {
        const ratio = Math.max(0, Math.min(1, elapsedDays / totalDays));
        balance = (purchaseVal - (purchaseVal - (Number.isFinite(scrapVal) ? scrapVal : 0)) * ratio).toFixed(4);
      }
    }

    return {
      name,
      category,
      currency,
      balance,
      costPrice,
      purchaseDate,
      scrapDate,
      scrapValue,
    };
  }

  return {
    name,
    category,
    currency,
    balance: draft.balance?.trim() || '0',
  };
}
