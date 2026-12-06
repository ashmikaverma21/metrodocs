// One Axios instance for the whole app: adds the JWT to every request and sends the
// user back to login when the session expires.
import axios from 'axios';

export const TOKEN_KEY = 'metrodocs.token';

export const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response && err.response.status;
    const onLogin = window.location.pathname === '/login';
    if (status === 401 && !onLogin) {
      localStorage.removeItem(TOKEN_KEY);
      window.location.assign('/login?expired=1');
    }
    return Promise.reject(err);
  }
);

// Human-readable message from any API error.
export function errorMessage(err) {
  const data = err && err.response && err.response.data;
  if (data && data.details && data.details.length) return data.details.map((d) => d.message).join('. ');
  if (data && data.error) return data.error;
  if (err && err.message === 'Network Error') return 'Cannot reach the server. Is npm run dev running?';
  return (err && err.message) || 'Something went wrong';
}
