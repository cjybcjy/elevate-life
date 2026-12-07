import {
  APP_NAV_ROUTES,
  type NavigationIconName,
} from './navigation-config';

export type MobilePrimaryNavId = 'home' | 'assets' | 'quick-entry' | 'budget' | 'me';

export type MobileNavigationIconName = NavigationIconName;

export type MobileNavItem = {
  id: MobilePrimaryNavId;
  label: string;
  href: string;
  icon: MobileNavigationIconName;
};

export type MobileMoreNavItem = {
  label: string;
  href: string;
  icon: MobileNavigationIconName;
};

function requireRoute(id: string) {
  const route = APP_NAV_ROUTES.find((item) => item.id === id);
  if (!route) throw new Error(`Missing navigation route: ${id}`);
  return route;
}

const homeRoute = requireRoute('home');
const assetsRoute = requireRoute('assets');
const budgetRoute = requireRoute('budget');
const meRoute = requireRoute('me');

export const MOBILE_PRIMARY_NAV_ITEMS: MobileNavItem[] = [
  { id: 'home', label: homeRoute.shortLabel ?? homeRoute.label, href: homeRoute.href, icon: homeRoute.icon },
  { id: 'assets', label: assetsRoute.shortLabel ?? assetsRoute.label, href: assetsRoute.href, icon: assetsRoute.icon },
  { id: 'quick-entry', label: '记一笔', href: '/management/ledger?focus=create', icon: 'plus' },
  { id: 'budget', label: budgetRoute.shortLabel ?? budgetRoute.label, href: budgetRoute.href, icon: budgetRoute.icon },
  { id: 'me', label: meRoute.shortLabel ?? meRoute.label, href: meRoute.href, icon: meRoute.icon },
];

export const MOBILE_MORE_NAV_ITEMS: MobileMoreNavItem[] = APP_NAV_ROUTES
  .filter((route) => route.inMobileMore)
  .map((route) => ({
    label: route.label,
    href: route.href,
    icon: route.icon,
  }));

export function isMobileNavItemActive(
  pathname: string,
  id: MobilePrimaryNavId,
  focus: string | null = null,
) {
  const quickEntryFocused = pathname === '/management/ledger' && focus === 'create';
  if (id === 'quick-entry') return quickEntryFocused;
  if (id === 'home') return pathname === '/';
  if (id === 'assets') return pathname.startsWith('/management/assets');
  if (id === 'budget') return pathname.startsWith('/management/budget');
  return (
    pathname === '/me'
    || pathname.startsWith('/possessions')
    || (pathname.startsWith('/management/ledger') && !quickEntryFocused)
    || pathname.startsWith('/management/recurring')
    || pathname.startsWith('/management/liabilities')
    || pathname.startsWith('/investment-cost')
    || pathname.startsWith('/management/goals')
    || pathname.startsWith('/management/categories')
    || pathname.startsWith('/account/password')
    || pathname.startsWith('/support')
    || pathname.startsWith('/privacy')
    || pathname.startsWith('/terms')
  );
}
