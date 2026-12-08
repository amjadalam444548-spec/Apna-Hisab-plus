import { detectDeviceLanguage, SUPPORTED_LANGUAGES } from '../i18n/types';
import {
  AppSettings,
  AuthSessionRecord,
  BusinessEntry,
  EmailAccountRecord,
  GoalCategory,
  GoalTrackingCategory,
  HomeHisabEntry,
  LanguageCode,
  LoanRepayment,
  ReminderSettings,
  SavingsEntry,
  SavingsGoal,
  SavingsMap,
  SecuritySettings,
  UserProfile,
} from '../types/apna';
import { addMonthsIso, getTodayIso } from '../utils/calculations';
import { generateSalt, hashSecret, verifySecret } from '../utils/crypto';
import {
  DEFAULT_COUNTRY_CODE,
  DEFAULT_CURRENCY_CODE,
  getCountryOption,
  getCurrencyOption,
  setActiveCurrencyAndCountry,
} from '../utils/currency';
import { mirrorKeyToOfflineDb } from '../utils/offlineSync';

const KEYS = {
  PROFILE: 'apna_v2_profile',
  GOALS: 'apna_v2_goals',
  ENTRIES: 'apna_v2_entries',
  REMINDERS: 'apna_v2_reminders',
  INITIALIZED: 'apna_v2_initialized',
  // Preserved module keys
  SAVINGS_MAPS: 'apna_v2_savings_maps',
  APP_SETTINGS: 'apna_v2_app_settings',
  SECURITY_SETTINGS: 'apna_v2_security_settings',
  PRIVACY_AGREED: 'apna_v2_privacy_agreed',
  PRIVACY_AGREED_AT: 'apna_v2_privacy_agreed_at',
  ADMIN_CREDENTIAL: 'apna_v2_admin_cred',
  // Business Section keys (additive only)
  BUSINESS_ENTRIES: 'apna_v2_business_entries',
  LOAN_REPAYMENTS: 'apna_v2_loan_repayments',
  // Onboarding & Auth preference keys (additive only)
  ONBOARDING_COMPLETED: 'apna_v2_onboarding_completed',
  AUTH_SESSION: 'apna_v2_auth_session',
  // New Goal 4 Tracking Categories (additive only)
  GOAL_CATEGORIES: 'apna_v2_goal_categories',
  // Home Hisab & Email Accounts (additive only)
  HOME_HISAB_ENTRIES: 'apna_v2_home_hisab_entries',
  EMAIL_ACCOUNTS: 'apna_v2_email_accounts',
};

export const ALL_SYNC_KEYS = Object.values(KEYS);

const VALID_LANGUAGES = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

