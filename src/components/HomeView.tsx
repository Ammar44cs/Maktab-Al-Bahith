import {
  ArrowLeft,
  BookMarked,
  FileText,
  FolderOpen,
  Library,
  Scale,
  ScrollText,
  Search,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { QuranOverviewData, WorkspaceTab } from '../types/tafsir';

interface HomeViewProps {
  overview: QuranOverviewData | null;
  sourcesCount: number;
  tafsirCount: number;
  scienceCount: number;
  savedQuotesCount: number;
  onNavigate: (tab: WorkspaceTab, subTool?: 'fawaed' | 'surah' | 'sources') => void;
  onOpenAyahSample: (surah: number, ayah: number) => void;
}

interface ToolGuideItem {
  id: string;
  title: string;
  whatItDoes: string;
  whenToUse: string;
  actionLabel: string;
  icon: typeof Scale;
  onClick: () => void;
}

export function HomeView({
  overview,
  sourcesCount,
  tafsirCount,
  scienceCount,
  savedQuotesCount,
  onNavigate,
  onOpenAyahSample,
}: HomeViewProps) {
  const toolGuides: ToolGuideItem[] = [
    {
      id: 'compare',
      title: 'مقارنة التفاسير جنباً إلى جنب',
      whatItDoes:
        'تعرض لك تفاسير ما يصل إلى ٤ أئمة لنفس الآية في أعمدة متقابلة بنصها المحقق، مع كاشف ذكي يبيّن أي المصادر تغطي الآية المختارة.',
      whenToUse: 'عند التحضير لدرس أو كتابة فصل مقارن تريد فيه تتبّع أقوال المفسرين بدقة.',
      actionLabel: 'فتح طاولة المقارنة',
      icon: Scale,
      onClick: () => onNavigate('compare'),
    },
    {
      id: 'word-irab',
      title: 'التحليل الصرفي والإعرابي وأسباب النزول والقراءات',
      whatItDoes:
        'داخل صفحة الآية يمكنك النقر على أي كلمة لمعرفة معناها وإعرابها وصرفها وجذرها وتكرارها، إلى جانب إعراب الآية الكامل وأسباب النزول والقراءات.',
      whenToUse: 'حين تقف عند لفظ قرآني مشكل أو تريد تحرير المعنى النحوي والسياق النزولي.',
      actionLabel: 'جرّب على آية الكرسي',
      icon: ScrollText,
      onClick: () => onOpenAyahSample(2, 255),
    },
    {
      id: 'search',
      title: 'الاستقراء البحثي وخريطة الجذور',
      whatItDoes:
        'بحث نصي سريع في القرآن الكريم، وبحث متوازٍ في ١ إلى ٣ تفاسير في وقت واحد، مع أداة إحصاء الجذر اللغوي وتوزيعه على السور والشواهد.',
      whenToUse: 'لجمع الشواهد في مسألة تفسيرية أو تتبع دلالة لفظ وجذره في عموم القرآن.',
      actionLabel: 'ابدأ الاستقراء والبحث',
      icon: Search,
      onClick: () => onNavigate('search'),
    },
    {
      id: 'fawaed',
      title: 'فوائد صفحات المصحف (٦٠٤ صفحة)',
      whatItDoes:
        'يعرض الفوائد التدبرية والعلمية المستخرجة لصفحة المصحف التي تختارها من ١ إلى ٦٠٤، مع إمكانية نسخ الفائدة موثّقة أو حفظها في مشروعك.',
      whenToUse: 'عند تحضير ورد تدبر أو خاطرة يومية أو مجلس قرآني مبني على صفحة محددة من المصحف.',
      actionLabel: 'تصفح فوائد الصفحات',
      icon: BookMarked,
      onClick: () => onNavigate('tools', 'fawaed'),
    },
    {
      id: 'surah-card',
      title: 'بطاقة السورة الإحصائية والمقاصدية',
      whatItDoes:
        'تجمع لك مقاصد السورة وفضائلها ومقدمتها التعريفية مع إحصاءاتها الدقيقة: ترتيب النزول، عدد الكلمات والحروف والحركات، وأكثر لفظ وتكراراً.',
      whenToUse: 'في مقدمة بحثك عن سورة أو عند تقديم درس تعريفي جامع قبل الشروع في التفسير.',
      actionLabel: 'افتح بطاقة السورة',
      icon: FileText,
      onClick: () => onNavigate('tools', 'surah'),
    },
    {
      id: 'library',
      title: 'مكتبة المصادر المعتمدة وبيان التغطية',
      whatItDoes:
        'دليل كامل لجميع المصادر المتاحة في الخادم (التفاسير وكتب علوم القرآن ولغاتها ومدى تغطية كل مصدر لآيات القرآن الكريم).',
      whenToUse: 'قبل اعتماد مصدر في بحثك لتعرف لغته ونطاق تغطيته (كامل أم شبه كامل أم انتقائي).',
      actionLabel: 'استعراض المكتبة',
      icon: Library,
      onClick: () => onNavigate('tools', 'sources'),
    },
    {
      id: 'researcher',
      title: 'المساعد الذكي المقيّد بالمصادر',
      whatItDoes:
        'مساعد بحثي يجيب عن أسئلتك من خلال استدعاء أدوات الخادم الحقيقية فقط ويعرض لك مسار الأدوات التي اعتمد عليها دون اختلاق نصوص.',
      whenToUse: 'عند صياغة سؤال مركّب تحتاج فيه إلى استكشاف سريع موثّق قبل التحرير النهائي.',
      actionLabel: 'اسأل المساعد',
      icon: Sparkles,
      onClick: () => onNavigate('researcher'),
    },
    {
      id: 'projects',
      title: 'المشاريع ومحرر مسودة البحث والتوثيق',
      whatItDoes:
        'مجلدات محفوظة محلياً على جهازك لجمع الاقتباسات والملاحظات مع توثيقها الأكاديمي التلقائي، ومحرر مسودة يدرج الشواهد ويرتّب قائمة المصادر تلقائياً.',
      whenToUse: 'لتنظيم مادة بحثك كاملة في مكان واحد وتصدير نسخة احتياطية أو طباعة المسودة.',
      actionLabel: savedQuotesCount > 0 ? 'افتح مشاريعك' : 'ابدأ مشروعك الأول',
      icon: FolderOpen,
      onClick: () => onNavigate('projects'),
    },
  ];

  const stats = [
    { label: 'سورة قرآنية', value: overview?.total_surahs ?? 114 },
    { label: 'آية محققة', value: overview?.total_ayahs ?? 6236 },
    { label: 'مصدر تفسير', value: tafsirCount || 28 },
    { label: 'مراجع علوم القرآن', value: scienceCount || 8 },
    { label: 'جذر لغوي', value: overview?.total_unique_roots ?? 1891 },
    { label: 'صفحة مصحف', value: overview?.mushaf_pages ?? 604 },
  ];

  return (
    <div className="space-y-14 pb-8">
      {/* Calm editorial hero */}
      <section className="grid gap-10 border-b border-[#DFD5C3] pb-12 pt-4 lg:grid-cols-12 lg:items-end dark:border-[#3D3933]">
        <div className="space-y-5 lg:col-span-8">
          <p className="text-xs font-medium tracking-wide text-[#9A7638] dark:text-[#C5AE8A]">
            مكتب عمل رقمي لطلبة العلم والباحثين في التفسير · متصل بخادم مركز تفسير
          </p>
          <h1 className="font-quran text-4xl font-bold leading-[1.35] text-[#2B2017] sm:text-5xl text-balance dark:text-[#DDD6C9]">
            مكان واحد للمقارنة والاستقراء وتوثيق البحث التفسيري
          </h1>
          <p className="max-w-2xl text-base leading-[1.9] text-[#6F5D4C] dark:text-[#9F978A]">
            صُمّم «مكتب الباحث في التفسير» ليغنيك عن التشتت بين النوافذ والكتب المصوّرة؛ حيث يجمع
            لك {sourcesCount || 36} مصدراً معتمداً بين التفسير وعلوم القرآن في مساحة هادئة تحفظ
            اقتباساتك محلياً على جهازك مع توثيقها التلقائي باسم المؤلف والكتاب ورقم الآية.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('compare')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#4A3525] px-5 py-3 text-sm font-medium text-[#FBF8F2] transition-opacity hover:opacity-90 cursor-pointer dark:bg-[#A88F68] dark:text-[#1F1E1C]"
            >
              <span>ابدأ مقارنة التفاسير</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tools', 'fawaed')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#DFD5C3] bg-[#FBF8F2] px-5 py-3 text-sm font-medium text-[#4A3525] transition-colors hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#DDD6C9] dark:hover:bg-[#3A3630]"
            >
              <Wrench className="h-4 w-4 text-[#9A7638] dark:text-[#C5AE8A]" />
              <span>استكشف الأدوات الإضافية</span>
            </button>
          </div>
        </div>

        {/* Quiet typographic quick-access */}
        <div className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 lg:col-span-4 dark:border-[#3D3933] dark:bg-[#272522]">
          <h2 className="font-quran text-lg font-bold text-[#2B2017] dark:text-[#DDD6C9]">
            شواهد سريعة للتجربة
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#6F5D4C] dark:text-[#9F978A]">
            افتح إحدى هذه الآيات مباشرةً لمشاهدة المقارنة والإعراب وأسباب النزول والقراءات.
          </p>
          <div className="mt-4 divide-y divide-[#DFD5C3] dark:divide-[#3D3933]">
            {[
              { label: 'سورة الفاتحة · الآية ٤ (القراءات والإعراب)', surah: 1, ayah: 4 },
              { label: 'سورة البقرة · الآية ٢٥٥ (آية الكرسي)', surah: 2, ayah: 255 },
              { label: 'سورة الإخلاص · الآية ٢ (تحليل لفظ الصمد)', surah: 112, ayah: 2 },
              { label: 'سورة العصر · الآية ٣ (مقارنة التفاسير)', surah: 103, ayah: 3 },
            ].map((sample) => (
              <button
                key={`${sample.surah}-${sample.ayah}`}
                type="button"
                onClick={() => onOpenAyahSample(sample.surah, sample.ayah)}
                className="flex w-full items-center justify-between py-2.5 text-right text-xs font-medium text-[#4A3525] transition-colors hover:text-[#9A7638] cursor-pointer dark:text-[#C5AE8A] dark:hover:text-[#DDD6C9]"
              >
                <span>{sample.label}</span>
                <ArrowLeft className="h-3.5 w-3.5 opacity-60 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Live overview metrics strip */}
      <section aria-label="إحصاءات المصحف والمصادر" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] px-4 py-4 dark:border-[#3D3933] dark:bg-[#272522]"
          >
            <div className="font-mono-code text-2xl font-semibold text-[#4A3525] tabular-nums dark:text-[#C5AE8A]">
              {stat.value.toLocaleString('en-US')}
            </div>
            <div className="mt-1 text-xs text-[#6F5D4C] dark:text-[#9F978A]">{stat.label}</div>
          </div>
        ))}
      </section>

      {/* How the workbench helps — plain Arabic guide to every tool */}
      <section className="space-y-6">
        <div className="space-y-2">
          <h2 className="font-quran text-3xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
            دليل أدوات المكتب: ماذا تفعل ومتى تحتاجها؟
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-[#6F5D4C] dark:text-[#9F978A]">
            أضفنا جميع أدوات خادم التفسير داخل واجهات واضحة حتى لا تضيع في مصطلحات تقنية. هذه خلاصة
            وظيفة كل أداة وكيف توظفها في بحثك أو تحضير درسك.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {toolGuides.map((tool) => {
            const Icon = tool.icon;
            return (
              <article
                key={tool.id}
                className="flex flex-col justify-between rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 transition-colors hover:border-[#9A7638]/60 dark:border-[#3D3933] dark:bg-[#272522] dark:hover:border-[#A88F68]/50"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DFD5C3] bg-[#EFE7D8] text-[#4A3525] dark:border-[#3D3933] dark:bg-[#2F2C28] dark:text-[#C5AE8A]">
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                    <h3 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                      {tool.title}
                    </h3>
                  </div>

                  <div className="space-y-2 pt-1 text-sm leading-[1.85] text-[#2B2017]/90 dark:text-[#DDD6C9]">
                    <p>
                      <span className="font-semibold text-[#4A3525] dark:text-[#C5AE8A]">
                        ما وظيفتها؟{' '}
                      </span>
                      {tool.whatItDoes}
                    </p>
                    <p className="text-xs leading-[1.8] text-[#6F5D4C] dark:text-[#9F978A]">
                      <span className="font-semibold text-[#4A3525] dark:text-[#C5AE8A]">
                        متى تحتاجها؟{' '}
                      </span>
                      {tool.whenToUse}
                    </p>
                  </div>
                </div>

                <div className="mt-5 border-t border-[#DFD5C3] pt-3.5 dark:border-[#3D3933]">
                  <button
                    type="button"
                    onClick={tool.onClick}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A7638] transition-colors hover:text-[#4A3525] cursor-pointer dark:text-[#C5AE8A] dark:hover:text-[#DDD6C9]"
                  >
                    <span>{tool.actionLabel}</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Simple workflow note */}
      <section className="rounded-xl border border-[#DFD5C3] bg-[#EFE7D8]/60 p-6 sm:p-8 dark:border-[#3D3933] dark:bg-[#2F2C28]">
        <h2 className="font-quran text-2xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
          مسار العمل المقترح لتحضير درس أو ورقة بحثية
        </h2>
        <div className="mt-5 grid gap-6 md:grid-cols-3 text-sm leading-[1.85]">
          <div>
            <div className="font-mono-code text-xs font-semibold text-[#9A7638] dark:text-[#C5AE8A]">
              01 · جمع المادة
            </div>
            <p className="mt-1.5 text-[#2B2017]/90 dark:text-[#DDD6C9]">
              افتح الآية في «المقارنة»، قارن أقوال المفسرين، واطّلع على أسباب النزول والقراءات
              والإعراب، أو استقرئ الجذور من قسم «الاستقراء».
            </p>
          </div>
          <div>
            <div className="font-mono-code text-xs font-semibold text-[#9A7638] dark:text-[#C5AE8A]">
              02 · الحفظ والتوثيق
            </div>
            <p className="mt-1.5 text-[#2B2017]/90 dark:text-[#DDD6C9]">
              اضغط «حفظ في مشروع» أو «نسخ مع الحاشية» على أي نص؛ يُحفظ الاقتباس حرفياً مع توثيقه
              الأكاديمي وملاحظتك الخاصة.
            </p>
          </div>
          <div>
            <div className="font-mono-code text-xs font-semibold text-[#9A7638] dark:text-[#C5AE8A]">
              03 · التحرير والمراجعة
            </div>
            <p className="mt-1.5 text-[#2B2017]/90 dark:text-[#DDD6C9]">
              انتقل إلى «المشاريع» واكتب مسودة بحثك أو خطة درسك، مع إدراج الشواهد بضغطة واحدة
              وتوليد قائمة المصادر تلقائياً للنسخ أو الطباعة.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
