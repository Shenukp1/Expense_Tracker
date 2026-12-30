// The purpose of this file is to expose category CRUD API calls for the Settings page.
import { apiFetch } from "./client";

export interface CategoryDto {
  id: string;
  name: string;
  createdAt: string;
}

export const listCategories = (): Promise<CategoryDto[]> =>
  apiFetch<CategoryDto[]>("/api/categories");

export const createCategory = (name: string): Promise<CategoryDto> =>
  apiFetch<CategoryDto>("/api/categories", {
    method: "POST",
    body: JSON.stringify({ name }),
  });

export const renameCategory = (
  id: string,
  name: string,
): Promise<CategoryDto> =>
  apiFetch<CategoryDto>(`/api/categories/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify({ name }),
  });

export const deleteCategory = (id: string): Promise<void> =>
  apiFetch<void>(`/api/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
