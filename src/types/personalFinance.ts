// ==============================================================================
// ATELIER DIGITAL — M14: FINANZAS PERSONALES DE LA DISEÑADORA
// Archivo: src/types/personalFinance.ts
// ==============================================================================

export type PersonalCurrencyCode = 'COP' | 'USD' | 'EUR';
export type PersonalDateFormat = 'DD/MM/YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY';
export type PersonalFirstDayOfWeek = 0 | 1; // 0 = Domingo, 1 = Lunes

export type PersonalAccountGroup = 'account' | 'pocket';

export type PersonalAccountType =
    | 'cash'
    | 'bank'
    | 'savings'
    | 'credit_card'
    | 'debit_card'
    | 'digital_wallet'
    | 'investment'
    | 'pocket'
    | 'loan'
    | 'other'
    | 'custom';

export type PersonalMovementKind = 'expense' | 'income';
export type PersonalContactRole = 'beneficiary' | 'payer';
export type PersonalRecurrenceFrequency =
    | 'daily'
    | 'weekly'
    | 'biweekly'
    | 'monthly'
    | 'yearly';

export type PersonalFinanceSection =
    | 'home'
    | 'expenses'
    | 'income'
    | 'overview'
    | 'budget'
    | 'accounts'
    | 'reports'
    | 'calendar'
    | 'more'
    | 'settings';

export type PersonalFinanceReportType =
    | 'expenses_by_category'
    | 'income_by_category'
    | 'expenses_by_beneficiary'
    | 'income_by_payer'
    | 'expenses_vs_income'
    | 'monthly_expenses'
    | 'monthly_income';

export interface PersonalWorkspace {
    id: string;
    user_id: string;
    name: string;
    description: string | null;
    icon: string;
    color_hex: string;
    is_default: boolean;
    is_sandbox: boolean;
    created_at: string;
    updated_at: string;
}

export interface SavePersonalWorkspaceDTO {
    name: string;
    description?: string | null;
    icon?: string;
    color_hex?: string;
    is_sandbox?: boolean;
}

export interface PersonalFinancePreferences {
    user_id: string;
    currency_code: PersonalCurrencyCode;
    date_format: PersonalDateFormat;
    first_day_of_week: PersonalFirstDayOfWeek;
    show_inactive_accounts: boolean;
    active_workspace_id?: string | null;
    created_at?: string;
    updated_at?: string;
}

export interface PersonalAccount {
    id: string;
    user_id: string;
    workspace_id?: string | null;
    name: string;
    account_group: PersonalAccountGroup;
    account_type: PersonalAccountType;
    custom_type_label: string | null;
    icon: string;
    color_hex: string;
    display_order: number;
    initial_balance: number;
    is_active: boolean;
    notes: string | null;
    created_at: string;
    updated_at: string;
}

export interface PersonalCategory {
    id: string;
    user_id: string;
    kind: PersonalMovementKind;
    name: string;
    icon: string;
    color_hex: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;
}

export interface PersonalContact {
    id: string;
    user_id: string;
    contact_role: PersonalContactRole;
    name: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;
}

export interface PersonalMovement {
    id: string;
    user_id: string;
    workspace_id?: string | null;
    kind: PersonalMovementKind;
    amount: number;
    movement_date: string; // YYYY-MM-DD
    account_id: string;
    category_id: string | null;
    contact_id: string | null;
    contact_name: string | null;
    notes: string | null;
    template_id: string | null;
    recurrence_id: string | null;
    recurrence_occurrence_date: string | null;
    transfer_group_id: string | null;
    transfer_counterpart_account_id: string | null;
    created_at: string;
    updated_at: string;
}

export interface PersonalBudget {
    id: string;
    user_id: string;
    workspace_id?: string | null;
    name: string;
    period_month: string; // YYYY-MM
    category_id: string | null;
    limit_amount: number;
    is_active: boolean;
    created_at: string;
    updated_at: string;
}

export interface PersonalTemplate {
    id: string;
    user_id: string;
    workspace_id?: string | null;
    kind: PersonalMovementKind;
    template_name: string;
    amount: number;
    category_id: string | null;
    account_id: string | null;
    contact_id: string | null;
    contact_name: string | null;
    notes: string | null;
    is_active: boolean;
    created_at: string;
    updated_at: string;
}

export interface PersonalRecurrence {
    id: string;
    user_id: string;
    workspace_id?: string | null;
    kind: PersonalMovementKind;
    title: string;
    amount: number;
    category_id: string | null;
    account_id: string;
    contact_id: string | null;
    contact_name: string | null;
    notes: string | null;
    frequency: PersonalRecurrenceFrequency;
    interval_count: number;
    start_date: string; // YYYY-MM-DD
    end_date: string | null;
    next_run_date: string; // YYYY-MM-DD
    is_active: boolean;
    created_at: string;
    updated_at: string;
}

export interface PersonalFinanceBundle {
    preferences: PersonalFinancePreferences;
    workspaces: PersonalWorkspace[];
    activeWorkspaceId: string | null;
    accounts: PersonalAccount[];
    categories: PersonalCategory[];
    contacts: PersonalContact[];
    movements: PersonalMovement[];
    budgets: PersonalBudget[];
    templates: PersonalTemplate[];
    recurrences: PersonalRecurrence[];
    schemaNotReady?: boolean;
    error?: string | null;
}

export interface PeriodDeltaSummary {
    currentTotal: number;
    previousTotal: number;
    deltaAmount: number;
    deltaPct: number | null;
    previousStartDate: string;
    previousEndDate: string;
}

