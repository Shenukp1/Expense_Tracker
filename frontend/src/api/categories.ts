// The purpose of this file is to provide typed API helpers for listing,
// creating, renaming, and deleting a user's spending categories.

import { apiFetch } from "./client";

export interface CategoryDto {
  id: string;
  name: string;
  createdAt: string;
}

export const getCategories = (): Promise<CategoryDto[]> =>
  apiFetch<CategoryDto[]>("/api/categories");

export const createCategory = (name: string): Promise<CategoryDto> =>
  apiFetch<CategoryDto>("/api/categories", {
    method: "POST",
    body: JSON.stringify({ name }),
  });

export const updateCategory = (
  id: string,
  name: string,
): Promise<CategoryDto> =>
  apiFetch<CategoryDto>(`/api/categories/${id}`, {
    method: "PUT",
    body: JSON.stringify({ name }),
  });

export const deleteCategory = (id: string): Promise<void> =>
  apiFetch<void>(`/api/categories/${id}`, { method: "DELETE" });
