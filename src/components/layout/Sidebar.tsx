'use client';

import Link from '@/components/layout/NavigationLink';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import BirdLogo from '@/components/common/BirdLogo';
import NavigationPending from '@/components/layout/NavigationPending';
import MobileNavigation from '@/components/layout/MobileNavigation';
import { PASSWORD_ROUTE, SIDEBAR_NAV_GROUPS } from '@/lib/navigation-config';

const passwordHref = PASSWORD_ROUTE.href;

function isNavActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname.startsWith(href);
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await signOut({ redirect: false });
    router.push('/login');
  };

  return (
    <>
      <aside
        className="app-sidebar flex flex-col shrink-0 h-screen sticky top-0 overflow-hidden"
        style={{
          width: 'var(--sidebar-width)',
          background: 'var(--color-sidebar-bg)',
          color: 'var(--color-sidebar-text)',
        }}
      >
        {/* Brand */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-sidebar-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Link
            href="/"
            style={{
              textDecoration: 'none',
              color: 'var(--color-text-primary)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <BirdLogo size={34} />
            <span style={{ fontSize: '18px', fontWeight: 700 }}>家庭账本</span>
          </Link>
        </div>

        {/* Navigation */}
        <nav style={{ flex: 1, padding: '12px 10px', overflowY: 'auto' }}>
          {SIDEBAR_NAV_GROUPS.map((group, groupIndex) => (
            <div key={group.id} style={{ marginTop: groupIndex === 0 ? 0 : '14px' }}>
              <div
                style={{
                  padding: '0 12px 6px',
                  fontSize: '11px',
                  fontWeight: 600,
                  letterSpacing: '0.06em',
                  color: 'var(--color-text-subdued)',
                }}
              >
                {group.label}
              </div>
              {group.items.map(item => {
                const isActive = isNavActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    aria-current={isActive ? 'page' : undefined}
                    style={{
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '14px',
                      fontWeight: isActive ? 600 : 400,
                      textDecoration: 'none',
                      color: isActive
                        ? 'var(--color-sidebar-active-text)'
                        : 'var(--color-sidebar-text)',
                      background: isActive
                        ? 'var(--color-sidebar-active-bg)'
                        : 'transparent',
                      transition: 'all var(--transition-fast)',
                      marginBottom: '2px',
                    }}
                    onMouseEnter={e => {
                      if (!isActive) {
                        e.currentTarget.style.background = 'var(--color-sidebar-hover-bg)';
                        e.currentTarget.style.color = 'var(--color-text-primary)';
                      }
                    }}
                    onMouseLeave={e => {
                      if (!isActive) {
                        e.currentTarget.style.background = 'transparent';
                        e.currentTarget.style.color = 'var(--color-sidebar-text)';
                      }
                    }}
                  >
                    <span style={{ fontSize: '16px' }}>{item.emoji}</span>
                    {item.label}
                    <NavigationPending />
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom actions */}
        <div
          style={{
            padding: '12px 10px',
            borderTop: '1px solid var(--color-sidebar-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          <Link
            href={passwordHref}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '9px 12px',
              borderRadius: 'var(--radius-md)',
              fontSize: '14px',
              fontWeight: pathname.startsWith(passwordHref) ? 600 : 400,
              textDecoration: 'none',
              color: pathname.startsWith(passwordHref)
                ? 'var(--color-sidebar-active-text)'
                : 'var(--color-sidebar-text)',
              background: pathname.startsWith(passwordHref)
                ? 'var(--color-sidebar-active-bg)'
                : 'transparent',
              transition: 'all var(--transition-fast)',
            }}
            onMouseEnter={e => {
              if (!pathname.startsWith(passwordHref)) {
                e.currentTarget.style.background = 'var(--color-sidebar-hover-bg)';
                e.currentTarget.style.color = 'var(--color-text-primary)';
              }
            }}
            onMouseLeave={e => {
              if (!pathname.startsWith(passwordHref)) {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = 'var(--color-sidebar-text)';
              }
            }}
          >
            <span style={{ fontSize: '16px' }}>🔐</span>
            修改密码
          </Link>
          <button
            onClick={handleLogout}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '9px 12px',
              borderRadius: 'var(--radius-md)',
              fontSize: '14px',
              border: 'none',
              cursor: 'pointer',
              background: 'transparent',
              color: 'var(--color-sidebar-text)',
              transition: 'all var(--transition-fast)',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = 'var(--color-sidebar-hover-bg)';
              e.currentTarget.style.color = 'var(--color-danger)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = 'var(--color-sidebar-text)';
            }}
          >
            <span style={{ fontSize: '16px' }}>🚪</span>
            退出登录
          </button>
        </div>
      </aside>

      <MobileNavigation onLogout={handleLogout} />
    </>
  );
}
