import apiClient from './api';

const mapBackendProduct = (p) => {
  let sellingPrice = p.mrpPaise ? p.mrpPaise / 100 : (Number(p.price) || 0);
  let mrp = p.mrpPaise ? p.mrpPaise / 100 : (Number(p.mrp) || Number(p.price) || 0);
  let discount = p.discountPercent || 0;
  let brand = p.manufacturer || p.brand || 'Oshud Wala Quality Assured';
  let genericName = p.genericName || '';

  if (p.description) {
    try {
      const meta = JSON.parse(p.description);
      if (meta && typeof meta === 'object') {
        if (meta.sellingPrice !== undefined) sellingPrice = Number(meta.sellingPrice);
        else if (meta.sellingPricePaise !== undefined) sellingPrice = Number(meta.sellingPricePaise) / 100;
        if (meta.mrp !== undefined) mrp = Number(meta.mrp);
        else if (meta.mrpPaise !== undefined) mrp = Number(meta.mrpPaise) / 100;
        if (meta.brand) brand = meta.brand;
        if (meta.genericName) genericName = meta.genericName;
        if (meta.discount) discount = parseInt(meta.discount, 10) || 0;
      }
    } catch {}
  }

  if (mrp > sellingPrice && discount === 0) {
    discount = Math.round(((mrp - sellingPrice) / mrp) * 100);
  }

  return {
    id: p.id,
    name: p.name,
    genericName,
    brand,
    category: p.category?.slug || p.categoryId || p.category || 'general',
    categoryName: p.category?.name || p.categoryName || 'General Health',
    strength: p.packSize || p.strength || '',
    dosageForm: p.dosageForm || 'Tablet',
    packaging: p.packSize || p.packaging || 'Standard Pack',
    price: sellingPrice,
    sellingPrice,
    mrp,
    discountPercent: discount,
    prescriptionRequired: Boolean(p.requiresPrescription ?? p.prescriptionRequired),
    rating: p.rating || 4.8,
    reviewCount: p.reviewCount || 0,
    inStock: p.isActive !== false && p.inStock !== false,
    stockCount: p.stockCount || 0,
    image: (p.imageUrls && p.imageUrls[0]) || p.image || '',
    description: p.description || '',
    directions: p.directions || '',
    sideEffects: p.sideEffects || '',
    precautions: p.precautions || '',
  };
};

const __productListCache = new Map();
const __productInflight = new Map();
const PRODUCT_CACHE_TTL_MS = 60 * 1000;
const PRODUCT_SS_PREFIX = 'ow_prod_cache_v1_';

const buildProductCacheKey = ({ category, search, prescriptionRequired, sort, page = 1, limit = 20 } = {}) =>
  JSON.stringify({
    c: category && category !== 'all' ? category : 'all',
    q: search && search.trim() ? search.trim().toLowerCase() : '',
    rx: prescriptionRequired !== null && prescriptionRequired !== undefined ? String(prescriptionRequired) : 'all',
    s: sort || 'featured',
    p: page,
    l: limit,
  });

const readProductCache = (key) => {
  const now = Date.now();
  const mem = __productListCache.get(key);
  if (mem && mem.exp > now) return mem.data;
  try {
    const raw = sessionStorage.getItem(PRODUCT_SS_PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.exp > now && parsed.data) {
        __productListCache.set(key, parsed);
        return parsed.data;
      }
    }
  } catch {}
  return null;
};

const writeProductCache = (key, data) => {
  const entry = { data, exp: Date.now() + PRODUCT_CACHE_TTL_MS };
  if (__productListCache.size > 40) {
    const oldest = __productListCache.keys().next().value;
    if (oldest) __productListCache.delete(oldest);
  }
  __productListCache.set(key, entry);
  try {
    sessionStorage.setItem(PRODUCT_SS_PREFIX + key, JSON.stringify(entry));
  } catch {}
};

export const productService = {
  getCachedProducts(opts = {}) {
    return readProductCache(buildProductCacheKey(opts));
  },

  clearCache() {
    __productListCache.clear();
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(PRODUCT_SS_PREFIX)) sessionStorage.removeItem(k);
      }
    } catch {}
  },

  async getProducts({ category, search, prescriptionRequired, sort, page = 1, limit = 20, forceRefresh = false } = {}) {
    const cacheKey = buildProductCacheKey({ category, search, prescriptionRequired, sort, page, limit });
    if (!forceRefresh) {
      const hit = readProductCache(cacheKey);
      if (hit) return hit;
    }

    if (!forceRefresh && __productInflight.has(cacheKey)) {
      return __productInflight.get(cacheKey);
    }

    const reqPromise = (async () => {
      try {
        const response = await apiClient.get('/products', {
          params: {
            categoryId: category && category !== 'all' ? category : undefined,
            q: search && search.trim() ? search.trim() : undefined,
            requiresPrescription: prescriptionRequired !== null && prescriptionRequired !== undefined ? String(prescriptionRequired) : undefined,
            page,
            limit
          }
        });
        const data = response.data?.data || response.data;
        const rawList = Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.products)
          ? data.products
          : Array.isArray(data)
          ? data
          : [];

        const result = {
          products: rawList.map(mapBackendProduct),
          pagination: {
            total: data?.total || rawList.length,
            pages: data?.totalPages || 1,
            current: data?.page || page,
            limit
          },
          isMock: false
        };
        writeProductCache(cacheKey, result);
        return result;
      } catch (err) {
        console.warn('productService.getProducts error:', err.message);
        return { products: [], pagination: { total: 0, pages: 1, current: page, limit }, isMock: false };
      } finally {
        __productInflight.delete(cacheKey);
      }
    })();

    __productInflight.set(cacheKey, reqPromise);
    return reqPromise;
  },

  async getProductById(id) {
    try {
      const response = await apiClient.get(`/products/${id}`);
      const data = response.data?.data || response.data;
      const rawProd = data?.product || data;
      if (rawProd && rawProd.id) {
        return { product: mapBackendProduct(rawProd), isMock: false };
      }
      return { product: null, isMock: false };
    } catch (err) {
      console.warn('productService.getProductById error:', err.message);
      return { product: null, isMock: false };
    }
  }
};