function normalizeLanguageCode(raw: unknown): LanguageCode | null {
  if (typeof raw === 'string' && VALID_LANGUAGES.has(raw)) {
    return raw as LanguageCode;
  }
  return null;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): boolean {
  try {
    const serialized = JSON.stringify(value);
    localStorage.setItem(key, serialized);
    const readBack = localStorage.getItem(key);
    if (readBack !== serialized) {
      return false;
    }
    void mirrorKeyToOfflineDb(key, serialized);
    return true;
  } catch {
    return false;
  }
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getDefaultPresetGoals(): SavingsGoal[] {
  const today = getTodayIso();
  const target = addMonthsIso(today, 12);
  const now = Date.now();
  return [
    {
      id: 'goal_saving_money',
      name: 'SAVING MONEY',
      subtitle: 'Aam Bachat',
      category: 'GENERAL',
      targetAmount: 0,
      startDate: today,
      targetDate: target,
      isDefaultPreset: true,
      createdAt: now,
    },
    {
      id: 'goal_emergency_fund',
      name: 'EMERGENCY FUND',
      subtitle: 'Mushkil Waqt Ke Liye',
      category: 'EMERGENCY',
      targetAmount: 0,
      startDate: today,
      targetDate: target,
      isDefaultPreset: true,
      createdAt: now + 1,
    },
    {
      id: 'goal_daughters_wedding',
      name: "DAUGHTER'S WEDDING",
      subtitle: 'Beti Ki Shaadi',
      category: 'DAUGHTER_WEDDING',
      targetAmount: 0,
      startDate: today,
      targetDate: target,
      isDefaultPreset: true,
      createdAt: now + 2,
    },
    {
      id: 'goal_education',
      name: 'EDUCATION',
      subtitle: 'Bachon Ki Parhai',
      category: 'CHILDREN_EDUCATION',
      targetAmount: 0,
      startDate: today,
      targetDate: target,
      isDefaultPreset: true,
      createdAt: now + 3,
    },
    {
      id: 'goal_visit',
      name: 'VISIT',
      subtitle: 'Kahin Janay Ke Liye',
      category: 'TRAVEL',
      targetAmount: 0,
      startDate: today,
      targetDate: target,
      isDefaultPreset: true,
      createdAt: now + 4,
    },
    {
      id: 'goal_hajj_umrah',
      name: 'HAJJ / UMRAH',
      subtitle: 'Muqaddas Safar',
      category: 'HAJJ',
      targetAmount: 0,
      startDate: today,
      targetDate: target,
      isDefaultPreset: true,
      createdAt: now + 5,
    },
  ];
}

export function initializeStoreIfNeeded(): void {
  if (localStorage.getItem(KEYS.INITIALIZED) === 'true') return;
  writeJson<UserProfile>(KEYS.PROFILE, {
    id: 'user_muhammad',
    name: 'Muhammad',
    email: 'muhammad@apna.local',
    phone: '',
  });
  writeJson<SavingsGoal[]>(KEYS.GOALS, getDefaultPresetGoals());
  writeJson<SavingsEntry[]>(KEYS.ENTRIES, []);
  localStorage.setItem(KEYS.INITIALIZED, 'true');
  void mirrorKeyToOfflineDb(KEYS.INITIALIZED, 'true');
}

export function getUserProfile(): UserProfile {
  initializeStoreIfNeeded();
  return readJson<UserProfile>(KEYS.PROFILE, {
    id: 'user_muhammad',
    name: 'Muhammad',
    email: 'muhammad@apna.local',
    phone: '',
  });
}

export function saveUserProfile(profile: UserProfile): void {
  writeJson(KEYS.PROFILE, profile);
}

export function getGoals(): SavingsGoal[] {
  initializeStoreIfNeeded();
  const stored = readJson<SavingsGoal[]>(KEYS.GOALS, getDefaultPresetGoals());
  if (!stored.some((g) => g.id === 'goal_saving_money')) {
    const savingMoneyPreset = getDefaultPresetGoals().find(
      (g) => g.id === 'goal_saving_money'
    );
    if (savingMoneyPreset) {
      return [savingMoneyPreset, ...stored];
    }
  }
  return stored;
}

export function saveGoals(goals: SavingsGoal[]): boolean {
  return writeJson(KEYS.GOALS, goals);
}

export function getGoalCategories(): GoalTrackingCategory[] {
  const stored = readJson<GoalTrackingCategory[]>(KEYS.GOAL_CATEGORIES, []);
  if (!Array.isArray(stored)) return [];
  const valid: GoalTrackingCategory[] = [];
  const seenIds = new Set<string>();
  for (const item of stored) {
    if (!item || typeof item.id !== 'string' || typeof item.name !== 'string' || !item.name.trim()) {
      continue;
    }
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    valid.push({
      id: item.id,
      name: item.name.trim(),
      ...(typeof item.targetAmount === 'number' && Number.isFinite(item.targetAmount) && item.targetAmount > 0
        ? { targetAmount: item.targetAmount }
        : {}),
      ...(typeof item.goalId === 'string' && item.goalId.trim() ? { goalId: item.goalId.trim() } : {}),
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
    });
    if (valid.length >= 4) break;
  }
  return valid;
}

export function saveGoalCategories(categories: GoalTrackingCategory[]): boolean {
  return writeJson(KEYS.GOAL_CATEGORIES, categories.slice(0, 4));
}

export function getEntries(): SavingsEntry[] {
  initializeStoreIfNeeded();
  return readJson<SavingsEntry[]>(KEYS.ENTRIES, []).sort((a, b) =>
    b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt
  );
}

export function saveEntries(entries: SavingsEntry[]): boolean {
  return writeJson(KEYS.ENTRIES, entries);
}

export function getReminderSettings(): ReminderSettings {
  return readJson<ReminderSettings>(KEYS.REMINDERS, {
    enabled: true,
    frequency: 'DAILY',
    time: '20:00',
    slot: 'SHAAM',
  });
}

export function saveReminderSettings(settings: ReminderSettings): void {
  writeJson(KEYS.REMINDERS, settings);
}

/* ---- Module 1: Flexible Savings Maps ---- */
export function getSavingsMaps(): SavingsMap[] {
  return readJson<SavingsMap[]>(KEYS.SAVINGS_MAPS, []).sort(
    (a, b) => b.createdAt - a.createdAt
  );
}

export function saveSavingsMaps(maps: SavingsMap[]): void {
  writeJson(KEYS.SAVINGS_MAPS, maps);
}

/* ---- Business Section: Business Entries & Loan Repayments ---- */
export function getBusinessEntries(): BusinessEntry[] {
  return readJson<BusinessEntry[]>(KEYS.BUSINESS_ENTRIES, []).sort(
    (a, b) => b.createdAt - a.createdAt
  );
}

export function saveBusinessEntries(entries: BusinessEntry[]): void {
  writeJson(KEYS.BUSINESS_ENTRIES, entries);
}

export function getLoanRepayments(): LoanRepayment[] {
  return readJson<LoanRepayment[]>(KEYS.LOAN_REPAYMENTS, []).sort(
    (a, b) => b.createdAt - a.createdAt
  );
}

export function saveLoanRepayments(repayments: LoanRepayment[]): void {
  writeJson(KEYS.LOAN_REPAYMENTS, repayments);
}

/* ---- Home Hisab Transactions (Permanent Local Storage) ---- */
export function getHomeHisabEntries(): HomeHisabEntry[] {
  const raw = readJson<HomeHisabEntry[]>(KEYS.HOME_HISAB_ENTRIES, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is HomeHisabEntry =>
        Boolean(
          item &&
            typeof item.id === 'string' &&
            (item.type === 'income' || item.type === 'expense') &&
            Number.isFinite(item.amount) &&
            item.amount > 0 &&
            typeof item.date === 'string'
        )
    )
    .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt));
}

