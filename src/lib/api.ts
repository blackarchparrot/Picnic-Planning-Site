import type {
  AdminOverviewPayload,
  CombinationImage,
  FoodCategory,
  FoodItem,
  LiveStatePayload,
  ParticipantProfile,
  PollSettings,
  PredefinedPlatter,
  ResponseRecord,
  SuggestionCategory,
  SuggestionStatus,
  VoteDirection,
} from '../shared/types';
import { getFreshIdToken } from './firebase';
import { prepareImageForUpload } from './imageUpload';

export const MEMBER_STORAGE_KEY = 'ramna_active_member_v3';

export function getStoredMemberId(): string | null {
  try {
    const id = localStorage.getItem(MEMBER_STORAGE_KEY);
    return id ? id.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

export function setStoredMemberId(id: string | null): void {
  try {
    if (id) localStorage.setItem(MEMBER_STORAGE_KEY, id.trim().toLowerCase());
    else localStorage.removeItem(MEMBER_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

async function requestJson<T>(url: string, options: RequestInit = {}, includeBearer = true): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'RamnaPicnic',
    ...((options.headers as Record<string, string>) || {}),
  };

  const activeMember = getStoredMemberId();
  if (activeMember) {
    headers['X-Participant-Id'] = activeMember;
  }

  if (includeBearer) {
    const token = await getFreshIdToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers,
  });

  let data: unknown = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    data = await res.json();
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  getState: () => requestJson<LiveStatePayload>('/api/state'),

  selectParticipant: async (participant_id: string) => {
    setStoredMemberId(participant_id);
    const res = await requestJson<{ participant: ParticipantProfile | null; state: LiveStatePayload }>(
      '/api/participants/select',
      {
        method: 'POST',
        body: JSON.stringify({ participant_id }),
      },
      false,
    );
    return res;
  },

  logoutParticipant: async () => {
    setStoredMemberId(null);
    return requestJson<{ ok: boolean }>('/api/participants/logout', { method: 'POST' }, false);
  },

  updateParticipantColor: (participantId: string, color: string) =>
    requestJson<{ participant: ParticipantProfile | null; state: LiveStatePayload }>(
      `/api/participants/${encodeURIComponent(participantId)}/color`,
      {
        method: 'PUT',
        body: JSON.stringify({ color }),
      },
      false,
    ),

  updateParticipantEmoji: (participantId: string, emoji: string) =>
    requestJson<{ participant: ParticipantProfile | null; state: LiveStatePayload }>(
      `/api/participants/${encodeURIComponent(participantId)}/emoji`,
      {
        method: 'PUT',
        body: JSON.stringify({ emoji }),
      },
      false,
    ),

  submitResponse: (items: Record<string, number>, selected_platter_id: string | null) =>
    requestJson<{ response: ResponseRecord; state: LiveStatePayload }>('/api/responses', {
      method: 'POST',
      body: JSON.stringify({ items, selected_platter_id }),
    }),

  updateResponse: (items: Record<string, number>, selected_platter_id: string | null) =>
    requestJson<{ response: ResponseRecord; state: LiveStatePayload }>('/api/responses/me', {
      method: 'PUT',
      body: JSON.stringify({ items, selected_platter_id }),
    }),

  createSuggestion: (payload: {
    name: string;
    category: SuggestionCategory;
    estimated_price: number;
    description: string;
  }) =>
    requestJson<{ state: LiveStatePayload }>('/api/suggestions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  voteSuggestion: (suggestionId: string, vote: VoteDirection | null) =>
    requestJson<{ state: LiveStatePayload }>(`/api/suggestions/${encodeURIComponent(suggestionId)}/vote`, {
      method: 'PUT',
      body: JSON.stringify({ vote }),
    }),

  // /sunny Admin API (direct server uploads + external image URLs — no Firebase Storage)
  getAdminStatus: () =>
    requestJson<{ admin_authenticated: boolean; admin_configured: boolean }>('/api/admin/status', {}, false),

  claimAdminPassword: (password: string) =>
    requestJson<{ ok: boolean; admin_authenticated: boolean }>('/api/admin/claim', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }, false),

  loginAdmin: (password: string) =>
    requestJson<{ ok: boolean; admin_authenticated: boolean }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }, false),

  logoutAdmin: () =>
    requestJson<{ ok: boolean }>('/api/admin/logout', { method: 'POST' }, false),

  getAdminOverview: () =>
    requestJson<AdminOverviewPayload>('/api/admin/overview', {}, false),

  uploadFoodImage: async (file: File): Promise<string> => {
    const content_base64 = await prepareImageForUpload(file);
    const res = await requestJson<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      body: JSON.stringify({ content_base64 }),
    }, false);
    return res.url;
  },

  createFoodItem: (payload: {
    name: string;
    category: FoodCategory;
    price: number;
    description: string;
    image_url: string;
    max_qty: number;
    is_shared: boolean;
    emoji?: string;
  }) =>
    requestJson<{ item: FoodItem }>('/api/admin/food-items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, false),

  updateFoodItem: (itemId: string, patch: Partial<FoodItem>) =>
    requestJson<{ item: FoodItem }>(`/api/admin/food-items/${encodeURIComponent(itemId)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }, false),

  deleteFoodItem: (itemId: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/food-items/${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
    }, false),

  createCombination: (payload: Omit<CombinationImage, 'combo_id'>) =>
    requestJson<{ combination: CombinationImage }>('/api/admin/combinations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, false),

  updateCombination: (comboId: string, patch: Partial<CombinationImage>) =>
    requestJson<{ combination: CombinationImage }>(`/api/admin/combinations/${encodeURIComponent(comboId)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }, false),

  deleteCombination: (comboId: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/combinations/${encodeURIComponent(comboId)}`, {
      method: 'DELETE',
    }, false),

  createPlatter: (payload: Omit<PredefinedPlatter, 'platter_id' | 'active' | 'sort_order'>) =>
    requestJson<{ platter: PredefinedPlatter }>('/api/admin/platters', {
      method: 'POST',
      body: JSON.stringify(payload),
    }, false),

  updatePlatter: (platterId: string, patch: Partial<PredefinedPlatter>) =>
    requestJson<{ platter: PredefinedPlatter }>(`/api/admin/platters/${encodeURIComponent(platterId)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }, false),

  deletePlatter: (platterId: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/platters/${encodeURIComponent(platterId)}`, {
      method: 'DELETE',
    }, false),

  updateSuggestionStatus: (suggestionId: string, status: SuggestionStatus, add_to_menu: boolean) =>
    requestJson<{ ok: boolean }>(`/api/admin/suggestions/${encodeURIComponent(suggestionId)}`, {
      method: 'PUT',
      body: JSON.stringify({ status, add_to_menu }),
    }, false),

  deleteAdminSuggestion: (suggestionId: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/suggestions/${encodeURIComponent(suggestionId)}`, {
      method: 'DELETE',
    }, false),

  updateAdminResponse: (uid: string, items: Record<string, number>, selected_platter_id?: string | null) =>
    requestJson<{ response: ResponseRecord }>(`/api/admin/responses/${encodeURIComponent(uid)}`, {
      method: 'PUT',
      body: JSON.stringify({ items, selected_platter_id }),
    }, false),

  assignAdminResponse: (uid: string, target_participant_id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/responses/${encodeURIComponent(uid)}/assign`, {
      method: 'POST',
      body: JSON.stringify({ target_participant_id }),
    }, false),

  deleteAdminResponse: (uid: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/responses/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
    }, false),

  updateSettings: (patch: Partial<PollSettings>) =>
    requestJson<{ settings: PollSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }, false),

  resetPoll: (confirmation: string, clear_suggestions: boolean) =>
    requestJson<{ ok: boolean }>('/api/admin/reset-poll', {
      method: 'POST',
      body: JSON.stringify({ confirmation, clear_suggestions }),
    }, false),

  syncFirebaseNow: () =>
    requestJson<{ ok: boolean; rtdb_status: string; rtdb_last_sync_at: string | null; rtdb_error: string | null }>(
      '/api/admin/sync-firebase',
      { method: 'POST' },
      false,
    ),
};
