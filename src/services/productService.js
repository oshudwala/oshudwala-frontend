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

export const productService = {
  async getProducts({ category, search, prescriptionRequired, sort, page = 1, limit = 20 } = {}) {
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

      return {
        products: rawList.map(mapBackendProduct),
        pagination: {
          total: data?.total || rawList.length,
          pages: data?.totalPages || 1,
          current: data?.page || page,
          limit
        },
        isMock: false
      };
    } catch (err) {
      console.warn('productService.getProducts error:', err.message);
      // Return empty list — no demo fallback
      return { products: [], pagination: { total: 0, pages: 1, current: page, limit }, isMock: false };
    }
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
