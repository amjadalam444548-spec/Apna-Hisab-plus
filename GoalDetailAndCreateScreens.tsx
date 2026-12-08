import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FolderPlus,
  Minus,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { ApnaBottomBrandingFooter } from '../components/ApnaBottomBrandingFooter';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AmountInput, DateDdmmyyyyInput } from '../components/FormattedInputs';
import { GoalCategoryIcon, getGoalThemeStyle } from '../components/GoalVisuals';
import { AppStrings } from '../i18n/appStrings';
import {
  CategoryWithStats,
  GoalCategory,
  GoalStatus,
  GoalTrackingCategory,
  GoalWithProgress,
  SavingsEntry,
  SavingsEntryKind,
} from '../types/apna';
import {
  addMonthsIso,
  calculateCategoriesSummary,
  formatDisplayDate,
  formatDisplayDateTime,
  formatGoalProgressPercent,
  getTodayIso,
  MAX_GOAL_CATEGORIES,
} from '../utils/calculations';
import { formatCurrency, withActiveCurrencyLabel } from '../utils/currency';
import {
  ddmmyyyyToIso,
  formatAmountWithCommas,
  isoToDdmmyyyy,
  parseAmountInput,
} from '../utils/numberAndDate';

export type ActionResult = { ok: true } | { ok: false; error: string };

export interface TransferSourceOption {
  id: string;
  label: string;
  available: number;
}

/* ---------------- GOAL DETAIL PAGE ---------------- */
interface GoalDetailScreenProps {
  goal: GoalWithProgress | undefined;
  entries: SavingsEntry[];
  strings: AppStrings;
  savingMoneyAvailable?: number;
  onUpdateTarget: (goalId: string, targetAmount: number, targetDate: string) => void;
  onUpdateGoalDetails?: (payload: {
    goalId: string;
    name?: string;
    targetAmount?: number;
    targetDate?: string;
    status?: GoalStatus;
  }) => ActionResult | void;
  onAddAmount: (
    goalId: string,
    amount: number,
    date: string,
    notes: string,
    kind?: SavingsEntryKind,
    allocateFromGoalId?: string
  ) => ActionResult | void;
  onUpdateEntry: (
    entryId: string,
    amount: number,
    date: string,
    notes: string
  ) => ActionResult | void;
  onDeleteEntry: (entryId: string) => ActionResult | void;
  onDeleteGoal: (goalId: string) => void;
  onBack: () => void;
}

