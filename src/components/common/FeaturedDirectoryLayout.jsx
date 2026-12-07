import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Search, X } from 'lucide-react';

/**
 * Shared editorial layout for dedicated Featured Clinics and Featured Doctors directory pages.
 */
export const FeaturedDirectoryLayout = ({
  icon: Icon,
  eyebrow,
  title,
  subtitle,
  backLabel = 'Back to Home',
  secondaryLinkTo,
  secondaryLinkLabel,
  totalCount,
  countLabel,
  isLoading,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  filterOptions = [],
  selectedFilter = 'All',
  onFilterChange,
  FilterChipIcon,
  filteredCount,
  onResetFilters,
  emptyTitle,
  emptyDescription,
  emptyCtaTo,
  emptyCtaLabel,
  hasActiveFilters,
  skeletonAspect = 'aspect-[16/10]',
  children,
}) => {
  return (
    <div className="min-h-[75vh] bg-surface-bg pb-12">
      {/* Crisp Light Header Band */}
      <section className="relative overflow-hidden bg-surface-pure border-b border-brandBorder-subtle">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-forest-50 blur-3xl opacity-90"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-10 w-64 h-64 rounded-full bg-mint-soft blur-3xl opacity-80"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9 space-y-5">
          {/* Top Navigation Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-warm hover:bg-forest-50 border border-brandBorder-subtle text-xs sm:text-sm font-semibold text-forest-800 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-forest-600" />
              <span>{backLabel}</span>
            </Link>

            {secondaryLinkTo && secondaryLinkLabel && (
              <Link
                to={secondaryLinkTo}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-forest-50 hover:bg-forest-100 border border-mint-border text-xs sm:text-sm font-bold text-forest-700 hover:text-forest-900 transition-colors"
              >
                <span>{secondaryLinkLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </Link>
            )}
          </div>

          {/* Title & Highlight Stat */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-forest-50 border border-mint-border text-forest-700 text-[11px] font-bold uppercase tracking-wider">
                {Icon && <Icon className="w-3.5 h-3.5 text-forest-600" />}
                <span>{eyebrow}</span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-heading font-extrabold text-forest-900 tracking-tight leading-tight">
                {title}
              </h1>

              <p className="text-sm sm:text-base text-brandText-secondary leading-relaxed">
                {subtitle}
              </p>
            </div>

            <div className="self-start md:self-end flex items-center gap-3.5 bg-surface-warm border border-mint-border rounded-2xl px-4 py-3 shadow-subtle">
              <div className="w-11 h-11 rounded-xl bg-forest-700 text-white flex items-center justify-center shadow-sm flex-shrink-0">
                {Icon && <Icon className="w-5 h-5" />}
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-forest-700">
                  Featured Directory
                </p>
                <p className="text-lg sm:text-xl font-heading font-extrabold text-forest-900 leading-tight">
                  {isLoading ? '...' : `${totalCount} ${countLabel}`}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">
        {/* Search & Filter Toolbar */}
        <div className="bg-surface-pure rounded-2xl border border-brandBorder-subtle shadow-subtle p-4 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-brandText-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-10 pr-9 py-2.5 text-xs sm:text-sm bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 focus:bg-surface-pure text-brandText-main transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-brandText-muted hover:text-forest-800 hover:bg-forest-50 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {!isLoading && (
              <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-brandText-secondary flex-shrink-0">
                <span>
                  Showing <strong className="text-forest-800">{filteredCount}</strong> of{' '}
                  <strong className="text-forest-800">{totalCount}</strong>
                </span>
                {hasActiveFilters && onResetFilters && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="font-bold text-forest-700 hover:text-forest-900 underline underline-offset-2"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
          </div>

          {filterOptions.length > 2 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 pt-1 border-t border-brandBorder-light">
              {filterOptions.map((option) => {
                const active = selectedFilter === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => onFilterChange(option)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border ${
                      active
                        ? 'bg-forest-700 text-white border-forest-700 shadow-sm'
                        : 'bg-surface-warm text-brandText-secondary border-brandBorder-subtle hover:border-forest-400 hover:text-forest-800 hover:bg-forest-50/60'
                    }`}
                  >
                    {FilterChipIcon && option !== 'All' && <FilterChipIcon className="w-3 h-3" />}
                    <span>{option}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Directory Body */}
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className="bg-surface-pure rounded-3xl p-4 border border-brandBorder-subtle shadow-subtle animate-pulse space-y-3"
              >
                <div className={`w-full ${skeletonAspect} bg-forest-50/90 rounded-2xl`} />
                <div className="h-4 w-3/4 bg-forest-100 rounded" />
                <div className="h-3 w-1/2 bg-forest-50 rounded" />
                <div className="h-9 w-full bg-forest-50 rounded-xl" />
              </div>
            ))}
          </div>
        ) : filteredCount === 0 ? (
          <div className="bg-surface-pure rounded-3xl p-10 sm:p-12 text-center border border-brandBorder-subtle shadow-subtle max-w-lg mx-auto space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-forest-50 border border-mint-border text-forest-700 mx-auto flex items-center justify-center">
              {Icon && <Icon className="w-7 h-7" />}
            </div>
            <h2 className="font-heading font-bold text-lg text-forest-900">
              {emptyTitle}
            </h2>
            <p className="text-xs sm:text-sm text-brandText-secondary leading-relaxed">
              {emptyDescription}
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              {hasActiveFilters && onResetFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="px-4 py-2 rounded-xl text-xs font-bold border border-forest-600 text-forest-700 hover:bg-forest-50 transition-colors"
                >
                  Clear Filters
                </button>
              )}
              {emptyCtaTo && emptyCtaLabel && (
                <Link
                  to={emptyCtaTo}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-forest-700 text-white hover:bg-forest-800 transition-colors shadow-sm"
                >
                  {emptyCtaLabel}
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {children}
          </div>
        )}
      </div>
    </div>
  );
};

export default FeaturedDirectoryLayout;
