import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { NotificationBell, ToastStack } from './NotificationBell';
import { Avatar, Badge } from './ui';
import {
  IconBell,
  IconBriefcase,
  IconBuilding,
  IconGrid,
  IconLayers,
  IconLogout,
  IconUsers,
} from './icons';

const NAV = [
  { to: '/', label: 'Dashboard', icon: IconGrid, end: true },
  { to: '/companies', label: 'Companies', icon: IconBuilding },
  { to: '/contacts', label: 'Contacts', icon: IconUsers },
  { to: '/my-book', label: 'My book', icon: IconBriefcase },
  { to: '/notifications', label: 'Notifications', icon: IconBell },
];

const ADMIN_NAV = [{ to: '/jobs', label: 'Background jobs', icon: IconLayers }];

function NavItem({ to, label, icon: Icon, end, badge }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
          isActive
            ? 'bg-white text-slate-900 shadow-card'
            : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900'
        }`
      }
    >
      <Icon size={17} className="shrink-0" />
      <span className="flex-1">{label}</span>
      {badge > 0 && (
        <span className="rounded-full bg-accent-600 px-1.5 py-px text-[10.5px] font-semibold text-white">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </NavLink>
  );
}

export function AppShell() {
  const { user, logout, isAdmin } = useAuth();
  const { unreadCount, connected } = useNotifications();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-[232px] shrink-0 flex-col border-r border-slate-200 bg-slate-100/70 px-3 py-4 md:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 text-[13px] font-bold text-white">
            LC
          </span>
          <div>
            <p className="text-[13.5px] font-semibold leading-tight text-slate-900">Live CRM</p>
            <p className="text-[11px] leading-tight text-slate-500">Accounts &amp; assignments</p>
          </div>
        </div>

        <nav className="flex flex-col gap-0.5">
          {NAV.map((item) => (
            <NavItem
              key={item.to}
              {...item}
              badge={item.to === '/notifications' ? unreadCount : 0}
            />
          ))}
        </nav>

        {isAdmin && (
          <>
            <p className="mb-1 mt-6 px-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Admin
            </p>
            <nav className="flex flex-col gap-0.5">
              {ADMIN_NAV.map((item) => (
                <NavItem key={item.to} {...item} />
              ))}
            </nav>
          </>
        )}

        <div className="mt-auto border-t border-slate-200 pt-3">
          <div className="flex items-center gap-2.5 px-1.5 py-1">
            <Avatar name={user.name} size="sm" tone="accent" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-medium text-slate-900">{user.name}</p>
              <p className="truncate text-[11px] text-slate-500">{user.title ?? user.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
            >
              <IconLogout size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-5 backdrop-blur">
          <div className="flex items-center gap-2 md:hidden">
            <span className="flex h-7 w-7 items-center justify-center rounded bg-slate-900 text-[11px] font-bold text-white">
              LC
            </span>
            <span className="text-[13.5px] font-semibold">Live CRM</span>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <span
              className="hidden items-center gap-1.5 text-[12px] text-slate-500 sm:flex"
              title="Websocket status"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {connected ? 'Live' : 'Offline'}
            </span>
            <Badge tone={user.role === 'ADMIN' ? 'blue' : 'neutral'}>
              {user.role === 'ADMIN' ? 'Admin' : 'Member'}
            </Badge>
            <NotificationBell />
          </div>
        </header>

        {/* Mobile nav */}
        <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 md:hidden">
          {[...NAV, ...(isAdmin ? ADMIN_NAV : [])].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-md px-2.5 py-1.5 text-[12.5px] font-medium ${
                  isActive ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <main className="mx-auto w-full max-w-[1120px] flex-1 px-5 py-6">
          <Outlet />
        </main>
      </div>

      <ToastStack />
    </div>
  );
}
