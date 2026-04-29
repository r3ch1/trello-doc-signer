'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { Users, Settings as SettingsIcon, FileText, History } from 'lucide-react';
import { SyncStatusBadge } from './SyncStatusBadge';
import { ThemeToggle } from './ThemeToggle';
import { startAutoSync } from '@/lib/sync';

const navItems = [
  { href: '/', label: 'Clientes', icon: Users },
  { href: '/templates', label: 'Templates', icon: FileText },
  { href: '/sync-log', label: 'Sincronização', icon: History },
  { href: '/settings', label: 'Configurações', icon: SettingsIcon },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    startAutoSync().catch((e) => console.warn('startAutoSync', e));
  }, []);

  return (
    <div className="flex min-h-screen">
      <aside className="w-56 border-r border-slate-200 bg-white px-3 py-4 flex flex-col dark:border-slate-800 dark:bg-slate-900">
        <div className="px-2 pb-4">
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-50">Jusfy Signer</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Gestão jurídica</p>
        </div>
        <nav className="flex flex-col gap-1">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href !== '/' && pathname?.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="border-b border-slate-200 bg-white px-6 py-3 flex items-center justify-end gap-2 dark:border-slate-800 dark:bg-slate-900">
          <SyncStatusBadge />
          <ThemeToggle />
        </header>
        <div className="flex-1 p-6 overflow-auto">{children}</div>
      </main>
    </div>
  );
}
