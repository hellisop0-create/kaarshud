import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Home,
  Search,
  PlusCircle,
  MessageSquare,
  User,
  CalendarCheck,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useMarketplace } from '../../context/MarketplaceContext';
import { useLocale } from '../../context/LocaleContext';

interface BottomNavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  requiresAuth?: boolean;
}

export function MobileBottomNav() {
  const { firebaseUser, effectiveRole } = useAuth();
  const { unreadMessagesCount, openLoginRequiredModal } = useMarketplace();
  const { t } = useLocale();
  const location = useLocation();

  const guestItems: BottomNavItem[] = [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Explore', to: '/explore', icon: Search },
    { label: 'Post Job', to: '/customer/post-job', icon: PlusCircle, requiresAuth: true },
    { label: 'Chats', to: '/chats', icon: MessageSquare, requiresAuth: true },
    { label: 'Profile', to: '/login', icon: User },
  ];

  const customerItems: BottomNavItem[] = [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Explore', to: '/explore', icon: Search },
    { label: 'Post Job', to: '/customer/post-job', icon: PlusCircle },
    { label: 'Chats', to: '/chats', icon: MessageSquare, badge: unreadMessagesCount },
    { label: 'Profile', to: '/profile', icon: User },
  ];

  const proItems: BottomNavItem[] = [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Chats', to: '/chats', icon: MessageSquare, badge: unreadMessagesCount },
    { label: 'Bookings', to: '/professional/bookings', icon: CalendarCheck },
    { label: 'Profile', to: '/profile', icon: User },
  ];

  const adminItems: BottomNavItem[] = [
    { label: 'Home', to: '/', icon: Home },
    { label: 'Explore', to: '/explore', icon: Search },
    { label: 'Admin', to: '/admin', icon: Shield },
    { label: 'Chats', to: '/chats', icon: MessageSquare, badge: unreadMessagesCount },
    { label: 'Profile', to: '/profile', icon: User },
  ];

  const items = !firebaseUser
    ? guestItems
    : effectiveRole === 'admin'
    ? adminItems
    : effectiveRole === 'professional'
    ? proItems
    : customerItems;

  return (
    <nav
      aria-label={t('Main navigation')}
      className="fixed bottom-0 inset-x-0 z-40 bg-[var(--bc-bg-secondary)] border-t border-[var(--bc-border)] safe-bottom"
    >
      <div
        className="max-w-[780px] mx-auto grid h-15 px-1"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active =
            item.to === '/'
              ? location.pathname === '/'
              : location.pathname === item.to ||
                (item.to !== '/login' &&
                  item.to !== '/auth' &&
                  location.pathname.startsWith(`${item.to}/`));

          if (!firebaseUser && item.requiresAuth) {
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => openLoginRequiredModal({ type: 'navigate', path: item.to })}
                className="relative flex flex-col items-center justify-center min-h-[44px] my-1 mx-0.5 rounded-xl gap-0.5 text-[11px] font-medium transition-colors text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)] cursor-pointer"
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full px-1">{t(item.label)}</span>
              </button>
            );
          }

          return (
            <Link
              key={item.label}
              to={item.to}
              className={`relative flex flex-col items-center justify-center min-h-[44px] my-1 mx-0.5 rounded-xl gap-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-[#2684FF] bg-[var(--bc-bg-elevated)]'
                  : 'text-[var(--bc-text-secondary)] hover:text-[var(--bc-text-primary)]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-full px-1">{t(item.label)}</span>
              {item.badge && item.badge > 0 ? (
                <span className="absolute top-1 right-3 sm:right-6 min-w-[16px] h-4 px-1 rounded-full bg-[#2684FF] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
