import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Filter, SlidersHorizontal, FileText, ArrowRight, X, Building2, Package, ShoppingBag } from 'lucide-react';
import { productService } from '../services/productService';
import { pharmacyApi } from '../services/api/pharmacy.api';
import { categoryApi } from '../services/api/category.api';
import { useCart } from '../context/CartContext';
import ProductCard from '../components/shop/ProductCard';
import PrescriptionModal from '../components/home/PrescriptionModal';
import Button from '../components/common/Button';

export const ShopPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'all';
  const { itemCount, setIsCartDrawerOpen } = useCart();

  const getInitialShopCategories = () => {
    try {
      const raw = localStorage.getItem('oshud_homepage_categories');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const getInitialShopProducts = () => {
    try {
      const cached = productService.getCachedProducts({
        category: initialCategory,
        search: '',
        prescriptionRequired: null,
        sort: 'featured',
      });
      return Array.isArray(cached?.products) ? cached.products : [];
    } catch {
      return [];
    }
  };

  const [products, setProducts] = useState(getInitialShopProducts);
  const [categories, setCategories] = useState(getInitialShopCategories);
  const [loading, setLoading] = useState(() => getInitialShopProducts().length === 0);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [prescriptionFilter, setPrescriptionFilter] = useState('all'); // 'all', 'rx', 'otc'
  const [sortBy, setSortBy] = useState('featured');
  const [isPrescriptionModalOpen, setIsPrescriptionModalOpen] = useState(false);
  const [primaryPharmacy, setPrimaryPharmacy] = useState(null);

  useEffect(() => {
    pharmacyApi.getPrimaryPharmacy().then((p) => {
      if (p) setPrimaryPharmacy(p);
    }).catch(() => {});

    const loadCategories = async () => {
      try {
        // Always fetch from real backend /categories API
        const backendCats = await categoryApi.getCategories();
        if (Array.isArray(backendCats) && backendCats.length > 0) {
          const mapped = backendCats.map((c) => ({
            id: c.id,
            name: c.name,
            slug: c.slug,
            image: c.imageUrl || '',
            isActive: c.isActive !== false,
          }));
          setCategories(mapped);
          localStorage.setItem('oshud_homepage_categories', JSON.stringify(mapped));
        } else {
          setCategories([]);
        }
      } catch (err) {
        console.warn('ShopPage: Backend categories fetch failed, using localStorage:', err.message);
        try {
          const rawCats = localStorage.getItem('oshud_homepage_categories');
          if (rawCats) {
            const parsed = JSON.parse(rawCats);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setCategories(parsed);
              return;
            }
          }
        } catch {}
        setCategories([]);
      }
    };

    const loadCategoryItems = async () => {
      try {
        const remote = await categoryApi.getCategoryItems();
        if (remote && typeof remote === 'object' && Object.keys(remote).length > 0) {
          localStorage.setItem('oshud_homepage_category_items', JSON.stringify(remote));
        }
      } catch {}
    };

    loadCategories();
    loadCategoryItems();
    const handleSync = () => {
      productService.clearCache?.();
      loadCategories();
      loadCategoryItems();
    };
    window.addEventListener('oshud_categories_updated', handleSync);
    window.addEventListener('oshud_category_items_updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('oshud_categories_updated', handleSync);
      window.removeEventListener('oshud_category_items_updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // Sync selectedCategory when URL query parameter changes
  useEffect(() => {
    const catFromUrl = searchParams.get('category');
    if (catFromUrl) {
      setSelectedCategory(catFromUrl);
    }
  }, [searchParams]);

  useEffect(() => {
    const fetchProducts = async () => {
      const cachedHit = productService.getCachedProducts({
        category: selectedCategory,
        search: searchQuery,
        prescriptionRequired: prescriptionFilter === 'rx' ? true : prescriptionFilter === 'otc' ? false : null,
        sort: sortBy,
      });
      if (!cachedHit?.products?.length) {
        setLoading((prev) => (products.length === 0 ? true : prev));
      }
      try {
        let rxReq = null;
        if (prescriptionFilter === 'rx') rxReq = true;
        if (prescriptionFilter === 'otc') rxReq = false;

        const res = await productService.getProducts({
          category: selectedCategory,
          search: searchQuery,
          prescriptionRequired: rxReq,
          sort: sortBy
        });
        const items = Array.isArray(res?.products)
          ? res.products
          : Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res)
          ? res
          : [];

        // Also include items added by admin
        let customItems = [];
        let itemsMap = {};
        try {
          const rawItems = localStorage.getItem('oshud_homepage_category_items');
          if (rawItems) {
            itemsMap = JSON.parse(rawItems);
          }
        } catch {}

        if (!itemsMap || Object.keys(itemsMap).length === 0) {
          try {
            const remote = await categoryApi.getCategoryItems();
            if (remote && typeof remote === 'object') {
              itemsMap = remote;
              localStorage.setItem('oshud_homepage_category_items', JSON.stringify(remote));
            }
          } catch {}
        }

        if (itemsMap && typeof itemsMap === 'object') {
          if (selectedCategory === 'all') {
            const seenIds = new Set();
            Object.values(itemsMap).forEach((list) => {
              if (Array.isArray(list)) {
                list.forEach((item) => {
                  if (item && item.id && !seenIds.has(item.id)) {
                    seenIds.add(item.id);
                    customItems.push(item);
                  }
                });
              }
            });
          } else {
            const targetCat = categories.find((c) => c.slug === selectedCategory || c.id === selectedCategory);
            const targetList =
              itemsMap[selectedCategory] ||
              (targetCat?.id ? itemsMap[targetCat.id] : null) ||
              (targetCat?.slug ? itemsMap[targetCat.slug] : null) ||
              [];
            customItems = Array.isArray(targetList) ? targetList : [];
          }
        }

        const formattedCustom = customItems.map((c) => ({
          id: c.id,
          name: c.name,
          genericName: c.genericName || '',
          brand: c.brand || 'Oshud Wala Assured',
          category: c.categoryId || c.slug || selectedCategory,
          categoryId: c.categoryId || c.slug || selectedCategory,
          price: Number(c.sellingPrice || c.price || c.mrp || 99),
          sellingPrice: Number(c.sellingPrice || c.price || c.mrp || 99),
          mrp: Number(c.mrp || c.sellingPrice || c.price || 120),
          discountPercent: c.discount
            ? parseInt(c.discount, 10) || 0
            : Number(c.mrp) > Number(c.sellingPrice)
            ? Math.round(((Number(c.mrp) - Number(c.sellingPrice)) / Number(c.mrp)) * 100)
            : 0,
          image: c.image || 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&q=80&w=350',
          prescriptionRequired: Boolean(c.prescriptionRequired || c.isRxRequired),
          rating: 4.8,
          reviewCount: 45,
          inStock: c.inStock !== false,
        }));

        const combined = [...formattedCustom, ...items];
        const seen = new Set();
        const seenNames = new Set();
        let unique = combined.filter((it) => {
          const key = it.productId || it.id || String(it.name || "").trim().toLowerCase();
          const nameKey = String(it.name || "").trim().toLowerCase();
          if (seen.has(key) || (nameKey && seenNames.has(nameKey))) return false;
          if (nameKey) seenNames.add(nameKey);
          seen.add(key);
          return true;
        });

        // 1. Filter by category
        if (selectedCategory && selectedCategory !== 'all') {
          const targetCat = categories.find((c) => c.slug === selectedCategory || c.id === selectedCategory);
          const targetId = targetCat?.id;
          const targetSlug = targetCat?.slug;
          unique = unique.filter((it) => {
            const cat = it.category || it.categoryId;
            return (
              cat === selectedCategory ||
              (targetId && cat === targetId) ||
              (targetSlug && cat === targetSlug)
            );
          });
        }

        // 2. Filter by search query
        if (searchQuery && searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          unique = unique.filter(
            (it) =>
              (it.name && it.name.toLowerCase().includes(q)) ||
              (it.genericName && it.genericName.toLowerCase().includes(q)) ||
              (it.brand && it.brand.toLowerCase().includes(q))
          );
        }

        // 3. Filter by prescription requirement (OTC vs Rx)
        if (prescriptionFilter === 'rx') {
          unique = unique.filter((it) => Boolean(it.prescriptionRequired));
        } else if (prescriptionFilter === 'otc') {
          unique = unique.filter((it) => !it.prescriptionRequired);
        }

        // 4. Sort
        if (sortBy === 'price-low') {
          unique.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
        } else if (sortBy === 'price-high') {
          unique.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
        } else if (sortBy === 'rating') {
          unique.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
        }

        setProducts(unique);
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, [selectedCategory, searchQuery, prescriptionFilter, sortBy, categories]);

  const handleCategoryChange = (slug) => {
    setSelectedCategory(slug);
    if (slug === 'all') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', slug);
    }
    setSearchParams(searchParams);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Banner / Prescription CTA */}
      <div className="bg-gradient-to-r from-forest-800 to-forest-900 text-white rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-floating">
        <div className="space-y-2 text-center md:text-left">
          <span className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
            Fast Prescription Dispensing
          </span>
          <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-white">
            Have a Doctor's Prescription?
          </h1>
          <p className="text-xs sm:text-sm text-forest-200 max-w-xl">
            Upload your prescription document or image and our licensed pharmacists will dispense your medicines with 45-minute delivery.
          </p>
        </div>
        <Button
          variant="secondary"
          size="lg"
          leftIcon={FileText}
          onClick={() => setIsPrescriptionModalOpen(true)}
          className="bg-white hover:bg-forest-50 text-forest-800 font-bold shadow-card flex-shrink-0"
        >
          Upload Prescription
        </Button>
      </div>

      {/* Primary Pharmacy Hub Badge */}
      {primaryPharmacy && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-2.5 bg-forest-50 border border-forest-200/80 rounded-2xl text-xs text-forest-900">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-forest-700 flex-shrink-0" />
            <span>
              All catalog medicines & prescriptions fulfilled directly by Primary Hub: <strong>{primaryPharmacy.name}</strong>
              {primaryPharmacy.city ? ` (${primaryPharmacy.city})` : ''}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-forest-800 bg-forest-100 border border-forest-300 px-2 py-0.5 rounded-full uppercase tracking-wider self-start sm:self-auto">
            Authorized Main Store
          </span>
        </div>
      )}

      {/* Search & Filter Header Bar */}
      <div className="bg-surface-pure p-4 sm:p-5 rounded-2xl border border-brandBorder-subtle shadow-subtle space-y-4">
        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
          {/* Search Bar (+ Cart Button beside search bar) */}
          <div className="flex items-center gap-2.5 w-full md:max-w-lg">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-brandText-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by brand, medicine name, or generic composition..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-9 py-3 min-h-[48px] text-xs sm:text-sm bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 text-brandText-main"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-brandText-muted hover:text-brandText-main"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsCartDrawerOpen(true)}
              className="flex items-center justify-center gap-1.5 h-[48px] px-4 rounded-xl bg-forest-800 hover:bg-forest-900 text-white text-xs font-bold shadow-sm hover:scale-[1.02] active:scale-95 border border-forest-700 flex-shrink-0 transition-all"
              aria-label="Open Cart"
            >
              <div className="relative">
                <ShoppingBag className="w-4 h-4 text-emerald-300" />
                {itemCount > 0 && (
                  <span className="absolute -top-2 -right-2 bg-rose-500 text-white text-[9px] font-extrabold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center ring-1 ring-white">
                    {itemCount}
                  </span>
                )}
              </div>
              <span className="font-heading font-extrabold">Cart</span>
            </button>
          </div>

          {/* Quick Filters */}
          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-end">
            {/* Rx Filter */}
            <div className="inline-flex rounded-xl p-1 bg-surface-warm border border-brandBorder-subtle text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPrescriptionFilter('all')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  prescriptionFilter === 'all'
                    ? 'bg-forest-600 text-white shadow-sm'
                    : 'text-brandText-secondary hover:text-forest-700'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setPrescriptionFilter('otc')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  prescriptionFilter === 'otc'
                    ? 'bg-forest-600 text-white shadow-sm'
                    : 'text-brandText-secondary hover:text-forest-700'
                }`}
              >
                OTC
              </button>
              <button
                type="button"
                onClick={() => setPrescriptionFilter('rx')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  prescriptionFilter === 'rx'
                    ? 'bg-forest-600 text-white shadow-sm'
                    : 'text-brandText-secondary hover:text-forest-700'
                }`}
              >
                Rx Required
              </button>
            </div>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl font-medium text-brandText-main focus:outline-none focus:border-forest-500"
            >
              <option value="featured">Sort by: Featured</option>
              <option value="price-low">Price: Low to High</option>
              <option value="price-high">Price: High to Low</option>
              <option value="rating">Top Rated</option>
            </select>
          </div>
        </div>

        {/* Category Pills Slider */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pt-1 border-t border-brandBorder-light">
          <button
            type="button"
            onClick={() => handleCategoryChange('all')}
            className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
              selectedCategory === 'all'
                ? 'bg-forest-700 text-white shadow-subtle'
                : 'bg-forest-50 text-forest-800 hover:bg-forest-100'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => {
            const isActive = selectedCategory === cat.id || selectedCategory === cat.slug;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryChange(cat.id)}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-forest-700 text-white shadow-subtle font-bold'
                    : 'bg-forest-50 text-forest-800 hover:bg-forest-100'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-brandText-secondary px-1">
        <span>
          Showing <span className="font-bold text-forest-800">{(products || []).length}</span> genuine medicines & products
        </span>
      </div>

      {/* Products Grid */}
      {(products || []).length === 0 ? (
        <div className="bg-surface-pure rounded-3xl p-12 text-center border border-brandBorder-subtle space-y-3">
          <div className="w-16 h-16 mx-auto rounded-full bg-forest-50 text-forest-600 flex items-center justify-center">
            <Search className="w-7 h-7" />
          </div>
          <h3 className="font-heading font-bold text-lg text-forest-800">
            No medicines found matching your criteria
          </h3>
          <p className="text-xs text-brandText-secondary max-w-sm mx-auto">
            Try adjusting your search query, clearing filters, or upload your prescription directly.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setPrescriptionFilter('all');
              }}
            >
              Clear All Filters
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsPrescriptionModalOpen(true)}
            >
              Upload Prescription
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {(products || []).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {/* Prescription Upload Modal */}
      <PrescriptionModal
        isOpen={isPrescriptionModalOpen}
        onClose={() => setIsPrescriptionModalOpen(false)}
      />
    </div>
  );
};

export default ShopPage;
