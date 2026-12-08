import {
  CategoryWithStats,
  DashboardSummary,
  GoalTrackingCategory,
  GoalWithProgress,
  MonthlySummary,
  SavingsEntry,
  SavingsGoal,
} from '../types/apna';
import { formatCurrency, formatSignedCurrency } from './currency';

export const MAX_GOAL_CATEGORIES = 4;
export const NEW_GOAL_CATEGORIES_BUCKET_ID = 'goal_new_goal_hub';

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsIso(baseIso: string, months: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1 + months, d);
  const ry = dt.getFullYear();
  const rm = String(dt.getMonth() + 1).padStart(2, '0');
  const rd = String(dt.getDate()).padStart(2, '0');
  return `${ry}-${rm}-${rd}`;
}

export function diffDaysInclusiveSafe(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  const days = Math.round((toUtc - fromUtc) / 86_400_000);
  return Math.max(1, days);
}

export function getEntrySignedDelta(entry: SavingsEntry): number {
  const safeAmount = Number.isFinite(entry.amount) ? Math.max(0, entry.amount) : 0;
  return entry.kind === 'withdraw' ? -safeAmount : safeAmount;
}

export function formatGoalProgressPercent(progressPercentage: number): string {
  if (!Number.isFinite(progressPercentage) || progressPercentage <= 0) {
    return '0%';
  }
  if (progressPercentage >= 100) {
    return '100%';
  }
  const rounded = Math.round(progressPercentage * 10) / 10;
  if (rounded >= 100) {
    return '99.9%';
  }
  if (rounded === 0 && progressPercentage > 0) {
    return '<0.1%';
  }
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
}

export function calculateGoalWithProgress(
  goal: SavingsGoal,
  entriesForGoal: SavingsEntry[],
  todayIso: string = getTodayIso()
): GoalWithProgress {
  const totalSaved = Math.max(
    0,
    entriesForGoal.reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
  );
  const todaysSaved = Math.max(
    0,
    entriesForGoal
      .filter((e) => e.date === todayIso)
      .reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
  );
  const target = Math.max(0, goal.targetAmount);
  const remainingAmount = Math.max(0, target - totalSaved);
  const isCompleted =
    goal.status === 'completed' || (target > 0 && totalSaved >= target);

  const progressPercentage =
    target <= 0
      ? goal.status === 'completed'
        ? 100
        : 0
      : totalSaved >= target
        ? 100
        : Math.min(99.99, Math.max(0, (totalSaved / target) * 100));

  const remainingDays = isCompleted ? 0 : diffDaysInclusiveSafe(todayIso, goal.targetDate);
  const remainingMonths = isCompleted ? 0 : Math.max(1, remainingDays / 30);

  const dailySuggestedSavings =
    target <= 0 || isCompleted || remainingAmount <= 0 ? 0 : remainingAmount / remainingDays;
  const monthlySuggestedSavings =
    target <= 0 || isCompleted || remainingAmount <= 0 ? 0 : remainingAmount / remainingMonths;

  return {
    ...goal,
    totalSaved,
    todaysSaved,
    remainingAmount,
    progressPercentage,
    isCompleted,
    remainingDays,
    remainingMonths,
    dailySuggestedSavings,
    monthlySuggestedSavings,
  };
}

export function calculateDashboardSummary(
  goals: GoalWithProgress[],
  entries: SavingsEntry[],
  todayIso: string = getTodayIso()
): DashboardSummary {
  const currentMonthPrefix = todayIso.slice(0, 7);

  const netByGoal = new Map<string, number>();
  for (const e of entries) {
    netByGoal.set(e.goalId, (netByGoal.get(e.goalId) ?? 0) + getEntrySignedDelta(e));
  }
  let totalSavings = 0;
  for (const net of netByGoal.values()) {
    if (net > 0) totalSavings += net;
  }
  const dailySavings = Math.max(
    0,
    entries
      .filter((e) => e.date === todayIso)
      .reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
  );
  const monthlySavings = Math.max(
    0,
    entries
      .filter((e) => e.date.startsWith(currentMonthPrefix))
      .reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
  );

  const completedGoalsCount = goals.filter((g) => g.isCompleted).length;
  const activeGoalsCount = goals.filter(
    (g) => g.targetAmount > 0 && !g.isCompleted && g.status !== 'paused'
  ).length;
  const remainingTargetAmount = goals
    .filter((g) => !g.isCompleted && g.status !== 'paused')
    .reduce((sum, g) => sum + g.remainingAmount, 0);

  return {
    totalSavings,
    monthlySavings,
    dailySavings,
    activeGoalsCount,
    completedGoalsCount,
    remainingTargetAmount,
  };
}