export function saveHomeHisabEntries(entries: HomeHisabEntry[]): boolean {
  return writeJson(KEYS.HOME_HISAB_ENTRIES, entries);
}

/* ---- Email & Password Local Accounts (Salted SHA-256 Only) ---- */
export function getEmailAccounts(): EmailAccountRecord[] {
  const raw = readJson<EmailAccountRecord[]>(KEYS.EMAIL_ACCOUNTS, []);
  return Array.isArray(raw) ? raw : [];
}

export async function registerEmailAccount(payload: {
  email: string;
  password: string;
  name?: string;
}): Promise<{ ok: true; account: EmailAccountRecord } | { ok: false; error: string }> {
  const normalizedEmail = payload.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (!payload.password || payload.password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }
  const existing = getEmailAccounts();
  if (existing.some((acc) => acc.email === normalizedEmail)) {
    return { ok: false, error: 'An account with this email already exists. Please sign in.' };
  }
  const salt = generateSalt();
  const hash = await hashSecret(payload.password, salt);
  const displayName = payload.name?.trim() || normalizedEmail.split('@')[0];
  const account: EmailAccountRecord = {
    email: normalizedEmail,
    name: displayName,
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: Date.now(),
  };
  const saved = writeJson(KEYS.EMAIL_ACCOUNTS, [...existing, account]);
  if (!saved) {
    return { ok: false, error: 'Unable to save account locally.' };
  }
  return { ok: true, account };
}

