import React, { useMemo, useRef, useState } from 'react';
import {
  History,
  Search,
  ChevronLeft,
  ChevronRight,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  UPDATE_CATEGORIES,
  UPDATE_LOGS,
  UpdateCategory,
} from '../data/updateLogs';

const ITEMS_PER_PAGE = 6;

export const UpdateLogView: React.FC = () => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    'Semua' | UpdateCategory
  >('Semua');
  const [currentPage, setCurrentPage] = useState(1);
  const topContainerRef = useRef<HTMLDivElement | null>(null);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return UPDATE_LOGS.filter((item) => {
      if (selectedCategory !== 'Semua' && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.version.toLowerCase().includes(q) ||
        item.batchTitle.toLowerCase().includes(q) ||
        item.highlights.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [search, selectedCategory]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
  const paginatedLogs = filteredLogs.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE
  );

  const handleSelectCategory = (cat: 'Semua' | UpdateCategory) => {
    setSelectedCategory(cat);
    setCurrentPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setCurrentPage(1);
  };

  const handlePageChange = (page: number) => {
    const clamped = Math.max(1, Math.min(totalPages, page));
    setCurrentPage(clamped);
    topContainerRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const latestVersion = UPDATE_LOGS[0]?.version ?? 'v1.7';
  const earliestVersion =
    UPDATE_LOGS[UPDATE_LOGS.length - 1]?.version ?? 'v1.0';

  return (
    <div ref={topContainerRef} className="space-y-5">
      <section className="bg-[#12161F] border border-slate-800/90 rounded-xl overflow-hidden">
        {/* Header & Summary */}
        <div className="p-5 sm:p-6 border-b border-slate-800/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400 mb-1">
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-400">
                  <History className="w-3.5 h-3.5" />
                  <span>Riwayat Rilis &amp; Pembaruan</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-300">
                  {earliestVersion} – {latestVersion}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-50">
                Log Update Fitur Aplikasi
              </h1>
              <p className="text-sm text-slate-300 mt-1 max-w-2xl">
                Catatan lengkap seluruh fitur yang telah dibangun sejak rilis awal hingga pembaruan terbaru pada POCO M4 Pro Debloater.
              </p>
            </div>

            <div className="text-left sm:text-right shrink-0">
              <div className="text-xs text-slate-400">Total Pembaruan</div>
              <div className="text-2xl font-display font-bold text-amber-400 tabular-nums">
                {UPDATE_LOGS.length} Fitur
              </div>
            </div>
          </div>

          {/* Search & Category Filters */}
          <div className="pt-2 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Cari fitur, versi (misal: v1.7), DNS, terminal, backup..."
                aria-label="Cari log update fitur"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#0B0E15] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {UPDATE_CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                const count =
                  category === 'Semua'
                    ? UPDATE_LOGS.length
                    : UPDATE_LOGS.filter((i) => i.category === category).length;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => handleSelectCategory(category)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                      active
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'bg-[#0B0E15] text-slate-400 hover:text-slate-100 border border-slate-800/80'
                    }`}
                  >
                    {category} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Changelog Rows */}
        {paginatedLogs.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <p className="text-sm font-medium text-slate-100">
              Tidak ada catatan pembaruan yang cocok.
            </p>
            <p className="text-xs text-slate-400">
              Coba ubah kata kunci pencarian atau pilih kategori &ldquo;Semua&rdquo;.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {paginatedLogs.map((item) => {
              const isLatest = item.version === latestVersion;
              return (
                <article
                  key={item.id}
                  className="p-5 sm:px-6 hover:bg-slate-800/20 transition-colors space-y-2"
                >
                  {/* Unboxed Metadata Strip */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                    <span className="font-mono font-bold text-amber-400 tabular-nums">
                      {item.version}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-300">
                      {item.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.batchTitle}</span>
                    {isLatest && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                          <Sparkles className="w-3 h-3" />
                          <span>Terbaru</span>
                        </span>
                      </>
                    )}
                  </div>

                  <h2 className="text-base font-semibold text-slate-100">
                    {item.title}
                  </h2>

                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
                    {item.description}
                  </p>

                  <ul className="pt-1 space-y-1">
                    {item.highlights.map((hl) => (
                      <li
                        key={hl}
                        className="flex items-start gap-2 text-xs text-slate-400"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination Footer */}
        {filteredLogs.length > 0 && (
          <div className="px-5 sm:px-6 py-4 bg-[#0D1018] border-t border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs text-slate-400 tabular-nums">
              Menampilkan{' '}
              <span className="font-semibold text-slate-200">
                {startIndex + 1}–
                {Math.min(startIndex + ITEMS_PER_PAGE, filteredLogs.length)}
              </span>{' '}
              dari{' '}
              <span className="font-semibold text-slate-200">
                {filteredLogs.length}
              </span>{' '}
              pembaruan · Halaman{' '}
              <span className="font-semibold text-amber-400">{safePage}</span>{' '}
              dari {totalPages}
            </div>

            <nav
              aria-label="Navigasi halaman log update"
              className="flex items-center gap-1.5 flex-wrap"
            >
              <button
                type="button"
                onClick={() => handlePageChange(safePage - 1)}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>

              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                (pageNum) => {
                  const active = pageNum === safePage;
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => handlePageChange(pageNum)}
                      aria-current={active ? 'page' : undefined}
                      className={`min-w-[32px] h-8 px-2 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer tabular-nums ${
                        active
                          ? 'bg-amber-400 text-slate-950'
                          : 'border border-slate-800 bg-[#0B0E15] text-slate-300 hover:border-slate-600 hover:text-slate-100'
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                }
              )}

              <button
                type="button"
                onClick={() => handlePageChange(safePage + 1)}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B0E15] text-slate-200 hover:border-amber-400/70 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </nav>
          </div>
        )}
      </section>
    </div>
  );
};
