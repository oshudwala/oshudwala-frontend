import apiClient from './client';

export const cartApi = {
  /**
   * Get current cart items (PATIENT role)
   * GET /api/v1/cart
   */
  async getCart() {
    const response = await ((() => { try { const u = JSON.parse(localStorage.getItem('oshud_user') || '{}'); if (u?.role && u.role !== 'PATIENT') return Promise.resolve({ data: { data: { items: [] } } }); } catch {} return apiClient.get('/cart'); })());
    return response.data?.data || response.data;
  },

  /**
   * Add item to cart (PATIENT role)
   * POST /api/v1/cart/items
   * Body: { productId: string, quantity: number, ...metadata }
   */
  async addItem(productId, quantity = 1, metadata = {}) {
    const payload = {
      productId,
      quantity,
      ...(metadata?.name ? { name: metadata.name } : {}),
      ...(metadata?.price !== undefined ? { price: Number(metadata.price) } : {}),
      ...(metadata?.mrp !== undefined ? { mrp: Number(metadata.mrp) } : {}),
      ...(metadata?.image ? { image: metadata.image } : {}),
      ...(metadata?.prescriptionRequired !== undefined ? { prescriptionRequired: Boolean(metadata.prescriptionRequired) } : {}),
      ...(metadata?.requiresPrescription !== undefined ? { requiresPrescription: Boolean(metadata.requiresPrescription) } : {}),
      ...(metadata?.category ? { category: metadata.category } : {}),
      ...(metadata?.categoryId ? { categoryId: metadata.categoryId } : {}),
      ...(metadata?.packSize ? { packSize: metadata.packSize } : {}),
    };
    const response = await apiClient.post('/cart/items', payload);
    return response.data?.data || response.data;
  },

  /**
   * Update item quantity in cart (PATIENT role)
   * PUT /api/v1/cart/items/:productId
   * Body: { quantity: number }
   */
  async updateItemQuantity(productId, quantity) {
    const response = await apiClient.put(`/cart/items/${productId}`, { quantity });
    return response.data?.data || response.data;
  },

  /**
   * Remove item from cart (PATIENT role)
   * DELETE /api/v1/cart/items/:productId
   */
  async removeItem(productId) {
    const response = await apiClient.delete(`/cart/items/${productId}`);
    return response.data?.data || response.data;
  },

  /**
   * Clear all items from cart (PATIENT role)
   * DELETE /api/v1/cart
   */
  async clearCart() {
    const response = await apiClient.delete('/cart');
    return response.data?.data || response.data;
  },
};

export default cartApi;