export async function verifyEmailAccount(payload: {
  email: string;
  password: string;
}): Promise<{ ok: true; account: EmailAccountRecord } | { ok: false; error: string }> {
  const normalizedEmail = payload.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  const accounts = getEmailAccounts();
  const matched = accounts.find((acc) => acc.email === normalizedEmail);
  if (!matched) {
    return { ok: false, error: 'No account found for this email. Switch to Create Account or try again.' };
  }
  const valid = await verifySecret(payload.password, matched.passwordSalt, matched.passwordHash);
  if (!valid) {
    return { ok: false, error: 'Incorrect email or password.' };
  }
  return { ok: true, account: matched };
}

/* ---- Module 3: Simple Settings (with Auto Language Detection + Country/Currency) ---- */
export function getAppSettings(): AppSettings {
  const detected = detectDeviceLanguage();
  try {
    const raw = localStorage.getItem(KEYS.APP_SETTINGS);
      if (!raw) {
      setActiveCurrencyAndCountry(DEFAULT_CURRENCY_CODE, DEFAULT_COUNTRY_CODE);
      return {
        language: detected,
        languageExplicit: false,
        soundEnabled: true,
        passwordHash: '',
        passwordSalt: '',
        countryCode: DEFAULT_COUNTRY_CODE,
        currencyCode: DEFAULT_CURRENCY_CODE,
        currencyManuallySelected: false,
        hideBalanceOnLaunch: true,
        uiScale: 'standard',
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const validSavedLang = normalizeLanguageCode(parsed.language);
    const language =
      parsed.languageExplicit && validSavedLang ? validSavedLang : detected;
    const countryCode = parsed.countryCode
      ? getCountryOption(parsed.countryCode).countryCode
      : DEFAULT_COUNTRY_CODE;
    const currencyCode = parsed.currencyCode
      ? getCurrencyOption(parsed.currencyCode).currencyCode
      : getCountryOption(countryCode).currencyCode;
    const uiScale: 'standard' | 'comfortable' =
      parsed.uiScale === 'comfortable' ? 'comfortable' : 'standard';
    setActiveCurrencyAndCountry(currencyCode, countryCode);
    return {
      language,
      languageExplicit: Boolean(parsed.languageExplicit),
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      passwordHash: typeof parsed.passwordHash === 'string' ? parsed.passwordHash : '',
      passwordSalt: typeof parsed.passwordSalt === 'string' ? parsed.passwordSalt : '',
      countryCode,
      currencyCode,
      currencyManuallySelected: Boolean(parsed.currencyManuallySelected),
      hideBalanceOnLaunch:
        typeof parsed.hideBalanceOnLaunch === 'boolean' ? parsed.hideBalanceOnLaunch : true,
      uiScale,
    };
  } catch {
    setActiveCurrencyAndCountry(DEFAULT_CURRENCY_CODE, DEFAULT_COUNTRY_CODE);
    return {
      language: detected,
      languageExplicit: false,
      soundEnabled: true,
      passwordHash: '',
      passwordSalt: '',
      countryCode: DEFAULT_COUNTRY_CODE,
      currencyCode: DEFAULT_CURRENCY_CODE,
      currencyManuallySelected: false,
      hideBalanceOnLaunch: true,
      uiScale: 'standard',
    };
  }
}

export function saveAppSettings(settings: AppSettings): void {
  const countryCode = settings.countryCode
    ? getCountryOption(settings.countryCode).countryCode
    : DEFAULT_COUNTRY_CODE;
  const currencyCode = settings.currencyCode
    ? getCurrencyOption(settings.currencyCode).currencyCode
    : getCountryOption(countryCode).currencyCode;
  const currencyManuallySelected = Boolean(settings.currencyManuallySelected);
  const uiScale: 'standard' | 'comfortable' =
    settings.uiScale === 'comfortable' ? 'comfortable' : 'standard';
  const hideBalanceOnLaunch =
    typeof settings.hideBalanceOnLaunch === 'boolean' ? settings.hideBalanceOnLaunch : true;
  setActiveCurrencyAndCountry(currencyCode, countryCode);
  writeJson(KEYS.APP_SETTINGS, {
    ...settings,
    countryCode,
    currencyCode,
    currencyManuallySelected,
    hideBalanceOnLaunch,
    uiScale,
  });
}

/* ---- Onboarding & Auth Session Persistence ---- */
export function hasCompletedOnboarding(): boolean {
  return localStorage.getItem(KEYS.ONBOARDING_COMPLETED) === 'true';
}

export function setCompletedOnboarding(completed: boolean): void {
  const value = completed ? 'true' : 'false';
  localStorage.setItem(KEYS.ONBOARDING_COMPLETED, value);
  void mirrorKeyToOfflineDb(KEYS.ONBOARDING_COMPLETED, value);
}

export function getAuthSession(): AuthSessionRecord | null {
  try {
    const raw = localStorage.getItem(KEYS.AUTH_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSessionRecord>;
    if (!parsed || typeof parsed.mode !== 'string' || typeof parsed.signedInAt !== 'string') {
      return null;
    }
    if (
      typeof parsed.expiresAt === 'number' &&
      Number.isFinite(parsed.expiresAt) &&
      Date.now() > parsed.expiresAt
    ) {
      localStorage.removeItem(KEYS.AUTH_SESSION);
      return null;
    }
    return parsed as AuthSessionRecord;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSessionRecord | null): void {
  if (!session) {
    localStorage.removeItem(KEYS.AUTH_SESSION);
    void mirrorKeyToOfflineDb(KEYS.AUTH_SESSION, '');
    return;
  }
  writeJson(KEYS.AUTH_SESSION, session);
}

/* ---- Module 4: Security & Privacy Consent ---- */
export function getSecuritySettings(): SecuritySettings {
  return readJson<SecuritySettings>(KEYS.SECURITY_SETTINGS, {
    pinEnabled: false,
    pinHash: '',
    pinSalt: '',
    biometricEnabled: false,
  });
}

export function saveSecuritySettings(settings: SecuritySettings): void {
  writeJson(KEYS.SECURITY_SETTINGS, settings);
}

export function hasAgreedToPrivacyWelcome(): boolean {
  return localStorage.getItem(KEYS.PRIVACY_AGREED) === 'true';
}

export function getPrivacyAgreedAt(): string | null {
  return localStorage.getItem(KEYS.PRIVACY_AGREED_AT);
}

export function setAgreedToPrivacyWelcome(): void {
  localStorage.setItem(KEYS.PRIVACY_AGREED, 'true');
  const nowIso = new Date().toISOString();
  localStorage.setItem(KEYS.PRIVACY_AGREED_AT, nowIso);
  void mirrorKeyToOfflineDb(KEYS.PRIVACY_AGREED, 'true');
  void mirrorKeyToOfflineDb(KEYS.PRIVACY_AGREED_AT, nowIso);
}

/* ---- Module 4E: Master Admin Credential (salted SHA-256 hash only) ---- */
export interface AdminCredentialRecord {
  email: string;
  passcodeHash: string;
  passcodeSalt: string;
}

export function getAdminCredential(): AdminCredentialRecord | null {
  return readJson<AdminCredentialRecord | null>(KEYS.ADMIN_CREDENTIAL, null);
}

export function saveAdminCredential(record: AdminCredentialRecord): void {
  writeJson(KEYS.ADMIN_CREDENTIAL, record);
}

/* ---- Backup & Restore (Preserves all goals, entries, maps, business entries, repayments, and settings) ---- */
export function exportBackupJson(): string {
  const appSettings = getAppSettings();
  return JSON.stringify(
    {
      app: 'Apna Hisab Plus',
      version: 5,
      exportedAt: new Date().toISOString(),
      profile: getUserProfile(),
      goals: getGoals(),
      goalCategories: getGoalCategories(),
      entries: getEntries(),
      reminders: getReminderSettings(),
      savingsMaps: getSavingsMaps(),
      businessEntries: getBusinessEntries(),
      loanRepayments: getLoanRepayments(),
      homeHisabEntries: getHomeHisabEntries(),
      appSettings: {
        language: appSettings.language,
        languageExplicit: appSettings.languageExplicit,
        soundEnabled: appSettings.soundEnabled,
        countryCode: appSettings.countryCode,
        currencyCode: appSettings.currencyCode,
        currencyManuallySelected: Boolean(appSettings.currencyManuallySelected),
        hideBalanceOnLaunch:
          typeof appSettings.hideBalanceOnLaunch === 'boolean'
            ? appSettings.hideBalanceOnLaunch
            : true,
        uiScale: appSettings.uiScale === 'comfortable' ? 'comfortable' : 'standard',
      },
    },
    null,
    2
  );
}

const VALID_CATEGORIES = new Set<GoalCategory>([
  'GENERAL',
  'EMERGENCY',
  'DAUGHTER_WEDDING',
  'CHILDREN_EDUCATION',
  'TRAVEL',
  'HAJJ',
  'UMRAH',
]);

export function importBackupJson(
  jsonText: string
): { ok: true; count: number } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText);
    const validAppHeader =
      parsed &&
      (parsed.app === 'APNA' ||
        parsed.app === 'Apna Hisab' ||
        parsed.app === 'Apna Hisab Plus');
    if (!validAppHeader || !Array.isArray(parsed.goals) || !Array.isArray(parsed.entries)) {
      return {
        ok: false,
        error: 'Invalid Apna Hisab Plus backup file. Please select a valid .json backup.',
      };
    }

    const oldToNewGoalId = new Map<string, string>();
    const importedGoals: SavingsGoal[] = [];

    for (const rawGoal of parsed.goals) {
      if (!rawGoal || typeof rawGoal.name !== 'string') continue;
      const newGoalId = String(rawGoal.id || createId('goal'));
      oldToNewGoalId.set(String(rawGoal.id), newGoalId);
      importedGoals.push({
        id: newGoalId,
        name: rawGoal.name,
        subtitle: typeof rawGoal.subtitle === 'string' ? rawGoal.subtitle : 'Aam Bachat',
        category: VALID_CATEGORIES.has(rawGoal.category) ? rawGoal.category : 'GENERAL',
        targetAmount: Math.max(0, Number(rawGoal.targetAmount) || 0),
        startDate: typeof rawGoal.startDate === 'string' ? rawGoal.startDate : getTodayIso(),
        targetDate: typeof rawGoal.targetDate === 'string' ? rawGoal.targetDate : addMonthsIso(getTodayIso(), 12),
        isDefaultPreset: Boolean(rawGoal.isDefaultPreset),
        ...(rawGoal.status === 'active' ||
        rawGoal.status === 'paused' ||
        rawGoal.status === 'completed'
          ? { status: rawGoal.status }
          : {}),
        createdAt: typeof rawGoal.createdAt === 'number' ? rawGoal.createdAt : Date.now(),
      });
    }

    const oldToNewCatId = new Map<string, string>();
    const importedCategories: GoalTrackingCategory[] = [];
    if (Array.isArray(parsed.goalCategories)) {
      for (const rawCat of parsed.goalCategories) {
        if (!rawCat || typeof rawCat.name !== 'string' || !rawCat.name.trim()) continue;
        if (importedCategories.length >= 4) break;
        const newCatId = String(rawCat.id || createId('cat'));
        oldToNewCatId.set(String(rawCat.id), newCatId);
        const mappedLinkedGoalId =
          typeof rawCat.goalId === 'string' ? oldToNewGoalId.get(rawCat.goalId) : undefined;
        importedCategories.push({
          id: newCatId,
          name: rawCat.name.trim(),
          ...(typeof rawCat.targetAmount === 'number' && rawCat.targetAmount > 0
            ? { targetAmount: rawCat.targetAmount }
            : {}),
          ...(mappedLinkedGoalId ? { goalId: mappedLinkedGoalId } : {}),
          createdAt: typeof rawCat.createdAt === 'number' ? rawCat.createdAt : Date.now(),
          updatedAt: typeof rawCat.updatedAt === 'number' ? rawCat.updatedAt : Date.now(),
        });
      }
    }

    const importedEntries: SavingsEntry[] = [];
    for (const rawEntry of parsed.entries) {
      const rawGoalId = String(rawEntry?.goalId);
      const mappedGoalId =
        rawGoalId === 'goal_new_goal_hub'
          ? 'goal_new_goal_hub'
          : oldToNewGoalId.get(rawGoalId);
      const amount = Number(rawEntry?.amount);
      if (!mappedGoalId || !Number.isFinite(amount) || amount <= 0) continue;
      const mappedCatId =
        typeof rawEntry?.categoryId === 'string'
          ? oldToNewCatId.get(rawEntry.categoryId) ?? rawEntry.categoryId
          : undefined;
      importedEntries.push({
        id: createId('ent'),
        goalId: mappedGoalId,
        ...(mappedCatId ? { categoryId: mappedCatId } : {}),
        ...(typeof rawEntry?.transferPairId === 'string'
          ? { transferPairId: rawEntry.transferPairId }
          : {}),
        ...(typeof rawEntry?.sourceGoalId === 'string'
          ? { sourceGoalId: rawEntry.sourceGoalId }
          : {}),
        amount,
        date: typeof rawEntry.date === 'string' ? rawEntry.date : getTodayIso(),
        notes: typeof rawEntry.notes === 'string' ? rawEntry.notes : '',
        ...(rawEntry?.kind === 'withdraw' ? { kind: 'withdraw' as const } : {}),
        createdAt: typeof rawEntry.createdAt === 'number' ? rawEntry.createdAt : Date.now(),
      });
    }

    if (Array.isArray(parsed.savingsMaps)) {
      const validMaps: SavingsMap[] = parsed.savingsMaps.filter(
        (m: unknown): m is SavingsMap =>
          Boolean(m && typeof m === 'object' && typeof (m as SavingsMap).title === 'string' && Array.isArray((m as SavingsMap).boxes))
      );
      saveSavingsMaps(validMaps);
    }

    let importedBizCount = 0;
    if (Array.isArray(parsed.businessEntries)) {
      const validBiz = parsed.businessEntries.filter(
        (b: unknown): b is BusinessEntry =>
          Boolean(
            b &&
              typeof b === 'object' &&
              typeof (b as BusinessEntry).tool === 'string' &&
              typeof (b as BusinessEntry).answers === 'object'
          )
      );
      saveBusinessEntries(validBiz);
      importedBizCount += validBiz.length;
    }

    if (Array.isArray(parsed.loanRepayments)) {
      const validRepayments = parsed.loanRepayments.filter(
        (r: unknown): r is LoanRepayment =>
          Boolean(
            r &&
              typeof r === 'object' &&
              typeof (r as LoanRepayment).loanEntryId === 'string' &&
              Number.isFinite((r as LoanRepayment).amount)
          )
      );
      saveLoanRepayments(validRepayments);
      importedBizCount += validRepayments.length;
    }

    let importedHomeHisabCount = 0;
    if (Array.isArray(parsed.homeHisabEntries)) {
      const validHomeHisab = parsed.homeHisabEntries.filter(
        (h: unknown): h is HomeHisabEntry =>
          Boolean(
            h &&
              typeof h === 'object' &&
              ((h as HomeHisabEntry).type === 'income' || (h as HomeHisabEntry).type === 'expense') &&
              Number.isFinite((h as HomeHisabEntry).amount) &&
              (h as HomeHisabEntry).amount > 0 &&
              typeof (h as HomeHisabEntry).date === 'string'
          )
      );
      saveHomeHisabEntries(validHomeHisab);
      importedHomeHisabCount = validHomeHisab.length;
    }

    if (parsed.profile && typeof parsed.profile.name === 'string') {
      saveUserProfile({
        id: String(parsed.profile.id || 'user_muhammad'),
        name: parsed.profile.name.trim() || 'Muhammad',
        email: typeof parsed.profile.email === 'string' ? parsed.profile.email : 'muhammad@apna.local',
        phone: typeof parsed.profile.phone === 'string' ? parsed.profile.phone : '',
        photoDataUrl: typeof parsed.profile.photoDataUrl === 'string' ? parsed.profile.photoDataUrl : undefined,
      });
    }

    if (parsed.reminders && typeof parsed.reminders.enabled === 'boolean') {
      saveReminderSettings({
        enabled: parsed.reminders.enabled,
        frequency: parsed.reminders.frequency || 'DAILY',
        time: parsed.reminders.time || '20:00',
        slot: parsed.reminders.slot || 'SHAAM',
      });
    }

    if (parsed.appSettings && typeof parsed.appSettings === 'object') {
      const prev = getAppSettings();
      const restoredLang = normalizeLanguageCode(parsed.appSettings.language);
      saveAppSettings({
        ...prev,
        language: restoredLang ?? prev.language,
        languageExplicit:
          typeof parsed.appSettings.languageExplicit === 'boolean'
            ? parsed.appSettings.languageExplicit
            : Boolean(restoredLang),
        soundEnabled:
          typeof parsed.appSettings.soundEnabled === 'boolean'
            ? parsed.appSettings.soundEnabled
            : prev.soundEnabled,
        countryCode:
          typeof parsed.appSettings.countryCode === 'string'
            ? parsed.appSettings.countryCode
            : prev.countryCode,
        currencyCode:
          typeof parsed.appSettings.currencyCode === 'string'
            ? parsed.appSettings.currencyCode
            : prev.currencyCode,
        currencyManuallySelected:
          typeof parsed.appSettings.currencyManuallySelected === 'boolean'
            ? parsed.appSettings.currencyManuallySelected
            : prev.currencyManuallySelected,
        hideBalanceOnLaunch:
          typeof parsed.appSettings.hideBalanceOnLaunch === 'boolean'
            ? parsed.appSettings.hideBalanceOnLaunch
            : prev.hideBalanceOnLaunch,
        uiScale:
          parsed.appSettings.uiScale === 'comfortable'
            ? 'comfortable'
            : parsed.appSettings.uiScale === 'standard'
              ? 'standard'
              : prev.uiScale,
      });
    }

    saveGoals(importedGoals.length > 0 ? importedGoals : getDefaultPresetGoals());
    saveGoalCategories(importedCategories);
    saveEntries(importedEntries);
    localStorage.setItem(KEYS.INITIALIZED, 'true');
    void mirrorKeyToOfflineDb(KEYS.INITIALIZED, 'true');

    const mapCount = Array.isArray(parsed.savingsMaps) ? parsed.savingsMaps.length : 0;
    return {
      ok: true,
      count:
        importedGoals.length +
        importedCategories.length +
        importedEntries.length +
        mapCount +
        importedBizCount +
        importedHomeHisabCount,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to parse backup JSON file.',
    };
  }
}

export function resetAllData(): void {
  saveUserProfile({
    id: 'user_muhammad',
    name: 'Muhammad',
    email: 'muhammad@apna.local',
    phone: '',
  });
  saveGoals(getDefaultPresetGoals());
  saveGoalCategories([]);
  saveEntries([]);
  saveSavingsMaps([]);
  saveBusinessEntries([]);
  saveLoanRepayments([]);
  saveHomeHisabEntries([]);
}
