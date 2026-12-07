import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_NAV_ROUTES,
  ME_HUB_GROUPS,
  PASSWORD_ROUTE,
  SIDEBAR_NAV_GROUPS,
} from './navigation-config';
import {
  MOBILE_MORE_NAV_ITEMS,
  MOBILE_PRIMARY_NAV_ITEMS,
} from './mobile-navigation';

test('every desktop sidebar route is reachable on mobile primary bar or more drawer', () => {
  const sidebarHrefs = SIDEBAR_NAV_GROUPS.flatMap((group) => group.items.map((item) => item.href));
  const mobileReachable = new Set([
    ...MOBILE_PRIMARY_NAV_ITEMS.map((item) => item.href.split('?')[0]),
    ...MOBILE_MORE_NAV_ITEMS.map((item) => item.href),
  ]);

  for (const href of sidebarHrefs) {
    assert.equal(mobileReachable.has(href), true, `desktop route ${href} should be reachable on mobile`);
  }
  assert.equal(mobileReachable.has(PASSWORD_ROUTE.href), true);
});

test('navigation config avoids duplicate hrefs and keeps consistent labels across surfaces', () => {
  const hrefs = APP_NAV_ROUTES.map((route) => route.href);
  assert.equal(new Set(hrefs).size, hrefs.length);

  const labelByHref = new Map(APP_NAV_ROUTES.map((route) => [route.href, route.label]));
  for (const item of MOBILE_MORE_NAV_ITEMS) {
    assert.equal(item.label, labelByHref.get(item.href));
  }
  for (const group of ME_HUB_GROUPS) {
    for (const item of group.items) {
      assert.equal(item.label, labelByHref.get(item.href));
    }
  }
});

test('desktop sidebar groups separate daily core from planning and settings', () => {
  assert.deepEqual(
    SIDEBAR_NAV_GROUPS.map((group) => group.id),
    ['core', 'planning', 'settings'],
  );
  assert.deepEqual(
    SIDEBAR_NAV_GROUPS[0].items.map((item) => item.href),
    ['/', '/management/ledger', '/management/assets', '/management/liabilities', '/management/budget'],
  );
});
