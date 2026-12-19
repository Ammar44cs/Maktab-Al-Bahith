import { Settings2 } from 'lucide-react';

interface FooterProps {
  onOpenMcpSettings: () => void;
  serverVersion?: string | null;
  toolsCount?: number;
}

export function Footer({ onOpenMcpSettings, serverVersion, toolsCount }: FooterProps) {
  return (
    <footer className="mt-16 border-t border-[#DFD5C3] bg-[#FBF8F2] dark:border-[#3D3933] dark:bg-[#272522] print:hidden">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-[#6F5D4C] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8 dark:text-[#9F978A]">
        <div className="space-y-1">
          <p className="font-medium text-[#2B2017] dark:text-[#DDD6C9]">
            مكتب الباحث في التفسير · مساحة عمل محلية لطلبة العلم والباحثين
          </p>
          <p>
            تُحفظ مشاريعك وملاحظاتك محلياً على جهازك دون تسجيل دخول · النصوص والتفاسير موثقة من خادم مركز تفسير للدراسات القرآنية
            {serverVersion ? ` · إصدار ${serverVersion}` : ''}
            {toolsCount ? ` · ${toolsCount} أداة متاحة` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenMcpSettings}
          className="inline-flex items-center gap-1.5 self-start sm:self-center text-xs font-medium text-[#6F5D4C] underline-offset-4 transition-colors hover:text-[#4A3525] hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:text-[#9F978A] dark:hover:text-[#DDD6C9]"
        >
          <Settings2 className="h-3.5 w-3.5" />
          <span>إعدادات ربط الخادم (MCP)</span>
        </button>
      </div>
    </footer>
  );
}
