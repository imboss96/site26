import { requireAccessToken, requestJson } from './mpesaPayoutService';

export type TinyPesaSettings = {
  configured: boolean;
  username: string;
  apiUrl: string;
  source: 'settings' | 'environment' | 'none';
};

const requestTinyPesaSettings = async <T>(path: string, options: RequestInit = {}) => {
  try {
    return await requestJson<T>(path, options);
  } catch (error) {
    if (error instanceof TypeError && error.message.toLowerCase().includes('fetch')) {
      throw new Error('Could not reach the payment backend. Start or restart the local backend on port 3002, or deploy the latest server.js and check VITE_EMAIL_BACKEND_URL.');
    }
    throw error;
  }
};

export async function fetchTinyPesaSettings() {
  const token = await requireAccessToken();
  return requestTinyPesaSettings<TinyPesaSettings>('/api/admin/tinypesa-settings', {
    headers: { Authorization: `Bearer ${token}` }
  });
}

export async function saveTinyPesaSettings(input: {
  username: string;
  apiUrl: string;
  linkApiKey: string;
  callbackToken: string;
}) {
  const token = await requireAccessToken();
  return requestTinyPesaSettings<TinyPesaSettings>('/api/admin/tinypesa-settings', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(input)
  });
}
