import React, { useState } from 'react';
import {
  Activity,
  Clock,
  Eye,
  FileSearch,
  HardDrive,
  Info,
  LayoutDashboard,
  Menu,
  Play,
  Settings,
  X,
} from 'lucide-react';
import { AppPage } from '../types/recovery';

interface LayoutProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  isScanning: boolean;
  resultsCount: number;
  hasSelectedPreview: boolean;
  children: React.ReactNode;
}

const PAGE_TITLES: Record<AppPage, string> = {
  dashboard: 'Dashboard',
  'start-recovery': 'Start Recovery',
  scanning: 'Scanning',
  'scan-results': 'Scan Results',
  'file-preview': 'File Preview',
  history: 'Recovery History',
  settings: 'Settings',
  about: 'About USB Rescue AI',
};

export function UsbRescueLogo({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="32" height="32" rx="8" fill="#0B162B" stroke="#1E3A5F" strokeWidth="1.5" />
      <path
        d="M18 7.5L26 11.2V17.8C26 22.7 22.6 26.9 18 28.5C13.4 26.9 10 22.7 10 17.8V11.2L18 7.5Z"
        stroke="#38BDF8"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M18 12.5V22.5M18 14.5L14.5 17.5M18 16.5L21.5 19.5"
        stroke="#60A5FA"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="12" r="1.5" fill="#22D3EE" />
      <circle cx="14.2" cy="17.8" r="1.2" fill="#38BDF8" />
      <rect x="20.5" y="18.6" width="2.2" height="2.2" rx="0.4" fill="#38BDF8" />
    </svg>
  );
}

export function Layout({
  currentPage,
  onNavigate,
  isScanning,
  resultsCount,
  hasSelectedPreview,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{
    id: AppPage;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    meta?: string;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'start-recovery', label: 'Start Recovery', icon: HardDrive },
    {
      id: 'scanning',
      label: 'Scanning',
      icon: Activity,
      meta: isScanning ? 'Active' : undefined,
    },
    {
      id: 'scan-results',
      label: 'Scan Results',
      icon: FileSearch,
      meta: resultsCount > 0 ? String(resultsCount) : undefined,
    },
    {
      id: 'file-preview',
      label: 'File Preview',
      icon: Eye,
      meta: hasSelectedPreview ? 'Ready' : undefined,
    },
    { id: 'history', label: 'Recovery History', icon: Clock },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'about', label: 'About USB Rescue AI', icon: Info },
  ];

  const handleSelectPage = (page: AppPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#060B14] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#080F1D] lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-800/80 px-5">
          <UsbRescueLogo className="h-8 w-8 shrink-0" />
          <span className="font-display text-base font-semibold tracking-tight text-white whitespace-nowrap">
            USB Rescue AI
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPage(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                  active
                    ? 'bg-blue-600/15 text-cyan-300'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-cyan-400' : 'text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.meta && (
                  <span
                    className={`ml-2 shrink-0 font-mono text-xs tabular-nums ${
                      item.meta === 'Active' ? 'text-cyan-400' : 'text-slate-400'
                    }`}
                  >
                    {item.meta}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 px-5 py-4">
          <p className="text-xs leading-relaxed text-slate-400">
            Local Browser Engine
            <span className="mx-1.5 text-slate-600">·</span>
            Read-Only
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Zero uploads. All disk carving stays on your device.
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-slate-800 bg-[#080F1D]">
            <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
              <div className="flex items-center gap-3">
                <UsbRescueLogo className="h-7 w-7 shrink-0" />
                <span className="font-display text-base font-semibold text-white whitespace-nowrap">
                  USB Rescue AI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = currentPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPage(item.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                      active
                        ? 'bg-blue-600/15 text-cyan-300'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.meta && (
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {item.meta}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb on left + 1 Primary Action on right */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-800/80 bg-[#060B14]/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-400 truncate">
              <span className="hidden sm:inline text-slate-500">USB Rescue AI</span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-100 truncate">
                {PAGE_TITLES[currentPage]}
              </span>
            </div>
          </div>

          <div className="flex items-center shrink-0">
            {isScanning ? (
              <button
                type="button"
                onClick={() => onNavigate('scanning')}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-cyan-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
              >
                <Activity className="h-4 w-4" aria-hidden="true" />
                View Active Scan
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('start-recovery')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Start Recovery
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1200px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
