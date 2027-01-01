import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { AdminAccessModal } from './components/AdminAccessModal';
import { AuthView } from './components/AuthView';
import { ChatView, type ForceRouteMode } from './components/ChatView';
import { GreetingsFactsView } from './components/GreetingsFactsView';
import { MemoryNotesView } from './components/MemoryNotesView';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  type NewPaymentMethodInput,
  type PlanCheckoutOptions,
  PlansModal,
} from './components/PlansModal';
import { ProjectAuditsTab } from './components/ProjectAuditsTab';
import { ProjectCentreView } from './components/ProjectCentreView';
import { SettingsView } from './components/SettingsView';
import { Sidebar, type WorkspaceView } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { VideoStudioView } from './components/VideoStudioView';
import { VesperControlCentreView } from './components/VesperControlCentreView';
import { KnowledgeTimeMachinePanel } from './components/KnowledgeTimeMachinePanel';
import { VesperIntelligenceLabView } from './components/VesperIntelligenceLabView';
import { BackendConsoleView } from './components/BackendConsoleView';
import { syncSnapshotToOfflineCache } from './offline/offlineRuntime';
import {
  isNavigatorOffline,
  kestrelFetch,
  safeParseJsonResponse,
} from './utils/kestrelApi';
import { consumeSseChatStream } from './utils/sseStream';
import {
  applyVesperAccentsToDocument,
  loadVesperAccents,
  saveVesperAccents,
  type VesperAccentPalette,
} from './utils/themeAccents';
import {
  loadVoiceSettings,
  saveVoiceSettings,
  type VesperVoiceSettings,
} from './utils/voiceSettings';
import { COOKIE_SESSION_MARKER, wsClient } from './utils/wsClient';
import {
  AUTH_PATH,
  extractConversationIdFromPathname,
  pathForView,
  resolveViewFromPathname,
} from './utils/routes';
import {
  getFreshFirebaseIdToken,
  isFirebaseConfigured,
  signInWithGooglePopup,
  signOutFirebase,
  testFirestoreConnection,
} from './firebase/client';
import {
  deleteConversationFromFirestore,
  deleteGreetingQuoteFromFirestore,
  deleteMemoryNoteFromFirestore,
  deleteProjectProfileFromFirestore,
  deleteVerifiedFactFromFirestore,
  fetchFirestoreFacts,
  fetchFirestoreGreetingQuotes,
  loadConversationsFromFirestore,
  loadMemoryNotesFromFirestore,
  loadProjectProfilesFromFirestore,
  persistGreetingQuoteToFirestore,
  persistVerifiedFactToFirestore,
  seedDefaultGreetingsToFirestore,
  submitAdminAccessRequestToFirestore,
  syncAdminAccessRequestStatusInFirestore,
  syncConversationMessageToFirestore,
  syncFirebaseUserProfile,
  syncMemoryNoteToFirestore,
  syncProjectProfileToFirestore,
} from './firebase/firestoreService';
import type {
  AdminAccessOverview,
  AdminInviteSummary,
  AssistantStateSnapshot,
  AuditRecommendationFocus,
  AuthStatusResponse,
  ChatMessage,
  GreetingCategory,
  GreetingQuote,
  ImageAspectRatio,
  MemoryCategory,
  MultimodalAttachment,
  PaymentMethodRecord,
  ProjectWebsiteProfile,
  ReasoningEffort,
  StripeBillingStatus,
  SubscriptionLedgerEntry,
  SubscriptionTierId,
  VerifiedFact,
} from './types/assistant';

function toOfflineCacheHandle(token: string, userId: string): string {
  return token.startsWith('offline-tok') ? token : `offline-cache-${userId}`;
}

