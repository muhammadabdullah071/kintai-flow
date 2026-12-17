import {
  configureStore,
  createAsyncThunk,
  createSlice,
  PayloadAction,
} from '@reduxjs/toolkit';
import { TypedUseSelectorHook, useDispatch, useSelector } from 'react-redux';
import { apiFetch, setAccessToken } from '../lib/http';

export type Role = 'OWNER' | 'MANAGER' | 'STAFF';

export interface AuthUser {
  id: string;
  tenantId: string;
  email: string;
  role: Role;
  locale: 'en' | 'ja';
  nameSei: string;
  nameMei: string;
  kanaSei: string;
  kanaMei: string;
  romaji: string;
  employeeNo: string;
  storeIds: string[];
}

interface AuthState {
  user: AuthUser | null;
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
}

const initialAuth: AuthState = { user: null, status: 'idle', error: null };

export const demoLoginThunk = createAsyncThunk(
  'auth/demoLogin',
  async (role: Role, { rejectWithValue }) => {
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ role }),
        skipAuthRefresh: true,
      });
      setAccessToken(res.accessToken);
      return res.user;
    } catch (err) {
      return rejectWithValue(err);
    }
  },
);

export const loginThunk = createAsyncThunk(
  'auth/login',
  async (creds: { email: string; password: string }, { rejectWithValue }) => {
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(creds),
        skipAuthRefresh: true,
      });
      setAccessToken(res.accessToken);
      return res.user;
    } catch (err) {
      return rejectWithValue(err);
    }
  },
);

export const googleLoginThunk = createAsyncThunk(
  'auth/googleLogin',
  async (payload: { credential: string }, { rejectWithValue }) => {
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/google', {
        method: 'POST',
        body: JSON.stringify(payload),
        skipAuthRefresh: true,
      });
      setAccessToken(res.accessToken);
      return res.user;
    } catch (err) {
      return rejectWithValue(err);
    }
  },
);

export const registerThunk = createAsyncThunk(
  'auth/register',
  async (
    payload: {
      companyNameJa: string;
      companyNameKana: string;
      companyNameEn: string;
      storeNameJa: string;
      storeNameEn: string;
      ownerName?: string;
      ownerNameRomaji?: string;
      prefecture: string;
      email: string;
      password: string;
    },
    { rejectWithValue },
  ) => {
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
        skipAuthRefresh: true,
      });
      setAccessToken(res.accessToken);
      return res.user;
    } catch (err) {
      return rejectWithValue(err);
    }
  },
);

export const fetchProfileThunk = createAsyncThunk('auth/fetchProfile', async () => {
  const res = await apiFetch<{ user: AuthUser }>('/profile');
  return res.user;
});

export const logoutThunk = createAsyncThunk('auth/logout', async () => {
  await apiFetch('/auth/logout', { method: 'POST', skipAuthRefresh: true });
  setAccessToken(null);
});

const authSlice = createSlice({
  name: 'auth',
  initialState: initialAuth,
  reducers: {
    sessionSet(s, a: PayloadAction<AuthUser>) {
      s.status = 'succeeded';
      s.error = null;
      s.user = a.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(demoLoginThunk.pending, (s) => {
        s.status = 'loading';
        s.error = null;
      })
      .addCase(demoLoginThunk.fulfilled, (s, a) => {
        s.status = 'succeeded';
        s.user = a.payload;
      })
      .addCase(demoLoginThunk.rejected, (s, a) => {
        s.status = 'failed';
        s.error = a.error.message ?? 'Demo login failed';
      })
      .addCase(loginThunk.pending, (s) => {
        s.status = 'loading';
        s.error = null;
      })
      .addCase(loginThunk.fulfilled, (s, a) => {
        s.status = 'succeeded';
        s.user = a.payload;
      })
      .addCase(loginThunk.rejected, (s, a) => {
        s.status = 'failed';
        s.error = a.error.message ?? 'Login failed';
      })
      .addCase(googleLoginThunk.fulfilled, (s, a) => {
        s.status = 'succeeded';
        s.user = a.payload;
      })
      .addCase(registerThunk.fulfilled, (s, a) => {
        s.status = 'succeeded';
        s.user = a.payload;
      })
      .addCase(fetchProfileThunk.fulfilled, (s, a) => {
        s.user = a.payload;
      })
      .addCase(logoutThunk.fulfilled, (s) => {
        s.user = null;
        s.status = 'idle';
      });
  },
});

export const { sessionSet } = authSlice.actions;

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface UiState {
  theme: 'light' | 'dark' | 'system';
  density: 'comfortable' | 'compact';
  eraDisplay: boolean;
  sidebarOpen: boolean;
  commandPaletteOpen: boolean;
  activeStoreId: string | null;
  toasts: ToastItem[];
}

const initialUi: UiState = {
  theme: (localStorage.getItem('kf_theme') as UiState['theme']) || 'light',
  density: 'comfortable',
  eraDisplay: true,
  sidebarOpen: true,
  commandPaletteOpen: false,
  activeStoreId: null,
  toasts: [],
};

const uiSlice = createSlice({
  name: 'ui',
  initialState: initialUi,
  reducers: {
    setTheme(s, a: PayloadAction<UiState['theme']>) {
      s.theme = a.payload;
      localStorage.setItem('kf_theme', a.payload);
    },
    setDensity(s, a: PayloadAction<UiState['density']>) {
      s.density = a.payload;
    },
    setEraDisplay(s, a: PayloadAction<boolean>) {
      s.eraDisplay = a.payload;
    },
    toggleSidebar(s) {
      s.sidebarOpen = !s.sidebarOpen;
    },
    setCommandPaletteOpen(s, a: PayloadAction<boolean>) {
      s.commandPaletteOpen = a.payload;
    },
    setActiveStoreId(s, a: PayloadAction<string | null>) {
      s.activeStoreId = a.payload;
    },
    pushToast(s, a: PayloadAction<Omit<ToastItem, 'id'>>) {
      s.toasts.push({ ...a.payload, id: `${Date.now()}-${Math.random()}` });
    },
    dismissToast(s, a: PayloadAction<string>) {
      s.toasts = s.toasts.filter((t) => t.id !== a.payload);
    },
  },
});

export const {
  setTheme,
  setDensity,
  setEraDisplay,
  toggleSidebar,
  setCommandPaletteOpen,
  setActiveStoreId,
  pushToast,
  dismissToast,
} = uiSlice.actions;

export const store = configureStore({
  reducer: {
    auth: authSlice.reducer,
    ui: uiSlice.reducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export const useAppDispatch: () => AppDispatch = useDispatch;
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;
