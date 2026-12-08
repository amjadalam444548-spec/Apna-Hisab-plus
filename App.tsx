import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Briefcase,
  Grid2X2,
  Home,
  Lock,
  Settings,
  User,
  X,
} from 'lucide-react';
import { ApnaLogo } from './components/ApnaLogo';
import { BrandSplashScreen, OnboardingFlow } from './components/OnboardingFlow';
import { ProfileDrawer } from './components/ProfileDrawer';
import { OfflineIndicatorBanner } from './components/PwaControls';
import { SecurityLockOverlay } from './components/SecurityAndWelcomeModals';
import {
  detectDeviceLanguage,
  getAppStrings,
  isRtlLanguage,
} from './i18n/appStrings';
import { BusinessScreen } from './screens/BusinessScreen';
import {
  ActionResult,
  CreateGoalScreen,
  GoalDetailScreen,
  TransferSourceOption,
} from './screens/GoalDetailAndCreateScreens';
import { HomeHisabScreen } from './screens/HomeHisabScreen';
import { HomeScreen } from './screens/HomeScreen';
import {
  ProfileScreen,
  RemindersScreen,
} from './screens/ProfileAndRemindersScreens';
import { SavingsMapScreen } from './screens/SavingsMapScreen';
import {
  ApprovalsAndInfoScreen,
  FounderAdminPanelScreen,
  PrivacyPolicyScreen,
  SecurityPreferencesScreen,
  SimpleSettingsScreen,
} from './screens/SimpleSettingsAndInfoScreens';
import {
  AddSavingScreen,
  InsightsScreen,
} from './screens/WalletAddInsightsScreens';
import {
  ALL_SYNC_KEYS,
  createId,
  getAppSettings,
  getAuthSession,
  getBusinessEntries,
  getDefaultPresetGoals,
  getEntries,
  getGoalCategories,
  getGoals,
  getHomeHisabEntries,
  getLoanRepayments,
  getReminderSettings,
  getSavingsMaps,
  getSecuritySettings,
  getUserProfile,
  hasAgreedToPrivacyWelcome,
  hasCompletedOnboarding,
  saveAppSettings,
  saveAuthSession,
  saveBusinessEntries,
  saveEntries,
  saveGoalCategories,
  saveGoals,
  saveHomeHisabEntries,
  saveLoanRepayments,
  saveReminderSettings,
  saveSavingsMaps,
  saveSecuritySettings,
  saveUserProfile,
  setAgreedToPrivacyWelcome,
  setCompletedOnboarding,
} from './store/storage';
import {
  AppSettings,
  AuthSessionRecord,
  BusinessAnswers,
  BusinessEntry,
  BusinessToolType,
  GoalCategory,
  GoalStatus,
  GoalTrackingCategory,
  HomeHisabEntry,
  HomeHisabType,
  LanguageCode,
  LoanRepayment,
  MainTab,
  ReminderSettings,
  SavingsEntry,
  SavingsEntryKind,
  SavingsGoal,
  SavingsMap,
  SecuritySettings,
  SubView,
  UserProfile,
} from './types/apna';
import {
  calculateBusinessSummary,
} from './utils/businessCalculations';
import {
  calculateDashboardSummary,
  calculateGoalWithProgress,
  getEntrySignedDelta,
  getTodayIso,
  MAX_GOAL_CATEGORIES,
  NEW_GOAL_CATEGORIES_BUCKET_ID,
} from './utils/calculations';
import { calculateHomeHisabSummary } from './utils/homeHisabCalculations';
import {
  DEFAULT_COUNTRY_CODE,
  DEFAULT_CURRENCY_CODE,
  setActiveCurrencyAndCountry,
} from './utils/currency';
import { playSaveConfirmationSound } from './utils/crypto';
import { formatAmountWithCommas, isoToDdmmyyyy } from './utils/numberAndDate';
import {
  restoreFromOfflineDbIfNeeded,
  subscribeCrossTabSync,
  syncOfflineRecordsNow,
} from './utils/offlineSync';
import {
  isReminderDueNow,
  markReminderFired,
  markReminderShownOnOpen,
  REMINDER_NOTIFICATION_BODY,
  REMINDER_NOTIFICATION_TITLE,
  showLocalNotification,
  syncReminderWithServiceWorker,
} from './utils/reminderScheduler';
import {
  OwnerAuthSession,
  verifyGoogleOwnerWithBackend,
} from './utils/ownerUpdateApi';
import { isPublicDemoMode } from './utils/shareLink';

const DEMO_PROFILE: UserProfile = {
  id: 'demo_user',
  name: 'Muhammad',
  email: 'demo@apna.local',
  phone: '',
};

const DEMO_REMINDERS: ReminderSettings = {
  enabled: true,
  frequency: 'DAILY',
  time: '20:00',
  slot: 'SHAAM',
};

const DEMO_SECURITY: SecuritySettings = {
  pinEnabled: false,
  pinHash: '',
  pinSalt: '',
  biometricEnabled: false,
};