export function calculateMonthlyReport(
  entries: SavingsEntry[],
  monthsBack = 6
): MonthlySummary[] {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-PK', { month: 'short', year: '2-digit' });
  const results: MonthlySummary[] = [];

  for (let offset = monthsBack - 1; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const totalAmount = Math.max(
      0,
      entries
        .filter((e) => e.date.startsWith(key))
        .reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
    );
    results.push({
      monthKey: key,
      monthLabel: formatter.format(d),
      totalAmount,
    });
  }
  return results;
}

export function formatRs(amount: number): string {
  return formatCurrency(amount);
}

export function formatSignedRs(amount: number): string {
  return formatSignedCurrency(amount);
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export interface CombinedBalanceInput {
  walletBalance?: number;
  savingGoalsTotal?: number;
  savingsMapsTotal?: number;
  udhaarEligibleBalance?: number;
  committeeEligibleBalance?: number;
  businessBalance?: number;
  homeHisabBalance?: number;
}

export interface CombinedBalanceSummary {
  otherToolsTotal: number;
  businessContribution: number;
  businessNetBalance: number;
  businessLossAmount: number;
  combinedAvailableBalance: number;
}

function safeNonNegative(value?: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Single reliable source for Home Dashboard Combined Available Balance:
 * - Sums all eligible positive funds from independent tools (Wallet, Saving, Udhaar, Committee, Home Hisab).
 * - Adds positive Business balance only (Math.max(0, businessBalance)).
 * - Business losses (< 0) and Home Hisab overspending stay strictly isolated and NEVER reduce other tools.
 * - Expenses are never added to available balance.
 */
export function calculateCombinedAvailableBalance(
  input: CombinedBalanceInput
): CombinedBalanceSummary {
  const wallet = safeNonNegative(input.walletBalance);
  const savingGoals = safeNonNegative(input.savingGoalsTotal);
  const savingsMaps = safeNonNegative(input.savingsMapsTotal);
  const udhaar = safeNonNegative(input.udhaarEligibleBalance);
  const committee = safeNonNegative(input.committeeEligibleBalance);
  const homeHisab = safeNonNegative(input.homeHisabBalance);

  const otherToolsTotal =
    wallet + savingGoals + savingsMaps + udhaar + committee + homeHisab;
  const businessNetBalance =
    typeof input.businessBalance === 'number' && Number.isFinite(input.businessBalance)
      ? input.businessBalance
      : 0;
  const businessContribution = businessNetBalance > 0 ? businessNetBalance : 0;
  const businessLossAmount = businessNetBalance < 0 ? Math.abs(businessNetBalance) : 0;
  const combinedAvailableBalance = otherToolsTotal + businessContribution;

  return {
    otherToolsTotal,
    businessContribution,
    businessNetBalance,
    businessLossAmount,
    combinedAvailableBalance,
  };
}

export interface CashInHandInput {
  existingCashInHand?: number;
  homeSavingMoney?: number;
  businessBalance?: number;
}

export interface CashInHandSummary {
  existingCashInHand: number;
  homeContribution: number;
  businessContribution: number;
  businessLossAmount: number;
  totalCashInHand: number;
}

/**
 * Pure Cash in Hand calculation:
 * - CASH IN HAND = Existing Cash in Hand + Home Saving Money + Business Saving Money (positive Business balance).
 * - When `businessBalance` already includes Business opening `cash_in_hand`, pass `existingCashInHand = 0` to prevent double counting.
 * - Remaining 5 savings tools, Savings Maps, and custom goals are excluded from Cash in Hand.
 * - Business losses (< 0) and Home overspending stay strictly isolated at 0 and never reduce other tools.
 */
export function calculateCashInHand(input: CashInHandInput): CashInHandSummary {
  const existingCashInHand = safeNonNegative(input.existingCashInHand);
  const homeContribution = safeNonNegative(input.homeSavingMoney);
  const rawBusinessBalance =
    typeof input.businessBalance === 'number' && Number.isFinite(input.businessBalance)
      ? input.businessBalance
      : 0;
  const businessContribution = rawBusinessBalance > 0 ? rawBusinessBalance : 0;
  const businessLossAmount = rawBusinessBalance < 0 ? Math.abs(rawBusinessBalance) : 0;
  const totalCashInHand = existingCashInHand + homeContribution + businessContribution;

  return {
    existingCashInHand,
    homeContribution,
    businessContribution,
    businessLossAmount,
    totalCashInHand,
  };
}

export function formatDisplayDateTime(isoDate: string, createdAt: number): string {
  const datePart = formatDisplayDate(isoDate);
  if (!Number.isFinite(createdAt) || createdAt <= 0) return datePart;
  const d = new Date(createdAt);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${datePart} · ${hh}:${mm}`;
}

export function calculateCategoryWithStats(
  category: GoalTrackingCategory,
  entriesForCategory: SavingsEntry[],
  todayIso: string = getTodayIso()
): CategoryWithStats {
  const matched = entriesForCategory.filter((e) => e.categoryId === category.id);
  const totalSaved = Math.max(
    0,
    matched.reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
  );
  const todaysSaved = Math.max(
    0,
    matched
      .filter((e) => e.date === todayIso)
      .reduce((sum, e) => sum + getEntrySignedDelta(e), 0)
  );
  const target =
    typeof category.targetAmount === 'number' && Number.isFinite(category.targetAmount) && category.targetAmount > 0
      ? category.targetAmount
      : 0;
  const remainingAmount = target > 0 ? Math.max(0, target - totalSaved) : 0;
  const progressPercentage =
    target <= 0
      ? 0
      : totalSaved >= target
        ? 100
        : Math.min(99.99, Math.max(0, (totalSaved / target) * 100));

  let lastTransactionAt: number | null = null;
  for (const item of matched) {
    if (lastTransactionAt === null || item.createdAt > lastTransactionAt) {
      lastTransactionAt = item.createdAt;
    }
  }

  return {
    ...category,
    totalSaved,
    todaysSaved,
    remainingAmount,
    progressPercentage,
    transactionCount: matched.length,
    lastTransactionAt,
  };
}

export interface CategoriesSummary {
  activeCategories: CategoryWithStats[];
  combinedTotal: number;
  activeCount: number;
  remainingSlots: number;
  isLimitReached: boolean;
}

export function calculateCategoriesSummary(
  categories: GoalTrackingCategory[],
  allEntries: SavingsEntry[],
  todayIso: string = getTodayIso()
): CategoriesSummary {
  const withStats = categories
    .slice(0, MAX_GOAL_CATEGORIES)
    .map((cat) => calculateCategoryWithStats(cat, allEntries, todayIso))
    // Requirement 3: Category must NOT appear as an active tracked item until its first valid tracking entry is saved
    .filter((cat) => cat.transactionCount > 0);

  const combinedTotal = withStats.reduce((sum, c) => sum + c.totalSaved, 0);
  const activeCount = withStats.length;

  return {
    activeCategories: withStats,
    combinedTotal,
    activeCount,
    remainingSlots: Math.max(0, MAX_GOAL_CATEGORIES - activeCount),
    isLimitReached: activeCount >= MAX_GOAL_CATEGORIES,
  };
}