export default function App() {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [snapshot, setSnapshot] = useState<AssistantStateSnapshot | null>(null);
  const [cloudFacts, setCloudFacts] = useState<VerifiedFact[]>([]);
  const [cloudGreetings, setCloudGreetings] = useState<GreetingQuote[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const location = useLocation();
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  const [activeConversationId, setActiveConversationId] = useState<string>('');
  const [isSending, setIsSending] = useState(false);
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);
  const [streamingReplyText, setStreamingReplyText] = useState<string | null>(null);
  const [lastFailedSend, setLastFailedSend] = useState<{
    text: string;
    forceRoute: ForceRouteMode;
    attachments?: MultimodalAttachment[];
    reasoningMode?: ReasoningEffort;
    imageAspectRatio?: ImageAspectRatio;
  } | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatErrorCode, setChatErrorCode] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('vesper_sidebar_collapsed_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('vesper_theme_v1');
      if (saved === 'light') return false;
      if (saved === 'dark') return true;
      return true;
    } catch {
      return true;
    }
  });
  const [accentPalette, setAccentPalette] = useState<VesperAccentPalette>(() =>
    loadVesperAccents(),
  );
  const [voiceSettings, setVoiceSettings] = useState<VesperVoiceSettings>(() =>
    loadVoiceSettings(),
  );
  const [plansModalOpen, setPlansModalOpen] = useState(false);
  const [subscriptionLedger, setSubscriptionLedger] = useState<
    SubscriptionLedgerEntry[]
  >([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodRecord[]>([]);
  const [stripeStatus, setStripeStatus] = useState<StripeBillingStatus | null>(null);
  const [adminAccessModalOpen, setAdminAccessModalOpen] = useState(false);
  const [adminAccessOpenedFromSignOut, setAdminAccessOpenedFromSignOut] =
    useState(false);
  const [adminAccessOverview, setAdminAccessOverview] =
    useState<AdminAccessOverview | null>(null);
  const [loadingAdminOverview, setLoadingAdminOverview] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('vesper_theme_v1', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    applyVesperAccentsToDocument(accentPalette);
  }, [accentPalette]);

  const handleAccentPaletteChange = useCallback((next: VesperAccentPalette) => {
    setAccentPalette(next);
    saveVesperAccents(next);
    applyVesperAccentsToDocument(next);
  }, []);

  const handleToggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('vesper_sidebar_collapsed_v1', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleVoiceSettingsChange = useCallback((next: VesperVoiceSettings) => {
    setVoiceSettings(next);
    saveVoiceSettings(next);
  }, []);

  const lastSyncedOfflineSnapRef = useRef<AssistantStateSnapshot | null>(null);
  const offlineSyncIdleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.removeItem('kestrel_session_start_time');
      window.localStorage.removeItem('kestrel_auth_token');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const scheduleOfflineCacheSync = useCallback(
    (token: string, nextSnapshot: AssistantStateSnapshot, immediate = false) => {
      lastSyncedOfflineSnapRef.current = nextSnapshot;
      if (offlineSyncIdleTimerRef.current !== null) {
        window.clearTimeout(offlineSyncIdleTimerRef.current);
        offlineSyncIdleTimerRef.current = null;
      }
      if (immediate) {
        syncSnapshotToOfflineCache(
          toOfflineCacheHandle(token, nextSnapshot.user.id),
          nextSnapshot,
        );
        return;
      }
      offlineSyncIdleTimerRef.current = window.setTimeout(() => {
        offlineSyncIdleTimerRef.current = null;
        syncSnapshotToOfflineCache(
          toOfflineCacheHandle(token, nextSnapshot.user.id),
          nextSnapshot,
        );
      }, 120);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (offlineSyncIdleTimerRef.current !== null) {
        window.clearTimeout(offlineSyncIdleTimerRef.current);
      }
    };
  }, []);

  const applyAuthenticatedSnapshot = useCallback(
    (token: string, nextSnapshot: AssistantStateSnapshot) => {
      scheduleOfflineCacheSync(token, nextSnapshot);
      setAuthToken(token);
      setSnapshot(nextSnapshot);
      const currentPath = pathnameRef.current.toLowerCase();
      const routeConvId = extractConversationIdFromPathname(pathnameRef.current);
      const fallbackId = nextSnapshot.conversations[0]?.id ?? '';
      const resolvedConvId =
        routeConvId && nextSnapshot.conversations.some((c) => c.id === routeConvId)
          ? routeConvId
          : fallbackId;
      setActiveConversationId((current) =>
        resolvedConvId ||
        (nextSnapshot.conversations.some((c) => c.id === current)
          ? current
          : fallbackId),
      );
      if (
        currentPath === '/' ||
        currentPath === '/auth' ||
        currentPath === '/login'
      ) {
        navigateRef.current(pathForView('chat', resolvedConvId), { replace: true });
      }
      setChatError(null);
      setChatErrorCode(null);
    },
    [scheduleOfflineCacheSync],
  );

  const clearLocalSession = useCallback(() => {
    setAuthToken(null);
    setSnapshot(null);
    setCloudFacts([]);
    setCloudGreetings([]);
    setPaymentMethods([]);
    setSubscriptionLedger([]);
    setStripeStatus(null);
    setAdminAccessModalOpen(false);
    setAdminAccessOpenedFromSignOut(false);
    setAdminAccessOverview(null);
    setActiveConversationId('');
    setLastFailedSend(null);
    setChatError(null);
    setChatErrorCode(null);
    navigateRef.current(AUTH_PATH, { replace: true });
  }, []);

  const renewFirebaseSession = useCallback(async (): Promise<{
    token: string;
    snapshot: AssistantStateSnapshot;
  } | null> => {
    if (!isFirebaseConfigured || isNavigatorOffline()) return null;
    const idToken = await getFreshFirebaseIdToken();
    if (!idToken) return null;
    try {
      const res = await kestrelFetch('/api/auth/firebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      if (!res.ok) return null;
      const data = await safeParseJsonResponse<{
        token?: string;
        snapshot?: AssistantStateSnapshot;
      }>(res);
      if (typeof data.token === 'string' && data.snapshot) {
        scheduleOfflineCacheSync(data.token, data.snapshot);
        setAuthToken(data.token);
        setSnapshot(data.snapshot);
        return {
          token: data.token,
          snapshot: data.snapshot as AssistantStateSnapshot,
        };
      }
    } catch {
      // Renewal failed; caller handles sign-out fallback
    }
    return null;
  }, [scheduleOfflineCacheSync]);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const res = await kestrelFetch('/api/auth/status');
      let shouldCheckState = true;
      if (res.ok) {
        const data = await safeParseJsonResponse<AuthStatusResponse>(res);
        setAuthStatus(data);
        if (data.authenticated === false) {
          shouldCheckState = false;
        }
      }

      if (shouldCheckState) {
        const stateRes = await kestrelFetch('/api/state');
        if (stateRes.ok) {
          const restoredSnapshot =
            await safeParseJsonResponse<AssistantStateSnapshot>(stateRes);
          applyAuthenticatedSnapshot(COOKIE_SESSION_MARKER, restoredSnapshot);
          setLoadError(null);
          return;
        }
      }

      const renewed = await renewFirebaseSession();
      if (renewed) {
        applyAuthenticatedSnapshot(renewed.token, renewed.snapshot);
      }
      setLoadError(null);
    } catch {
      setLoadError('Unable to initialize Vesper workspace.');
    } finally {
      setLoading(false);
    }
  }, [applyAuthenticatedSnapshot, renewFirebaseSession]);

  const didInitAuthRef = useRef(false);
  useEffect(() => {
    if (didInitAuthRef.current) return;
    didInitAuthRef.current = true;
    fetchAuthStatus();
  }, [fetchAuthStatus]);

  useEffect(() => {
    if (authToken && snapshot && lastSyncedOfflineSnapRef.current !== snapshot) {
      scheduleOfflineCacheSync(authToken, snapshot);
    }
  }, [authToken, snapshot, scheduleOfflineCacheSync]);

  useEffect(() => {
    if (authToken) {
      wsClient.connect(authToken);
    } else {
      wsClient.disconnect();
    }
  }, [authToken]);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers || {});
      if (authToken && authToken !== COOKIE_SESSION_MARKER) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      const response = await kestrelFetch(input, { ...init, headers });
      if (response.status === 401) {
        const renewed = await renewFirebaseSession();
        if (renewed) {
          const retryHeaders = new Headers(init.headers || {});
          retryHeaders.set('Authorization', `Bearer ${renewed.token}`);
          return kestrelFetch(input, { ...init, headers: retryHeaders });
        }
        clearLocalSession();
      }
      return response;
    },
    [authToken, renewFirebaseSession, clearLocalSession],
  );

  // Sync subscription ledger, saved payment methods & Stripe status once per active auth session
  const lastFetchedSubUserIdRef = useRef<string | null>(null);
  const currentUserId = snapshot?.user?.id ?? null;
  useEffect(() => {
    if (!authToken || !currentUserId) {
      lastFetchedSubUserIdRef.current = null;
      return;
    }
    const sessionKey = `${authToken}:${currentUserId}`;
    if (lastFetchedSubUserIdRef.current === sessionKey) return;
    lastFetchedSubUserIdRef.current = sessionKey;
    authFetch('/api/subscription')
      .then((res) =>
        res.ok
          ? safeParseJsonResponse<{
              ledger?: SubscriptionLedgerEntry[];
              paymentMethods?: PaymentMethodRecord[];
              stripeStatus?: StripeBillingStatus;
            }>(res)
          : null,
      )
      .then((data) => {
        if (!data) return;
        if (Array.isArray(data.ledger)) setSubscriptionLedger(data.ledger);
        if (Array.isArray(data.paymentMethods)) setPaymentMethods(data.paymentMethods);
        if (data.stripeStatus) setStripeStatus(data.stripeStatus);
      })
      .catch(() => {});
  }, [authToken, currentUserId, authFetch]);

  // Verify returning Stripe Checkout sessions (?stripe=success&session_id=cs_...)
  const stripeVerifyHandledRef = useRef(false);
  useEffect(() => {
    if (!authToken || stripeVerifyHandledRef.current) return;
    const searchParams = new URLSearchParams(window.location.search || '');
    const hashQuery = window.location.hash.includes('?')
      ? window.location.hash.slice(window.location.hash.indexOf('?'))
      : '';
    const hashParams = new URLSearchParams(hashQuery);
    const stripeResult = searchParams.get('stripe') || hashParams.get('stripe');
    const rawSessionId = searchParams.get('session_id') || hashParams.get('session_id');
    const sessionId =
      rawSessionId && /^cs_[a-zA-Z0-9_]{8,200}$/.test(rawSessionId) ? rawSessionId : null;

    const cleanStripeParams = () => {
      try {
        const cleanSearch = new URLSearchParams(window.location.search || '');
        cleanSearch.delete('stripe');
        cleanSearch.delete('session_id');
        const nextSearch = cleanSearch.toString() ? `?${cleanSearch.toString()}` : '';

        let nextHash = window.location.hash || '';
        if (nextHash.includes('?')) {
          const [hashPath, hq] = nextHash.split('?', 2);
          const cleanHashParams = new URLSearchParams(hq);
          cleanHashParams.delete('stripe');
          cleanHashParams.delete('session_id');
          nextHash = cleanHashParams.toString()
            ? `${hashPath}?${cleanHashParams.toString()}`
            : hashPath;
        }
        window.history.replaceState(null, '', `${window.location.pathname}${nextSearch}${nextHash}`);
      } catch {
        // Ignore history API restriction inside sandboxed frames
      }
    };

    if (stripeResult === 'cancelled') {
      stripeVerifyHandledRef.current = true;
      setChatError('Stripe checkout was cancelled — your plan was not changed.');
      setChatErrorCode(null);
      cleanStripeParams();
      return;
    }
    if (stripeResult === 'success' && sessionId) {
      stripeVerifyHandledRef.current = true;
      authFetch('/api/stripe/verify-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      })
        .then((res) =>
          safeParseJsonResponse<{
            verified?: boolean;
            ledger?: SubscriptionLedgerEntry[];
            stripeStatus?: StripeBillingStatus;
            snapshot?: AssistantStateSnapshot;
            error?: string;
          }>(res),
        )
        .then((data) => {
          if (data.snapshot) setSnapshot(data.snapshot);
          if (Array.isArray(data.ledger)) setSubscriptionLedger(data.ledger);
          if (data.stripeStatus) setStripeStatus(data.stripeStatus);
          if (data.error) {
            setChatError(data.error);
          } else {
            setChatError(null);
            setChatErrorCode(null);
          }
          cleanStripeParams();
        })
        .catch((err) => {
          setChatError(
            err instanceof Error
              ? err.message
              : 'Could not verify your Stripe Checkout session. Please refresh Billing in Settings.',
          );
        });
    }
  }, [authToken, authFetch]);

  const handleSignIn = async (email: string, password: string) => {
    const res = await kestrelFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await safeParseJsonResponse<{
      token: string;
      snapshot: AssistantStateSnapshot;
      error?: string;
    }>(res, 'Sign in failed.');
    if (!res.ok) {
      throw new Error(data.error || 'Sign in failed.');
    }
    applyAuthenticatedSnapshot(data.token, data.snapshot);
  };

  const handleRegister = async (
    name: string,
    email: string,
    password: string,
  ) => {
    const res = await kestrelFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await safeParseJsonResponse<{
      token: string;
      snapshot: AssistantStateSnapshot;
      error?: string;
    }>(res, 'Account creation failed.');
    if (!res.ok) {
      throw new Error(data.error || 'Account creation failed.');
    }
    applyAuthenticatedSnapshot(data.token, data.snapshot);
  };

  const handleFreeChat = async () => {
    const res = await kestrelFetch('/api/auth/guest', {
      method: 'POST',
    });
    const data = await safeParseJsonResponse<{
      token: string;
      snapshot: AssistantStateSnapshot;
      error?: string;
    }>(res, 'Could not start Guest Workspace.');
    if (!res.ok) {
      throw new Error(data.error || 'Could not start Guest Workspace.');
    }
    applyAuthenticatedSnapshot(data.token, data.snapshot);
  };

  const handleGoogleSignIn = async () => {
    const cred = await signInWithGooglePopup();
    const idToken = await cred.user.getIdToken();
    const res = await kestrelFetch('/api/auth/firebase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idToken,
        fallbackUser: {
          uid: cred.user.uid,
          email: cred.user.email,
          name: cred.user.displayName,
        },
      }),
    });
    const data = await safeParseJsonResponse<{
      token: string;
      snapshot: AssistantStateSnapshot;
      error?: string;
    }>(res, 'Google sign in failed.');
    if (!res.ok) {
      throw new Error(data.error || 'Google sign in failed.');
    }

    const nextSnapshot = data.snapshot as AssistantStateSnapshot;

    try {
      await syncFirebaseUserProfile(
        cred.user.uid,
        nextSnapshot.user.name,
        nextSnapshot.user.email,
      );
      const [firestoreConvs, firestoreFacts, firestoreMemories, firestoreGreetings] =
        await Promise.all([
          loadConversationsFromFirestore(cred.user.uid),
          fetchFirestoreFacts(),
          loadMemoryNotesFromFirestore(cred.user.uid),
          fetchFirestoreGreetingQuotes(),
        ]);
      if (firestoreFacts.length > 0) {
        setCloudFacts(firestoreFacts);
      }
      if (firestoreGreetings.length > 0) {
        setCloudGreetings(firestoreGreetings);
      }
      if (nextSnapshot.user.role === 'admin') {
        const existingGreetingIds = new Set(firestoreGreetings.map((g) => g.id));
        seedDefaultGreetingsToFirestore(cred.user.uid, existingGreetingIds).catch(
          () => {},
        );
        const firestoreProjects = await loadProjectProfilesFromFirestore().catch(
          () => [] as ProjectWebsiteProfile[],
        );
        if (firestoreProjects.length > 0) {
          const fsIds = new Set(firestoreProjects.map((p) => p.id));
          nextSnapshot.projectProfiles = [
            ...firestoreProjects,
            ...(nextSnapshot.projectProfiles || []).filter((p) => !fsIds.has(p.id)),
          ];
        } else if (nextSnapshot.projectProfiles?.length) {
          for (const proj of nextSnapshot.projectProfiles) {
            syncProjectProfileToFirestore(cred.user.uid, proj).catch(() => {});
          }
        }
      }
      if (firestoreMemories.length > 0) {
        const existingMemIds = new Set(firestoreMemories.map((m) => m.id));
        nextSnapshot.memoryNotes = [
          ...firestoreMemories,
          ...(nextSnapshot.memoryNotes || []).filter((m) => !existingMemIds.has(m.id)),
        ];
      }
      if (firestoreConvs.length > 0) {
        const mergedIds = new Set(firestoreConvs.map((c) => c.id));
        nextSnapshot.conversations = [
          ...firestoreConvs,
          ...nextSnapshot.conversations.filter((c) => !mergedIds.has(c.id)),
        ];
      }
    } catch {
      // Keep active session running if Firestore sync fails
    }

    applyAuthenticatedSnapshot(data.token, nextSnapshot);
  };

  const handleAdminLogin = async (passcode: string) => {
    const res = await kestrelFetch('/api/auth/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = await safeParseJsonResponse<{
      token: string;
      snapshot: AssistantStateSnapshot;
      error?: string;
    }>(res, 'Admin sign in failed.');
    if (!res.ok) {
      throw new Error(data.error || 'Admin sign in failed.');
    }
    applyAuthenticatedSnapshot(data.token, data.snapshot);
  };

  const handleAdminClaim = async (passcode: string) => {
    const res = await kestrelFetch('/api/auth/admin-claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = await safeParseJsonResponse<{
      token: string;
      snapshot: AssistantStateSnapshot;
      error?: string;
    }>(res, 'Unable to set admin passcode.');
    if (!res.ok) {
      throw new Error(data.error || 'Unable to set admin passcode.');
    }
    await fetchAuthStatus();
    applyAuthenticatedSnapshot(data.token, data.snapshot);
  };

  const handleSignOut = async () => {
    try {
      await authFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    try {
      if (snapshot?.user.authProvider === 'firebase') {
        await signOutFirebase();
      }
    } catch {
      // Ignore Firebase sign-out cleanup errors
    }
    clearLocalSession();
  };

  const isAdmin = snapshot?.user.role === 'admin';
  const isFirebaseUser = snapshot?.user.authProvider === 'firebase';
  const hydratedFirebaseUidRef = useRef<string | null>(null);

  useEffect(() => {
    const uid = snapshot?.user?.id;
    if (!authToken || !isFirebaseUser || !uid) {
      hydratedFirebaseUidRef.current = null;
      return;
    }
    if (hydratedFirebaseUidRef.current === uid) return;
    hydratedFirebaseUidRef.current = uid;

    if (isFirebaseConfigured && !isNavigatorOffline()) {
      testFirestoreConnection();
    }

    Promise.all([
      fetchFirestoreFacts(),
      fetchFirestoreGreetingQuotes(),
      loadMemoryNotesFromFirestore(uid),
    ])
      .then(([facts, greetings, memories]) => {
        if (facts.length > 0) setCloudFacts(facts);
        if (greetings.length > 0) setCloudGreetings(greetings);
        if (isAdmin) {
          seedDefaultGreetingsToFirestore(
            uid,
            new Set(greetings.map((g) => g.id)),
          ).catch(() => {});
          loadProjectProfilesFromFirestore()
            .then((cloudProjects) => {
              if (cloudProjects.length > 0) {
                setSnapshot((prev) => {
                  if (!prev) return prev;
                  const ids = new Set(cloudProjects.map((p) => p.id));
                  return {
                    ...prev,
                    projectProfiles: [
                      ...cloudProjects,
                      ...(prev.projectProfiles || []).filter((p) => !ids.has(p.id)),
                    ],
                  };
                });
              }
            })
            .catch(() => {});
        }
        if (memories.length > 0) {
          setSnapshot((prev) => {
            if (!prev) return prev;
            const ids = new Set(memories.map((m) => m.id));
            return {
              ...prev,
              memoryNotes: [
                ...memories,
                ...(prev.memoryNotes || []).filter((m) => !ids.has(m.id)),
              ],
            };
          });
        }
      })
      .catch(() => {
        // Keep active session running if Firestore read is offline or restricted
      });
  }, [authToken, isFirebaseUser, isAdmin, snapshot?.user?.id]);

  const effectiveView: WorkspaceView = resolveViewFromPathname(
    location.pathname,
    isAdmin,
  );

  // Bounded live training polling while admin is signed in and training is active
  const trainingStatus = snapshot?.trainingState?.status;
  const shouldPollTraining =
    Boolean(authToken) &&
    Boolean(snapshot) &&
    isAdmin &&
    !isNavigatorOffline() &&
    (trainingStatus === 'running' ||
      trainingStatus === 'paused_quota' ||
      effectiveView === 'greetings');

  const refreshTrainingStatusRef = useRef<() => Promise<void>>(async () => {});
  refreshTrainingStatusRef.current = async () => {
    try {
      const res = await authFetch('/api/training/status');
      if (res.ok) {
        const data = await res.json();
        if (data.snapshot) {
          setSnapshot(data.snapshot);
        }
      }
    } catch {
      // Ignore background training poll failure
    }
  };

  useEffect(() => {
    if (!shouldPollTraining) return;
    void refreshTrainingStatusRef.current();
    const timer = window.setInterval(() => {
      void refreshTrainingStatusRef.current();
    }, 8500);
    return () => window.clearInterval(timer);
  }, [shouldPollTraining]);

  const syncedFactTimestampsRef = useRef<Map<string, string>>(new Map());
  useEffect(() => {
    if (!isFirebaseUser || !isAdmin || !snapshot?.user?.id || !snapshot.verifiedFacts) {
      return;
    }
    const pendingToSync = snapshot.verifiedFacts
      .filter((f) => {
        if (!f.sourceUrls?.length) return false;
        const prev = syncedFactTimestampsRef.current.get(f.id);
        return prev !== f.updatedAt;
      })
      .slice(0, 6);

    for (const fact of pendingToSync) {
      syncedFactTimestampsRef.current.set(fact.id, fact.updatedAt);
      persistVerifiedFactToFirestore(snapshot.user.id, fact).catch(() => {});
    }
  }, [isFirebaseUser, isAdmin, snapshot?.user?.id, snapshot?.verifiedFacts]);

  const routeConversationId = useMemo(
    () => extractConversationIdFromPathname(location.pathname),
    [location.pathname],
  );

  const activeConversation = useMemo(() => {
    if (!snapshot) return null;
    if (routeConversationId) {
      const matched = snapshot.conversations.find(
        (c) => c.id === routeConversationId,
      );
      if (matched) return matched;
    }
    return (
      snapshot.conversations.find((c) => c.id === activeConversationId) ??
      snapshot.conversations[0] ??
      null
    );
  }, [snapshot, routeConversationId, activeConversationId]);

  useEffect(() => {
    if (
      routeConversationId &&
      snapshot?.conversations.some((c) => c.id === routeConversationId)
    ) {
      setActiveConversationId(routeConversationId);
    }
  }, [routeConversationId, snapshot?.conversations]);

  const handleNewChat = async () => {
    setChatError(null);
    setChatErrorCode(null);
    setLastFailedSend(null);
    try {
      const res = await authFetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'New Chat' }),
      });
      if (res.ok) {
        const data = await res.json();
        setSnapshot(data.snapshot);
        setActiveConversationId(data.conversation.id);
        navigate(pathForView('chat', data.conversation.id));
      }
    } catch {
      setChatError('Could not create a new conversation.');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      const res = await authFetch(`/api/conversations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        const data = await res.json();
        setSnapshot(data.snapshot);
        if (id === activeConversation?.id || id === activeConversationId) {
          const nextId = data.snapshot.conversations[0]?.id ?? '';
          setActiveConversationId(nextId);
          if (location.pathname.startsWith('/chat')) {
            navigate(pathForView('chat', nextId), { replace: true });
          }
        }
        if (isFirebaseUser) {
          deleteConversationFromFirestore(id).catch(() => {});
        }
      }
    } catch {
      setChatError('Could not delete conversation.');
    }
  };

  const handleOpenPlansModal = useCallback(async () => {
    setPlansModalOpen(true);
    if (!authToken) return;
    try {
      const res = await authFetch('/api/subscription');
      if (res.ok) {
        const data = await safeParseJsonResponse<{
          ledger?: SubscriptionLedgerEntry[];
          paymentMethods?: PaymentMethodRecord[];
          stripeStatus?: StripeBillingStatus;
        }>(res);
        if (Array.isArray(data.ledger)) {
          setSubscriptionLedger(data.ledger);
        }
        if (Array.isArray(data.paymentMethods)) {
          setPaymentMethods(data.paymentMethods);
        }
        if (data.stripeStatus) {
          setStripeStatus(data.stripeStatus);
        }
      }
    } catch {
      // Ignore background fetch failure
    }
  }, [authToken, authFetch]);

  const handleStartStripeCheckout = async (
    billingCycle: 'monthly' | 'annual',
  ): Promise<{ url: string }> => {
    const res = await authFetch('/api/stripe/create-checkout-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ billingCycle }),
    });
    const data = await safeParseJsonResponse<{ url?: string; error?: string }>(
      res,
      'Could not start Stripe Checkout.',
    );
    if (!res.ok || !data.url) {
      throw new Error(data.error || 'Could not start Stripe Checkout.');
    }
    return { url: data.url };
  };

  const handleOpenStripePortal = async (): Promise<{ url: string }> => {
    const res = await authFetch('/api/stripe/create-portal-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await safeParseJsonResponse<{ url?: string; error?: string }>(
      res,
      'Could not open Stripe billing portal.',
    );
    if (!res.ok || !data.url) {
      throw new Error(data.error || 'Could not open Stripe billing portal.');
    }
    return { url: data.url };
  };

  const handleAddPaymentMethod = async (
    input: NewPaymentMethodInput,
  ): Promise<PaymentMethodRecord | void> => {
    const res = await authFetch('/api/billing/payment-methods', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await safeParseJsonResponse<{
      paymentMethod?: PaymentMethodRecord;
      paymentMethods?: PaymentMethodRecord[];
      snapshot?: AssistantStateSnapshot;
      error?: string;
    }>(res, 'Could not save payment method.');
    if (!res.ok) {
      throw new Error(data.error || 'Could not save payment method.');
    }
    if (Array.isArray(data.paymentMethods)) {
      setPaymentMethods(data.paymentMethods);
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
    return data.paymentMethod;
  };

  const handleSetDefaultPaymentMethod = async (id: string) => {
    const res = await authFetch(
      `/api/billing/payment-methods/${encodeURIComponent(id)}/default`,
      { method: 'PATCH' },
    );
    const data = await safeParseJsonResponse<{
      paymentMethods?: PaymentMethodRecord[];
      snapshot?: AssistantStateSnapshot;
      error?: string;
    }>(res, 'Could not set default payment method.');
    if (!res.ok) {
      throw new Error(data.error || 'Could not set default payment method.');
    }
    if (Array.isArray(data.paymentMethods)) {
      setPaymentMethods(data.paymentMethods);
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
  };

  const handleDeletePaymentMethod = async (id: string) => {
    const res = await authFetch(
      `/api/billing/payment-methods/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
    const data = await safeParseJsonResponse<{
      paymentMethods?: PaymentMethodRecord[];
      snapshot?: AssistantStateSnapshot;
      error?: string;
    }>(res, 'Could not delete payment method.');
    if (!res.ok) {
      throw new Error(data.error || 'Could not delete payment method.');
    }
    if (Array.isArray(data.paymentMethods)) {
      setPaymentMethods(data.paymentMethods);
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
  };

  const handleSelectPlan = async (
    planId: SubscriptionTierId,
    options?: PlanCheckoutOptions,
  ) => {
    const res = await authFetch('/api/subscription/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId,
        billingCycle: options?.billingCycle ?? 'monthly',
        paymentMethodId: options?.paymentMethodId,
        newPaymentMethod: options?.newPaymentMethod,
        confirmed: true,
      }),
    });
    const data = await safeParseJsonResponse<{
      snapshot?: AssistantStateSnapshot;
      ledger?: SubscriptionLedgerEntry[];
      paymentMethods?: PaymentMethodRecord[];
      error?: string;
    }>(res, 'Unable to update subscription plan.');
    if (!res.ok) {
      throw new Error(data.error || 'Unable to update subscription plan.');
    }
    if (Array.isArray(data.ledger)) {
      setSubscriptionLedger(data.ledger);
    }
    if (Array.isArray(data.paymentMethods)) {
      setPaymentMethods(data.paymentMethods);
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
      setChatError(null);
      setChatErrorCode(null);
    }
  };

  const handleStopGenerating = () => {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
  };

  const handleSendMessage = async (
    text: string,
    forceRoute: ForceRouteMode,
    attachments?: MultimodalAttachment[],
    options?: {
      reasoningMode?: ReasoningEffort;
      imageAspectRatio?: ImageAspectRatio;
    },
  ) => {
    if (!activeConversation) return;
    chatAbortRef.current?.abort();
    const abortController = new AbortController();
    chatAbortRef.current = abortController;

    setIsSending(true);
    setPendingUserText(text);
    setStreamingReplyText('');
    setLastFailedSend(null);
    setChatError(null);
    setChatErrorCode(null);
    let flushRafId: number | null = null;
    const cancelScheduledDeltaFlush = () => {
      if (flushRafId !== null) {
        window.cancelAnimationFrame(flushRafId);
        flushRafId = null;
      }
    };

    try {
      const resolvedRoute: ForceRouteMode =
        forceRoute === 'image' || forceRoute === 'website_builder'
          ? forceRoute
          : 'auto';

      const res = await authFetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortController.signal,
        body: JSON.stringify({
          conversationId: activeConversation.id,
          message: text,
          forceRoute: resolvedRoute,
          reasoningMode: options?.reasoningMode ?? 'balanced',
          imageAspectRatio: options?.imageAspectRatio ?? '1:1',
          ...(cloudFacts.length > 0 ? { extraVerifiedFacts: cloudFacts.slice(0, 20) } : {}),
          ...(cloudGreetings.length > 0 ? { extraGreetingQuotes: cloudGreetings.slice(0, 30) } : {}),
          ...(attachments && attachments.length > 0 ? { attachments: attachments.slice(0, 4) } : {}),
        }),
      });

      if (!res.ok) {
        const errData = await safeParseJsonResponse<{
          error?: string;
          code?: string;
        }>(res).catch(() => ({ error: undefined, code: undefined }));
        if (errData.code) {
          setChatErrorCode(errData.code);
        }
        throw new Error(errData.error || 'Request failed');
      }

      type StreamPayload = {
        conversation?: AssistantStateSnapshot['conversations'][0];
        userMessage?: ChatMessage;
        assistantMessage?: ChatMessage;
        updatedProjectProfiles?: ProjectWebsiteProfile[];
        snapshot?: AssistantStateSnapshot;
      };
      let finalPayload: StreamPayload | null = null;

      const contentType = res.headers.get('content-type') || '';
      if (
        contentType.includes('text/event-stream') &&
        res.body &&
        typeof res.body.getReader === 'function'
      ) {
        const reader = res.body.getReader();
        let latestAccumulated = '';
        const scheduleDeltaRender = (accumulated: string) => {
          latestAccumulated = accumulated;
          if (flushRafId !== null || chatAbortRef.current !== abortController) {
            return;
          }
          flushRafId = window.requestAnimationFrame(() => {
            flushRafId = null;
            if (chatAbortRef.current === abortController) {
              setStreamingReplyText(latestAccumulated);
            }
          });
        };

        const streamResult = await consumeSseChatStream<StreamPayload>(reader, {
          signal: abortController.signal,
          onDelta: (_delta, accumulated) => {
            scheduleDeltaRender(accumulated);
          },
          onErrorCode: (code) => {
            if (chatAbortRef.current === abortController) {
              setChatErrorCode(code);
            }
          },
        });
        cancelScheduledDeltaFlush();
        finalPayload = streamResult.finalPayload;
      } else {
        finalPayload = await safeParseJsonResponse<StreamPayload>(res);
      }

      if (!finalPayload?.snapshot) {
        throw new Error('Incomplete response received from Vesper.');
      }

      cancelScheduledDeltaFlush();
      const applyCompactSnapshot = (incoming: AssistantStateSnapshot) => {
        setSnapshot((prev) => ({
          ...incoming,
          verifiedFacts: incoming.verifiedFacts ?? prev?.verifiedFacts,
          greetingQuotes: incoming.greetingQuotes ?? prev?.greetingQuotes,
        }));
      };
      const isCurrentRequest = chatAbortRef.current === abortController;
      if (isCurrentRequest) {
        // Apply final snapshot and clear streaming state together in one render batch to avoid handoff flicker
        chatAbortRef.current = null;
        applyCompactSnapshot(finalPayload.snapshot);
        setIsSending(false);
        setPendingUserText(null);
        setStreamingReplyText(null);
      } else {
        applyCompactSnapshot(finalPayload.snapshot);
      }

      if (isFirebaseUser && snapshot?.user) {
        if (
          finalPayload.userMessage &&
          finalPayload.assistantMessage &&
          finalPayload.conversation
        ) {
          syncConversationMessageToFirestore(
            snapshot.user.id,
            finalPayload.conversation.id,
            finalPayload.conversation.title,
            finalPayload.userMessage,
            finalPayload.assistantMessage,
          ).catch(() => {});
        }
        if (finalPayload.snapshot.memoryNotes?.length) {
          for (const note of finalPayload.snapshot.memoryNotes.slice(0, 5)) {
            syncMemoryNoteToFirestore(snapshot.user.id, note).catch(() => {});
          }
        }
        if (isAdmin && finalPayload.updatedProjectProfiles?.length) {
          for (const proj of finalPayload.updatedProjectProfiles) {
            syncProjectProfileToFirestore(snapshot.user.id, proj).catch(() => {});
          }
        }
      }
    } catch (err) {
      cancelScheduledDeltaFlush();
      const wasAborted =
        abortController.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError');
      if (!wasAborted && chatAbortRef.current === abortController) {
        setLastFailedSend({
          text,
          forceRoute,
          attachments,
          reasoningMode: options?.reasoningMode,
          imageAspectRatio: options?.imageAspectRatio,
        });
        setChatError(
          err instanceof Error ? err.message : 'Unable to send message.',
        );
      }
    } finally {
      cancelScheduledDeltaFlush();
      if (chatAbortRef.current === abortController) {
        chatAbortRef.current = null;
        setIsSending(false);
        setPendingUserText(null);
        setStreamingReplyText(null);
      }
    }
  };

  const handleRewindAndSend = async (
    keepCount: number,
    newText: string,
    forceRoute: ForceRouteMode = 'auto',
    options?: { reasoningMode?: ReasoningEffort },
  ) => {
    if (!activeConversation || isSending) return;
    const res = await authFetch(
      `/api/conversations/${encodeURIComponent(activeConversation.id)}/rewind`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keepCount }),
      },
    );
    const data = await safeParseJsonResponse<{
      snapshot?: AssistantStateSnapshot;
      error?: string;
    }>(res, 'Could not update conversation history.');
    if (!res.ok || !data.snapshot) {
      setChatError(data.error || 'Could not update conversation history.');
      return;
    }
    setSnapshot(data.snapshot);
    await handleSendMessage(newText, forceRoute, undefined, options);
  };

  const handleRegenerateLast = async (options?: {
    reasoningMode?: ReasoningEffort;
  }) => {
    if (!activeConversation || isSending) return;
    const msgs = activeConversation.messages;
    let lastUserIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      if (msgs[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx < 0) return;
    await handleRewindAndSend(lastUserIdx, msgs[lastUserIdx].content, 'auto', options);
  };

  const handleEditAndResend = async (
    messageIndex: number,
    newText: string,
    options?: { reasoningMode?: ReasoningEffort },
  ) => {
    if (!activeConversation || isSending || !newText.trim()) return;
    await handleRewindAndSend(messageIndex, newText.trim(), 'auto', options);
  };

  const handleTogglePinMessage = async (messageId: string, pinned: boolean) => {
    if (!activeConversation) return;
    const convId = activeConversation.id;
    const previousSnapshot = snapshot;
    const pinnedAt = pinned ? new Date().toISOString() : undefined;

    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        conversations: prev.conversations.map((conv) =>
          conv.id !== convId
            ? conv
            : {
                ...conv,
                messages: conv.messages.map((m) =>
                  m.id !== messageId
                    ? m
                    : pinned
                      ? { ...m, pinned: true, pinnedAt }
                      : { ...m, pinned: false, pinnedAt: undefined },
                ),
              },
        ),
      };
    });

    try {
      const res = await authFetch(
        `/api/conversations/${encodeURIComponent(convId)}/messages/${encodeURIComponent(messageId)}/pin`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pinned }),
        },
      );
      const data = await safeParseJsonResponse<{
        snapshot?: AssistantStateSnapshot;
        error?: string;
      }>(res, 'Could not update pinned message.');
      if (!res.ok || !data.snapshot) {
        if (previousSnapshot) setSnapshot(previousSnapshot);
        setChatError(data.error || 'Could not update pinned message.');
        return;
      }
      setSnapshot(data.snapshot);
    } catch {
      if (previousSnapshot) setSnapshot(previousSnapshot);
      setChatError('Could not update pinned message. Please try again.');
    }
  };

  const handleRemoveMessageArtifact = async (messageId: string) => {
    if (!activeConversation) return;
    const convId = activeConversation.id;

    let nextLocalSnapshot: AssistantStateSnapshot | null = null;
    setSnapshot((prev) => {
      if (!prev) return prev;
      const updated: AssistantStateSnapshot = {
        ...prev,
        conversations: prev.conversations.map((conv) =>
          conv.id !== convId
            ? conv
            : {
                ...conv,
                messages: conv.messages.map((m) =>
                  m.id !== messageId ? m : { ...m, artifact: undefined },
                ),
              },
        ),
      };
      nextLocalSnapshot = updated;
      return updated;
    });

    if (nextLocalSnapshot && authToken) {
      scheduleOfflineCacheSync(authToken, nextLocalSnapshot, true);
    }

    try {
      const res = await authFetch(
        `/api/conversations/${encodeURIComponent(convId)}/messages/${encodeURIComponent(messageId)}/artifact`,
        {
          method: 'DELETE',
        },
      );
      if (res.ok) {
        const data = await safeParseJsonResponse<{
          snapshot?: AssistantStateSnapshot;
        }>(res, 'Could not remove HTML file.');
        if (data.snapshot) {
          setSnapshot(data.snapshot);
        }
      }
    } catch {
      // Local removal stays intact when offline
    }
  };

  const handleCreateVerifiedFact = async (input: {
    topic: string;
    category: string;
    summary: string;
    sourceUrls: string[];
  }) => {
    const res = await authFetch('/api/ai-database/facts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to add verified fact');
    }
    setSnapshot(data.snapshot);
    if (isFirebaseUser && snapshot?.user && data.fact) {
      persistVerifiedFactToFirestore(snapshot.user.id, data.fact).catch(() => {});
    }
  };

  const handleDeleteVerifiedFact = async (id: string) => {
    const res = await authFetch(
      `/api/ai-database/facts/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
    if (res.ok) {
      const data = await res.json();
      setSnapshot(data.snapshot);
      if (isFirebaseUser) {
        deleteVerifiedFactFromFirestore(id).catch(() => {});
      }
    }
  };

  const handleStartTraining = async (input: {
    intervalSeconds: number;
    customTopics: string[];
  }) => {
    const res = await authFetch('/api/training/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Could not start training loop.');
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
  };

  const handleStopTraining = async () => {
    const res = await authFetch('/api/training/stop', {
      method: 'POST',
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Could not stop training loop.');
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
  };

  const handleRunTrainingCycle = async (topic?: string) => {
    const res = await authFetch('/api/training/cycle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(topic ? { topic } : {}),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Research cycle failed.');
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
  };

  const handleRunMaxTraining = async () => {
    const res = await authFetch('/api/training/max-train', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ liveWebCycles: 8 }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Max-knowledge training failed.');
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
    return {
      totalVerifiedFacts: Number(data.totalVerifiedFacts ?? 0),
      totalRagDocuments: Number(data.totalRagDocuments ?? 0),
      addedFacts: Number(data.addedFacts ?? 0),
      indexedDocuments: Number(data.indexedDocuments ?? 0),
      liveCyclesSaved: Number(data.liveCyclesSaved ?? 0),
    };
  };

  const handleCreateMemoryNote = async (
    content: string,
    category: MemoryCategory,
  ) => {
    const res = await authFetch('/api/memory-notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, category }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save memory note.');
    }
    setSnapshot(data.snapshot);
    if (isFirebaseUser && snapshot?.user && data.note) {
      syncMemoryNoteToFirestore(snapshot.user.id, data.note).catch(() => {});
    }
  };

  const handleUpdateMemoryNote = async (
    id: string,
    content: string,
    category: MemoryCategory,
  ) => {
    const res = await authFetch(`/api/memory-notes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, category }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to update memory note.');
    }
    setSnapshot(data.snapshot);
    if (isFirebaseUser && snapshot?.user && data.note) {
      syncMemoryNoteToFirestore(snapshot.user.id, data.note).catch(() => {});
    }
  };

  const handleDeleteMemoryNote = async (id: string) => {
    const res = await authFetch(`/api/memory-notes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      setSnapshot(data.snapshot);
      if (isFirebaseUser) {
        deleteMemoryNoteFromFirestore(id).catch(() => {});
      }
    }
  };

  const handleCreateGreetingQuote = async (input: {
    category: GreetingCategory;
    triggers: string[];
    quoteText: string;
    replyTemplate: string;
  }) => {
    const res = await authFetch('/api/greetings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save greeting quote.');
    }
    setSnapshot(data.snapshot);
    if (data.quote) {
      setCloudGreetings((prev) => [data.quote, ...prev]);
      if (isFirebaseUser && snapshot?.user) {
        persistGreetingQuoteToFirestore(snapshot.user.id, data.quote).catch(
          () => {},
        );
      }
    }
  };

  const handleDeleteGreetingQuote = async (id: string) => {
    const res = await authFetch(`/api/greetings/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      setSnapshot(data.snapshot);
      setCloudGreetings((prev) => prev.filter((g) => g.id !== id));
      if (isFirebaseUser) {
        deleteGreetingQuoteFromFirestore(id).catch(() => {});
      }
    }
  };

  const handleSaveProjectProfile = async (input: {
    id?: string;
    name: string;
    url: string;
    description: string;
    fedData: string;
    recommendationChoices: AuditRecommendationFocus[];
    customGuidance: string;
  }) => {
    const res = await authFetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save project website settings.');
    }
    setSnapshot(data.snapshot);
    if (isFirebaseUser && snapshot?.user && data.project) {
      syncProjectProfileToFirestore(snapshot.user.id, data.project).catch(
        () => {},
      );
    }
  };

  const handleDeleteProjectProfile = async (id: string) => {
    const res = await authFetch(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      setSnapshot(data.snapshot);
      if (isFirebaseUser) {
        deleteProjectProfileFromFirestore(id).catch(() => {});
      }
    }
  };

  const handleAuditProjects = async (projectId?: string) => {
    const res = await authFetch('/api/projects/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(projectId ? { projectId } : {}),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Website audit failed.');
    }
    setSnapshot(data.snapshot);
    if (isFirebaseUser && snapshot?.user && Array.isArray(data.auditedProjects)) {
      for (const proj of data.auditedProjects) {
        syncProjectProfileToFirestore(snapshot.user.id, proj).catch(() => {});
      }
    }
  };

  const headAdminEmail =
    authStatus?.headAdminEmail || 'anshumansribeast@gmail.com';

  const fetchAdminAccessOverview = useCallback(async () => {
    if (!authToken || !isAdmin) return;
    setLoadingAdminOverview(true);
    try {
      const res = await authFetch('/api/admin/access');
      if (res.ok) {
        const data = (await res.json()) as AdminAccessOverview;
        setAdminAccessOverview(data);
      }
    } catch {
      // Ignore background admin overview load failure
    } finally {
      setLoadingAdminOverview(false);
    }
  }, [authToken, isAdmin, authFetch]);

  const handleOpenAdminAccess = (openedFromSignOut = false) => {
    setAdminAccessOpenedFromSignOut(openedFromSignOut);
    setAdminAccessModalOpen(true);
    if (isAdmin) {
      fetchAdminAccessOverview();
    }
  };

  const handleSubmitUserAccessRequest = async (reason: string) => {
    const res = await authFetch('/api/admin/access/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to submit admin access request.');
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
    if (isFirebaseUser && snapshot?.user && data.request) {
      submitAdminAccessRequestToFirestore(snapshot.user.id, data.request).catch(
        () => {},
      );
    }
  };

  const handlePublicRequestAdminAccess = async (input: {
    name: string;
    email: string;
    reason: string;
  }): Promise<{ headAdminEmail: string }> => {
    const res = await kestrelFetch('/api/auth/request-admin-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await safeParseJsonResponse<{
      headAdminEmail?: string;
      error?: string;
    }>(res, 'Failed to submit admin access request.');
    if (!res.ok) {
      throw new Error(data.error || 'Failed to submit admin access request.');
    }
    return {
      headAdminEmail:
        typeof data.headAdminEmail === 'string'
          ? data.headAdminEmail
          : headAdminEmail,
    };
  };

  const handleRedeemAdminCode = async (input: {
    name?: string;
    email: string;
    specialCode: string;
    password: string;
  }) => {
    const fetcher = authToken ? authFetch : kestrelFetch;
    const res = await fetcher('/api/auth/redeem-admin-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await safeParseJsonResponse<{
      token: string;
      snapshot: AssistantStateSnapshot;
      error?: string;
    }>(res, 'Invalid Special Access Code.');
    if (!res.ok) {
      throw new Error(data.error || 'Invalid Special Access Code.');
    }
    applyAuthenticatedSnapshot(data.token, data.snapshot);
    setAdminAccessModalOpen(false);
    setAdminAccessOpenedFromSignOut(false);
  };

  const handleGrantAdminInvite = async (input: {
    email: string;
    name?: string;
    requestId?: string;
  }): Promise<{ invite: AdminInviteSummary; specialCode: string }> => {
    const res = await authFetch('/api/admin/access/grant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Unable to grant Admin access.');
    }
    if (data.overview) {
      setAdminAccessOverview(data.overview);
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
    if (isFirebaseUser && input.requestId) {
      syncAdminAccessRequestStatusInFirestore(
        input.requestId,
        'approved',
        snapshot?.user.email || headAdminEmail,
      ).catch(() => {});
    }
    return {
      invite: data.invite as AdminInviteSummary,
      specialCode: String(data.specialCode || ''),
    };
  };

  const handleRevokeAdmin = async (input: {
    inviteId?: string;
    userId?: string;
  }) => {
    const res = await authFetch('/api/admin/access/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Unable to revoke Admin access.');
    }
    if (data.overview) {
      setAdminAccessOverview(data.overview);
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
  };

  if (loading) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-[#F6F8FC] text-sm text-[#526079] dark:bg-[#090B12] dark:text-[#929AAF]">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="vesper-dot-1 h-2 w-2 rounded-full bg-[#8B5CF6]" />
          <span className="vesper-dot-2 h-2 w-2 rounded-full bg-[#B9A2FF]" />
          <span className="vesper-dot-3 h-2 w-2 rounded-full bg-[#22D3EE]" />
        </div>
        <span className="font-display text-xs tracking-[0.2em] uppercase">
          Loading Vesper
        </span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-[#F6F8FC] px-4 text-center dark:bg-[#090B12]">
        <p className="text-sm font-medium text-[#0F172A] dark:text-[#F5F7FF]">
          {loadError}
        </p>
        <button
          type="button"
          onClick={fetchAuthStatus}
          className="vesper-gradient-btn rounded-xl px-4 py-2 text-xs font-semibold text-white"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  if (!authToken || !snapshot) {
    const authElement = (
      <AuthView
        authStatus={authStatus}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onSignIn={handleSignIn}
        onRegister={handleRegister}
        onFreeChat={handleFreeChat}
        onGoogleSignIn={
          isFirebaseConfigured ? handleGoogleSignIn : undefined
        }
        onAdminLogin={handleAdminLogin}
        onAdminClaim={handleAdminClaim}
        onRedeemAdminCode={handleRedeemAdminCode}
        onRequestAdminAccess={handlePublicRequestAdminAccess}
      />
    );

    return (
      <div className="flex min-h-screen flex-col">
        <OfflineIndicator />
        <div className="flex-1">
          <Routes>
            <Route path="/auth" element={authElement} />
            <Route path="/login" element={<Navigate to="/auth" replace />} />
            <Route path="*" element={authElement} />
          </Routes>
        </div>
      </div>
    );
  }

  const activeGreetings =
    cloudGreetings.length > 0 ? cloudGreetings : snapshot.greetingQuotes ?? [];

  const chatPath = pathForView('chat', activeConversation?.id);

  const currentSubscription = snapshot.subscription ?? snapshot.user.subscription;
  const currentPlanId = currentSubscription?.planId ?? 'free';
  const currentPlanName = currentSubscription?.planName ?? 'Free';
  const currentPlanPriceUsd = currentSubscription?.priceMonthlyUsd ?? 0;

  const chatViewElement = (
    <ChatView
      isAdmin={isAdmin}
      userName={snapshot.user.name}
      currentPlanId={currentPlanId}
      messages={activeConversation?.messages ?? []}
      trainingState={snapshot.trainingState}
      verifiedFactCount={snapshot.verifiedFacts?.length ?? 0}
      preferredLanguage={snapshot.preferences?.preferredLanguage ?? 'auto'}
      voiceSettings={voiceSettings}
      isSending={isSending}
      pendingUserText={pendingUserText}
      streamingReplyText={streamingReplyText}
      errorMessage={chatError}
      errorCode={chatErrorCode}
      canRetry={Boolean(lastFailedSend)}
      onRetry={
        lastFailedSend
          ? () =>
              handleSendMessage(
                lastFailedSend.text,
                lastFailedSend.forceRoute,
                lastFailedSend.attachments,
                {
                  reasoningMode: lastFailedSend.reasoningMode,
                  imageAspectRatio: lastFailedSend.imageAspectRatio,
                },
              )
          : undefined
      }
      onStopGenerating={handleStopGenerating}
      onRegenerateLast={handleRegenerateLast}
      onEditAndResend={handleEditAndResend}
      onTogglePinMessage={handleTogglePinMessage}
      conversationId={activeConversation?.id}
      onRemoveArtifact={handleRemoveMessageArtifact}
      onStopTraining={isAdmin ? handleStopTraining : undefined}
      onSendMessage={handleSendMessage}
      verifiedFacts={snapshot.verifiedFacts ?? []}
      authFetch={authFetch}
    />
  );

  const memoryViewElement = (
    <MemoryNotesView
      notes={snapshot.memoryNotes ?? []}
      onCreateNote={handleCreateMemoryNote}
      onUpdateNote={handleUpdateMemoryNote}
      onDeleteNote={handleDeleteMemoryNote}
      authFetch={authFetch}
    />
  );

  const auditsViewElement = (
    <ProjectAuditsTab
      projects={snapshot.projectProfiles ?? []}
      onSaveProject={handleSaveProjectProfile}
      onDeleteProject={handleDeleteProjectProfile}
      onAuditProjects={handleAuditProjects}
    />
  );

  const greetingsViewElement = (
    <GreetingsFactsView
      userName={snapshot.user.name}
      greetingQuotes={activeGreetings}
      verifiedFacts={snapshot.verifiedFacts ?? []}
      trainingState={snapshot.trainingState}
      onStartTraining={handleStartTraining}
      onStopTraining={handleStopTraining}
      onRunTrainingCycle={handleRunTrainingCycle}
      onRunMaxTraining={handleRunMaxTraining}
      onCreateGreetingQuote={handleCreateGreetingQuote}
      onDeleteGreetingQuote={handleDeleteGreetingQuote}
      onCreateVerifiedFact={handleCreateVerifiedFact}
      onDeleteVerifiedFact={handleDeleteVerifiedFact}
    />
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#F6F8FC] text-[#0F172A] dark:bg-[#090B12] dark:text-[#F5F7FF]">
      <Sidebar
        user={snapshot.user}
        activeView={effectiveView}
        conversations={snapshot.conversations}
        activeConversationId={activeConversation?.id ?? ''}
        onSelectConversation={setActiveConversationId}
        onNewChat={handleNewChat}
        onDeleteConversation={handleDeleteConversation}
        onSignOut={handleSignOut}
        onOpenAdminAccess={handleOpenAdminAccess}
        onOpenPlansModal={handleOpenPlansModal}
        currentPlanId={currentPlanId}
        currentPlanName={currentPlanName}
        currentPlanPriceUsd={currentPlanPriceUsd}
        usage={snapshot.usage}
        adminCount={adminAccessOverview?.totalAdminsCount ?? snapshot.adminCount}
        memoryNoteCount={snapshot.memoryNotes?.length ?? 0}
        projectCount={snapshot.projectProfiles?.length ?? 0}
        greetingCount={activeGreetings.length}
        factCount={snapshot.verifiedFacts?.length ?? 0}
        isTrainingRunning={snapshot.trainingState?.status === 'running'}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebarCollapsed}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          isAdmin={isAdmin}
          activeView={effectiveView}
          activeConversationTitle={activeConversation?.title ?? 'New Chat'}
          currentPlanName={currentPlanName}
          currentPlanPriceUsd={currentPlanPriceUsd}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onPrimaryAction={handleNewChat}
          sidebarCollapsed={sidebarCollapsed}
          onExpandSidebar={handleToggleSidebarCollapsed}
        />

        <OfflineIndicator />

        <main className="min-h-0 flex-1 overflow-hidden">
          <Routes>
            <Route path="/" element={<Navigate to={chatPath} replace />} />
            <Route path="/auth" element={<Navigate to={chatPath} replace />} />
            <Route path="/login" element={<Navigate to={chatPath} replace />} />
            <Route path="/chat" element={chatViewElement} />
            <Route path="/chat/:conversationId" element={chatViewElement} />
            <Route
              path="/projects"
              element={<ProjectCentreView authFetch={authFetch} />}
            />
            <Route path="/memory" element={memoryViewElement} />
            <Route
              path="/time-machine"
              element={<KnowledgeTimeMachinePanel authFetch={authFetch} standalone />}
            />
            <Route
              path="/control"
              element={
                isAdmin ? (
                  <VesperControlCentreView authFetch={authFetch} />
                ) : (
                  <Navigate to={chatPath} replace />
                )
              }
            />
            <Route
              path="/studio"
              element={<VideoStudioView authFetch={authFetch} />}
            />
            <Route
              path="/settings"
              element={
                <SettingsView
                  authFetch={authFetch}
                  isAdmin={isAdmin}
                  usage={snapshot.usage}
                  paymentMethods={paymentMethods}
                  stripeStatus={stripeStatus}
                  darkMode={darkMode}
                  onToggleDarkMode={(next) =>
                    setDarkMode((curr) => (typeof next === 'boolean' ? next : !curr))
                  }
                  accentPalette={accentPalette}
                  onAccentPaletteChange={handleAccentPaletteChange}
                  voiceSettings={voiceSettings}
                  onVoiceSettingsChange={handleVoiceSettingsChange}
                  onSelectPlan={handleSelectPlan}
                  onStartStripeCheckout={handleStartStripeCheckout}
                  onOpenStripePortal={handleOpenStripePortal}
                  onAddPaymentMethod={handleAddPaymentMethod}
                  onSetDefaultPaymentMethod={handleSetDefaultPaymentMethod}
                  onDeletePaymentMethod={handleDeletePaymentMethod}
                  onPreferencesUpdated={(prefs) =>
                    setSnapshot((prev) =>
                      prev ? { ...prev, preferences: prefs } : prev,
                    )
                  }
                />
              }
            />
            <Route
              path="/audits"
              element={
                isAdmin ? auditsViewElement : <Navigate to={chatPath} replace />
              }
            />
            <Route
              path="/greetings"
              element={
                isAdmin ? greetingsViewElement : <Navigate to={chatPath} replace />
              }
            />
            <Route
              path="/lab"
              element={
                isAdmin ? (
                  <VesperIntelligenceLabView authFetch={authFetch} />
                ) : (
                  <Navigate to={chatPath} replace />
                )
              }
            />
            <Route
              path="/backend"
              element={
                isAdmin ? (
                  <BackendConsoleView authFetch={authFetch} />
                ) : (
                  <Navigate to={chatPath} replace />
                )
              }
            />
            <Route
              path="/api"
              element={
                isAdmin ? (
                  <Navigate to="/backend" replace />
                ) : (
                  <Navigate to={chatPath} replace />
                )
              }
            />
            <Route path="*" element={<Navigate to={chatPath} replace />} />
          </Routes>
        </main>
      </div>

      <PlansModal
        isOpen={plansModalOpen}
        onClose={() => setPlansModalOpen(false)}
        currentPlanId={currentPlanId}
        subscription={currentSubscription}
        ledger={subscriptionLedger}
        paymentMethods={paymentMethods}
        stripeStatus={stripeStatus}
        onSelectPlan={handleSelectPlan}
        onStartStripeCheckout={handleStartStripeCheckout}
        onOpenStripePortal={handleOpenStripePortal}
        onAddPaymentMethod={handleAddPaymentMethod}
        onSetDefaultPaymentMethod={handleSetDefaultPaymentMethod}
        onDeletePaymentMethod={handleDeletePaymentMethod}
      />

      <AdminAccessModal
        isOpen={adminAccessModalOpen}
        openedFromSignOut={adminAccessOpenedFromSignOut}
        user={snapshot.user}
        headAdminEmail={headAdminEmail}
        overview={adminAccessOverview}
        userAccessRequest={snapshot.userAccessRequest}
        loadingOverview={loadingAdminOverview}
        onClose={() => {
          setAdminAccessModalOpen(false);
          setAdminAccessOpenedFromSignOut(false);
        }}
        onSignOut={handleSignOut}
        onSubmitAccessRequest={handleSubmitUserAccessRequest}
        onRedeemAdminCode={handleRedeemAdminCode}
        onGrantAdminInvite={handleGrantAdminInvite}
        onRevokeAdmin={handleRevokeAdmin}
        onRefreshOverview={fetchAdminAccessOverview}
      />
    </div>
  );
}