export const GoalDetailScreen: React.FC<GoalDetailScreenProps> = ({
  goal,
  entries,
  strings,
  savingMoneyAvailable = 0,
  onUpdateTarget,
  onUpdateGoalDetails,
  onAddAmount,
  onUpdateEntry,
  onDeleteEntry,
  onDeleteGoal,
  onBack,
}) => {
  const [nameInput, setNameInput] = useState(goal?.name ?? '');
  const [targetInput, setTargetInput] = useState(
    goal && goal.targetAmount > 0 ? formatAmountWithCommas(goal.targetAmount) : ''
  );
  const [targetDateInput, setTargetDateInput] = useState(
    isoToDdmmyyyy(goal?.targetDate || addMonthsIso(getTodayIso(), 12))
  );
  const [targetError, setTargetError] = useState<string | null>(null);
  const [targetFeedback, setTargetFeedback] = useState<string | null>(null);

  const [entryKind, setEntryKind] = useState<SavingsEntryKind>('add');
  const [addAmountStr, setAddAmountStr] = useState('');
  const [addDate, setAddDate] = useState(isoToDdmmyyyy(getTodayIso()));
  const [addNotes, setAddNotes] = useState('');
  const [allocateFromSavingMoney, setAllocateFromSavingMoney] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  const [editingEntry, setEditingEntry] = useState<SavingsEntry | null>(null);
  const [editAmountStr, setEditAmountStr] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);
  const [confirmDeleteGoal, setConfirmDeleteGoal] = useState(false);

  if (!goal) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-zinc-900 shadow-xs"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          <span>{strings.back}</span>
        </button>
      </div>
    );
  }

  const theme = getGoalThemeStyle(goal.category);
  const pctLabel = formatGoalProgressPercent(goal.progressPercentage);
  const isCustomGoal = !goal.isDefaultPreset;
  const canAllocateFromSavingMoney =
    entryKind === 'add' && goal.id !== 'goal_saving_money' && savingMoneyAvailable > 0;

  const parsedTypedAmount = parseAmountInput(addAmountStr);
  const previewAddAmount =
    entryKind === 'add' && parsedTypedAmount !== null && parsedTypedAmount > 0
      ? parsedTypedAmount
      : 0;
  const previewNewTotalSaved = goal.totalSaved + previewAddAmount;
  const previewRemainingAfterAdd =
    goal.targetAmount > 0 ? Math.max(0, goal.targetAmount - previewNewTotalSaved) : 0;

  const statusLabel = goal.isCompleted
    ? strings.statusCompletedLabel
    : goal.status === 'paused'
      ? strings.statusPausedLabel
      : strings.statusActiveLabel;
  const statusBadgeClass = goal.isCompleted
    ? 'bg-emerald-100 text-emerald-800'
    : goal.status === 'paused'
      ? 'bg-amber-100 text-amber-800'
      : 'bg-[#FFF3E0] text-[#F97316]';

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    setTargetError(null);
    setTargetFeedback(null);

    const trimmedName = nameInput.trim();
    if (isCustomGoal && !trimmedName) {
      setTargetError(strings.goalNameRequiredError);
      return;
    }

    const parsed = parseAmountInput(targetInput);
    if (parsed === null || (isCustomGoal ? parsed <= 0 : parsed < 0)) {
      setTargetError(
        isCustomGoal && (parsed === null || parsed <= 0)
          ? strings.goalTargetRequiredError
          : strings.invalidAmountError
      );
      return;
    }
    const isoDate = ddmmyyyyToIso(targetDateInput);
    if (!isoDate) {
      setTargetError(strings.invalidDateError);
      return;
    }

    if (onUpdateGoalDetails) {
      const res = onUpdateGoalDetails({
        goalId: goal.id,
        ...(isCustomGoal ? { name: trimmedName } : {}),
        targetAmount: parsed,
        targetDate: isoDate,
      });
      if (res && !res.ok) {
        setTargetError(res.error);
        return;
      }
    } else {
      onUpdateTarget(goal.id, parsed, isoDate);
    }

    setTargetInput(formatAmountWithCommas(parsed));
    setTargetFeedback(strings.targetUpdatedMsg);
    window.setTimeout(() => setTargetFeedback(null), 2600);
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    setAddError(null);
    setAddSuccess(null);

    const parsed = parseAmountInput(addAmountStr);
    if (parsed === null || parsed <= 0) {
      setAddError(strings.invalidAmountError);
      return;
    }
    const isoDate = ddmmyyyyToIso(addDate);
    if (!isoDate) {
      setAddError(strings.invalidDateError);
      return;
    }
    if (entryKind === 'withdraw' && parsed > goal.totalSaved) {
      setAddError(strings.withdrawExceedsSavedError);
      return;
    }
    if (
      entryKind === 'add' &&
      allocateFromSavingMoney &&
      canAllocateFromSavingMoney &&
      parsed > savingMoneyAvailable
    ) {
      setAddError(strings.insufficientSavingMoneyError);
      return;
    }

    submitLockRef.current = true;
    const res = onAddAmount(
      goal.id,
      parsed,
      isoDate,
      addNotes.trim(),
      entryKind,
      entryKind === 'add' && allocateFromSavingMoney && canAllocateFromSavingMoney
        ? 'goal_saving_money'
        : undefined
    );
    window.setTimeout(() => {
      submitLockRef.current = false;
    }, 250);

    if (res && !res.ok) {
      setAddError(res.error);
      return;
    }

    setAddAmountStr('');
    setAddNotes('');
    setAllocateFromSavingMoney(false);
    setAddSuccess(entryKind === 'withdraw' ? strings.withdrawSavedMsg : strings.savingAddedMsg);
    window.setTimeout(() => setAddSuccess(null), 2500);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full bg-white text-zinc-800 shadow-xs hover:bg-orange-50"
            aria-label={strings.back}
          >
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-extrabold text-zinc-950">{goal.name}</h2>
              {isCustomGoal && (
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${statusBadgeClass}`}>
                  {statusLabel}
                </span>
              )}
            </div>
            <p className="truncate text-xs font-medium text-zinc-500">{goal.subtitle}</p>
          </div>
        </div>

        {isCustomGoal && (
          <button
            type="button"
            onClick={() => setConfirmDeleteGoal(true)}
            className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 text-xs font-semibold text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            <span>{strings.deleteLabel}</span>
          </button>
        )}
      </div>

      {/* Progress Overview Card */}
      <section className={`rounded-[20px] border ${theme.borderTint} ${theme.cardBg} p-5 shadow-sm`}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className={`flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-2xs ${theme.iconColor}`}>
              <GoalCategoryIcon category={goal.category} className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-zinc-600">{strings.kulBachat}</p>
              <p dir="ltr" className="tabular-nums text-2xl font-extrabold text-zinc-950">
                {formatCurrency(goal.totalSaved)}
              </p>
            </div>
          </div>

          <div className="text-end">
            <span dir="ltr" className="tabular-nums text-xl font-extrabold text-zinc-950">
              {pctLabel}
            </span>
            <p className="text-xs text-zinc-600">
              {goal.isCompleted ? strings.completedLabel : strings.progressLabel}
            </p>
          </div>
        </div>

        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-white/80">
          <div
            className={`h-full rounded-full transition-all duration-300 ${theme.progressFill}`}
            style={{
              width: `${
                goal.progressPercentage > 0
                  ? Math.min(100, Math.max(2, goal.progressPercentage))
                  : 0
              }%`,
            }}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-white/90 p-3">
            <p className="text-[11px] font-medium text-zinc-500">{strings.targetAmountShort}</p>
            <p dir="ltr" className="tabular-nums mt-0.5 text-sm font-bold text-zinc-950 break-words">
              {formatCurrency(goal.targetAmount)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/90 p-3">
            <p className="text-[11px] font-medium text-zinc-500">{strings.remainingLabel}</p>
            <p dir="ltr" className="tabular-nums mt-0.5 text-sm font-bold text-zinc-950 break-words">
              {formatCurrency(goal.remainingAmount)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/90 p-3">
            <p className="text-[11px] font-medium text-zinc-500">{strings.todaysSavingLabel}</p>
            <p dir="ltr" className="tabular-nums mt-0.5 text-sm font-bold text-[#0B7A43] break-words">
              {formatCurrency(goal.todaysSaved)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/90 p-3">
            <p className="text-[11px] font-medium text-zinc-500">{strings.dailyPlanLabel}</p>
            <p dir="ltr" className="tabular-nums mt-0.5 text-sm font-bold text-[#F97316] break-words">
              {formatCurrency(goal.dailySuggestedSavings)}
            </p>
          </div>
        </div>

        {/* Status controls for custom goals: Pause / Resume / Complete */}
        {isCustomGoal && onUpdateGoalDetails && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-white/60 pt-3">
            <button
              type="button"
              onClick={() =>
                onUpdateGoalDetails({
                  goalId: goal.id,
                  status: goal.status === 'paused' ? 'active' : 'paused',
                })
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-zinc-800 shadow-2xs hover:bg-zinc-50"
            >
              {goal.status === 'paused' ? (
                <>
                  <PlayCircle className="h-4 w-4 text-[#0B7A43]" />
                  <span>{strings.resumeGoalBtn}</span>
                </>
              ) : (
                <>
                  <PauseCircle className="h-4 w-4 text-amber-600" />
                  <span>{strings.pauseGoalBtn}</span>
                </>
              )}
            </button>

            {!goal.isCompleted ? (
              <button
                type="button"
                onClick={() =>
                  onUpdateGoalDetails({
                    goalId: goal.id,
                    status: 'completed',
                  })
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0B7A43] px-3 text-xs font-bold text-white shadow-2xs hover:brightness-105"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{strings.markCompletedBtn}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onUpdateGoalDetails({
                    goalId: goal.id,
                    status: 'active',
                  })
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-[#0B7A43] shadow-2xs hover:bg-emerald-50"
              >
                <PlayCircle className="h-4 w-4" />
                <span>{strings.resumeGoalBtn}</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Add / Withdraw Saving Form */}
      <section className="rounded-[20px] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-zinc-950">
              {entryKind === 'withdraw' ? strings.withdrawSavingBtn : strings.addSavingTitle}
            </h3>
            <p className="text-xs font-medium text-zinc-500">
              {goal.name} · {strings.remainingLabel}:{' '}
              <span dir="ltr" className="font-bold text-zinc-700">
                {formatCurrency(goal.remainingAmount)}
              </span>
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-zinc-100 p-1">
            <button
              type="button"
              onClick={() => {
                setEntryKind('add');
                setAddError(null);
              }}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors ${
                entryKind === 'add'
                  ? 'bg-[#0B7A43] text-white shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              + {strings.addSavingTitle}
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryKind('withdraw');
                setAddError(null);
              }}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors ${
                entryKind === 'withdraw'
                  ? 'bg-red-600 text-white shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              - {strings.withdrawSavingBtn}
            </button>
          </div>
        </div>
        {addError && (
          <div className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            {addError}
          </div>
        )}
        {addSuccess && (
          <div className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
            {addSuccess}
          </div>
        )}
        <form onSubmit={handleQuickAdd} className="mt-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600">
                {entryKind === 'add'
                  ? withActiveCurrencyLabel(strings.todaysSavingAmountField)
                  : withActiveCurrencyLabel(strings.amountRsField)}
              </label>
              <AmountInput
                value={addAmountStr}
                onChange={setAddAmountStr}
                placeholder="200"
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/50 px-3.5 text-base font-bold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600">
                {strings.dateField}
              </label>
              <DateDdmmyyyyInput
                value={addDate}
                onChange={setAddDate}
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/50 px-3.5 text-sm text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>
          </div>

          {entryKind === 'add' && previewAddAmount > 0 && (
            <div className="grid grid-cols-3 gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
              <div>
                <p className="text-[11px] font-medium text-zinc-600">{strings.previousSavedLabel}</p>
                <p dir="ltr" className="tabular-nums font-bold text-zinc-900">
                  {formatCurrency(goal.totalSaved)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-zinc-600">{strings.newTotalSavedLabel}</p>
                <p dir="ltr" className="tabular-nums font-extrabold text-[#0B7A43]">
                  {formatCurrency(previewNewTotalSaved)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-zinc-600">{strings.remainingLabel}</p>
                <p dir="ltr" className="tabular-nums font-bold text-[#F97316]">
                  {formatCurrency(previewRemainingAfterAdd)}
                </p>
              </div>
            </div>
          )}

          {canAllocateFromSavingMoney && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-[#FFF8F0]/60 px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 font-semibold text-zinc-800">
                <input
                  type="checkbox"
                  checked={allocateFromSavingMoney}
                  onChange={(e) => setAllocateFromSavingMoney(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0B7A43]"
                />
                <span>{strings.allocateFromSavingMoneyLabel}</span>
              </span>
              <span dir="ltr" className="tabular-nums shrink-0 font-bold text-[#0B7A43]">
                {formatCurrency(savingMoneyAvailable)}
              </span>
            </label>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-600">
              {strings.noteOptionalField}
            </label>
            <input
              type="text"
              value={addNotes}
              onChange={(e) => setAddNotes(e.target.value)}
              placeholder="..."
              className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/50 px-3.5 text-sm text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 text-sm font-bold text-white shadow-sm hover:brightness-105 ${
              entryKind === 'withdraw'
                ? 'bg-gradient-to-r from-red-500 to-red-600'
                : 'bg-gradient-to-r from-[#FF8C42] to-[#F97316]'
            }`}
          >
            {entryKind === 'withdraw' ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            <span>{entryKind === 'withdraw' ? strings.withdrawSavingBtn : strings.confirmSavingBtn}</span>
          </button>
        </form>
      </section>

      {/* Edit Goal Name / Set Target Amount */}
      <section className="rounded-[20px] bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-zinc-950">
          {isCustomGoal ? strings.editGoalDetailsTitle : strings.setTargetTitle}
        </h3>
        <form
          onSubmit={handleSaveTarget}
          className={`mt-3 grid gap-3 sm:items-end ${isCustomGoal ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}
        >
          {isCustomGoal && (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-zinc-600">
                {strings.goalNameLabel}
              </label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/50 px-3.5 text-sm font-bold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-600">
              {withActiveCurrencyLabel(strings.targetAmountField)}
            </label>
            <AmountInput
              value={targetInput}
              onChange={setTargetInput}
              placeholder="50,000"
              className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/50 px-3.5 text-sm font-bold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-600">
              {strings.targetDateField}
            </label>
            <DateDdmmyyyyInput
              value={targetDateInput}
              onChange={setTargetDateInput}
              className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/50 px-3.5 text-sm text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className={`min-h-[46px] rounded-xl bg-[#0B7A43] px-4 text-sm font-semibold text-white transition-colors hover:brightness-105 ${
              isCustomGoal ? 'sm:col-span-2' : ''
            }`}
          >
            {isCustomGoal ? strings.saveChangesBtn : strings.saveTargetBtn}
          </button>
        </form>
        {targetError && (
          <p className="mt-2.5 text-xs font-semibold text-red-700">{targetError}</p>
        )}
        {targetFeedback && (
          <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            <span>{targetFeedback}</span>
          </p>
        )}
      </section>

      {/* Goal Entries History */}
      <section className="rounded-[20px] bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-zinc-950">
          {strings.savedHistoryTitle} (<span dir="ltr">{entries.length}</span>)
        </h3>
        {entries.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">{strings.noEntriesYetMsg}</p>
        ) : (
          <div className="mt-3 divide-y divide-zinc-100">
            {entries.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p dir="ltr" className="tabular-nums w-fit text-sm font-semibold text-zinc-900">
                    {formatDisplayDateTime(entry.date, entry.createdAt)}
                  </p>
                  <p className="truncate text-xs text-zinc-500">
                    {entry.notes}
                    {entry.sourceGoalId
                      ? `${entry.notes ? ' · ' : ''}${strings.transferBadgeLabel}`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    dir="ltr"
                    className={`tabular-nums me-2 text-sm font-bold ${
                      entry.kind === 'withdraw' ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {entry.kind === 'withdraw' ? '-' : '+'}
                    {formatCurrency(entry.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEntry(entry);
                      setEditAmountStr(formatAmountWithCommas(entry.amount));
                      setEditDate(isoToDdmmyyyy(entry.date));
                      setEditNotes(entry.notes);
                      setEditError(null);
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-600 hover:bg-orange-50"
                    aria-label={strings.editLabel}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingEntryId(entry.id)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-red-600 hover:bg-red-50"
                    aria-label={strings.deleteLabel}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Edit Entry Modal */}
      {editingEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingEntry(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              setEditError(null);
              const parsed = parseAmountInput(editAmountStr);
              if (parsed === null || parsed <= 0) {
                setEditError(strings.invalidAmountError);
                return;
              }
              const isoDate = ddmmyyyyToIso(editDate);
              if (!isoDate) {
                setEditError(strings.invalidDateError);
                return;
              }
              const res = onUpdateEntry(editingEntry.id, parsed, isoDate, editNotes.trim());
              if (res && !res.ok) {
                setEditError(res.error);
                return;
              }
              setEditingEntry(null);
            }}
            className="w-full max-w-md space-y-4 rounded-[20px] bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-zinc-950">{strings.editSavingTitle}</h3>
            {editError && (
              <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {editError}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600">
                {withActiveCurrencyLabel(strings.amountRsField)}
              </label>
              <AmountInput
                value={editAmountStr}
                onChange={setEditAmountStr}
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 px-3 text-sm font-bold"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600">
                {strings.dateField}
              </label>
              <DateDdmmyyyyInput
                value={editDate}
                onChange={setEditDate}
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600">
                {strings.noteOptionalField}
              </label>
              <input
                type="text"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 px-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="min-h-[44px] rounded-xl border border-zinc-200 px-4 text-sm font-semibold"
              >
                {strings.cancel}
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[#F97316] px-5 text-sm font-bold text-white"
              >
                {strings.saveChangesBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingEntryId)}
        title="Delete Entry?"
        message="Kya aap waqai yeh bachat entry delete karna chahte hain? Total bachat khud update ho jayegi."
        confirmLabel={strings.deleteLabel}
        cancelLabel={strings.cancel}
        onConfirm={() => {
          if (deletingEntryId) onDeleteEntry(deletingEntryId);
          setDeletingEntryId(null);
        }}
        onCancel={() => setDeletingEntryId(null)}
      />

      <ConfirmDialog
        open={confirmDeleteGoal}
        title={strings.deleteGoalConfirmTitle}
        message={strings.deleteGoalConfirmMsg}
        confirmLabel={strings.deleteLabel}
        cancelLabel={strings.cancel}
        onConfirm={() => {
          setConfirmDeleteGoal(false);
          onDeleteGoal(goal.id);
        }}
        onCancel={() => setConfirmDeleteGoal(false)}
      />

      <ApnaBottomBrandingFooter />
    </div>
  );
};

/* ---------------- NEW GOAL HUB & 4-CATEGORY TRACKING ---------------- */
interface CreateGoalScreenProps {
  strings: AppStrings;
  goals: GoalWithProgress[];
  goalCategories: GoalTrackingCategory[];
  entries: SavingsEntry[];
  transferSources: TransferSourceOption[];
  savingMoneyAvailable?: number;
  onCreateGoal: (payload: {
    name: string;
    subtitle: string;
    category: GoalCategory;
    targetAmount: number;
    todaysSavingAmount: number;
    allocateFromSavingMoney: boolean;
    startDate: string;
    targetDate: string;
  }) => ActionResult & { goalId?: string };
  onSaveCategoryEntry: (payload: {
    categoryId?: string;
    categoryName: string;
    categoryTargetAmount?: number;
    linkedGoalId?: string;
    amount: number;
    kind: SavingsEntryKind;
    date: string;
    notes: string;
    sourceGoalId?: string;
  }) => ActionResult & { categoryId?: string };
  onUpdateCategory: (payload: {
    categoryId: string;
    name: string;
    targetAmount?: number;
  }) => ActionResult;
  onDeleteCategory: (categoryId: string) => ActionResult;
  onUpdateEntry: (
    entryId: string,
    amount: number,
    date: string,
    notes: string
  ) => ActionResult;
  onDeleteEntry: (entryId: string) => ActionResult;
  onOpenGoalDetail: (goalId: string) => void;
  onBack: () => void;
}

const SUGGESTED_CATEGORY_NAMES = ['Education', 'Emergency', 'Travel', 'Personal Goal'];

const QUICK_GOAL_SUGGESTIONS: Array<{
  label: string;
  category: GoalCategory;
  subtitle: string;
}> = [
  { label: 'Buy a Bike', category: 'GENERAL', subtitle: 'Apni Sawari' },
  { label: 'Buy a Mobile', category: 'GENERAL', subtitle: 'New Smartphone' },
  { label: 'New House', category: 'GENERAL', subtitle: 'Ghar Ki Bachat' },
  { label: 'Education', category: 'CHILDREN_EDUCATION', subtitle: 'Bachon Ki Parhai' },
  { label: 'Wedding', category: 'DAUGHTER_WEDDING', subtitle: 'Shaadi Fund' },
  { label: 'Travel', category: 'TRAVEL', subtitle: 'Safar Fund' },
];

export const CreateGoalScreen: React.FC<CreateGoalScreenProps> = ({
  strings,
  goals,
  goalCategories,
  entries,
  transferSources,
  savingMoneyAvailable = 0,
  onCreateGoal,
  onSaveCategoryEntry,
  onUpdateCategory,
  onDeleteCategory,
  onUpdateEntry,
  onDeleteEntry,
  onOpenGoalDetail,
  onBack,
}) => {
  const todayIso = getTodayIso();
  const [hubMode, setHubMode] = useState<'category' | 'goal'>('category');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  // Category entry form state
  const [categoryName, setCategoryName] = useState('');
  const [categoryTargetStr, setCategoryTargetStr] = useState('');
  const [linkedGoalId, setLinkedGoalId] = useState('');
  const [catAmountStr, setCatAmountStr] = useState('');
  const [catDateStr, setCatDateStr] = useState(isoToDdmmyyyy(todayIso));
  const [catNotes, setCatNotes] = useState('');
  const [catFundingMode, setCatFundingMode] = useState<'new_money' | 'transfer'>('new_money');
  const [catSourceGoalId, setCatSourceGoalId] = useState<string>(transferSources[0]?.id ?? '');
  const [catError, setCatError] = useState<string | null>(null);
  const [catSuccess, setCatSuccess] = useState<string | null>(null);

  // Selected category detail / edit / transaction state
  const [detailKind, setDetailKind] = useState<SavingsEntryKind>('add');
  const [detailAmountStr, setDetailAmountStr] = useState('');
  const [detailDateStr, setDetailDateStr] = useState(isoToDdmmyyyy(todayIso));
  const [detailNotes, setDetailNotes] = useState('');
  const [detailFundingMode, setDetailFundingMode] = useState<'new_money' | 'transfer'>('new_money');
  const [detailSourceGoalId, setDetailSourceGoalId] = useState<string>(transferSources[0]?.id ?? '');
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailSuccess, setDetailSuccess] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');
  const [editingCategoryTargetStr, setEditingCategoryTargetStr] = useState('');
  const [showCategoryEditForm, setShowCategoryEditForm] = useState(false);
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null);

  // Entry edit/delete inside category detail
  const [editingEntry, setEditingEntry] = useState<SavingsEntry | null>(null);
  const [editEntryAmountStr, setEditEntryAmountStr] = useState('');
  const [editEntryDateStr, setEditEntryDateStr] = useState('');
  const [editEntryNotes, setEditEntryNotes] = useState('');
  const [editEntryError, setEditEntryError] = useState<string | null>(null);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);

  // Create custom goal form state
  const [goalCategory, setGoalCategory] = useState<GoalCategory>('GENERAL');
  const [goalName, setGoalName] = useState('');
  const [goalSubtitle, setGoalSubtitle] = useState('');
  const [goalTargetStr, setGoalTargetStr] = useState('');
  const [goalTodaysStr, setGoalTodaysStr] = useState('');
  const [goalAllocateFromSaving, setGoalAllocateFromSaving] = useState(false);
  const [goalStartStr, setGoalStartStr] = useState(isoToDdmmyyyy(todayIso));
  const [goalTargetDateStr, setGoalTargetDateStr] = useState(
    isoToDdmmyyyy(addMonthsIso(todayIso, 12))
  );
  const [goalError, setGoalError] = useState<string | null>(null);
  const [goalSuccess, setGoalSuccess] = useState<string | null>(null);
  const submittingLockRef = useRef(false);

  const customGoals = useMemo(() => goals.filter((g) => !g.isDefaultPreset), [goals]);

  const categoriesSummary = useMemo(
    () => calculateCategoriesSummary(goalCategories, entries, todayIso),
    [goalCategories, entries, todayIso]
  );

  const activeCategory: CategoryWithStats | undefined = useMemo(
    () => categoriesSummary.activeCategories.find((c) => c.id === selectedCategoryId),
    [categoriesSummary.activeCategories, selectedCategoryId]
  );

  const activeCategoryEntries = useMemo(
    () =>
      activeCategory
        ? entries.filter((e) => e.categoryId === activeCategory.id)
        : [],
    [activeCategory, entries]
  );

  const eligibleTransferSources = useMemo(
    () => transferSources.filter((s) => s.available > 0),
    [transferSources]
  );

  const effectiveCatSourceId = eligibleTransferSources.some((s) => s.id === catSourceGoalId)
    ? catSourceGoalId
    : eligibleTransferSources[0]?.id ?? '';

  const effectiveDetailSourceId = eligibleTransferSources.some((s) => s.id === detailSourceGoalId)
    ? detailSourceGoalId
    : eligibleTransferSources[0]?.id ?? '';

  const goalTargetNum = parseAmountInput(goalTargetStr) ?? 0;
  const goalSavedNum = Math.max(0, parseAmountInput(goalTodaysStr) ?? 0);
  const goalRemainingPreview = Math.max(0, goalTargetNum - goalSavedNum);
  const goalProgressPreviewPct =
    goalTargetNum > 0 ? Math.min(100, (goalSavedNum / goalTargetNum) * 100) : 0;

  const findExistingCategoryByName = (rawName: string): CategoryWithStats | undefined => {
    const clean = rawName.trim().toLowerCase();
    if (!clean) return undefined;
    return categoriesSummary.activeCategories.find(
      (c) => c.name.trim().toLowerCase() === clean
    );
  };

  const handleSelectOrPrefillCategoryName = (nameToUse: string) => {
    setCatError(null);
    setCatSuccess(null);
    const matchingExisting = findExistingCategoryByName(nameToUse);
    if (!matchingExisting && categoriesSummary.isLimitReached) {
      setCatError(strings.categoryLimitReachedMsg);
      return;
    }
    setCategoryName(nameToUse);
  };

  const handleSubmitCategoryEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingLockRef.current) return;
    setCatError(null);
    setCatSuccess(null);

    const trimmedName = categoryName.trim();
    if (!trimmedName) {
      setCatError(strings.categoryNameRequiredError);
      return;
    }

    const matchingExisting = findExistingCategoryByName(trimmedName);
    if (!matchingExisting && categoriesSummary.isLimitReached) {
      setCatError(strings.categoryLimitReachedMsg);
      return;
    }

    const parsedAmount = parseAmountInput(catAmountStr);
    if (parsedAmount === null || parsedAmount <= 0) {
      setCatError(strings.invalidAmountError);
      return;
    }

    const parsedTarget =
      categoryTargetStr.trim() === '' ? null : parseAmountInput(categoryTargetStr);
    if (categoryTargetStr.trim() !== '' && (parsedTarget === null || parsedTarget <= 0)) {
      setCatError(strings.invalidAmountError);
      return;
    }

    const isoDate = ddmmyyyyToIso(catDateStr);
    if (!isoDate) {
      setCatError(strings.invalidDateError);
      return;
    }

    let chosenSourceGoalId: string | undefined;
    if (catFundingMode === 'transfer') {
      const sourceObj = eligibleTransferSources.find((s) => s.id === effectiveCatSourceId);
      if (!sourceObj || parsedAmount > sourceObj.available) {
        setCatError(strings.insufficientSourceBalanceError);
        return;
      }
      chosenSourceGoalId = sourceObj.id;
    }

    submittingLockRef.current = true;
    const res = onSaveCategoryEntry({
      categoryId: matchingExisting?.id,
      categoryName: trimmedName,
      categoryTargetAmount: parsedTarget ?? undefined,
      linkedGoalId: linkedGoalId || undefined,
      amount: parsedAmount,
      kind: 'add',
      date: isoDate,
      notes: catNotes.trim(),
      sourceGoalId: chosenSourceGoalId,
    });
    window.setTimeout(() => {
      submittingLockRef.current = false;
    }, 200);

    if (!res.ok) {
      setCatError(res.error);
      return;
    }

    setCategoryName('');
    setCategoryTargetStr('');
    setCatAmountStr('');
    setCatNotes('');
    setCatFundingMode('new_money');
    setCatSuccess(strings.categorySavedMsg);
    window.setTimeout(() => setCatSuccess(null), 2600);
  };

  const handleSubmitDetailEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCategory || submittingLockRef.current) return;
    setDetailError(null);
    setDetailSuccess(null);

    const parsedAmount = parseAmountInput(detailAmountStr);
    if (parsedAmount === null || parsedAmount <= 0) {
      setDetailError(strings.invalidAmountError);
      return;
    }
    const isoDate = ddmmyyyyToIso(detailDateStr);
    if (!isoDate) {
      setDetailError(strings.invalidDateError);
      return;
    }
    if (detailKind === 'withdraw' && parsedAmount > activeCategory.totalSaved) {
      setDetailError(strings.withdrawExceedsSavedError);
      return;
    }

    let chosenSourceGoalId: string | undefined;
    if (detailKind === 'add' && detailFundingMode === 'transfer') {
      const sourceObj = eligibleTransferSources.find((s) => s.id === effectiveDetailSourceId);
      if (!sourceObj || parsedAmount > sourceObj.available) {
        setDetailError(strings.insufficientSourceBalanceError);
        return;
      }
      chosenSourceGoalId = sourceObj.id;
    }

    submittingLockRef.current = true;
    const res = onSaveCategoryEntry({
      categoryId: activeCategory.id,
      categoryName: activeCategory.name,
      linkedGoalId: activeCategory.goalId,
      amount: parsedAmount,
      kind: detailKind,
      date: isoDate,
      notes: detailNotes.trim(),
      sourceGoalId: chosenSourceGoalId,
    });
    window.setTimeout(() => {
      submittingLockRef.current = false;
    }, 200);

    if (!res.ok) {
      setDetailError(res.error);
      return;
    }

    setDetailAmountStr('');
    setDetailNotes('');
    setDetailFundingMode('new_money');
    setDetailSuccess(
      detailKind === 'withdraw' ? strings.withdrawSavedMsg : strings.categorySavedMsg
    );
    window.setTimeout(() => setDetailSuccess(null), 2600);
  };

  const handleSubmitCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingLockRef.current) return;
    setGoalError(null);
    setGoalSuccess(null);

    if (!goalName.trim()) {
      setGoalError(strings.goalNameRequiredError);
      return;
    }
    const parsedTarget = parseAmountInput(goalTargetStr);
    if (parsedTarget === null || parsedTarget <= 0) {
      setGoalError(strings.goalTargetRequiredError);
      return;
    }
    const parsedSaved =
      goalTodaysStr.trim() === '' ? 0 : parseAmountInput(goalTodaysStr);
    if (parsedSaved === null || parsedSaved < 0) {
      setGoalError(strings.invalidAmountError);
      return;
    }
    if (
      goalAllocateFromSaving &&
      parsedSaved > 0 &&
      parsedSaved > savingMoneyAvailable
    ) {
      setGoalError(strings.insufficientSavingMoneyError);
      return;
    }

    const startIso = ddmmyyyyToIso(goalStartStr);
    const targetIso = ddmmyyyyToIso(goalTargetDateStr);
    if (!startIso || !targetIso) {
      setGoalError(strings.invalidDateError);
      return;
    }
    if (targetIso < startIso) {
      setGoalError('Target date must be on or after starting date.');
      return;
    }

    submittingLockRef.current = true;
    const res = onCreateGoal({
      name: goalName.trim(),
      subtitle: goalSubtitle.trim() || strings.myGoalsTitle,
      category: goalCategory,
      targetAmount: parsedTarget,
      todaysSavingAmount: parsedSaved,
      allocateFromSavingMoney: Boolean(goalAllocateFromSaving && parsedSaved > 0),
      startDate: startIso,
      targetDate: targetIso,
    });
    window.setTimeout(() => {
      submittingLockRef.current = false;
    }, 200);

    if (!res.ok) {
      setGoalError(res.error);
      return;
    }

    setGoalName('');
    setGoalSubtitle('');
    setGoalTargetStr('');
    setGoalTodaysStr('');
    setGoalAllocateFromSaving(false);
    setGoalSuccess(strings.savingAddedMsg);
    window.setTimeout(() => setGoalSuccess(null), 2600);
  };

  /* ---------------- CATEGORY DETAIL & HISTORY SUB-VIEW (INSIDE NEW GOAL) ---------------- */
  if (activeCategory) {
    const pctLabel = formatGoalProgressPercent(activeCategory.progressPercentage);
    const hasTarget = Boolean(activeCategory.targetAmount && activeCategory.targetAmount > 0);

    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId(null);
                setShowCategoryEditForm(false);
                setDetailError(null);
                setDetailSuccess(null);
              }}
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full bg-white text-zinc-800 shadow-xs hover:bg-orange-50"
              aria-label={strings.back}
            >
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-extrabold text-zinc-950">
                {activeCategory.name}
              </h2>
              <p className="text-xs font-medium text-zinc-500">
                {strings.trackedCategoriesTitle} · {activeCategory.transactionCount}{' '}
                {strings.savedHistoryTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingCategoryName(activeCategory.name);
                setEditingCategoryTargetStr(
                  activeCategory.targetAmount
                    ? formatAmountWithCommas(activeCategory.targetAmount)
                    : ''
                );
                setShowCategoryEditForm((v) => !v);
                setDetailError(null);
              }}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 text-xs font-bold text-[#0B7A43] hover:bg-emerald-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{strings.editLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmDeleteCategoryId(activeCategory.id)}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 text-xs font-bold text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{strings.deleteLabel}</span>
            </button>
          </div>
        </div>

        {/* Category Balance Overview */}
        <section className="rounded-[20px] border border-emerald-200 bg-gradient-to-br from-[#0B7A43] to-[#086236] p-5 text-white shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-emerald-100">{strings.totalSaved}</p>
              <p dir="ltr" className="tabular-nums mt-1 text-2xl font-extrabold sm:text-3xl">
                {formatCurrency(activeCategory.totalSaved)}
              </p>
            </div>
            {hasTarget && (
              <div className="text-end">
                <span dir="ltr" className="tabular-nums text-lg font-extrabold text-white">
                  {pctLabel}
                </span>
                <p className="text-[11px] text-emerald-100">{strings.progressLabel}</p>
              </div>
            )}
          </div>

          {hasTarget && (
            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-[#FF8C42] transition-all duration-300"
                style={{
                  width: `${
                    activeCategory.progressPercentage > 0
                      ? Math.min(100, Math.max(2, activeCategory.progressPercentage))
                      : 0
                  }%`,
                }}
              />
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-white/15 p-3">
              <p className="text-[11px] text-emerald-100">{strings.todaysSavingLabel}</p>
              <p dir="ltr" className="tabular-nums mt-0.5 text-sm font-extrabold">
                {formatCurrency(activeCategory.todaysSaved)}
              </p>
            </div>
            {hasTarget && (
              <>
                <div className="rounded-xl bg-white/15 p-3">
                  <p className="text-[11px] text-emerald-100">{strings.targetAmountShort}</p>
                  <p dir="ltr" className="tabular-nums mt-0.5 text-sm font-extrabold">
                    {formatCurrency(activeCategory.targetAmount ?? 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-white/15 p-3">
                  <p className="text-[11px] text-emerald-100">{strings.remainingLabel}</p>
                  <p dir="ltr" className="tabular-nums mt-0.5 text-sm font-extrabold">
                    {formatCurrency(activeCategory.remainingAmount)}
                  </p>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Edit Category Form */}
        {showCategoryEditForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDetailError(null);
              if (!editingCategoryName.trim()) {
                setDetailError(strings.categoryNameRequiredError);
                return;
              }
              const parsedTarget =
                editingCategoryTargetStr.trim() === ''
                  ? null
                  : parseAmountInput(editingCategoryTargetStr);
              if (
                editingCategoryTargetStr.trim() !== '' &&
                (parsedTarget === null || parsedTarget <= 0)
              ) {
                setDetailError(strings.invalidAmountError);
                return;
              }
              const res = onUpdateCategory({
                categoryId: activeCategory.id,
                name: editingCategoryName.trim(),
                targetAmount: parsedTarget ?? undefined,
              });
              if (!res.ok) {
                setDetailError(res.error);
                return;
              }
              setShowCategoryEditForm(false);
              setDetailSuccess(strings.categoryUpdatedMsg);
              window.setTimeout(() => setDetailSuccess(null), 2500);
            }}
            className="rounded-[20px] border border-emerald-200 bg-white p-5 shadow-sm space-y-3"
          >
            <h3 className="text-base font-bold text-zinc-950">{strings.editCategoryTitle}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">
                  {strings.categoryNameLabel}
                </label>
                <input
                  type="text"
                  value={editingCategoryName}
                  onChange={(e) => setEditingCategoryName(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 px-3.5 text-sm font-bold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">
                  {withActiveCurrencyLabel(strings.categoryTargetOptionalLabel)}
                </label>
                <AmountInput
                  value={editingCategoryTargetStr}
                  onChange={setEditingCategoryTargetStr}
                  placeholder="0"
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 px-3.5 text-sm font-bold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCategoryEditForm(false)}
                className="min-h-[42px] rounded-xl border border-zinc-200 px-4 text-xs font-bold text-zinc-700"
              >
                {strings.cancel}
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-[#0B7A43] px-5 text-xs font-bold text-white"
              >
                {strings.saveChangesBtn}
              </button>
            </div>
          </form>
        )}

        {/* Add / Withdraw Entry for this Category */}
        <section className="rounded-[20px] bg-white p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-zinc-950">
              {detailKind === 'withdraw' ? strings.withdrawSavingBtn : strings.addSavingTitle}
            </h3>
            <div className="inline-flex rounded-xl bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setDetailKind('add');
                  setDetailError(null);
                }}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors ${
                  detailKind === 'add'
                    ? 'bg-[#0B7A43] text-white shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                + {strings.addSavingTitle}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDetailKind('withdraw');
                  setDetailError(null);
                }}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors ${
                  detailKind === 'withdraw'
                    ? 'bg-red-600 text-white shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                - {strings.withdrawSavingBtn}
              </button>
            </div>
          </div>

          {detailError && (
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {detailError}
            </div>
          )}
          {detailSuccess && (
            <div className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
              {detailSuccess}
            </div>
          )}

          <form onSubmit={handleSubmitDetailEntry} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">
                  {withActiveCurrencyLabel(strings.amountRsField)}
                </label>
                <AmountInput
                  value={detailAmountStr}
                  onChange={setDetailAmountStr}
                  placeholder="500"
                  className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/50 px-3.5 text-base font-bold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">
                  {strings.dateField}
                </label>
                <DateDdmmyyyyInput
                  value={detailDateStr}
                  onChange={setDetailDateStr}
                  className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/50 px-3.5 text-sm text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
                />
              </div>
            </div>

            {detailKind === 'add' && eligibleTransferSources.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-zinc-200 bg-[#FFF8F0]/50 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailFundingMode('new_money')}
                    className={`min-h-[38px] rounded-xl px-3 text-xs font-bold transition-colors ${
                      detailFundingMode === 'new_money'
                        ? 'bg-[#0B7A43] text-white'
                        : 'bg-white text-zinc-700 border border-zinc-200'
                    }`}
                  >
                    {strings.newMoneyOption}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailFundingMode('transfer')}
                    className={`min-h-[38px] rounded-xl px-3 text-xs font-bold transition-colors ${
                      detailFundingMode === 'transfer'
                        ? 'bg-[#FF8C42] text-white'
                        : 'bg-white text-zinc-700 border border-zinc-200'
                    }`}
                  >
                    {strings.transferFromSavingOption}
                  </button>
                </div>

                {detailFundingMode === 'transfer' && (
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-zinc-600">
                      {strings.transferSourceLabel}
                    </label>
                    <select
                      value={effectiveDetailSourceId}
                      onChange={(e) => setDetailSourceGoalId(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-900"
                    >
                      {eligibleTransferSources.map((src) => (
                        <option key={src.id} value={src.id}>
                          {src.label} — {formatCurrency(src.available)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-600">
                {strings.noteOptionalField}
              </label>
              <input
                type="text"
                value={detailNotes}
                onChange={(e) => setDetailNotes(e.target.value)}
                placeholder="..."
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/50 px-3.5 text-sm text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 text-sm font-bold text-white shadow-sm hover:brightness-105 ${
                detailKind === 'withdraw'
                  ? 'bg-gradient-to-r from-red-500 to-red-600'
                  : 'bg-gradient-to-r from-[#FF8C42] to-[#F97316]'
              }`}
            >
              {detailKind === 'withdraw' ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              <span>{detailKind === 'withdraw' ? strings.withdrawSavingBtn : strings.confirmSavingBtn}</span>
            </button>
          </form>
        </section>

        {/* Category Transaction History (with Date & Time) */}
        <section className="rounded-[20px] bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-zinc-950">
            {strings.savedHistoryTitle} (<span dir="ltr">{activeCategoryEntries.length}</span>)
          </h3>
          {activeCategoryEntries.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-500">{strings.noEntriesYetMsg}</p>
          ) : (
            <div className="mt-3 divide-y divide-zinc-100">
              {activeCategoryEntries.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p dir="ltr" className="tabular-nums w-fit text-sm font-semibold text-zinc-900">
                      {formatDisplayDateTime(entry.date, entry.createdAt)}
                    </p>
                    <p className="truncate text-xs text-zinc-500">
                      {entry.notes}
                      {entry.sourceGoalId
                        ? `${entry.notes ? ' · ' : ''}${strings.transferBadgeLabel}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      dir="ltr"
                      className={`tabular-nums me-2 text-sm font-bold ${
                        entry.kind === 'withdraw' ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {entry.kind === 'withdraw' ? '-' : '+'}
                      {formatCurrency(entry.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEntry(entry);
                        setEditEntryAmountStr(formatAmountWithCommas(entry.amount));
                        setEditEntryDateStr(isoToDdmmyyyy(entry.date));
                        setEditEntryNotes(entry.notes);
                        setEditEntryError(null);
                      }}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-600 hover:bg-orange-50"
                      aria-label={strings.editLabel}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingEntryId(entry.id)}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-red-600 hover:bg-red-50"
                      aria-label={strings.deleteLabel}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Edit Entry Modal */}
        {editingEntry && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            onClick={() => setEditingEntry(null)}
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                setEditEntryError(null);
                const parsed = parseAmountInput(editEntryAmountStr);
                if (parsed === null || parsed <= 0) {
                  setEditEntryError(strings.invalidAmountError);
                  return;
                }
                const isoDate = ddmmyyyyToIso(editEntryDateStr);
                if (!isoDate) {
                  setEditEntryError(strings.invalidDateError);
                  return;
                }
                const res = onUpdateEntry(editingEntry.id, parsed, isoDate, editEntryNotes.trim());
                if (!res.ok) {
                  setEditEntryError(res.error);
                  return;
                }
                setEditingEntry(null);
              }}
              className="w-full max-w-md space-y-4 rounded-[20px] bg-white p-6 shadow-xl"
            >
              <h3 className="text-lg font-bold text-zinc-950">{strings.editSavingTitle}</h3>
              {editEntryError && (
                <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {editEntryError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">
                  {withActiveCurrencyLabel(strings.amountRsField)}
                </label>
                <AmountInput
                  value={editEntryAmountStr}
                  onChange={setEditEntryAmountStr}
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 px-3 text-sm font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">
                  {strings.dateField}
                </label>
                <DateDdmmyyyyInput
                  value={editEntryDateStr}
                  onChange={setEditEntryDateStr}
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-600">
                  {strings.noteOptionalField}
                </label>
                <input
                  type="text"
                  value={editEntryNotes}
                  onChange={(e) => setEditEntryNotes(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 px-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="min-h-[44px] rounded-xl border border-zinc-200 px-4 text-sm font-semibold"
                >
                  {strings.cancel}
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#0B7A43] px-5 text-sm font-bold text-white"
                >
                  {strings.saveChangesBtn}
                </button>
              </div>
            </form>
          </div>
        )}

        <ConfirmDialog
          open={Boolean(deletingEntryId)}
          title="Delete Entry?"
          message="Kya aap waqai yeh entry delete karna chahte hain?"
          confirmLabel={strings.deleteLabel}
          cancelLabel={strings.cancel}
          onConfirm={() => {
            if (deletingEntryId) {
              const res = onDeleteEntry(deletingEntryId);
              if (!res.ok) setDetailError(res.error);
            }
            setDeletingEntryId(null);
          }}
          onCancel={() => setDeletingEntryId(null)}
        />

        <ConfirmDialog
          open={Boolean(confirmDeleteCategoryId)}
          title={strings.deleteCategoryConfirmTitle}
          message={strings.deleteCategoryConfirmMsg}
          confirmLabel={strings.deleteLabel}
          cancelLabel={strings.cancel}
          onConfirm={() => {
            if (confirmDeleteCategoryId) {
              const res = onDeleteCategory(confirmDeleteCategoryId);
              if (res.ok) {
                setSelectedCategoryId(null);
              } else {
                setDetailError(res.error);
              }
            }
            setConfirmDeleteCategoryId(null);
          }}
          onCancel={() => setConfirmDeleteCategoryId(null)}
        />
      </div>
    );
  }

  /* ---------------- MAIN NEW GOAL HUB VIEW ---------------- */
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full bg-white text-zinc-800 shadow-xs hover:bg-orange-50"
          aria-label={strings.back}
        >
          <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
        </button>
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold text-zinc-950">{strings.createGoalPill}</h2>
          <p className="text-xs text-zinc-500">{strings.newGoalHubSub}</p>
        </div>
      </div>

      {/* SECTION 1 (TOP): ACTIVE TRACKED CATEGORIES (MAX 4, ONLY APPEARS ONCE FIRST VALID ENTRY IS SAVED) */}
      {categoriesSummary.activeCategories.length > 0 ? (
        <section className="rounded-[20px] border border-emerald-200/80 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-zinc-950">
                {strings.trackedCategoriesTitle}
              </h3>
              <p className="text-xs text-zinc-500">
                {categoriesSummary.activeCount} / {MAX_GOAL_CATEGORIES}
              </p>
            </div>
            <div className="text-end">
              <p className="text-[11px] font-medium text-zinc-500">
                {strings.combinedCategoriesTotalLabel}
              </p>
              <p dir="ltr" className="tabular-nums text-lg font-extrabold text-[#0B7A43]">
                {formatCurrency(categoriesSummary.combinedTotal)}
              </p>
            </div>
          </div>

          {categoriesSummary.isLimitReached && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-extrabold">{strings.categoryLimitReachedTitle}</p>
                <p className="mt-0.5 text-[11px] text-amber-900">
                  {strings.categoryLimitReachedMsg}
                </p>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {categoriesSummary.activeCategories.map((cat) => {
              const hasTarget = Boolean(cat.targetAmount && cat.targetAmount > 0);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className="flex w-full flex-col justify-between gap-2.5 rounded-2xl border border-emerald-100 bg-[#F7FBF8] p-4 text-start transition-colors hover:border-[#0B7A43] active:scale-[0.99]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="truncate text-sm font-extrabold text-zinc-950">
                        {cat.name}
                      </h4>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        {cat.transactionCount} ·{' '}
                        {cat.lastTransactionAt
                          ? formatDisplayDateTime(todayIso, cat.lastTransactionAt).split(' · ')[1]
                          : ''}
                      </p>
                    </div>
                    <span dir="ltr" className="tabular-nums shrink-0 text-base font-extrabold text-[#0B7A43]">
                      {formatCurrency(cat.totalSaved)}
                    </span>
                  </div>

                  {hasTarget && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
                        <div
                          className="h-full rounded-full bg-[#0B7A43]"
                          style={{
                            width: `${
                              cat.progressPercentage > 0
                                ? Math.min(100, Math.max(2, cat.progressPercentage))
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                      <p dir="ltr" className="tabular-nums text-[11px] font-semibold text-zinc-600">
                        {strings.remainingLabel}: {formatCurrency(cat.remainingAmount)}
                      </p>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-dashed border-emerald-200 bg-white/80 px-4 py-3.5 text-xs font-medium text-zinc-600">
          {strings.trackedCategoriesEmptyHint}
        </section>
      )}

      {/* SECTION 2: TRACK CATEGORY (MAX 4) OR CREATE CUSTOM GOAL */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-emerald-100 bg-white p-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => {
            setHubMode('category');
            setGoalError(null);
          }}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors ${
            hubMode === 'category'
              ? 'bg-[#0B7A43] text-white shadow-2xs'
              : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          <FolderPlus className="h-4 w-4 shrink-0" />
          <span className="truncate">{strings.trackCategoryTab}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setHubMode('goal');
            setCatError(null);
          }}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors ${
            hubMode === 'goal'
              ? 'bg-[#FF8C42] text-white shadow-2xs'
              : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          <Target className="h-4 w-4 shrink-0" />
          <span className="truncate">{strings.createNewGoalTab}</span>
        </button>
      </div>

      {hubMode === 'category' ? (
        <form
          onSubmit={handleSubmitCategoryEntry}
          className="space-y-4 rounded-[20px] bg-white p-5 shadow-sm sm:p-6"
        >
          {catError && (
            <div className="rounded-2xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
              {catError}
            </div>
          )}
          {catSuccess && (
            <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{catSuccess}</span>
            </div>
          )}

          {/* Existing categories quick tap (if 1..4) */}
          {categoriesSummary.activeCategories.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-bold text-zinc-500">
                {strings.trackedCategoriesTitle} ({categoriesSummary.activeCount}/{MAX_GOAL_CATEGORIES})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {categoriesSummary.activeCategories.map((cat) => {
                  const selected =
                    categoryName.trim().toLowerCase() === cat.name.trim().toLowerCase();
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectOrPrefillCategoryName(cat.name)}
                      className={`min-h-[36px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                        selected
                          ? 'border-[#0B7A43] bg-emerald-50 text-[#0B7A43]'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-emerald-300'
                      }`}
                    >
                      {cat.name} · {formatCurrency(cat.totalSaved)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Suggested Category Names (respects 4-category cap!) */}
          <div>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_CATEGORY_NAMES.map((suggested) => {
                const isExisting = Boolean(findExistingCategoryByName(suggested));
                const active =
                  categoryName.trim().toLowerCase() === suggested.toLowerCase();
                return (
                  <button
                    key={suggested}
                    type="button"
                    onClick={() => handleSelectOrPrefillCategoryName(suggested)}
                    className={`min-h-[36px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                      active
                        ? 'border-[#0B7A43] bg-emerald-50 text-[#0B7A43]'
                        : categoriesSummary.isLimitReached && !isExisting
                          ? 'border-zinc-200 bg-zinc-100 text-zinc-400'
                          : 'border-zinc-200 bg-[#FFF8F0]/60 text-zinc-700 hover:border-orange-300'
                    }`}
                  >
                    {suggested}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                {strings.categoryNameLabel}
              </label>
              <input
                type="text"
                value={categoryName}
                onChange={(e) => {
                  setCategoryName(e.target.value);
                  setCatError(null);
                }}
                placeholder={strings.categoryNamePlaceholder}
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3.5 text-sm font-bold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                {withActiveCurrencyLabel(strings.amountRsField)}
              </label>
              <AmountInput
                value={catAmountStr}
                onChange={setCatAmountStr}
                placeholder="500"
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3.5 text-base font-extrabold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>
          </div>

          {eligibleTransferSources.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-zinc-200 bg-[#FFF8F0]/50 p-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCatFundingMode('new_money')}
                  className={`min-h-[40px] rounded-xl px-3 text-xs font-bold transition-colors ${
                    catFundingMode === 'new_money'
                      ? 'bg-[#0B7A43] text-white'
                      : 'border border-zinc-200 bg-white text-zinc-700'
                  }`}
                >
                  {strings.newMoneyOption}
                </button>
                <button
                  type="button"
                  onClick={() => setCatFundingMode('transfer')}
                  className={`min-h-[40px] rounded-xl px-3 text-xs font-bold transition-colors ${
                    catFundingMode === 'transfer'
                      ? 'bg-[#FF8C42] text-white'
                      : 'border border-zinc-200 bg-white text-zinc-700'
                  }`}
                >
                  {strings.transferFromSavingOption}
                </button>
              </div>

              {catFundingMode === 'transfer' && (
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-zinc-600">
                    {strings.transferSourceLabel}
                  </label>
                  <select
                    value={effectiveCatSourceId}
                    onChange={(e) => setCatSourceGoalId(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-xs font-bold text-zinc-900"
                  >
                    {eligibleTransferSources.map((src) => (
                      <option key={src.id} value={src.id}>
                        {src.label} — {formatCurrency(src.available)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                {strings.dateField}
              </label>
              <DateDdmmyyyyInput
                value={catDateStr}
                onChange={setCatDateStr}
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3.5 text-sm text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                {withActiveCurrencyLabel(strings.categoryTargetOptionalLabel)}
              </label>
              <AmountInput
                value={categoryTargetStr}
                onChange={setCategoryTargetStr}
                placeholder="0"
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3.5 text-sm font-bold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                {strings.linkedGoalOptionalLabel}
              </label>
              <select
                value={linkedGoalId}
                onChange={(e) => setLinkedGoalId(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3 text-xs font-bold text-zinc-900"
              >
                <option value="">{strings.standaloneCategoryOption}</option>
                {customGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-700">
              {strings.noteOptionalField}
            </label>
            <input
              type="text"
              value={catNotes}
              onChange={(e) => setCatNotes(e.target.value)}
              placeholder="..."
              className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3.5 text-sm text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B7A43] to-[#0E8F4E] px-6 text-sm font-bold text-white shadow-sm hover:brightness-105"
          >
            <Plus className="h-4 w-4" />
            <span>{strings.saveAmountBtn}</span>
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleSubmitCreateGoal}
          className="space-y-4 rounded-[20px] bg-white p-5 shadow-sm sm:p-6"
        >
          {goalError && (
            <div className="rounded-2xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
              {goalError}
            </div>
          )}
          {goalSuccess && (
            <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{goalSuccess}</span>
            </div>
          )}

          {/* Quick Goal Suggestions */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_GOAL_SUGGESTIONS.map((item) => {
              const active = goalName.trim().toLowerCase() === item.label.toLowerCase();
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setGoalName(item.label);
                    setGoalCategory(item.category);
                    if (!goalSubtitle.trim()) setGoalSubtitle(item.subtitle);
                  }}
                  className={`min-h-[36px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                    active
                      ? 'border-[#0B7A43] bg-emerald-50 text-[#0B7A43]'
                      : 'border-zinc-200 bg-[#FFF8F0]/60 text-zinc-700 hover:border-orange-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-zinc-700">
              {strings.goalNameLabel}
            </label>
            <input
              type="text"
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
              placeholder="e.g. Buy a Bike, Buy a Mobile"
              className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3.5 text-sm font-bold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                {withActiveCurrencyLabel(strings.targetAmountField)}
              </label>
              <AmountInput
                value={goalTargetStr}
                onChange={setGoalTargetStr}
                placeholder="100,000"
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3.5 text-sm font-bold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                {withActiveCurrencyLabel(strings.todaysSavingAmountField)}
              </label>
              <AmountInput
                value={goalTodaysStr}
                onChange={setGoalTodaysStr}
                placeholder="0"
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3.5 text-sm font-bold text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>
          </div>

          {savingMoneyAvailable > 0 && goalSavedNum > 0 && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-[#FFF8F0]/60 px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 font-semibold text-zinc-800">
                <input
                  type="checkbox"
                  checked={goalAllocateFromSaving}
                  onChange={(e) => setGoalAllocateFromSaving(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0B7A43]"
                />
                <span>{strings.allocateFromSavingMoneyLabel}</span>
              </span>
              <span dir="ltr" className="tabular-nums shrink-0 font-bold text-[#0B7A43]">
                {formatCurrency(savingMoneyAvailable)}
              </span>
            </label>
          )}

          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#FFF3E0] px-4 py-3 text-xs">
            <div>
              <p className="font-medium text-zinc-600">{strings.todaysSavingLabel}</p>
              <p dir="ltr" className="tabular-nums font-extrabold text-[#0B7A43]">
                {formatCurrency(goalSavedNum)}
              </p>
            </div>
            <div>
              <p className="font-medium text-zinc-600">{strings.remainingTargetLabel}</p>
              <p dir="ltr" className="tabular-nums font-extrabold text-[#F97316]">
                {formatCurrency(goalRemainingPreview)}
              </p>
            </div>
            <div>
              <p className="font-medium text-zinc-600">{strings.progressLabel}</p>
              <p dir="ltr" className="tabular-nums font-extrabold text-zinc-900">
                {formatGoalProgressPercent(goalProgressPreviewPct)}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                {strings.goalSubtitleLabel}
              </label>
              <input
                type="text"
                value={goalSubtitle}
                onChange={(e) => setGoalSubtitle(e.target.value)}
                placeholder="..."
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3.5 text-sm text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                {strings.startingDateLabel}
              </label>
              <DateDdmmyyyyInput
                value={goalStartStr}
                onChange={setGoalStartStr}
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3.5 text-sm text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-zinc-700">
                {strings.targetDateField}
              </label>
              <DateDdmmyyyyInput
                value={goalTargetDateStr}
                onChange={setGoalTargetDateStr}
                className="min-h-[46px] w-full rounded-xl border border-zinc-200 bg-[#FFF8F0]/40 px-3.5 text-sm text-zinc-950 focus:border-[#0B7A43] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF8C42] to-[#F97316] px-6 text-sm font-bold text-white shadow-sm hover:brightness-105"
          >
            <Plus className="h-4 w-4" />
            <span>{strings.saveGoalBtn}</span>
          </button>
        </form>
      )}

      {/* SECTION 3: CUSTOM USER GOALS LIST (CONTAINED STRICTLY INSIDE NEW GOAL FEATURE) */}
      {customGoals.length > 0 && (
        <section className="space-y-3">
          <div>
            <h3 className="text-base font-extrabold text-zinc-950">{strings.myGoalsTitle}</h3>
            <p className="text-xs text-zinc-500">{strings.myGoalsSub}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {customGoals.map((goal) => {
              const theme = getGoalThemeStyle(goal.category);
              const pctLabel = formatGoalProgressPercent(goal.progressPercentage);
              const statusLabel = goal.isCompleted
                ? strings.statusCompletedLabel
                : goal.status === 'paused'
                  ? strings.statusPausedLabel
                  : strings.statusActiveLabel;
              return (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => onOpenGoalDetail(goal.id)}
                  className={`flex w-full flex-col gap-3 rounded-2xl border ${theme.borderTint} bg-white p-4 text-start shadow-2xs transition-colors hover:border-[#0B7A43] active:scale-[0.99]`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${theme.cardBg} ${theme.iconColor}`}
                      >
                        <GoalCategoryIcon category={goal.category} className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0">
                        <h4 className="truncate text-sm font-extrabold text-zinc-950">
                          {goal.name}
                        </h4>
                        <p className="truncate text-[11px] text-zinc-500">
                          {goal.subtitle} · {statusLabel}
                        </p>
                      </div>
                    </div>

                    <span dir="ltr" className="tabular-nums text-xs font-extrabold text-[#0B7A43]">
                      {pctLabel}
                    </span>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0B7A43] to-[#FF8C42]"
                      style={{
                        width: `${
                          goal.progressPercentage > 0
                            ? Math.min(100, Math.max(3, goal.progressPercentage))
                            : 0
                        }%`,
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <p className="text-zinc-500">{strings.totalSaved}</p>
                      <p dir="ltr" className="tabular-nums font-extrabold text-[#0B7A43]">
                        {formatCurrency(goal.totalSaved)}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="text-zinc-500">{strings.remainingLabel}</p>
                      <p dir="ltr" className="tabular-nums font-extrabold text-zinc-900">
                        {formatCurrency(goal.remainingAmount)}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
