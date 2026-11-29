import apiClient from './client';

export const categoryApi = {
  /**
   * List all categories
   * GET /api/v1/categories
   */
  async getCategories() {
    const response = await apiClient.get('/categories');
    return response.data?.data || response.data || [];
  },

  /**
   * Super Admin: Create a new category
   * POST /api/v1/categories
   * Body: { name, slug?, parentId?, imageUrl?, sortOrder?, isActive? }
   */
  async createCategory(categoryData) {
    const response = await apiClient.post('/categories', categoryData);
    return response.data?.data || response.data;
  },

  /**
   * Super Admin: Update category
   * PUT /api/v1/categories/:id
   */
  async updateCategory(id, categoryData) {
    const response = await apiClient.put(`/categories/${id}`, categoryData);
    return response.data?.data || response.data;
  },

  /**
   * Super Admin: Delete category
   * DELETE /api/v1/categories/:id
   */
  async deleteCategory(id) {
    const response = await apiClient.delete(`/categories/${id}`);
    return response.data?.data || response.data;
  },

  /**
   * List all category items (Public)
   * GET /api/v1/categories/items
   */
  async getCategoryItems() {
    try {
      const response = await apiClient.get('/categories/items');
      return response.data?.data || response.data || {};
    } catch {
      return null;
    }
  },

  /**
   * Super Admin: Save all category items map
   * POST /api/v1/categories/items
   */
  async saveCategoryItems(itemsMap) {
    const response = await apiClient.post('/categories/items', itemsMap);
    return response.data?.data || response.data;
  },
};

export default categoryApi;