export default function App() {
  const isDemoMode = useMemo(() => isPublicDemoMode(), []);

  const [profile, setProfile] = useState<UserProfile>(() =>
    isDemoMode ? DEMO_PROFILE : getUserProfile()
  );
  const [goals, setGoals] = useState<SavingsGoal[]>(() =>
    isDemoMode ? getDefaultPresetGoals() : getGoals()
  );
  const [goalCategories, setGoalCategories] = useState<GoalTrackingCategory[]>(() =>
    isDemoMode ? [] : getGoalCategories()
  );
  const [entries, setEntries] = useState<SavingsEntry[]>(() =>
    isDemoMode ? [] : getEntries()
  );
  const [reminders, setReminders] = useState<ReminderSettings>(() =>
    isDemoMode ? DEMO_REMINDERS : getReminderSettings()
  );
  const [savingsMaps, setSavingsMaps] = useState<SavingsMap[]>(() =>
    isDemoMode ? [] : getSavingsMaps()
  );
  const [businessEntries, setBusinessEntries] = useState<BusinessEntry[]>(() =>
    isDemoMode ? [] : getBusinessEntries()
  );
  const [loanRepayments, setLoanRepayments] = useState<LoanRepayment[]>(() =>
    isDemoMode ? [] : getLoanRepayments()
  );
  const [homeHisabEntries, setHomeHisabEntries] = useState<HomeHisabEntry[]>(() =>
    isDemoMode ? [] : getHomeHisabEntries()
  );
  const [appSettings, setAppSettings] = useState<AppSettings>(() =>
    isDemoMode
      ? {
          language: detectDeviceLanguage(),
          languageExplicit: false,
          soundEnabled: true,
          passwordHash: '',
          passwordSalt: '',
          countryCode: DEFAULT_COUNTRY_CODE,
          currencyCode: DEFAULT_CURRENCY_CODE,
        }
      : getAppSettings()
  );
  const [securitySettings, setSecuritySettings] = useState<SecuritySettings>(() =>
    isDemoMode ? DEMO_SECURITY : getSecuritySettings()
  );
  const [privacyAgreed, setPrivacyAgreed] = useState<boolean>(() =>
    isDemoMode ? true : hasAgreedToPrivacyWelcome()
  );
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(() =>
    isDemoMode ? true : hasCompletedOnboarding()
  );
  const [authSession, setAuthSession] = useState<AuthSessionRecord | null>(() =>
    isDemoMode
      ? { mode: 'offline', signedInAt: new Date().toISOString() }
      : getAuthSession()
  );
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() =>
    isDemoMode ? true : !getSecuritySettings().pinEnabled
  );
  const [splashCompleted, setSplashCompleted] = useState<boolean>(() =>
    isDemoMode || !hasCompletedOnboarding()
  );
  // Owner session claims live strictly in React memory (never persisted or trusted from profile.email)
  const [ownerSession, setOwnerSession] = useState<OwnerAuthSession | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [subView, setSubView] = useState<SubView>({ type: 'none' });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeReminderAlert, setActiveReminderAlert] = useState<{
    time: string;
    message: string;
    isDueRing: boolean;
  } | null>(null);
  const hasShownOpenReminderRef = useRef(false);

  const strings = useMemo(
    () => getAppStrings(appSettings.language),
    [appSettings.language]
  );

  // Keep centralized currency module synchronized with active AppSettings
  setActiveCurrencyAndCountry(appSettings.currencyCode, appSettings.countryCode);

  useEffect(() => {
    document.documentElement.lang = appSettings.language;
    document.documentElement.dir = isRtlLanguage(appSettings.language) ? 'rtl' : 'ltr';
  }, [appSettings.language]);

  useEffect(() => {
    document.documentElement.style.fontSize =
      appSettings.uiScale === 'comfortable' ? '17.5px' : '16px';
  }, [appSettings.uiScale]);

  const refreshAll = useCallback(() => {
    if (isDemoMode) return;
    setProfile(getUserProfile());
    setGoals(getGoals());
    setGoalCategories(getGoalCategories());
    setEntries(getEntries());
    setReminders(getReminderSettings());
    setSavingsMaps(getSavingsMaps());
    setBusinessEntries(getBusinessEntries());
    setLoanRepayments(getLoanRepayments());
    setHomeHisabEntries(getHomeHisabEntries());
    const nextSettings = getAppSettings();
    setActiveCurrencyAndCountry(nextSettings.currencyCode, nextSettings.countryCode);
    setAppSettings(nextSettings);
    setSecuritySettings(getSecuritySettings());
    setPrivacyAgreed(hasAgreedToPrivacyWelcome());
    setOnboardingCompleted(hasCompletedOnboarding());
    setAuthSession(getAuthSession());
  }, [isDemoMode]);

  // Offline-first IndexedDB recovery, online auto-sync, and cross-tab live sync
  useEffect(() => {
    if (isDemoMode) return;
    let active = true;

    void restoreFromOfflineDbIfNeeded(ALL_SYNC_KEYS).then((restored) => {
      if (restored && active) {
        refreshAll();
      }
      if (navigator.onLine) {
        void syncOfflineRecordsNow(ALL_SYNC_KEYS);
      }
    });

    const handleOnline = () => {
      void syncOfflineRecordsNow(ALL_SYNC_KEYS);
    };
    window.addEventListener('online', handleOnline);
    const unsub = subscribeCrossTabSync(() => {
      refreshAll();
    });

    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      unsub();
    };
  }, [isDemoMode, refreshAll]);

  const goalsWithProgress = useMemo(() => {
    return goals.map((goal) =>
      calculateGoalWithProgress(
        goal,
        entries.filter((e) => e.goalId === goal.id)
      )
    );
  }, [goals, entries]);

  const summary = useMemo(
    () => calculateDashboardSummary(goalsWithProgress, entries),
    [goalsWithProgress, entries]
  );

  const savingMoneyBalance = useMemo(
    () => goalsWithProgress.find((g) => g.id === 'goal_saving_money')?.totalSaved ?? 0,
    [goalsWithProgress]
  );

  const transferSources = useMemo<TransferSourceOption[]>(() => {
    const presetLabels: Record<string, string> = {
      goal_saving_money: strings.homeToolSavingMoney,
      goal_emergency_fund: strings.homeToolEmergency,
      goal_hajj_umrah: strings.homeToolHajjUmrah,
      goal_education: strings.homeToolEducation,
      goal_visit: strings.homeToolVisit,
    };
    const presetOrder = [
      'goal_saving_money',
      'goal_emergency_fund',
      'goal_hajj_umrah',
      'goal_education',
      'goal_visit',
    ];
    const byId = new Map(goalsWithProgress.map((g) => [g.id, g]));
    const options: TransferSourceOption[] = [];
    for (const id of presetOrder) {
      const g = byId.get(id);
      if (g) {
        options.push({
          id: g.id,
          label: presetLabels[id] ?? g.name,
          available: g.totalSaved,
        });
      }
    }
    for (const g of goalsWithProgress) {
      if (!g.isDefaultPreset && !presetOrder.includes(g.id) && g.totalSaved > 0) {
        options.push({
          id: g.id,
          label: g.name,
          available: g.totalSaved,
        });
      }
    }
    return options;
  }, [goalsWithProgress, strings]);

  const businessSummary = useMemo(
    () => calculateBusinessSummary(businessEntries, loanRepayments, 'ALL'),
    [businessEntries, loanRepayments]
  );

  const businessSummaryMonthly = useMemo(
    () => calculateBusinessSummary(businessEntries, loanRepayments, 'MONTHLY'),
    [businessEntries, loanRepayments]
  );

  const homeHisabSummary = useMemo(
    () => calculateHomeHisabSummary(homeHisabEntries, 'ALL'),
    [homeHisabEntries]
  );

  // Sync reminder schedule with Service Worker whenever reminder settings change
  useEffect(() => {
    if (isDemoMode) return;
    void syncReminderWithServiceWorker(
      reminders,
      REMINDER_NOTIFICATION_TITLE,
      REMINDER_NOTIFICATION_BODY
    );
  }, [isDemoMode, reminders]);

  const needsOnboarding = !isDemoMode && (!onboardingCompleted || !authSession || !privacyAgreed);

  // Check reminders on app open, on focus/visibility restore, and every 15s while open
  useEffect(() => {
    if (isDemoMode || !isUnlocked || needsOnboarding) return;

    const evaluateReminder = (fromInitialOpen: boolean) => {
      if (!reminders.enabled) return;

      if (isReminderDueNow(reminders)) {
        hasShownOpenReminderRef.current = true;
        markReminderFired(reminders);
        void showLocalNotification(
          REMINDER_NOTIFICATION_TITLE,
          REMINDER_NOTIFICATION_BODY,
          {
            ringAlarm: true,
            soundEnabled: appSettings.soundEnabled,
          }
        );
        setActiveReminderAlert({
          time: reminders.time,
          message: REMINDER_NOTIFICATION_BODY,
          isDueRing: true,
        });
        return;
      }

      if (fromInitialOpen && !hasShownOpenReminderRef.current) {
        hasShownOpenReminderRef.current = true;
        markReminderShownOnOpen();
        setActiveReminderAlert({
          time: reminders.time,
          message: REMINDER_NOTIFICATION_BODY,
          isDueRing: false,
        });
      }
    };

    evaluateReminder(true);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        evaluateReminder(false);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    const intervalId = window.setInterval(() => evaluateReminder(false), 15_000);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [isDemoMode, isUnlocked, needsOnboarding, reminders, appSettings.soundEnabled]);

  const handleUpdateProfile = (next: UserProfile) => {
    if (!isDemoMode) {
      saveUserProfile(next);
    }
    setProfile(next);
  };

  const handleUpdateAppSettings = (next: AppSettings) => {
    setActiveCurrencyAndCountry(next.currencyCode, next.countryCode);
    if (!isDemoMode) {
      saveAppSettings(next);
    }
    setAppSettings(next);
  };

  const handleSignOut = () => {
    if (isDemoMode) return;
    setOwnerSession(null);
    saveAuthSession(null);
    setAuthSession(null);
    setSubView({ type: 'none' });
    setActiveTab('home');
  };

  const handleChangeLanguage = (language: LanguageCode) => {
    handleUpdateAppSettings({ ...appSettings, language, languageExplicit: true });
  };

  const handleUpdateSecurity = (next: SecuritySettings) => {
    if (isDemoMode) {
      // Never enable persistent PIN locks inside shared public demo sessions
      setSecuritySettings({ ...next, pinEnabled: false });
      setIsUnlocked(true);
      return;
    }
    saveSecuritySettings(next);
    setSecuritySettings(next);
    if (!next.pinEnabled) {
      setIsUnlocked(true);
    }
  };

  const handleSaveMaps = (next: SavingsMap[]) => {
    if (!isDemoMode) {
      saveSavingsMaps(next);
    }
    setSavingsMaps(next);
  };

  const handleUpdateTarget = (goalId: string, targetAmount: number, targetDate: string) => {
    const baseGoals = isDemoMode ? goals : getGoals();
    const nextGoals = baseGoals.map((g) =>
      g.id === goalId ? { ...g, targetAmount, targetDate } : g
    );
    if (!isDemoMode) {
      saveGoals(nextGoals);
    }
    setGoals(nextGoals);
  };

  const handleUpdateGoalDetails = (payload: {
    goalId: string;
    name?: string;
    targetAmount?: number;
    targetDate?: string;
    status?: GoalStatus;
  }): ActionResult => {
    const baseGoals = isDemoMode ? goals : getGoals();
    const goalTotalSaved =
      goalsWithProgress.find((g) => g.id === payload.goalId)?.totalSaved ?? 0;

    const nextGoals = baseGoals.map((g) => {
      if (g.id !== payload.goalId) return g;
      const nextTarget =
        typeof payload.targetAmount === 'number' ? payload.targetAmount : g.targetAmount;
      let nextStatus = payload.status ?? g.status ?? 'active';
      if (
        !payload.status &&
        nextStatus === 'completed' &&
        nextTarget > 0 &&
        goalTotalSaved < nextTarget
      ) {
        nextStatus = 'active';
      }
      return {
        ...g,
        ...(typeof payload.name === 'string' && payload.name.trim()
          ? { name: payload.name.trim() }
          : {}),
        targetAmount: nextTarget,
        targetDate: payload.targetDate ?? g.targetDate,
        status: nextStatus,
      };
    });

    if (!isDemoMode) {
      const saved = saveGoals(nextGoals);
      if (!saved) {
        return { ok: false, error: strings.storageSaveError };
      }
      setGoals(getGoals());
    } else {
      setGoals(nextGoals);
    }
    return { ok: true };
  };

  const handleAddSaving = (
    goalId: string,
    amount: number,
    date: string,
    notes: string,
    kind: SavingsEntryKind = 'add',
    allocateFromGoalId?: string
  ): ActionResult => {
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: strings.invalidAmountError };
    }
    const baseEntries = isDemoMode ? entries : getEntries();

    if (kind === 'withdraw') {
      const currentGoalBalance = Math.max(
        0,
        baseEntries
          .filter((e) => e.goalId === goalId)
          .reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
      );
      if (amount > currentGoalBalance) {
        return { ok: false, error: strings.withdrawExceedsSavedError };
      }
    }

    const isTransfer =
      kind === 'add' &&
      Boolean(allocateFromGoalId) &&
      allocateFromGoalId !== goalId;

    if (isTransfer && allocateFromGoalId) {
      const sourceBalance = Math.max(
        0,
        baseEntries
          .filter((e) => e.goalId === allocateFromGoalId)
          .reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
      );
      if (amount > sourceBalance) {
        return { ok: false, error: strings.insufficientSavingMoneyError };
      }
    }

    const now = Date.now();
    const pairId = isTransfer ? createId('xfer') : undefined;
    const newEntry: SavingsEntry = {
      id: createId('ent'),
      goalId,
      ...(pairId ? { transferPairId: pairId, sourceGoalId: allocateFromGoalId } : {}),
      amount,
      date,
      notes,
      ...(kind === 'withdraw' ? { kind: 'withdraw' as const } : {}),
      createdAt: now,
    };

    const pairedEntries: SavingsEntry[] = [newEntry];

    if (isTransfer && allocateFromGoalId && pairId) {
      const targetName = goals.find((g) => g.id === goalId)?.name ?? 'Custom Goal';
      const sourceWithdraw: SavingsEntry = {
        id: createId('ent'),
        goalId: allocateFromGoalId,
        transferPairId: pairId,
        amount,
        date,
        notes: notes ? `${notes} (${targetName})` : `Allocated to ${targetName}`,
        kind: 'withdraw',
        createdAt: now - 1,
      };
      pairedEntries.push(sourceWithdraw);
    }

    const nextEntries = [...pairedEntries, ...baseEntries];
    if (isDemoMode) {
      setEntries(nextEntries);
    } else {
      const saved = saveEntries(nextEntries);
      if (!saved) {
        return { ok: false, error: strings.storageSaveError };
      }
      setEntries(getEntries());
    }
    if (appSettings.soundEnabled) {
      playSaveConfirmationSound();
    }
    return { ok: true };
  };

  const handleCreateGoal = (payload: {
    name: string;
    subtitle: string;
    category: GoalCategory;
    targetAmount: number;
    todaysSavingAmount: number;
    allocateFromSavingMoney: boolean;
    startDate: string;
    targetDate: string;
  }): ActionResult & { goalId?: string } => {
    const baseGoals = isDemoMode ? goals : getGoals();
    const baseEntries = isDemoMode ? entries : getEntries();

    if (payload.todaysSavingAmount > 0 && payload.allocateFromSavingMoney) {
      const sourceAvailable = Math.max(
        0,
        baseEntries
          .filter((e) => e.goalId === 'goal_saving_money')
          .reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
      );
      if (payload.todaysSavingAmount > sourceAvailable) {
        return { ok: false, error: strings.insufficientSavingMoneyError };
      }
    }

    const goalId = createId('goal');
    const now = Date.now();
    const isInitiallyCompleted =
      payload.targetAmount > 0 && payload.todaysSavingAmount >= payload.targetAmount;

    const newGoal: SavingsGoal = {
      id: goalId,
      name: payload.name.trim(),
      subtitle: payload.subtitle.trim() || strings.myGoalsTitle,
      category: payload.category,
      targetAmount: payload.targetAmount,
      startDate: payload.startDate,
      targetDate: payload.targetDate,
      isDefaultPreset: false,
      status: isInitiallyCompleted ? 'completed' : 'active',
      createdAt: now,
    };

    const nextGoals = [...baseGoals, newGoal];

    const initialEntries: SavingsEntry[] = [];
    if (payload.todaysSavingAmount > 0) {
      const pairId = payload.allocateFromSavingMoney ? createId('xfer') : undefined;
      initialEntries.push({
        id: createId('ent'),
        goalId,
        ...(pairId ? { transferPairId: pairId, sourceGoalId: 'goal_saving_money' } : {}),
        amount: payload.todaysSavingAmount,
        date: getTodayIso(),
        notes: strings.todaysSavingLabel,
        createdAt: now + 1,
      });
      if (payload.allocateFromSavingMoney && pairId) {
        initialEntries.push({
          id: createId('ent'),
          goalId: 'goal_saving_money',
          transferPairId: pairId,
          amount: payload.todaysSavingAmount,
          date: getTodayIso(),
          notes: `Allocated to ${newGoal.name}`,
          kind: 'withdraw',
          createdAt: now,
        });
      }
    }

    if (isDemoMode) {
      setGoals(nextGoals);
      if (initialEntries.length > 0) {
        setEntries([...initialEntries, ...baseEntries]);
      }
    } else {
      const goalsSaved = saveGoals(nextGoals);
      if (!goalsSaved) {
        return { ok: false, error: strings.storageSaveError };
      }
      if (initialEntries.length > 0) {
        const entriesSaved = saveEntries([...initialEntries, ...baseEntries]);
        if (!entriesSaved) {
          saveGoals(baseGoals);
          return { ok: false, error: strings.storageSaveError };
        }
        setEntries(getEntries());
      }
      setGoals(getGoals());
    }

    if (appSettings.soundEnabled) {
      playSaveConfirmationSound();
    }
    return { ok: true, goalId };
  };

  const handleSaveCategoryEntry = (payload: {
    categoryId?: string;
    categoryName: string;
    categoryTargetAmount?: number;
    linkedGoalId?: string;
    amount: number;
    kind: SavingsEntryKind;
    date: string;
    notes: string;
    sourceGoalId?: string;
  }): ActionResult & { categoryId?: string } => {
    const trimmedName = payload.categoryName.trim();
    if (!trimmedName) {
      return { ok: false, error: strings.categoryNameRequiredError };
    }
    if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
      return { ok: false, error: strings.invalidAmountError };
    }

    const baseCategories = isDemoMode ? goalCategories : getGoalCategories();
    const baseEntries = isDemoMode ? entries : getEntries();
    const normalizedName = trimmedName.toLowerCase();

    const existingCategory =
      (payload.categoryId
        ? baseCategories.find((c) => c.id === payload.categoryId)
        : undefined) ??
      baseCategories.find((c) => c.name.trim().toLowerCase() === normalizedName);

    if (!existingCategory) {
      if (payload.kind === 'withdraw') {
        return { ok: false, error: strings.withdrawExceedsSavedError };
      }
      if (baseCategories.length >= MAX_GOAL_CATEGORIES) {
        return { ok: false, error: strings.categoryLimitReachedMsg };
      }
    }

    const now = Date.now();
    const resolvedCategory: GoalTrackingCategory = existingCategory ?? {
      id: createId('cat'),
      name: trimmedName,
      ...(typeof payload.categoryTargetAmount === 'number' && payload.categoryTargetAmount > 0
        ? { targetAmount: payload.categoryTargetAmount }
        : {}),
      ...(payload.linkedGoalId ? { goalId: payload.linkedGoalId } : {}),
      createdAt: now,
      updatedAt: now,
    };

    if (payload.kind === 'withdraw') {
      const currentCategorySaved = Math.max(
        0,
        baseEntries
          .filter((e) => e.categoryId === resolvedCategory.id)
          .reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
      );
      if (payload.amount > currentCategorySaved) {
        return { ok: false, error: strings.withdrawExceedsSavedError };
      }
    }

    const effectiveTargetGoalId =
      existingCategory?.goalId || payload.linkedGoalId || NEW_GOAL_CATEGORIES_BUCKET_ID;

    const isTransfer = payload.kind === 'add' && Boolean(payload.sourceGoalId);
    if (isTransfer && payload.sourceGoalId) {
      if (payload.sourceGoalId === effectiveTargetGoalId) {
        return { ok: false, error: strings.insufficientSourceBalanceError };
      }
      const sourceAvailable = Math.max(
        0,
        baseEntries
          .filter((e) => e.goalId === payload.sourceGoalId)
          .reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
      );
      if (payload.amount > sourceAvailable) {
        return { ok: false, error: strings.insufficientSourceBalanceError };
      }
    }

    const pairId = isTransfer && payload.sourceGoalId ? createId('xfer') : undefined;
    const newEntries: SavingsEntry[] = [
      {
        id: createId('ent'),
        goalId: effectiveTargetGoalId,
        categoryId: resolvedCategory.id,
        ...(pairId ? { transferPairId: pairId, sourceGoalId: payload.sourceGoalId } : {}),
        amount: payload.amount,
        date: payload.date,
        notes: payload.notes || resolvedCategory.name,
        ...(payload.kind === 'withdraw' ? { kind: 'withdraw' as const } : {}),
        createdAt: now,
      },
    ];

    if (pairId && payload.sourceGoalId) {
      newEntries.push({
        id: createId('ent'),
        goalId: payload.sourceGoalId,
        transferPairId: pairId,
        amount: payload.amount,
        date: payload.date,
        notes: payload.notes
          ? `${payload.notes} (${resolvedCategory.name})`
          : `${strings.transferBadgeLabel}: ${resolvedCategory.name}`,
        kind: 'withdraw',
        createdAt: now - 1,
      });
    }

    let categoriesChanged = false;
    let nextCategories = baseCategories;
    if (!existingCategory) {
      nextCategories = [...baseCategories, resolvedCategory];
      categoriesChanged = true;
    } else if (
      typeof payload.categoryTargetAmount === 'number' &&
      payload.categoryTargetAmount > 0 &&
      existingCategory.targetAmount !== payload.categoryTargetAmount
    ) {
      nextCategories = baseCategories.map((c) =>
        c.id === existingCategory.id
          ? { ...c, targetAmount: payload.categoryTargetAmount, updatedAt: now }
          : c
      );
      categoriesChanged = true;
    }

    const nextEntries = [...newEntries, ...baseEntries];

    if (isDemoMode) {
      if (categoriesChanged) {
        setGoalCategories(nextCategories);
      }
      setEntries(nextEntries);
    } else {
      const entriesSaved = saveEntries(nextEntries);
      if (!entriesSaved) {
        return { ok: false, error: strings.storageSaveError };
      }
      if (categoriesChanged) {
        const catsSaved = saveGoalCategories(nextCategories);
        if (!catsSaved) {
          saveEntries(baseEntries);
          return { ok: false, error: strings.storageSaveError };
        }
        setGoalCategories(getGoalCategories());
      }
      setEntries(getEntries());
    }

    if (appSettings.soundEnabled) {
      playSaveConfirmationSound();
    }
    return { ok: true, categoryId: resolvedCategory.id };
  };

  const handleUpdateCategory = (payload: {
    categoryId: string;
    name: string;
    targetAmount?: number;
  }): ActionResult => {
    const trimmedName = payload.name.trim();
    if (!trimmedName) {
      return { ok: false, error: strings.categoryNameRequiredError };
    }
    const baseCategories = isDemoMode ? goalCategories : getGoalCategories();
    const normalizedName = trimmedName.toLowerCase();
    const duplicate = baseCategories.some(
      (c) => c.id !== payload.categoryId && c.name.trim().toLowerCase() === normalizedName
    );
    if (duplicate) {
      return { ok: false, error: 'A category with this name already exists.' };
    }

    const now = Date.now();
    const nextCategories = baseCategories.map((c) =>
      c.id === payload.categoryId
        ? {
            ...c,
            name: trimmedName,
            targetAmount:
              typeof payload.targetAmount === 'number' && payload.targetAmount > 0
                ? payload.targetAmount
                : undefined,
            updatedAt: now,
          }
        : c
    );

    if (isDemoMode) {
      setGoalCategories(nextCategories);
    } else {
      const saved = saveGoalCategories(nextCategories);
      if (!saved) {
        return { ok: false, error: strings.storageSaveError };
      }
      setGoalCategories(getGoalCategories());
    }
    return { ok: true };
  };

  const handleDeleteCategory = (categoryId: string): ActionResult => {
    const baseCategories = isDemoMode ? goalCategories : getGoalCategories();
    const baseEntries = isDemoMode ? entries : getEntries();

    const deletedPairIds = new Set(
      baseEntries
        .filter((e) => e.categoryId === categoryId && Boolean(e.transferPairId))
        .map((e) => e.transferPairId as string)
    );

    const nextEntries = baseEntries.filter(
      (e) =>
        e.categoryId !== categoryId &&
        !(e.transferPairId && deletedPairIds.has(e.transferPairId))
    );
    const nextCategories = baseCategories.filter((c) => c.id !== categoryId);

    if (isDemoMode) {
      setEntries(nextEntries);
      setGoalCategories(nextCategories);
    } else {
      const entriesSaved = saveEntries(nextEntries);
      if (!entriesSaved) {
        return { ok: false, error: strings.storageSaveError };
      }
      const catsSaved = saveGoalCategories(nextCategories);
      if (!catsSaved) {
        saveEntries(baseEntries);
        return { ok: false, error: strings.storageSaveError };
      }
      setEntries(getEntries());
      setGoalCategories(getGoalCategories());
    }
    return { ok: true };
  };

  const handleUpdateEntry = (
    entryId: string,
    goalId: string,
    amount: number,
    date: string,
    notes: string
  ): ActionResult => {
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: strings.invalidAmountError };
    }
    const baseEntries = isDemoMode ? entries : getEntries();
    const targetEntry = baseEntries.find((e) => e.id === entryId);
    if (!targetEntry) {
      return { ok: false, error: strings.storageSaveError };
    }

    let next: SavingsEntry[];

    if (targetEntry.transferPairId) {
      const pairId = targetEntry.transferPairId;
      const pairedEntries = baseEntries.filter((e) => e.transferPairId === pairId);
      const sourceEntry = pairedEntries.find((e) => e.kind === 'withdraw');
      const destEntry = pairedEntries.find((e) => e.kind !== 'withdraw');

      if (sourceEntry) {
        const sourceBalanceWithoutPair = Math.max(
          0,
          baseEntries
            .filter((e) => e.goalId === sourceEntry.goalId && e.id !== sourceEntry.id)
            .reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
        );
        if (amount > sourceBalanceWithoutPair) {
          return { ok: false, error: strings.insufficientSourceBalanceError };
        }
      }

      if (destEntry?.categoryId) {
        const otherCatDelta = baseEntries
          .filter((e) => e.categoryId === destEntry.categoryId && e.id !== destEntry.id)
          .reduce((sum, e) => sum + getEntrySignedDelta(e), 0);
        if (otherCatDelta + amount < 0) {
          return { ok: false, error: strings.withdrawExceedsSavedError };
        }
      }

      next = baseEntries.map((e) => {
        if (e.id === entryId) {
          return { ...e, amount, date, notes };
        }
        if (e.transferPairId === pairId) {
          return { ...e, amount, date };
        }
        return e;
      });
    } else {
      const candidate: SavingsEntry = { ...targetEntry, goalId, amount, date, notes };
      if (targetEntry.categoryId) {
        const catTotalAfter = baseEntries
          .map((e) => (e.id === entryId ? candidate : e))
          .filter((e) => e.categoryId === targetEntry.categoryId)
          .reduce((sum, e) => sum + getEntrySignedDelta(e), 0);
        if (catTotalAfter < 0) {
          return { ok: false, error: strings.withdrawExceedsSavedError };
        }
      }
      const goalTotalAfter = baseEntries
        .map((e) => (e.id === entryId ? candidate : e))
        .filter((e) => e.goalId === goalId)
        .reduce((sum, e) => sum + getEntrySignedDelta(e), 0);
      if (goalTotalAfter < 0) {
        return { ok: false, error: strings.withdrawExceedsSavedError };
      }

      next = baseEntries.map((e) => (e.id === entryId ? candidate : e));
    }

    if (isDemoMode) {
      setEntries(next);
    } else {
      const saved = saveEntries(next);
      if (!saved) {
        return { ok: false, error: strings.storageSaveError };
      }
      setEntries(getEntries());
    }
    return { ok: true };
  };

  const handleDeleteEntry = (entryId: string): ActionResult => {
    const baseEntries = isDemoMode ? entries : getEntries();
    const baseCategories = isDemoMode ? goalCategories : getGoalCategories();
    const targetEntry = baseEntries.find((e) => e.id === entryId);
    if (!targetEntry) {
      return { ok: false, error: strings.storageSaveError };
    }

    const pairId = targetEntry.transferPairId;
    const nextEntries = baseEntries.filter(
      (e) => e.id !== entryId && !(pairId && e.transferPairId === pairId)
    );

    const remainingCategoryIds = new Set(
      nextEntries.map((e) => e.categoryId).filter((id): id is string => Boolean(id))
    );
    const nextCategories = baseCategories.filter((c) => remainingCategoryIds.has(c.id));
    const categoriesChanged = nextCategories.length !== baseCategories.length;

    if (isDemoMode) {
      setEntries(nextEntries);
      if (categoriesChanged) {
        setGoalCategories(nextCategories);
      }
    } else {
      const entriesSaved = saveEntries(nextEntries);
      if (!entriesSaved) {
        return { ok: false, error: strings.storageSaveError };
      }
      if (categoriesChanged) {
        const catsSaved = saveGoalCategories(nextCategories);
        if (!catsSaved) {
          saveEntries(baseEntries);
          return { ok: false, error: strings.storageSaveError };
        }
        setGoalCategories(getGoalCategories());
      }
      setEntries(getEntries());
    }
    return { ok: true };
  };

  const handleSaveBusinessEntry = (payload: {
    id?: string;
    tool: BusinessToolType;
    answers: BusinessAnswers;
  }) => {
    const now = Date.now();
    const base = isDemoMode ? businessEntries : getBusinessEntries();
    let next: BusinessEntry[];
    if (payload.id) {
      next = base.map((item) =>
        item.id === payload.id
          ? { ...item, answers: payload.answers, updatedAt: now }
          : item
      );
    } else {
      const created: BusinessEntry = {
        id: createId('biz'),
        tool: payload.tool,
        answers: payload.answers,
        autoDate: getTodayIso(),
        createdAt: now,
        updatedAt: now,
      };
      next = [created, ...base];
    }
    if (isDemoMode) {
      setBusinessEntries(next);
    } else {
      saveBusinessEntries(next);
      setBusinessEntries(getBusinessEntries());
    }
    if (appSettings.soundEnabled) {
      playSaveConfirmationSound();
    }
  };

  const handleSaveBusinessSaving = (payload: {
    amount: number;
    date: string;
    notes: string;
  }) => {
    const now = Date.now();
    const created: BusinessEntry = {
      id: createId('biz'),
      tool: 'earning',
      answers: {
        q3: formatAmountWithCommas(payload.amount),
        q4: isoToDdmmyyyy(payload.date),
        ...(payload.notes ? { q6: payload.notes } : {}),
      },
      autoDate: payload.date,
      createdAt: now,
      updatedAt: now,
    };
    const base = isDemoMode ? businessEntries : getBusinessEntries();
    const next = [created, ...base];
    if (isDemoMode) {
      setBusinessEntries(next);
    } else {
      saveBusinessEntries(next);
      setBusinessEntries(getBusinessEntries());
    }
    if (appSettings.soundEnabled) {
      playSaveConfirmationSound();
    }
  };

  const handleDeleteBusinessEntry = (entryId: string) => {
    const baseEntries = isDemoMode ? businessEntries : getBusinessEntries();
    const nextEntries = baseEntries.filter((e) => e.id !== entryId);
    const baseRepayments = isDemoMode ? loanRepayments : getLoanRepayments();
    const nextRepayments = baseRepayments.filter((r) => r.loanEntryId !== entryId);
    if (isDemoMode) {
      setBusinessEntries(nextEntries);
      setLoanRepayments(nextRepayments);
    } else {
      saveBusinessEntries(nextEntries);
      saveLoanRepayments(nextRepayments);
      setBusinessEntries(getBusinessEntries());
      setLoanRepayments(getLoanRepayments());
    }
  };

  const handleAddLoanRepayment = (payload: {
    loanEntryId: string;
    direction: 'IN_FROM_BORROWER' | 'OUT_TO_LENDER';
    partyName: string;
    amount: number;
    date: string;
    method?: string;
    notes?: string;
  }) => {
    const newRep: LoanRepayment = {
      id: createId('rep'),
      loanEntryId: payload.loanEntryId,
      direction: payload.direction,
      partyName: payload.partyName,
      amount: payload.amount,
      date: payload.date,
      method: payload.method,
      notes: payload.notes,
      createdAt: Date.now(),
    };
    const base = isDemoMode ? loanRepayments : getLoanRepayments();
    const next = [newRep, ...base];
    if (isDemoMode) {
      setLoanRepayments(next);
    } else {
      saveLoanRepayments(next);
      setLoanRepayments(getLoanRepayments());
    }
    if (appSettings.soundEnabled) {
      playSaveConfirmationSound();
    }
  };

  const handleDeleteLoanRepayment = (repaymentId: string) => {
    const base = isDemoMode ? loanRepayments : getLoanRepayments();
    const next = base.filter((r) => r.id !== repaymentId);
    if (isDemoMode) {
      setLoanRepayments(next);
    } else {
      saveLoanRepayments(next);
      setLoanRepayments(getLoanRepayments());
    }
  };

  const handleSaveHomeHisabEntry = (payload: {
    id?: string;
    type: HomeHisabType;
    amount: number;
    partyOrItem: string;
    date: string;
  }): ActionResult => {
    if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
      return { ok: false, error: strings.invalidAmountError };
    }
    const trimmed = payload.partyOrItem.trim();
    if (!trimmed) {
      return { ok: false, error: 'Please enter a valid description.' };
    }
    const now = Date.now();
    const base = isDemoMode ? homeHisabEntries : getHomeHisabEntries();
    let next: HomeHisabEntry[];
    if (payload.id) {
      next = base.map((item) =>
        item.id === payload.id
          ? {
              ...item,
              type: payload.type,
              amount: payload.amount,
              partyOrItem: trimmed,
              date: payload.date,
              updatedAt: now,
            }
          : item
      );
    } else {
      const created: HomeHisabEntry = {
        id: createId('hh'),
        type: payload.type,
        amount: payload.amount,
        partyOrItem: trimmed,
        date: payload.date,
        createdAt: now,
        updatedAt: now,
      };
      next = [created, ...base];
    }
    if (isDemoMode) {
      setHomeHisabEntries(next);
    } else {
      const saved = saveHomeHisabEntries(next);
      if (!saved) {
        return { ok: false, error: strings.storageSaveError };
      }
      setHomeHisabEntries(getHomeHisabEntries());
    }
    if (appSettings.soundEnabled) {
      playSaveConfirmationSound();
    }
    return { ok: true };
  };

  const handleDeleteHomeHisabEntry = (entryId: string) => {
    const base = isDemoMode ? homeHisabEntries : getHomeHisabEntries();
    const next = base.filter((e) => e.id !== entryId);
    if (isDemoMode) {
      setHomeHisabEntries(next);
    } else {
      saveHomeHisabEntries(next);
      setHomeHisabEntries(getHomeHisabEntries());
    }
  };

  const handleDeleteGoal = (goalId: string) => {
    const baseGoals = isDemoMode ? goals : getGoals();
    const baseEntries = isDemoMode ? entries : getEntries();
    const baseCategories = isDemoMode ? goalCategories : getGoalCategories();

    const deletedPairIds = new Set(
      baseEntries
        .filter((e) => e.goalId === goalId && Boolean(e.transferPairId))
        .map((e) => e.transferPairId as string)
    );

    const nextGoals = baseGoals.filter((g) => g.id !== goalId);
    const nextEntries = baseEntries.filter(
      (e) =>
        e.goalId !== goalId &&
        !(e.transferPairId && deletedPairIds.has(e.transferPairId))
    );
    const remainingCategoryIds = new Set(
      nextEntries.map((e) => e.categoryId).filter((id): id is string => Boolean(id))
    );
    const nextCategories = baseCategories
      .filter((c) => remainingCategoryIds.has(c.id))
      .map((c) => (c.goalId === goalId ? { ...c, goalId: undefined } : c));

    if (isDemoMode) {
      setGoals(nextGoals);
      setEntries(nextEntries);
      setGoalCategories(nextCategories);
    } else {
      const goalsSaved = saveGoals(nextGoals);
      const entriesSaved = saveEntries(nextEntries);
      const catsSaved = saveGoalCategories(nextCategories);
      if (goalsSaved && entriesSaved && catsSaved) {
        refreshAll();
      } else {
        saveGoals(baseGoals);
        saveEntries(baseEntries);
        saveGoalCategories(baseCategories);
        return;
      }
    }

    if (subView.type === 'goal_details' && subView.fromNewGoal) {
      setSubView({ type: 'create_goal' });
    } else {
      setSubView({ type: 'none' });
      setActiveTab('home');
    }
  };

  const handleUpdateReminders = (next: ReminderSettings) => {
    hasShownOpenReminderRef.current = true;
    if (!isDemoMode) {
      saveReminderSettings(next);
    }
    setReminders(next);
  };

  const selectTab = (tab: MainTab) => {
    setActiveTab(tab);
    setSubView({ type: 'none' });
  };

  const handleDrawerNavigate = (
    target:
      | 'edit_profile'
      | 'account'
      | 'privacy_policy'
      | 'approvals'
      | 'savings_map'
      | 'insights'
      | 'my_earnings'
      | 'security'
      | 'settings'
      | 'more_info'
      | 'support'
      | 'rewards'
  ) => {
    switch (target) {
      case 'edit_profile':
        setSubView({ type: 'settings', section: 'personal' });
        break;
      case 'account':
        selectTab('profile');
        break;
      case 'privacy_policy':
        setSubView({ type: 'privacy_policy' });
        break;
      case 'approvals':
      case 'more_info':
        setSubView({ type: 'approvals' });
        break;
      case 'savings_map':
        selectTab('map');
        break;
      case 'insights':
        selectTab('insights');
        break;
      case 'my_earnings':
        selectTab('business');
        break;
      case 'security':
        setSubView({ type: 'security' });
        break;
      case 'settings':
        setSubView({ type: 'settings' });
        break;
      case 'support':
        setSubView({ type: 'support' });
        break;
      case 'rewards':
        setSubView({ type: 'rewards' });
        break;
    }
  };

  const selectedGoal =
    subView.type === 'goal_details'
      ? goalsWithProgress.find((g) => g.id === subView.goalId)
      : undefined;
  const selectedGoalEntries =
    subView.type === 'goal_details'
      ? entries.filter((e) => e.goalId === subView.goalId)
      : [];

  if (!splashCompleted) {
    return (
      <BrandSplashScreen
        durationMs={4000}
        subtitle={strings.onboardingTrustedSubtitle}
        onContinue={() => setSplashCompleted(true)}
      />
    );
  }

  if (needsOnboarding) {
    if (subView.type === 'privacy_policy') {
      return (
        <div className="min-h-screen bg-[#FFF8F0] px-4 py-6 text-zinc-950">
          <PrivacyPolicyScreen
            strings={strings}
            onBack={() => setSubView({ type: 'none' })}
          />
        </div>
      );
    }

    const startStep = !onboardingCompleted ? 'brand_intro' : 'login';

    return (
      <OnboardingFlow
        initialStep={startStep}
        initialCountryCode={appSettings.countryCode}
        initialCurrencyCode={appSettings.currencyCode}
        initialCurrencyManuallySelected={Boolean(appSettings.currencyManuallySelected)}
        profileEmailHint={profile.email}
        privacyAgreed={privacyAgreed}
        isRelogin={onboardingCompleted}
        strings={strings}
        onAgreePrivacy={() => {
          setAgreedToPrivacyWelcome();
          setPrivacyAgreed(true);
        }}
        onViewPrivacyPolicy={() => setSubView({ type: 'privacy_policy' })}
        onGoogleAuthSuccess={(auth) => {
          setAgreedToPrivacyWelcome();
          setPrivacyAgreed(true);
          const session: AuthSessionRecord = {
            mode: 'google',
            uid: auth.uid,
            email: auth.email,
            displayName: auth.displayName,
            signedInAt: new Date().toISOString(),
            expiresAt: auth.expiresAt,
          };
          saveAuthSession(session);
          setAuthSession(session);
          setOwnerSession(null);
          if (auth.accessToken) {
            void verifyGoogleOwnerWithBackend(auth.accessToken).then((verified) => {
              setOwnerSession(verified);
            });
          }
          handleUpdateProfile({
            ...profile,
            name:
              !profile.name.trim() || profile.name.trim() === 'Muhammad'
                ? auth.displayName
                : profile.name,
            email: auth.email,
            ...(auth.photoDataUrl && !profile.photoDataUrl
              ? { photoDataUrl: auth.photoDataUrl }
              : {}),
          });
        }}
        onEmailAuthSuccess={(auth) => {
          setAgreedToPrivacyWelcome();
          setPrivacyAgreed(true);
          setOwnerSession(null);
          const session: AuthSessionRecord = {
            mode: 'email',
            email: auth.email,
            displayName: auth.displayName,
            signedInAt: new Date().toISOString(),
          };
          saveAuthSession(session);
          setAuthSession(session);
          handleUpdateProfile({
            ...profile,
            name:
              !profile.name.trim() || profile.name.trim() === 'Muhammad'
                ? auth.displayName
                : profile.name,
            email: auth.email,
          });
        }}
        onContinueOfflineAuth={() => {
          setAgreedToPrivacyWelcome();
          setPrivacyAgreed(true);
          setOwnerSession(null);
          const session: AuthSessionRecord = {
            mode: 'offline',
            displayName: profile.name,
            signedInAt: new Date().toISOString(),
          };
          saveAuthSession(session);
          setAuthSession(session);
        }}
        onCompleteOnboarding={({ countryCode, currencyCode, currencyManuallySelected }) => {
          setAgreedToPrivacyWelcome();
          setPrivacyAgreed(true);
          handleUpdateAppSettings({
            ...appSettings,
            countryCode,
            currencyCode,
            currencyManuallySelected,
          });
          setCompletedOnboarding(true);
          setOnboardingCompleted(true);
          setSplashCompleted(true);
          if (!authSession) {
            const session: AuthSessionRecord = {
              mode: 'offline',
              displayName: profile.name,
              signedInAt: new Date().toISOString(),
            };
            saveAuthSession(session);
            setAuthSession(session);
          }
          setSubView({ type: 'none' });
          setActiveTab('home');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#FFF8F0] text-zinc-950 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-emerald-100 lg:bg-white lg:p-5">
        <div className="px-1 py-2">
          <ApnaLogo variant="inline" tone="dark" iconSizeClass="h-10 w-10" />
        </div>

        <nav className="mt-6 flex-1 space-y-1.5">
          <button
            type="button"
            onClick={() => selectTab('home')}
            className={`flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-bold transition-colors ${
              activeTab === 'home' && subView.type === 'none'
                ? 'bg-emerald-50 text-[#0B7A43]'
                : 'text-zinc-600 hover:bg-emerald-50/60 hover:text-zinc-950'
            }`}
          >
            <Home className="h-5 w-5" />
            <span>{strings.navHome}</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('map')}
            className={`flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-bold transition-colors ${
              (activeTab === 'map' && subView.type === 'none') || subView.type === 'savings_map'
                ? 'bg-emerald-50 text-[#0B7A43]'
                : 'text-zinc-600 hover:bg-emerald-50/60 hover:text-zinc-950'
            }`}
          >
            <Grid2X2 className="h-5 w-5" />
            <span>{strings.navMap}</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('business')}
            className={`flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-bold transition-colors ${
              activeTab === 'business' && subView.type === 'none'
                ? 'bg-[#0B7A43] text-white'
                : 'text-[#0B7A43] hover:bg-emerald-50'
            }`}
          >
            <Briefcase className="h-5 w-5" />
            <span>{strings.navBusiness}</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('insights')}
            className={`flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-bold transition-colors ${
              activeTab === 'insights' && subView.type === 'none'
                ? 'bg-emerald-50 text-[#0B7A43]'
                : 'text-zinc-600 hover:bg-emerald-50/60 hover:text-zinc-950'
            }`}
          >
            <BarChart3 className="h-5 w-5" />
            <span>{strings.navInsights}</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('profile')}
            className={`flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-bold transition-colors ${
              activeTab === 'profile' && subView.type === 'none'
                ? 'bg-emerald-50 text-[#0B7A43]'
                : 'text-zinc-600 hover:bg-emerald-50/60 hover:text-zinc-950'
            }`}
          >
            <User className="h-5 w-5" />
            <span>{strings.navProfile}</span>
          </button>

          <div className="my-3 border-t border-emerald-100 pt-3 space-y-1">

            <button
              type="button"
              onClick={() => setSubView({ type: 'settings' })}
              className={`flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-bold transition-colors ${
                subView.type === 'settings'
                  ? 'bg-[#FFF3E0] text-[#F97316]'
                  : 'text-zinc-600 hover:bg-orange-50/60 hover:text-zinc-950'
              }`}
            >
              <Settings className="h-5 w-5" />
              <span>{strings.navSettings}</span>
            </button>

            <button
              type="button"
              onClick={() => setSubView({ type: 'security' })}
              className={`flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-bold transition-colors ${
                subView.type === 'security'
                  ? 'bg-emerald-50 text-[#0B7A43]'
                  : 'text-zinc-600 hover:bg-emerald-50/60 hover:text-emerald-900'
              }`}
            >
              <Lock className="h-5 w-5" />
              <span>{strings.navSecurity}</span>
            </button>

            <button
              type="button"
              onClick={() => setSubView({ type: 'reminders' })}
              className={`flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-bold transition-colors ${
                subView.type === 'reminders'
                  ? 'bg-[#FFF3E0] text-[#F97316]'
                  : 'text-zinc-600 hover:bg-orange-50/60 hover:text-zinc-950'
              }`}
            >
              <Bell className="h-5 w-5" />
              <span>{strings.settingReminder}</span>
            </button>
          </div>
        </nav>

        <div className="border-t border-emerald-100 pt-4 text-xs font-medium text-zinc-500">
          {strings.greeting(profile.name)}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-3.5 pb-24 pt-3.5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
        {subView.type === 'goal_details' ? (
          <GoalDetailScreen
            key={subView.goalId}
            goal={selectedGoal}
            entries={selectedGoalEntries}
            strings={strings}
            savingMoneyAvailable={savingMoneyBalance}
            onUpdateTarget={handleUpdateTarget}
            onUpdateGoalDetails={handleUpdateGoalDetails}
            onAddAmount={handleAddSaving}
            onUpdateEntry={(entryId, amount, date, notes) => {
              if (!selectedGoal) return { ok: false, error: strings.storageSaveError };
              return handleUpdateEntry(entryId, selectedGoal.id, amount, date, notes);
            }}
            onDeleteEntry={handleDeleteEntry}
            onDeleteGoal={handleDeleteGoal}
            onBack={() =>
              setSubView(subView.fromNewGoal ? { type: 'create_goal' } : { type: 'none' })
            }
          />
        ) : subView.type === 'create_goal' ? (
          <CreateGoalScreen
            strings={strings}
            goals={goalsWithProgress}
            goalCategories={goalCategories}
            entries={entries}
            transferSources={transferSources}
            savingMoneyAvailable={savingMoneyBalance}
            onCreateGoal={handleCreateGoal}
            onSaveCategoryEntry={handleSaveCategoryEntry}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
            onUpdateEntry={(entryId, amount, date, notes) => {
              const found = entries.find((e) => e.id === entryId);
              return handleUpdateEntry(
                entryId,
                found?.goalId ?? NEW_GOAL_CATEGORIES_BUCKET_ID,
                amount,
                date,
                notes
              );
            }}
            onDeleteEntry={handleDeleteEntry}
            onOpenGoalDetail={(goalId) =>
              setSubView({ type: 'goal_details', goalId, fromNewGoal: true })
            }
            onBack={() => setSubView({ type: 'none' })}
          />
        ) : subView.type === 'add_saving' ? (
          <AddSavingScreen
            goals={goalsWithProgress}
            businessBalance={businessSummary.currentBalance}
            strings={strings}
            onSaveAmount={({ goalId, amount, date, notes }) => {
              handleAddSaving(goalId, amount, date, notes);
              setSubView({ type: 'none' });
              setActiveTab('home');
            }}
            onSaveBusinessEarning={(payload) => {
              handleSaveBusinessSaving(payload);
              setSubView({ type: 'none' });
              setActiveTab('home');
            }}
            onCancel={() => setSubView({ type: 'none' })}
          />
        ) : subView.type === 'insights' ? (
          <InsightsScreen
            totalIncome={businessSummary.totalIncome}
            totalExpense={businessSummary.totalExpenses}
            thisMonthIncome={businessSummaryMonthly.totalIncome}
            thisMonthExpense={businessSummaryMonthly.totalExpenses}
            businessEntries={businessEntries}
            onBack={() => setSubView({ type: 'none' })}
          />
        ) : subView.type === 'reminders' ? (
          <RemindersScreen
            settings={reminders}
            onUpdate={handleUpdateReminders}
            onBack={() => setSubView({ type: 'none' })}
          />
        ) : subView.type === 'savings_map' ? (
          <SavingsMapScreen
            maps={savingsMaps}
            initialMapId={subView.mapId}
            soundEnabled={appSettings.soundEnabled}
            security={securitySettings}
            strings={strings}
            onSaveMaps={handleSaveMaps}
            onBack={() => setSubView({ type: 'none' })}
          />
        ) : subView.type === 'home_hisab' ? (
          <HomeHisabScreen
            entries={homeHisabEntries}
            language={appSettings.language}
            strings={strings}
            onSaveEntry={handleSaveHomeHisabEntry}
            onDeleteEntry={handleDeleteHomeHisabEntry}
            onBack={() => setSubView({ type: 'none' })}
          />
        ) : subView.type === 'settings' ? (
          <SimpleSettingsScreen
            profile={profile}
            appSettings={appSettings}
            reminders={reminders}
            strings={strings}
            initialSection={subView.section}
            storageSummary={{
              goalsCount: goals.length,
              entriesCount: entries.length,
              mapsCount: savingsMaps.length,
              businessCount: businessEntries.length,
              homeHisabCount: homeHisabEntries.length,
            }}
            onUpdateProfile={handleUpdateProfile}
            onUpdateAppSettings={handleUpdateAppSettings}
            onUpdateReminders={handleUpdateReminders}
            onSyncNow={isDemoMode ? undefined : async () => { await syncOfflineRecordsNow(ALL_SYNC_KEYS); }}
            onOpenSecurity={() => setSubView({ type: 'security' })}
            onOpenReminders={() => setSubView({ type: 'reminders' })}
            onOpenPrivacy={() => setSubView({ type: 'privacy_policy' })}
            onDataRestored={refreshAll}
            onOpenSupport={() => setSubView({ type: 'support' })}
            onSignOut={isDemoMode ? undefined : handleSignOut}
            ownerSession={isDemoMode ? null : ownerSession}
            onOwnerSessionExpired={() => setOwnerSession(null)}
            onBack={() => setSubView({ type: 'none' })}
          />
        ) : subView.type === 'privacy_policy' ? (
          <PrivacyPolicyScreen
            strings={strings}
            onBack={() => setSubView({ type: 'none' })}
          />
        ) : subView.type === 'security' ? (
          <SecurityPreferencesScreen
            security={securitySettings}
            userLabel={profile.name}
            strings={strings}
            onUpdateSecurity={handleUpdateSecurity}
            onBack={() => setSubView({ type: 'none' })}
          />
        ) : subView.type === 'admin_panel' ? (
          <FounderAdminPanelScreen
            goals={goalsWithProgress}
            entries={entries}
            maps={savingsMaps}
            isDemoMode={isDemoMode}
            strings={strings}
            onBack={() => setSubView({ type: 'none' })}
          />
        ) : subView.type === 'approvals' ||
          subView.type === 'rewards' ||
          subView.type === 'support' ? (
          <ApprovalsAndInfoScreen
            mode={subView.type}
            goals={goalsWithProgress}
            maps={savingsMaps}
            isDemoMode={isDemoMode}
            strings={strings}
            onOpenAdminGate={() => setSubView({ type: 'admin_panel' })}
            onBack={() => setSubView({ type: 'none' })}
          />
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeScreen
                profile={profile}
                summary={summary}
                goals={goalsWithProgress}
                savingsMaps={savingsMaps}
                businessBalance={businessSummary.currentBalance}
                businessTotalExpenses={businessSummary.totalExpenses}
                businessEntriesCount={businessEntries.length}
                defaultBalanceVisible={appSettings.hideBalanceOnLaunch === false}
                homeHisabBalance={homeHisabSummary.remainingBudget}
                homeHisabTotalExpense={homeHisabSummary.totalExpense}
                homeHisabOverspending={homeHisabSummary.overspending}
                hasUnreadReminder={reminders.enabled}
                strings={strings}
                onOpenReminders={() => setSubView({ type: 'reminders' })}
                onOpenProfileDrawer={() => setDrawerOpen(true)}
                onOpenGoalDetail={(goalId) => setSubView({ type: 'goal_details', goalId })}
                onOpenHomeHisab={() => setSubView({ type: 'home_hisab' })}
                onOpenBusiness={() => selectTab('business')}
                onOpenSavingsMap={() => selectTab('map')}
              />
            )}

            {activeTab === 'map' && (
              <SavingsMapScreen
                maps={savingsMaps}
                soundEnabled={appSettings.soundEnabled}
                security={securitySettings}
                strings={strings}
                onSaveMaps={handleSaveMaps}
                onBack={() => selectTab('home')}
              />
            )}

            {activeTab === 'business' && (
              <BusinessScreen
                entries={businessEntries}
                repayments={loanRepayments}
                strings={strings}
                onSaveEntry={handleSaveBusinessEntry}
                onDeleteEntry={handleDeleteBusinessEntry}
                onAddRepayment={handleAddLoanRepayment}
                onDeleteRepayment={handleDeleteLoanRepayment}
              />
            )}

            {activeTab === 'insights' && (
              <InsightsScreen
                totalIncome={businessSummary.totalIncome}
                totalExpense={businessSummary.totalExpenses}
                thisMonthIncome={businessSummaryMonthly.totalIncome}
                thisMonthExpense={businessSummaryMonthly.totalExpenses}
                businessEntries={businessEntries}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileScreen
                profile={profile}
                appSettings={appSettings}
                reminders={reminders}
                countryCode={appSettings.countryCode}
                currencyCode={appSettings.currencyCode}
                isDemoMode={isDemoMode}
                strings={strings}
                onUpdateProfile={handleUpdateProfile}
                onUpdateAppSettings={handleUpdateAppSettings}
                onOpenSimpleSettings={(section) => setSubView({ type: 'settings', section })}
                onOpenSecurity={() => setSubView({ type: 'security' })}
                onOpenReminders={() => setSubView({ type: 'reminders' })}
                onOpenPrivacy={() => setSubView({ type: 'privacy_policy' })}
                onOpenSupport={() => setSubView({ type: 'support' })}
                onSignOut={isDemoMode ? undefined : handleSignOut}
              />
            )}
          </>
        )}
      </main>

      {/* Offline Status Banner */}
      <OfflineIndicatorBanner message={strings.offlineBanner} />

      {/* BOTTOM NAVIGATION BAR: Exact 4 equal-width centered buttons (Home, Map, Business, Insights) */}
      <nav
        aria-label="Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-emerald-100 bg-white/95 px-2 pb-1 pt-1 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4 items-center justify-items-center">
          <button
            type="button"
            onClick={() => selectTab('home')}
            className={`flex min-h-[50px] w-full flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'home' && subView.type === 'none'
                ? 'text-[#0B7A43]'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Home className="h-5 w-5" />
            <span className="text-[10px] font-bold">{strings.navHome}</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('map')}
            className={`flex min-h-[50px] w-full flex-col items-center justify-center gap-0.5 transition-colors ${
              (activeTab === 'map' && subView.type === 'none') || subView.type === 'savings_map'
                ? 'text-[#0B7A43]'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Grid2X2 className="h-5 w-5" />
            <span className="text-[10px] font-bold">{strings.navMap}</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('business')}
            className={`flex min-h-[50px] w-full flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'business' && subView.type === 'none'
                ? 'text-[#0B7A43]'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Briefcase className="h-5 w-5" />
            <span className="text-[10px] font-bold">{strings.navBusiness}</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('insights')}
            className={`flex min-h-[50px] w-full flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'insights' && subView.type === 'none'
                ? 'text-[#0B7A43]'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <BarChart3 className="h-5 w-5" />
            <span className="text-[10px] font-bold">{strings.navInsights}</span>
          </button>
        </div>
      </nav>

      {/* Profile Side Navigation Drawer */}
      <ProfileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        profile={profile}
        lang={appSettings.language}
        strings={strings}
        onChangeLanguage={handleChangeLanguage}
        onUploadPhoto={(photoDataUrl) => handleUpdateProfile({ ...profile, photoDataUrl })}
        onNavigate={handleDrawerNavigate}
      />

      {/* In-App Reminder Alert on Open & Scheduled Time */}
      {!isDemoMode && isUnlocked && !needsOnboarding && activeReminderAlert && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setActiveReminderAlert(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[24px] border border-emerald-200 bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF3E0] text-[#F97316]">
                  <Bell className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[#0B7A43]">
                    Apna Hisab Plus · {activeReminderAlert.time}
                  </p>
                  <h3 className="text-base font-extrabold text-zinc-950">
                    {strings.profileRemindersRow}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveReminderAlert(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                aria-label={strings.cancel}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 rounded-2xl bg-[#E8F5E9] px-3.5 py-3 text-sm font-semibold text-zinc-800">
              {activeReminderAlert.message}
            </p>

            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setActiveReminderAlert(null)}
                className="min-h-[44px] flex-1 rounded-xl bg-[#0B7A43] px-4 text-xs font-extrabold text-white shadow-xs hover:brightness-105"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4-Digit PIN & Biometric Security Lock Gate */}
      {!isDemoMode && securitySettings.pinEnabled && !isUnlocked && (
        <SecurityLockOverlay
          security={securitySettings}
          strings={strings}
          onUnlocked={() => setIsUnlocked(true)}
        />
      )}
    </div>
  );
}
