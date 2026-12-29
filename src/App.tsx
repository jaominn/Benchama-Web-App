import { useCallback, useEffect, useState } from 'react';
import { AuthCard, type AuthMode } from './components/AuthCard';
import { BenchamaHeader } from './components/BenchamaHeader';
import { CreateProfileCard } from './components/CreateProfileCard';
import { HomeView } from './components/HomeView';
import { KnowledgeDetailPage } from './components/KnowledgeDetailPage';
import { PublicCardView } from './components/PublicCardView';
import { ProfilePreviewProvider } from './components/ProfilePreviewContext';
import { SharedContentDetailView } from './components/SharedContentDetailView';
import { WelcomeSplash } from './components/WelcomeSplash';
import {
  type BenchamaAccount,
  getSessionAccount,
  listAllAccounts,
  persistCurrentSession,
  replaceAccountsFromCloud,
  restorePersistedSessionAccount,
  setSessionAccountId,
  subscribeAccountsUpdated,
  upsertAccountFromCloud,
} from './lib/benchamaAuth';
import {
  pushAccountToCloud,
  pushAttendanceToCloud,
  pushPostToCloud,
  pushReactionPrefsToCloud,
  pushSchedulesToCloud,
  pushTaskToCloud,
  subscribeAccountCloudSync,
  subscribeGlobalCloudSync,
} from './lib/benchamaCloudSync';
import {
  listAllAttendanceLocal,
  listTasks,
  replaceAttendanceFromCloud,
  replaceTasksFromCloud,
} from './lib/benchamaData';
import { listPosts, replacePostsFromCloud } from './lib/benchamaDiscussion';
import {
  getUserReactionPrefs,
  replaceReactionPrefsFromCloud,
} from './lib/benchamaReactions';
import {
  getAccountSchedules,
  replaceSchedulesFromCloud,
  fetchAccountSchedulesFromApi,
} from './lib/benchamaSchedule';
import { replaceProfileStarsFromCloud } from './lib/benchamaStars';
import { replaceDirectMessagesFromCloud } from './lib/benchamaDm';
import { replaceSchoolHolidaysFromCloud } from './lib/benchamaHolidays';
import {
  migrateLocalSocialToCloud,
  replaceBlocksFromCloud,
  replaceFollowsFromCloud,
} from './lib/benchamaSocial';
import {
  initKnowledgeCloudSync,
  listKnowledgeItems,
  replaceKnowledgeFromCloud,
} from './lib/benchamaKnowledge';
import { DATA_EVENTS } from './lib/benchamaEvents';
import { replaceAnnouncementsFromCloud } from './lib/benchamaAnnouncements';
import { fetchFacebookNews } from './lib/benchamaNews';
import {
  deriveShareCode,
  getShareParamFromLocation,
  getSharedContentParamFromLocation,
} from './lib/benchamaShare';
import { LanguageProvider } from './lib/benchamaI18n';
import {
  applyAppBgTextureToDocument,
  applyAppLanguageToDocument,
  applyAppThemeToDocument,
  resolveAppBgTexture,
  resolveAppLanguage,
  resolveAppTheme,
  type AppBgTextureId,
  type AppLanguage,
  type AppThemeId,
} from './lib/benchamaTheme';

const CLOUD_MIGRATED_KEY = 'benchamaid_cloud_migrated_v1';
const SOCIAL_MIGRATED_KEY = 'benchamaid_social_migrated_v1';

type Screen = 'auth' | 'create-profile' | 'welcome' | 'home';

function getInitialState(): { screen: Screen; account: BenchamaAccount | null } {
  const existing = getSessionAccount();
  if (!existing) {
    return { screen: 'auth', account: null };
  }
  if (!existing.profileCompleted) {
    return { screen: 'create-profile', account: existing };
  }
  return { screen: 'home', account: existing };
}

export default function App() {
  return <AppContent />;
}

