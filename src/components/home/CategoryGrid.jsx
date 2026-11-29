import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Layers } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { categoryApi } from '../../services/api/category.api';

export const CategoryGrid = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [categoriesList, setCategoriesList] = useState([]);
  const [itemsMap, setItemsMap] = useState({});
  const [activeParentTab, setActiveParentTab] = useState('');
  const [loading, setLoading] = useState(true);

  const loadItemsMap = async () => {
    try {
      const remoteItems = await categoryApi.getCategoryItems();
      if (remoteItems && typeof remoteItems === 'object' && Object.keys(remoteItems).length > 0) {
        setItemsMap(remoteItems);
        localStorage.setItem('oshud_homepage_category_items', JSON.stringify(remoteItems));
        return;
      }
    } catch (err) {
      console.warn('CategoryGrid: Failed to fetch remote category items:', err.message);
    }

    try {
      const rawItems = localStorage.getItem('oshud_homepage_category_items');
      if (rawItems) {
        const parsed = JSON.parse(rawItems);
        if (parsed && typeof parsed === 'object') {
          setItemsMap(parsed);
          return;
        }
      }
    } catch {}
    setItemsMap({});
  };

  const loadCategories = async () => {
    try {
      // Primary: fetch from real backend /categories
      const backendCats = await categoryApi.getCategories();
      if (Array.isArray(backendCats) && backendCats.length > 0) {
        const mapped = backendCats.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          image: c.imageUrl || '',
          isActive: c.isActive !== false,
          sortOrder: c.sortOrder ?? 0,
        }));
        setCategoriesList(mapped);
        // Cache in localStorage so admin updates trigger re-render
        localStorage.setItem('oshud_homepage_categories', JSON.stringify(mapped));
        setActiveParentTab((prev) =>
          mapped.some((p) => p.id === prev) ? prev : mapped[0].id
        );
      } else {
        // Fallback: try localStorage cache
        const rawCats = localStorage.getItem('oshud_homepage_categories');
        if (rawCats) {
          const parsed = JSON.parse(rawCats);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setCategoriesList(parsed);
            setActiveParentTab((prev) =>
              parsed.some((p) => p.id === prev || p.slug === prev)
                ? prev
                : parsed[0].id || parsed[0].slug
            );
          } else {
            setCategoriesList([]);
          }
        } else {
          setCategoriesList([]);
        }
      }
    } catch (err) {
      console.warn('CategoryGrid: Backend fetch failed, using localStorage:', err.message);
      try {
        const rawCats = localStorage.getItem('oshud_homepage_categories');
        if (rawCats) {
          const parsed = JSON.parse(rawCats);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setCategoriesList(parsed);
            setActiveParentTab((prev) =>
              parsed.some((p) => p.id === prev || p.slug === prev)
                ? prev
                : parsed[0].id || parsed[0].slug
            );
            return;
          }
        }
      } catch {}
      setCategoriesList([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
    loadItemsMap();

    const handleCatUpdate = () => {
      loadCategories();
    };
    const handleItemUpdate = () => {
      loadItemsMap();
    };
    window.addEventListener('oshud_categories_updated', handleCatUpdate);
    window.addEventListener('oshud_category_items_updated', handleItemUpdate);
    window.addEventListener('storage', handleCatUpdate);
    return () => {
      window.removeEventListener('oshud_categories_updated', handleCatUpdate);
      window.removeEventListener('oshud_category_items_updated', handleItemUpdate);
      window.removeEventListener('storage', handleCatUpdate);
    };
  }, []);

  // If still loading or no categories, return null (no demo data)
  if (loading || categoriesList.length === 0) {
    return null;
  }

  // Home page rule: show up to 6 categories and up to 8 items per category tab
  const visibleCategories = categoriesList.slice(0, 6);
  const currentParent = categoriesList.find((p) => p.id === activeParentTab || p.slug === activeParentTab);
  const currentCategoryAllItems =
    itemsMap[activeParentTab] ||
    (currentParent?.id ? itemsMap[currentParent.id] : null) ||
    (currentParent?.slug ? itemsMap[currentParent.slug] : null) ||
    [];
  const visibleCards = currentCategoryAllItems.slice(0, 8);

  return (
    <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8">
      {/* Header */}
      <div className="flex items-end justify-between mb-3 sm:mb-6">
        <div>
          <h2 className="text-base sm:text-2xl font-heading font-extrabold text-forest-800 tracking-tight">
            {t('categories_title', 'Categories')}
          </h2>
          <p className="hidden sm:block text-xs sm:text-sm text-brandText-secondary mt-1">
            {t('categories_subtitle', 'Browse genuine medicines, personal care, and specialized healthcare products')}
          </p>
        </div>

        <Link
          to={`/shop${activeParentTab ? `?category=${activeParentTab}` : ''}`}
          className="inline-flex items-center gap-1 sm:gap-1.5 text-xs sm:text-sm font-bold text-forest-700 hover:text-forest-800 group transition-colors"
        >
          <span>{t('view_all', 'View All in Shop')}</span>
          <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>

      {/* TOP BAR: Horizontal Category Tabs (Only few shown on home page) */}
      <div className="border-b border-brandBorder-subtle/80 pb-2 sm:pb-3 mb-3.5 sm:mb-6">
        <div className="flex gap-4 sm:gap-8 overflow-x-auto no-scrollbar scroll-smooth">
          {visibleCategories.map((parent) => {
            const isActive = activeParentTab === parent.id || activeParentTab === parent.slug;
            return (
              <button
                key={parent.id}
                type="button"
                onClick={() => setActiveParentTab(parent.id)}
                className="group flex-shrink-0 flex flex-col items-center text-center pb-2 relative transition-all focus:outline-none min-w-[72px] sm:min-w-[105px]"
              >
                {/* Product Group Thumbnail */}
                <div className="w-12 h-10 xs:w-14 xs:h-12 sm:w-20 sm:h-14 flex items-center justify-center p-1 transition-transform duration-300 group-hover:scale-105">
                  {parent.image ? (
                    <img
                      src={parent.image}
                      alt={parent.name}
                      className="max-h-full max-w-full object-contain mix-blend-multiply filter drop-shadow-sm"
                      loading="lazy"
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-xl bg-forest-50 text-forest-700 flex items-center justify-center">
                      <Layers className="w-4 h-4" />
                    </div>
                  )}
                </div>

                {/* Tab Label */}
                <span
                  className={`text-[10px] xs:text-[11px] sm:text-xs font-semibold mt-1 transition-colors leading-tight whitespace-nowrap ${
                    isActive
                      ? 'text-forest-800 font-extrabold'
                      : 'text-brandText-secondary group-hover:text-forest-700'
                  }`}
                >
                  {parent.name}
                </span>

                {/* Active Indicator Underline */}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 sm:h-1 bg-gradient-to-r from-[#174F38] via-[#16875B] to-[#174F38] rounded-full animate-fade-in" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* BOTTOM GRID: Category Items (Few shown on home; all shown in Shop) */}
      {visibleCards.length === 0 ? (
        <div className="py-8 text-center text-xs text-brandText-muted">
          No items added to this category yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5 xs:gap-3 sm:gap-4 lg:gap-5 animate-fade-in">
          {visibleCards.map((category) => (
            <div
              key={category.id}
              onClick={() => navigate(`/shop?category=${activeParentTab}`)}
              className="group flex flex-col items-center cursor-pointer select-none"
            >
              <div className="w-full aspect-square rounded-2xl sm:rounded-3xl bg-[#F6F8FC] hover:bg-[#EEF3FA] border border-slate-100/90 hover:border-forest-300/80 shadow-2xs hover:shadow-subtle transition-all duration-300 p-2 xs:p-2.5 sm:p-4 flex items-center justify-center overflow-hidden group-hover:-translate-y-0.5">
                {category.image ? (
                  <img
                    src={category.image}
                    alt={category.name}
                    className="w-full h-full object-contain p-1 mix-blend-multiply group-hover:scale-108 transition-transform duration-300 filter drop-shadow-sm"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-2xl bg-forest-50 text-forest-700 flex items-center justify-center">
                    <Layers className="w-5 h-5" />
                  </div>
                )}
              </div>

              <h3 className="font-heading font-bold text-[10px] xs:text-[11px] sm:text-xs text-forest-900 group-hover:text-forest-700 mt-1.5 sm:mt-2 text-center transition-colors line-clamp-2 leading-tight">
                {category.name}
              </h3>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default CategoryGrid;
