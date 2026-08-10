// Central config: reads backend URL from env variable.
// In development, Vite's proxy handles /api → localhost:5001,
// so baseURL is '/api'. In production, it points to the real backend.
const BACKEND = import.meta.env.VITE_BACKEND_URL || '';

export const API_BASE = BACKEND ? `${BACKEND}/api` : '/api';
export const BACKEND_URL = BACKEND || '';