function AppContent() {
  const initial = getInitialState();
  const [sharedLink, setSharedLink] = useState<{
    code: string | null;
    inlinePayload: string | null;
    handle?: string | null;
  }>(() => getShareParamFromLocation());
  const [sharedContent, setSharedContent] = useState<{
    kind: 'post' | 'task' | 'knowledge';
    id: string;
  } | null>(() => {
    const params = getSharedContentParamFromLocation();
    if (params.postId) return { kind: 'post', id: params.postId };
    if (params.taskId) return { kind: 'task', id: params.taskId };
    if (params.knowledgeId) return { kind: 'knowledge', id: params.knowledgeId };
    return null;
  });
  const [knowledgeVersion, setKnowledgeVersion] = useState(0);
  useEffect(() => {
    const bump = () => setKnowledgeVersion((v) => v + 1);
    window.addEventListener(DATA_EVENTS.knowledge, bump);
    return () => window.removeEventListener(DATA_EVENTS.knowledge, bump);
  }, []);
  const [screen, setScreen] = useState<Screen>(initial.screen);
  const [showStartupSplash, setShowStartupSplash] = useState<boolean>(
    () => !sharedLink.code && !sharedLink.inlinePayload && !sharedLink.handle && !sharedContent
  );

  useEffect(() => {
    if (!sharedLink.code && sharedLink.handle) {
      let active = true;
      void deriveShareCode(sharedLink.handle).then((code) => {
        if (active) setSharedLink((prev) => ({ ...prev, code }));
      });
      return () => {
        active = false;
      };
    }
  }, [sharedLink.code, sharedLink.handle]);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [account, setAccount] = useState<BenchamaAccount | null>(initial.account);
  const [pendingRegistration, setPendingRegistration] =
    useState<BenchamaAccount | null>(null);
  const [previewAppTheme, setPreviewAppTheme] = useState<AppThemeId | null>(null);
  const [previewAppBgTexture, setPreviewAppBgTexture] =
    useState<AppBgTextureId | null>(null);
  const [previewAppLanguage, setPreviewAppLanguage] =
    useState<AppLanguage | null>(null);

  const activeAppTheme =
    previewAppTheme ??
    (account ? resolveAppTheme(account.profile.appTheme) : 'sky');
  const activeAppBgTexture =
    previewAppBgTexture ??
    (account ? resolveAppBgTexture(account.profile.appBgTexture) : 'grid');
  const activeAppLanguage =
    previewAppLanguage ??
    (account ? resolveAppLanguage(account.profile.appLanguage) : 'th');

  useEffect(() => {
    applyAppThemeToDocument(activeAppTheme);
  }, [activeAppTheme]);

  useEffect(() => {
    applyAppBgTextureToDocument(activeAppBgTexture);
  }, [activeAppBgTexture]);

  useEffect(() => {
    applyAppLanguageToDocument(activeAppLanguage);
  }, [activeAppLanguage]);

  const [bootFlags, setBootFlags] = useState({
    accounts: false,
    tasks: false,
    posts: false,
    holidays: false,
    session: false,
    news: false,
  });
  const markBootFlag = useCallback((key: keyof typeof bootFlags) => {
    setBootFlags((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const bootDoneCount = Object.values(bootFlags).filter(Boolean).length;
  const bootProgress = bootDoneCount / 6;
  const bootReady = bootFlags.accounts && bootFlags.session && bootFlags.posts && bootFlags.tasks;

  // Prefetch live Facebook news during boot so the home news preview opens ready
  useEffect(() => {
    void fetchFacebookNews().finally(() => markBootFlag('news'));
  }, [markBootFlag]);

  // One-time migration of pre-existing localStorage data to Firestore, then live sync
  useEffect(() => {
    try {
      if (!localStorage.getItem(CLOUD_MIGRATED_KEY)) {
        localStorage.setItem(CLOUD_MIGRATED_KEY, '1');
        const localAccounts = listAllAccounts();
        for (const acc of localAccounts) {
          void pushAccountToCloud(acc);
          const sched = getAccountSchedules(acc.id);
          if (sched.classSchedule || sched.examSchedule) {
            void pushSchedulesToCloud(acc.id, sched);
          }
          const prefs = getUserReactionPrefs(acc.id);
          void pushReactionPrefsToCloud(acc.id, prefs);
        }
        for (const rec of listAllAttendanceLocal()) {
          void pushAttendanceToCloud(rec);
        }
        for (const task of listTasks()) {
          void pushTaskToCloud(task);
        }
        for (const post of listPosts()) {
          void pushPostToCloud(post);
        }
      }
      if (!localStorage.getItem(SOCIAL_MIGRATED_KEY)) {
        localStorage.setItem(SOCIAL_MIGRATED_KEY, '1');
        migrateLocalSocialToCloud();
      }
      initKnowledgeCloudSync();
    } catch {
      // Ignore storage errors during one-time migration check
    }

    return subscribeGlobalCloudSync({
      onAccounts: (cloudAccounts) => {
        if (cloudAccounts.length > 0) {
          replaceAccountsFromCloud(cloudAccounts);
        }
        markBootFlag('accounts');
      },
      onAttendance: (cloudRecords) => {
        replaceAttendanceFromCloud(cloudRecords);
      },
      onTasks: (cloudTasks) => {
        replaceTasksFromCloud(cloudTasks);
        markBootFlag('tasks');
      },
      onPosts: (cloudPosts) => {
        replacePostsFromCloud(cloudPosts);
        markBootFlag('posts');
      },
      onProfileStars: (cloudStars) => {
        replaceProfileStarsFromCloud(cloudStars);
      },
      onDirectMessages: (cloudMessages) => {
        replaceDirectMessagesFromCloud(cloudMessages);
      },
      onSchoolHolidays: (cloudHolidays) => {
        replaceSchoolHolidaysFromCloud(cloudHolidays);
        markBootFlag('holidays');
      },
      onFollows: (cloudFollows) => {
        replaceFollowsFromCloud(cloudFollows);
      },
      onBlocks: (cloudBlocks) => {
        replaceBlocksFromCloud(cloudBlocks);
      },
      onKnowledge: (cloudKnowledge) => {
        replaceKnowledgeFromCloud(cloudKnowledge);
      },
      onAnnouncements: (cloudAnnouncements) => {
        replaceAnnouncementsFromCloud(cloudAnnouncements);
      },
    });
  }, [markBootFlag]);

  const currentAccountId = account?.id ?? null;

  // Recover login session from IndexedDB / cookie / Firestore if localStorage was evicted
  useEffect(() => {
    let active = true;
    void restorePersistedSessionAccount()
      .then((restored) => {
        if (!active || !restored) return;
        setAccount((prev) => {
          if (prev && prev.id === restored.id) return prev;
          return restored;
        });
        setScreen((prevScreen) => {
          if (prevScreen === 'auth') {
            return restored.profileCompleted ? 'home' : 'create-profile';
          }
          return prevScreen;
        });
      })
      .finally(() => {
        if (active) markBootFlag('session');
      });
    return () => {
      active = false;
    };
  }, [markBootFlag]);

  // Keep durable backup synced whenever active account changes
  useEffect(() => {
    if (account && !account.deletedAt) {
      persistCurrentSession(account);
    }
  }, [account]);

  const handleSignOut = useCallback(() => {
    setSessionAccountId(null);
    setPreviewAppTheme(null);
    setPreviewAppBgTexture(null);
    setPreviewAppLanguage(null);
    setAccount(null);
    setAuthMode('login');
    setScreen('auth');
  }, []);

  useEffect(() => {
    if (!currentAccountId) return;
    const localSched = getAccountSchedules(currentAccountId);
    if (!localSched.classSchedule && !localSched.examSchedule) {
      void fetchAccountSchedulesFromApi(currentAccountId);
    }
    return subscribeAccountCloudSync(currentAccountId, {
      onAccount: (cloudAccount) => {
        upsertAccountFromCloud(cloudAccount);
      },
      onAccountDeleted: () => {
        handleSignOut();
      },
      onSchedules: (schedules) => {
        replaceSchedulesFromCloud(currentAccountId, schedules);
      },
      onReactionPrefs: (prefs) => {
        replaceReactionPrefsFromCloud(currentAccountId, prefs);
      },
    });
  }, [currentAccountId, handleSignOut]);

  useEffect(() => {
    return subscribeAccountsUpdated(() => {
      const latest = getSessionAccount();
      if (!latest) return;
      setAccount((prev) => {
        if (!prev) return latest;
        if (prev.id !== latest.id) return prev;
        if (
          prev.updatedAt === latest.updatedAt &&
          prev.profileCompleted === latest.profileCompleted &&
          prev.lastActiveAt === latest.lastActiveAt &&
          JSON.stringify(prev.profile) === JSON.stringify(latest.profile)
        ) {
          return prev;
        }
        return latest;
      });
    });
  }, []);

  const handleAccountUpdate = useCallback((updated: BenchamaAccount) => {
    persistCurrentSession(updated);
    setAccount(updated);
    setPreviewAppTheme(null);
    setPreviewAppBgTexture(null);
    setPreviewAppLanguage(null);
  }, []);

  const handleLoginSuccess = useCallback((loggedIn: BenchamaAccount) => {
    persistCurrentSession(loggedIn);
    setPreviewAppTheme(null);
    setPreviewAppBgTexture(null);
    setPreviewAppLanguage(null);
    setAccount(loggedIn);
    if (loggedIn.profileCompleted) {
      setScreen('welcome');
    } else {
      setScreen('create-profile');
    }
  }, []);

  const handleRegisterDraft = useCallback((draft: BenchamaAccount) => {
    setPreviewAppTheme(null);
    setPreviewAppBgTexture(null);
    setPreviewAppLanguage(null);
    setPendingRegistration(draft);
    setScreen('create-profile');
  }, []);

  const handleProfileComplete = useCallback((updated: BenchamaAccount) => {
    persistCurrentSession(updated);
    setPreviewAppTheme(null);
    setPreviewAppBgTexture(null);
    setPreviewAppLanguage(null);
    setPendingRegistration(null);
    setAccount(updated);
    setScreen('welcome');
  }, []);

  const handleCreateProfileBack = useCallback(() => {
    if (pendingRegistration) {
      setPendingRegistration(null);
      setAuthMode('register');
      setScreen('auth');
      return;
    }
    handleSignOut();
  }, [handleSignOut, pendingRegistration]);

  const handleWelcomeDone = useCallback(() => {
    setScreen('home');
  }, []);

  const handleExitSharedCard = useCallback(() => {
    if (typeof window !== 'undefined') {
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.history.replaceState({}, '', cleanUrl);
    }
    setSharedLink({ code: null, inlinePayload: null });
  }, []);

  const handleExitSharedContent = useCallback(() => {
    if (typeof window !== 'undefined') {
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.history.replaceState({}, '', cleanUrl);
    }
    setSharedContent(null);
  }, []);

  if (sharedLink.code || sharedLink.inlinePayload) {
    return (
      <PublicCardView
        code={sharedLink.code}
        inlinePayload={sharedLink.inlinePayload}
        isSignedIn={Boolean(account)}
        onExit={handleExitSharedCard}
      />
    );
  }

  if (sharedContent) {
    let view: React.ReactNode;
    if (sharedContent.kind === 'knowledge') {
      void knowledgeVersion;
      const targetKnowledge =
        listKnowledgeItems().find((k) => k.id === sharedContent.id) ?? null;
      view = targetKnowledge ? (
        <KnowledgeDetailPage
          item={targetKnowledge}
          account={account}
          standalonePage
          onClose={handleExitSharedContent}
          onDeleted={handleExitSharedContent}
        />
      ) : (
        <div className="benchama-backdrop min-h-dvh w-full flex flex-col items-center justify-center px-6 text-center">
          <div className="benchama-card p-6 max-w-[380px] w-full space-y-3">
            <p className="text-[16px] font-bold text-[#1e293b]">
              ไม่พบรายการค่ายหรือคลังข้อสอบนี้
            </p>
            <p className="text-[13.5px] text-[#64748b]">
              รายการนี้อาจถูกลบออกแล้ว หรือกำลังโหลดข้อมูลจากระบบ
            </p>
            <button
              type="button"
              onClick={handleExitSharedContent}
              className="benchama-primary-btn h-11 px-6 text-[14px] font-semibold cursor-pointer"
            >
              กลับสู่หน้าหลัก
            </button>
          </div>
        </div>
      );
    } else {
      view = (
        <SharedContentDetailView
          kind={sharedContent.kind}
          contentId={sharedContent.id}
          viewerAccount={account}
          countShareOnLoad
          standalonePage
          onClose={handleExitSharedContent}
          onOpenRelated={(nextKind, nextId) =>
            setSharedContent({ kind: nextKind, id: nextId })
          }
        />
      );
    }
    return (
      <LanguageProvider lang={activeAppLanguage}>
        {account ? (
          <ProfilePreviewProvider currentAccount={account} todayRecord={null}>
            {view}
          </ProfilePreviewProvider>
        ) : (
          view
        )}
      </LanguageProvider>
    );
  }

  if (showStartupSplash || screen === 'welcome') {
    return (
      <WelcomeSplash
        progress={bootProgress}
        ready={screen === 'welcome' ? true : bootReady}
        onComplete={() => {
          if (showStartupSplash) setShowStartupSplash(false);
          if (screen === 'welcome') handleWelcomeDone();
        }}
      />
    );
  }

  if (screen === 'home' && account) {
    return (
      <LanguageProvider lang={activeAppLanguage}>
        <HomeView
          account={account}
          activeAppBgTexture={activeAppBgTexture}
          onPreviewAppTheme={setPreviewAppTheme}
          onPreviewAppBgTexture={setPreviewAppBgTexture}
          onPreviewAppLanguage={setPreviewAppLanguage}
          onAccountUpdate={handleAccountUpdate}
          onSignOut={handleSignOut}
        />
      </LanguageProvider>
    );
  }

  const createProfileTarget = pendingRegistration ?? account;
  const isCreateProfile =
    screen === 'create-profile' && Boolean(createProfileTarget);

  return (
    <LanguageProvider lang={activeAppLanguage}>
      <main
        className="benchama-backdrop min-h-dvh w-full flex flex-col items-center justify-center px-5 sm:px-8"
        style={{
          paddingTop: 'max(2rem, calc(env(safe-area-inset-top, 0px) + 1.25rem))',
          paddingBottom: 'max(2rem, calc(env(safe-area-inset-bottom, 0px) + 1.25rem))',
        }}
      >
        {isCreateProfile && createProfileTarget ? (
          <div
            key="create-profile"
            className="animate-benchama-page w-full max-w-[440px] md:max-w-[880px] lg:max-w-[980px] flex flex-col"
          >
            <div className="mb-6 md:mb-8">
              <BenchamaHeader size="auth" compact />
            </div>
            <CreateProfileCard
              account={createProfileTarget}
              isPendingRegistration={Boolean(pendingRegistration)}
              onComplete={handleProfileComplete}
              onBack={handleCreateProfileBack}
            />
          </div>
        ) : (
          <div
            key={`${screen}-${authMode}`}
            className="animate-benchama-page w-full max-w-[440px] md:max-w-[840px] lg:max-w-[980px] flex flex-col items-center md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:grid-cols-[minmax(0,1.08fr)_minmax(0,440px)] md:items-center md:gap-10 lg:gap-16"
          >
            <div className="mb-8 sm:mb-9 md:mb-0 md:pr-2">
              <BenchamaHeader size="auth" align="responsive" />
            </div>

            <div className="w-full flex justify-center md:justify-end">
              <AuthCard
                mode={authMode}
                onModeChange={setAuthMode}
                onLoginSuccess={handleLoginSuccess}
                onRegisterDraft={handleRegisterDraft}
              />
            </div>
          </div>
        )}
      </main>
    </LanguageProvider>
  );
}
