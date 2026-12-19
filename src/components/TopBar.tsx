import { BookOpen, FolderOpen, Home, Moon, Scale, Search, Sparkles, Sun, Wrench } from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import type { WorkspaceTab } from '../types/tafsir';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onChangeTab: (tab: WorkspaceTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const NAV_ITEMS: { id: WorkspaceTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'الرئيسية', icon: Home },
  { id: 'compare', label: 'المقارنة', icon: Scale },
  { id: 'search', label: 'الاستقراء', icon: Search },
  { id: 'tools', label: 'الأدوات', icon: Wrench },
  { id: 'researcher', label: 'المساعد', icon: Sparkles },
  { id: 'projects', label: 'المشاريع', icon: FolderOpen },
];

export function TopBar({ activeTab, onChangeTab, theme, onToggleTheme }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#DFD5C3] bg-[#FBF8F2]/95 backdrop-blur-sm dark:border-[#3D3933] dark:bg-[#272522]/95 print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onChangeTab('home')}
          className="inline-flex items-center gap-2.5 text-right whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DFD5C3] bg-[#EFE7D8] text-[#4A3525] dark:border-[#3D3933] dark:bg-[#2F2C28] dark:text-[#C5AE8A]">
            <BookOpen className="h-4.5 w-4.5" />
          </span>
          <span className="font-quran text-xl font-bold tracking-tight text-[#2B2017] dark:text-[#DDD6C9]">
            مكتب الباحث
          </span>
        </button>

        {/* Center Nav */}
        <nav aria-label="التنقل الرئيسي" className="hidden md:flex h-full items-center gap-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTab(id)}
                className={`relative inline-flex h-full items-center gap-1.5 px-3 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#4A3525] dark:text-[#DDD6C9]'
                    : 'text-[#6F5D4C] hover:text-[#2B2017] dark:text-[#9F978A] dark:hover:text-[#DDD6C9]'
                }`}
              >
                <Icon className="h-4 w-4 opacity-80" />
                <span>{label}</span>
                {isActive && (
                  <span className="absolute inset-x-2 bottom-0 h-[2px] bg-[#9A7638] dark:bg-[#A88F68]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Theme toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'التبديل إلى الوضع الليلي' : 'التبديل إلى الوضع النهاري'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 py-2 text-xs font-medium text-[#4A3525] transition-colors hover:bg-[#EFE7D8] whitespace-nowrap shrink-0 cursor-pointer dark:border-[#3D3933] dark:bg-[#2F2C28] dark:text-[#DDD6C9] dark:hover:bg-[#3A3630]"
          >
            {theme === 'light' ? (
              <>
                <Moon className="h-3.5 w-3.5 text-[#9A7638]" />
                <span>ليلي</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-[#C5AE8A]" />
                <span>نهاري</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Nav */}
      <nav
        aria-label="تنقل الجوال"
        className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-[#DFD5C3] px-3 py-1.5 dark:border-[#3D3933]"
      >
        {NAV_ITEMS.map(({ id, label }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#4A3525] text-[#FBF8F2] dark:bg-[#A88F68] dark:text-[#1F1E1C]'
                  : 'text-[#6F5D4C] dark:text-[#9F978A]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