export interface AccountBalanceSummary {
    account: PersonalAccount;
    totalIncome: number;
    totalExpense: number;
    currentBalance: number;
    movementCount: number;
}

export interface AccountsTotalsSummary {
    activeBalance: number;
    normalAccountsBalance: number;
    pocketsBalance: number;
    allAccountsBalance: number;
    activeCount: number;
    inactiveCount: number;
}

export interface AccountLedgerEntry {
    movement: PersonalMovement;
    isTransfer: boolean;
    transferDirection: 'out' | 'in' | null;
    counterpartAccountName: string | null;
    title: string;
    subtitle: string;
    note: string | null;
    icon: string;
    colorHex: string;
    deltaAmount: number;
    runningBalanceAfter: number;
}

export interface AccountLedgerDayGroup {
    dateIso: string;
    endOfDayBalance: number;
    entries: AccountLedgerEntry[];
}

export interface AccountLedgerSnapshot {
    account: PersonalAccount;
    currentBalance: number;
    periodIncomeAndTransfersIn: number;
    periodExpenseAndTransfersOut: number;
    dayGroups: AccountLedgerDayGroup[];
    totalMovementsInPeriod: number;
}

export interface PeriodBalanceSummary {
    label: string;
    startDate: string;
    endDate: string;
    income: number;
    expense: number;
    netBalance: number;
    movementCount: number;
}

export interface OverviewSnapshot {
    today: PeriodBalanceSummary;
    last7Days: PeriodBalanceSummary;
    currentMonth: PeriodBalanceSummary;
    currentYear: PeriodBalanceSummary;
    activeAccountsBalance: number;
}

export interface BudgetProgressItem {
    budget: PersonalBudget;
    categoryName: string;
    categoryIcon: string;
    limitAmount: number;
    spentAmount: number;
    availableAmount: number;
    usedPct: number;
    isOverBudget: boolean;
}

export interface CalendarDayCell {
    dateIso: string;
    dayNumber: number;
    inCurrentMonth: boolean;
    isToday: boolean;
    income: number;
    expense: number;
    net: number;
    movements: PersonalMovement[];
}

export interface MovementFilterParams {
    kind?: PersonalMovementKind | 'all';
    startDate?: string;
    endDate?: string;
    categoryId?: string | 'all';
    accountId?: string | 'all';
    contactId?: string | 'all';
    searchQuery?: string;
    excludeTransfers?: boolean;
}

export interface ReportSeriesItem {
    key: string;
    label: string;
    icon?: string;
    colorHex: string;
    amount: number;
    incomeAmount?: number;
    expenseAmount?: number;
    percentage: number;
    count: number;
}

export interface ComputedPersonalReport {
    type: PersonalFinanceReportType;
    title: string;
    subtitle: string;
    startDate: string;
    endDate: string;
    totalAmount: number;
    totalIncome: number;
    totalExpense: number;
    items: ReportSeriesItem[];
}

export interface PendingRecurrenceOccurrence {
    recurrence: PersonalRecurrence;
    occurrenceDate: string;
}

// DTOs de escritura
export interface UpsertPersonalPreferencesDTO {
    currency_code: PersonalCurrencyCode;
    date_format: PersonalDateFormat;
    first_day_of_week: PersonalFirstDayOfWeek;
    show_inactive_accounts: boolean;
    active_workspace_id?: string | null;
}

export interface SavePersonalAccountDTO {
    workspace_id?: string | null;
    name: string;
    account_group?: PersonalAccountGroup;
    account_type: PersonalAccountType;
    custom_type_label?: string | null;
    icon?: string;
    color_hex?: string;
    display_order?: number;
    initial_balance: number;
    notes?: string | null;
    is_active?: boolean;
}

export interface SavePersonalCategoryDTO {
    kind: PersonalMovementKind;
    name: string;
    icon: string;
    color_hex: string;
    is_active?: boolean;
}

export interface SavePersonalContactDTO {
    contact_role: PersonalContactRole;
    name: string;
    is_active?: boolean;
}

export interface SavePersonalMovementDTO {
    workspace_id?: string | null;
    kind: PersonalMovementKind;
    amount: number;
    movement_date: string;
    account_id: string;
    category_id?: string | null;
    contact_id?: string | null;
    contact_name?: string | null;
    notes?: string | null;
    template_id?: string | null;
    recurrence_id?: string | null;
    recurrence_occurrence_date?: string | null;
    transfer_group_id?: string | null;
    transfer_counterpart_account_id?: string | null;
}

export interface SavePersonalTransferDTO {
    workspace_id?: string | null;
    from_account_id: string;
    to_account_id: string;
    amount: number;
    movement_date: string;
    notes?: string | null;
}

export interface SavePersonalBudgetDTO {
    workspace_id?: string | null;
    name: string;
    period_month: string;
    category_id?: string | null;
    limit_amount: number;
    is_active?: boolean;
}

export interface SavePersonalTemplateDTO {
    workspace_id?: string | null;
    kind: PersonalMovementKind;
    template_name: string;
    amount: number;
    category_id?: string | null;
    account_id?: string | null;
    contact_id?: string | null;
    contact_name?: string | null;
    notes?: string | null;
    is_active?: boolean;
}

export interface SavePersonalRecurrenceDTO {
    workspace_id?: string | null;
    kind: PersonalMovementKind;
    title: string;
    amount: number;
    category_id?: string | null;
    account_id: string;
    contact_id?: string | null;
    contact_name?: string | null;
    notes?: string | null;
    frequency: PersonalRecurrenceFrequency;
    interval_count: number;
    start_date: string;
    end_date?: string | null;
    next_run_date?: string;
    is_active?: boolean;
}
