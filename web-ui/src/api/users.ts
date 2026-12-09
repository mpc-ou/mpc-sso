import { api } from './client';
import type { Paginated, User, WebRole } from './types';

export interface CreateUserPayload {
  username: string;
  email?: string;
  password?: string;
  webRole?: WebRole;
  isDisabled?: boolean;

  firstName?: string;
  middleName?: string;
  lastName?: string;
  dob?: string;
  address?: string;
  className?: string;
  mssv?: string;
  faculty?: string;
  phone?: string;
  avatar?: string;
  bio?: string;
}

export interface UpdateUserPayload {
  email?: string | null;
  webRole?: WebRole;
  isDisabled?: boolean;
  isProfileLocked?: boolean;
  password?: string;

  firstName?: string;
  middleName?: string | null;
  lastName?: string;
  dob?: string | null;
  address?: string | null;
  className?: string | null;
  mssv?: string | null;
  faculty?: string | null;
  phone?: string | null;
  avatar?: string | null;
  bio?: string | null;
  discordId?: string | null;
  discordUsername?: string | null;
}

export const usersApi = {
  list: (page = 1, limit = 20, search = '', webRole = '', status = '', sortBy = '', sortOrder = '') => {
    let url = `/admin/users?page=${page}&limit=${limit}`;
    if (search) url += `&search=${encodeURIComponent(search)}`;
    if (webRole) url += `&webRole=${webRole}`;
    if (status) url += `&status=${status}`;
    if (sortBy) url += `&sortBy=${sortBy}`;
    if (sortOrder) url += `&sortOrder=${sortOrder}`;
    return api.get<Paginated<User>>(url);
  },
  listIds: (search = '', webRole = '', status = '') => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (webRole) params.set('webRole', webRole);
    if (status) params.set('status', status);
    const qs = params.toString();
    return api.get<string[]>(`/admin/users/ids${qs ? `?${qs}` : ''}`);
  },
  exportAll: (search = '', webRole = '', status = '') => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (webRole) params.set('webRole', webRole);
    if (status) params.set('status', status);
    const qs = params.toString();
    return api.get<unknown>(`/admin/users/export${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) => api.get<User>(`/admin/users/${id}`),
  create: (payload: CreateUserPayload) => api.post<User>('/admin/users', payload),
  update: (id: string, payload: UpdateUserPayload) =>
    api.patch<User>(`/admin/users/${id}`, payload),
  remove: (id: string) =>
    api.delete<{ id: string; deleted: boolean }>(`/admin/users/${id}`),
  bulkRemove: (ids: string[]) =>
    api.delete<{ count: number }>('/admin/users/bulk', { ids }),
  lockAll: (isProfileLocked: boolean) =>
    api.patch<{ count: number }>('/admin/users/lock-all', { isProfileLocked }),
  bulkLock: (ids: string[], isProfileLocked: boolean) =>
    api.patch<{ count: number }>('/admin/users/bulk-lock', { ids, isProfileLocked }),
  uploadAvatar: (file: File, oldUrl?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    let url = '/admin/users/upload-avatar';
    if (oldUrl) {
      url += `?oldUrl=${encodeURIComponent(oldUrl)}`;
    }
    return api.post<{ url: string }>(url, formData);
  },
};
