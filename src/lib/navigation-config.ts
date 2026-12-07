export type NavigationGroupId = 'core' | 'planning' | 'settings' | 'support';

export type NavigationIconName =
  | 'home'
  | 'assets'
  | 'plus'
  | 'budget'
  | 'user'
  | 'ledger'
  | 'liability'
  | 'goal'
  | 'category'
  | 'recurring'
  | 'possessions'
  | 'calculator'
  | 'security'
  | 'help'
  | 'privacy';

export interface AppNavRoute {
  id: string;
  label: string;
  shortLabel?: string;
  detail: string;
  href: string;
  emoji: string;
  icon: NavigationIconName;
  group: NavigationGroupId;
  sidebarSection?: 'core' | 'planning' | 'settings';
  inMobileMore?: boolean;
  meHubSection?: 'records' | 'planning' | 'account';
}

export const SIDEBAR_SECTION_LABELS: Record<'core' | 'planning' | 'settings', string> = {
  core: '日常记账',
  planning: '理财规划',
  settings: '系统与个人',
};

export const APP_NAV_ROUTES: readonly AppNavRoute[] = [
  {
    id: 'home',
    label: '仪表盘',
    shortLabel: '首页',
    detail: '查看净资产、收支与安全概览',
    href: '/',
    emoji: '🏠',
    icon: 'home',
    group: 'core',
    sidebarSection: 'core',
  },
  {
    id: 'ledger',
    label: '流水管理',
    detail: '查看全部收入、支出和转账',
    href: '/management/ledger',
    emoji: '📝',
    icon: 'ledger',
    group: 'core',
    sidebarSection: 'core',
    inMobileMore: true,
    meHubSection: 'records',
  },
  {
    id: 'assets',
    label: '资产管理',
    shortLabel: '资产',
    detail: '管理现金、存款、股票、基金与黄金',
    href: '/management/assets',
    emoji: '💰',
    icon: 'assets',
    group: 'core',
    sidebarSection: 'core',
  },
  {
    id: 'liabilities',
    label: '负债管理',
    detail: '查看余额、还款计划和循环额度',
    href: '/management/liabilities',
    emoji: '📋',
    icon: 'liability',
    group: 'core',
    sidebarSection: 'core',
    inMobileMore: true,
    meHubSection: 'planning',
  },
  {
    id: 'budget',
    label: '预算管理',
    shortLabel: '预算',
    detail: '跟踪月度与年度支出上限',
    href: '/management/budget',
    emoji: '📊',
    icon: 'budget',
    group: 'core',
    sidebarSection: 'core',
  },
  {
    id: 'recurring',
    label: '周期交易',
    detail: '管理房租、工资和定期定投的自动记账',
    href: '/management/recurring',
    emoji: '🗓️',
    icon: 'recurring',
    group: 'planning',
    sidebarSection: 'planning',
    inMobileMore: true,
    meHubSection: 'records',
  },
  {
    id: 'goals',
    label: '目标管理',
    detail: '管理家庭储蓄目标和进度',
    href: '/management/goals',
    emoji: '🎯',
    icon: 'goal',
    group: 'planning',
    sidebarSection: 'planning',
    inMobileMore: true,
    meHubSection: 'planning',
  },
  {
    id: 'investment-cost',
    label: '还债还是定投',
    detail: '比较到合同到期日，算清投资打平门槛',
    href: '/investment-cost',
    emoji: '🧮',
    icon: 'calculator',
    group: 'planning',
    sidebarSection: 'planning',
    inMobileMore: true,
    meHubSection: 'planning',
  },
  {
    id: 'possessions',
    label: '我的物品',
    detail: '看清拥有、日均成本与闲置状态',
    href: '/possessions',
    emoji: '📦',
    icon: 'possessions',
    group: 'planning',
    sidebarSection: 'planning',
    inMobileMore: true,
    meHubSection: 'records',
  },
  {
    id: 'categories',
    label: '分类管理',
    detail: '整理流水分类和必要支出',
    href: '/management/categories',
    emoji: '🏷️',
    icon: 'category',
    group: 'settings',
    sidebarSection: 'settings',
    inMobileMore: true,
    meHubSection: 'planning',
  },
  {
    id: 'me',
    label: '我的',
    shortLabel: '我的',
    detail: '个人概览与功能入口汇总',
    href: '/me',
    emoji: '👤',
    icon: 'user',
    group: 'settings',
    sidebarSection: 'settings',
  },
  {
    id: 'password',
    label: '修改密码',
    detail: '修改密码并保护家庭加密数据',
    href: '/account/password',
    emoji: '🔐',
    icon: 'security',
    group: 'settings',
    inMobileMore: true,
    meHubSection: 'account',
  },
  {
    id: 'support',
    label: '使用帮助',
    detail: '查看支持方式和常见说明',
    href: '/support',
    emoji: '❓',
    icon: 'help',
    group: 'support',
    meHubSection: 'account',
  },
  {
    id: 'privacy',
    label: '隐私与条款',
    detail: '了解数据处理与服务规则',
    href: '/privacy',
    emoji: '📄',
    icon: 'privacy',
    group: 'support',
    meHubSection: 'account',
  },
] as const;

export const SIDEBAR_NAV_GROUPS = (['core', 'planning', 'settings'] as const).map((section) => ({
  id: section,
  label: SIDEBAR_SECTION_LABELS[section],
  items: APP_NAV_ROUTES.filter((route) => route.sidebarSection === section),
}));

export const PASSWORD_ROUTE = APP_NAV_ROUTES.find((route) => route.id === 'password')!;

export const ME_HUB_GROUPS = [
  {
    id: 'records',
    title: '日常与记录',
    items: APP_NAV_ROUTES.filter((route) => route.meHubSection === 'records'),
  },
  {
    id: 'planning',
    title: '理财与管理',
    items: APP_NAV_ROUTES.filter((route) => route.meHubSection === 'planning'),
  },
  {
    id: 'account',
    title: '账户与支持',
    items: APP_NAV_ROUTES.filter((route) => route.meHubSection === 'account'),
  },
] as const;
