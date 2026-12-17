// ==============================================================================
// ATELIER DIGITAL — M14: MOTOR PURO DE CÁLCULO Y REPORTES PERSONALES
// Archivo: src/utils/personalFinanceEngine.ts
// ==============================================================================

import {
    AccountBalanceSummary,
    AccountLedgerDayGroup,
    AccountLedgerEntry,
    AccountLedgerSnapshot,
    AccountsTotalsSummary,
    BudgetProgressItem,
    CalendarDayCell,
    ComputedPersonalReport,
    MovementFilterParams,
    OverviewSnapshot,
    PendingRecurrenceOccurrence,
    PeriodBalanceSummary,
    PeriodDeltaSummary,
    PersonalAccount,
    PersonalBudget,
    PersonalCategory,
    PersonalCurrencyCode,
    PersonalDateFormat,
    PersonalFinancePreferences,
    PersonalFinanceReportType,
    PersonalFirstDayOfWeek,
    PersonalMovement,
    PersonalRecurrence,
    PersonalRecurrenceFrequency,
    ReportSeriesItem,
} from '../types/personalFinance';

const MONTH_NAMES_ES = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
];

const REPORT_COLORS = [
    '#A78350',
    '#171411',
    '#3D6346',
    '#8A6A4A',
    '#9E3B3B',
    '#5E6D7E',
    '#7D5A68',
    '#6B7B54',
];

function pad2(value: number): string {
    return String(value).padStart(2, '0');
}

export function getTodayIsoLocal(now: Date = new Date()): string {
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function parseIsoDateParts(isoDate: string): { year: number; month: number; day: number } | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || '').trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) {
        return null;
    }
    return { year, month, day };
}

export function addDaysToIso(isoDate: string, deltaDays: number): string {
    const parts = parseIsoDateParts(isoDate);
    if (!parts) return isoDate;
    const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    dt.setUTCDate(dt.getUTCDate() + deltaDays);
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function getMonthKey(isoDate: string): string {
    const parts = parseIsoDateParts(isoDate);
    if (!parts) return getTodayIsoLocal().slice(0, 7);
    return `${parts.year}-${pad2(parts.month)}`;
}

export function getMonthRange(monthKey: string): { startDate: string; endDate: string } {
    const match = /^(\d{4})-(\d{2})$/.exec((monthKey || '').trim());
    if (!match) {
        const today = getTodayIsoLocal();
        return getMonthRange(today.slice(0, 7));
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return {
        startDate: `${year}-${pad2(month)}-01`,
        endDate: `${year}-${pad2(month)}-${pad2(lastDay)}`,
    };
}

export function formatMonthTitleEs(monthKey: string): string {
    const match = /^(\d{4})-(\d{2})$/.exec((monthKey || '').trim());
    if (!match) return monthKey;
    const year = Number(match[1]);
    const monthIdx = Number(match[2]) - 1;
    return `${MONTH_NAMES_ES[monthIdx] || match[2]} ${year}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
    const match = /^(\d{4})-(\d{2})$/.exec((monthKey || '').trim());
    if (!match) return monthKey;
    const year = Number(match[1]);
    const monthIdx = Number(match[2]) - 1;
    const dt = new Date(Date.UTC(year, monthIdx + deltaMonths, 1));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}`;
}

export function formatPersonalDate(
    isoDate: string,
    dateFormat: PersonalDateFormat = 'DD/MM/YYYY',
): string {
    const parts = parseIsoDateParts(isoDate);
    if (!parts) return isoDate || '—';
    const yyyy = String(parts.year);
    const mm = pad2(parts.month);
    const dd = pad2(parts.day);

    if (dateFormat === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
    if (dateFormat === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
    return `${dd}/${mm}/${yyyy}`;
}

export function formatPersonalCurrency(
    amount: number,
    currencyCode: PersonalCurrencyCode = 'COP',
): string {
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    const sign = safeAmount < 0 ? '-' : '';
    const abs = Math.abs(safeAmount);

    if (currencyCode === 'COP') {
        const rounded = Math.round(abs);
        const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        return `${sign}$${formatted} COP`;
    }

    const fixed = abs.toFixed(2);
    const [intPart, decPart] = fixed.split('.');
    const intFormatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (currencyCode === 'EUR') {
        return `${sign}€${intFormatted}.${decPart} EUR`;
    }
    return `${sign}US$${intFormatted}.${decPart}`;
}

export function isTransferMovement(mov: Pick<PersonalMovement, 'transfer_group_id'>): boolean {
    return Boolean(mov.transfer_group_id);
}

/**
 * Evaluador aritmético seguro para la calculadora táctil (sin usar eval).
 * Soporta +, -, *, / y decimales; retorna null si la expresión es inválida o divide por 0.
 */
export function evaluateCalculatorExpression(rawExpr: string): number | null {
    const cleaned = (rawExpr || '')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/\s+/g, '')
        .trim();

    if (!cleaned || !/^[0-9+\-*/.]+$/.test(cleaned)) {
        return null;
    }

    const tokens: (number | string)[] = [];
    let i = 0;

    while (i < cleaned.length) {
        const ch = cleaned[i];
        const prev = tokens[tokens.length - 1];
        const expectsUnaryMinus =
            ch === '-' && (tokens.length === 0 || typeof prev === 'string');

        if ((ch >= '0' && ch <= '9') || ch === '.' || expectsUnaryMinus) {
            let numStr = ch;
            i += 1;
            let dotCount = ch === '.' ? 1 : 0;
            while (i < cleaned.length) {
                const nextCh = cleaned[i];
                if ((nextCh >= '0' && nextCh <= '9') || nextCh === '.') {
                    if (nextCh === '.') dotCount += 1;
                    if (dotCount > 1) return null;
                    numStr += nextCh;
                    i += 1;
                } else {
                    break;
                }
            }
            if (numStr === '-' || numStr === '.' || numStr === '-.') {
                return null;
            }
            const parsed = Number(numStr);
            if (!Number.isFinite(parsed)) return null;
            tokens.push(parsed);
        } else if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
            if (tokens.length === 0 || typeof prev === 'string') {
                return null;
            }
            tokens.push(ch);
            i += 1;
        } else {
            return null;
        }
    }

    if (tokens.length === 0 || typeof tokens[tokens.length - 1] === 'string') {
        return null;
    }

    // Precedencia: * y / primero
    const afterMulDiv: (number | string)[] = [];
    let idx = 0;
    while (idx < tokens.length) {
        const tok = tokens[idx];
        if (tok === '*' || tok === '/') {
            const left = afterMulDiv.pop();
            const right = tokens[idx + 1];
            if (typeof left !== 'number' || typeof right !== 'number') return null;
            if (tok === '/' && right === 0) return null;
            afterMulDiv.push(tok === '*' ? left * right : left / right);
            idx += 2;
        } else {
            afterMulDiv.push(tok);
            idx += 1;
        }
    }

    // Luego + y -
    let result = afterMulDiv[0];
    if (typeof result !== 'number') return null;
    for (let j = 1; j < afterMulDiv.length; j += 2) {
        const op = afterMulDiv[j];
        const right = afterMulDiv[j + 1];
        if (typeof right !== 'number') return null;
        result = op === '+' ? result + right : result - right;
    }

    if (!Number.isFinite(result)) return null;
    return Math.round(result * 100) / 100;
}

/**
 * Deduplica movimientos por ID para garantizar que una misma operación
 * nunca pueda alterar dos veces los saldos o reportes.
 */
export function deduplicateMovements(movements: PersonalMovement[]): PersonalMovement[] {
    const seen = new Set<string>();
    const unique: PersonalMovement[] = [];
    for (const item of movements) {
        if (!item?.id || seen.has(item.id)) continue;
        seen.add(item.id);
        unique.push(item);
    }
    return unique;
}

export function computeAccountBalances(
    accounts: PersonalAccount[],
    movements: PersonalMovement[],
): {
    items: AccountBalanceSummary[];
    totals: AccountsTotalsSummary;
} {
    const uniqueMovements = deduplicateMovements(movements);
    const statsByAccount = new Map<
        string,
        { income: number; expense: number; count: number }
    >();

    for (const mov of uniqueMovements) {
        const current = statsByAccount.get(mov.account_id) || {
            income: 0,
            expense: 0,
            count: 0,
        };
        const value = Number(mov.amount) || 0;
        if (mov.kind === 'income') {
            current.income += value;
        } else {
            current.expense += value;
        }
        current.count += 1;
        statsByAccount.set(mov.account_id, current);
    }

    let activeBalance = 0;
    let normalAccountsBalance = 0;
    let pocketsBalance = 0;
    let allAccountsBalance = 0;
    let activeCount = 0;
    let inactiveCount = 0;

    const sortedAccounts = accounts.slice().sort((a, b) => {
        const orderA = Number(a.display_order) || 0;
        const orderB = Number(b.display_order) || 0;
        if (orderA !== orderB) return orderA - orderB;
        if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
        return a.name.localeCompare(b.name);
    });

    const items: AccountBalanceSummary[] = sortedAccounts.map((account) => {
        const stats = statsByAccount.get(account.id) || { income: 0, expense: 0, count: 0 };
        const initial = Number(account.initial_balance) || 0;
        const currentBalance = initial + stats.income - stats.expense;

        allAccountsBalance += currentBalance;
        if (account.is_active) {
            activeBalance += currentBalance;
            activeCount += 1;
            if (account.account_group === 'pocket' || account.account_type === 'pocket') {
                pocketsBalance += currentBalance;
            } else {
                normalAccountsBalance += currentBalance;
            }
        } else {
            inactiveCount += 1;
        }

        return {
            account,
            totalIncome: stats.income,
            totalExpense: stats.expense,
            currentBalance,
            movementCount: stats.count,
        };
    });

    return {
        items,
        totals: {
            activeBalance,
            normalAccountsBalance,
            pocketsBalance,
            allAccountsBalance,
            activeCount,
            inactiveCount,
        },
    };
}

export function computeAccountLedger(
    account: PersonalAccount,
    allAccounts: PersonalAccount[],
    movements: PersonalMovement[],
    categories: PersonalCategory[],
    monthFilter: string | 'all' = 'all',
): AccountLedgerSnapshot {
    const accountMap = new Map<string, PersonalAccount>();
    for (const a of allAccounts) accountMap.set(a.id, a);

    const catMap = new Map<string, PersonalCategory>();
    for (const c of categories) catMap.set(c.id, c);

    const chronological = deduplicateMovements(movements)
        .filter((m) => m.account_id === account.id)
        .slice()
        .sort((a, b) => {
            if (a.movement_date !== b.movement_date) {
                return a.movement_date < b.movement_date ? -1 : 1;
            }
            if (a.created_at !== b.created_at) {
                return a.created_at < b.created_at ? -1 : 1;
            }
            return a.id < b.id ? -1 : 1;
        });

    let running = Number(account.initial_balance) || 0;
    const allEntries: AccountLedgerEntry[] = chronological.map((mov) => {
        const val = Number(mov.amount) || 0;
        const deltaAmount = mov.kind === 'income' ? val : -val;
        running += deltaAmount;

        const isTransfer = isTransferMovement(mov);
        const counterpart = mov.transfer_counterpart_account_id
            ? accountMap.get(mov.transfer_counterpart_account_id)
            : undefined;
        const counterpartAccountName = counterpart?.name || mov.contact_name || 'Otra cuenta';
        const cat = mov.category_id ? catMap.get(mov.category_id) : undefined;

        if (isTransfer) {
            const transferDirection: 'out' | 'in' = mov.kind === 'expense' ? 'out' : 'in';
            const title =
                transferDirection === 'out'
                    ? `Traslado al ${counterpartAccountName}`
                    : `Transferencia de ${counterpartAccountName}`;
            return {
                movement: mov,
                isTransfer: true,
                transferDirection,
                counterpartAccountName,
                title,
                subtitle: 'Movimiento entre cuentas propias',
                note: mov.notes,
                icon: '⇄',
                colorHex: transferDirection === 'out' ? '#9E3B3B' : '#3D6346',
                deltaAmount,
                runningBalanceAfter: running,
            };
        }

        const catName = cat?.name || 'Sin categoría';
        const title = (mov.contact_name || '').trim() || catName;
        const subtitle = (mov.contact_name || '').trim()
            ? catName
            : mov.kind === 'expense'
              ? 'Gasto personal'
              : 'Ingreso personal';

        return {
            movement: mov,
            isTransfer: false,
            transferDirection: null,
            counterpartAccountName: null,
            title,
            subtitle,
            note: mov.notes,
            icon: cat?.icon || (mov.kind === 'income' ? '↓' : '↑'),
            colorHex: cat?.color_hex || (mov.kind === 'income' ? '#3D6346' : '#9E3B3B'),
            deltaAmount,
            runningBalanceAfter: running,
        };
    });

    const filteredEntries =
        monthFilter === 'all'
            ? allEntries
            : allEntries.filter((e) => e.movement.movement_date.slice(0, 7) === monthFilter);

    let periodIn = 0;
    let periodOut = 0;
    for (const e of filteredEntries) {
        if (e.deltaAmount >= 0) periodIn += e.deltaAmount;
        else periodOut += Math.abs(e.deltaAmount);
    }

    const descending = filteredEntries.slice().reverse();
    const groupsMap = new Map<string, AccountLedgerDayGroup>();
    for (const entry of descending) {
        const dateIso = entry.movement.movement_date;
        const existing = groupsMap.get(dateIso);
        if (!existing) {
            groupsMap.set(dateIso, {
                dateIso,
                endOfDayBalance: entry.runningBalanceAfter,
                entries: [entry],
            });
        } else {
            existing.entries.push(entry);
        }
    }

    return {
        account,
        currentBalance: running,
        periodIncomeAndTransfersIn: periodIn,
        periodExpenseAndTransfersOut: periodOut,
        dayGroups: Array.from(groupsMap.values()),
        totalMovementsInPeriod: descending.length,
    };
}

export function filterMovements(
    movements: PersonalMovement[],
    filters: MovementFilterParams,
    categoryNamesById?: Map<string, string>,
): PersonalMovement[] {
    const unique = deduplicateMovements(movements);
    const query = (filters.searchQuery || '').trim().toLowerCase();

    return unique
        .filter((mov) => {
            if (filters.excludeTransfers && isTransferMovement(mov)) {
                return false;
            }
            if (filters.kind && filters.kind !== 'all' && mov.kind !== filters.kind) {
                return false;
            }
            if (filters.startDate && mov.movement_date < filters.startDate) {
                return false;
            }
            if (filters.endDate && mov.movement_date > filters.endDate) {
                return false;
            }
            if (
                filters.categoryId &&
                filters.categoryId !== 'all' &&
                mov.category_id !== filters.categoryId
            ) {
                return false;
            }
            if (
                filters.accountId &&
                filters.accountId !== 'all' &&
                mov.account_id !== filters.accountId
            ) {
                return false;
            }
            if (
                filters.contactId &&
                filters.contactId !== 'all' &&
                mov.contact_id !== filters.contactId
            ) {
                return false;
            }
            if (query) {
                const catName =
                    (mov.category_id ? categoryNamesById?.get(mov.category_id) : '') || '';
                const haystack = `${mov.contact_name || ''} ${mov.notes || ''} ${catName}`.toLowerCase();
                if (!haystack.includes(query)) return false;
            }
            return true;
        })
        .sort((a, b) => {
            if (a.movement_date !== b.movement_date) {
                return a.movement_date < b.movement_date ? 1 : -1;
            }
            return a.created_at < b.created_at ? 1 : -1;
        });
}

function summarizePeriod(
    label: string,
    startDate: string,
    endDate: string,
    movements: PersonalMovement[],
): PeriodBalanceSummary {
    let income = 0;
    let expense = 0;
    let movementCount = 0;

    for (const mov of movements) {
        if (mov.movement_date < startDate || mov.movement_date > endDate) continue;
        const val = Number(mov.amount) || 0;
        if (mov.kind === 'income') income += val;
        else expense += val;
        movementCount += 1;
    }

    return {
        label,
        startDate,
        endDate,
        income,
        expense,
        netBalance: income - expense,
        movementCount,
    };
}

export function computeOverviewSnapshot(
    accounts: PersonalAccount[],
    movements: PersonalMovement[],
    referenceDateIso: string = getTodayIsoLocal(),
): OverviewSnapshot {
    const unique = deduplicateMovements(movements);
    const nonTransfers = unique.filter((m) => !isTransferMovement(m));
    const monthRange = getMonthRange(referenceDateIso.slice(0, 7));
    const year = referenceDateIso.slice(0, 4);
    const { totals } = computeAccountBalances(accounts, unique);

    return {
        today: summarizePeriod('Hoy', referenceDateIso, referenceDateIso, nonTransfers),
        last7Days: summarizePeriod(
            'Últimos 7 días',
            addDaysToIso(referenceDateIso, -6),
            referenceDateIso,
            nonTransfers,
        ),
        currentMonth: summarizePeriod(
            'Mes actual',
            monthRange.startDate,
            monthRange.endDate,
            nonTransfers,
        ),
        currentYear: summarizePeriod(
            `Año ${year}`,
            `${year}-01-01`,
            `${year}-12-31`,
            nonTransfers,
        ),
        activeAccountsBalance: totals.activeBalance,
    };
}

export function computeBudgetProgress(
    budgets: PersonalBudget[],
    movements: PersonalMovement[],
    categories: PersonalCategory[],
    periodMonth: string,
): BudgetProgressItem[] {
    const unique = deduplicateMovements(movements);
    const catMap = new Map<string, PersonalCategory>();
    for (const cat of categories) catMap.set(cat.id, cat);

    const range = getMonthRange(periodMonth);
    const monthExpenses = unique.filter(
        (m) =>
            !isTransferMovement(m) &&
            m.kind === 'expense' &&
            m.movement_date >= range.startDate &&
            m.movement_date <= range.endDate,
    );

    return budgets
        .filter((b) => b.period_month === periodMonth && b.is_active)
        .map((budget) => {
            const spentAmount = monthExpenses
                .filter((m) => !budget.category_id || m.category_id === budget.category_id)
                .reduce((acc, m) => acc + (Number(m.amount) || 0), 0);
            const limitAmount = Number(budget.limit_amount) || 0;
            const availableAmount = limitAmount - spentAmount;
            const usedPct = limitAmount > 0 ? Math.round((spentAmount / limitAmount) * 1000) / 10 : 0;
            const cat = budget.category_id ? catMap.get(budget.category_id) : undefined;

            return {
                budget,
                categoryName: cat ? cat.name : 'Presupuesto General (Todos los gastos)',
                categoryIcon: cat ? cat.icon : '✦',
                limitAmount,
                spentAmount,
                availableAmount,
                usedPct,
                isOverBudget: spentAmount > limitAmount,
            };
        });
}

export function buildCalendarMonthGrid(
    monthKey: string,
    firstDayOfWeek: PersonalFirstDayOfWeek,
    movements: PersonalMovement[],
    todayIso: string = getTodayIsoLocal(),
): CalendarDayCell[] {
    const unique = deduplicateMovements(movements);
    const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
    const now = new Date();
    const year = match ? Number(match[1]) : now.getFullYear();
    const monthIndex = match ? Number(match[2]) - 1 : now.getMonth();

    const firstOfMonthUtc = new Date(Date.UTC(year, monthIndex, 1));
    const firstWeekday = firstOfMonthUtc.getUTCDay(); // 0=Dom..6=Sab
    const leadingDays = (firstWeekday - firstDayOfWeek + 7) % 7;

    const firstGridIso = addDaysToIso(`${year}-${pad2(monthIndex + 1)}-01`, -leadingDays);
    const daysByDate = new Map<string, PersonalMovement[]>();

    for (const mov of unique) {
        const list = daysByDate.get(mov.movement_date) || [];
        list.push(mov);
        daysByDate.set(mov.movement_date, list);
    }

    const cells: CalendarDayCell[] = [];
    for (let i = 0; i < 42; i += 1) {
        const dateIso = addDaysToIso(firstGridIso, i);
        const parts = parseIsoDateParts(dateIso);
        const dayMovements = (daysByDate.get(dateIso) || []).slice().sort((a, b) =>
            a.created_at < b.created_at ? 1 : -1,
        );

        let income = 0;
        let expense = 0;
        for (const m of dayMovements) {
            if (m.kind === 'income') income += Number(m.amount) || 0;
            else expense += Number(m.amount) || 0;
        }

        cells.push({
            dateIso,
            dayNumber: parts ? parts.day : 1,
            inCurrentMonth: dateIso.slice(0, 7) === `${year}-${pad2(monthIndex + 1)}`,
            isToday: dateIso === todayIso,
            income,
            expense,
            net: income - expense,
            movements: dayMovements,
        });
    }

    return cells;
}

export function computePreviousDateRange(
    startDate: string,
    endDate: string,
): { startDate: string; endDate: string } {
    const startParts = parseIsoDateParts(startDate);
    const endParts = parseIsoDateParts(endDate);
    if (!startParts || !endParts) {
        return { startDate, endDate };
    }
    const startUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
    const endUtc = Date.UTC(endParts.year, endParts.month - 1, endParts.day);
    const spanDays = Math.max(1, Math.round((endUtc - startUtc) / 86400000) + 1);
    const prevEnd = addDaysToIso(startDate, -1);
    const prevStart = addDaysToIso(prevEnd, -(spanDays - 1));
    return { startDate: prevStart, endDate: prevEnd };
}

export function computePeriodDelta(
    currentTotal: number,
    previousTotal: number,
    previousStartDate: string = '',
    previousEndDate: string = '',
): PeriodDeltaSummary {
    const curr = Number.isFinite(currentTotal) ? currentTotal : 0;
    const prev = Number.isFinite(previousTotal) ? previousTotal : 0;
    const deltaAmount = curr - prev;
    let deltaPct: number | null = null;
    if (prev > 0) {
        deltaPct = Math.round(((curr - prev) / prev) * 1000) / 10;
    } else if (curr > 0 && prev === 0) {
        deltaPct = 100;
    }
    return {
        currentTotal: curr,
        previousTotal: prev,
        deltaAmount,
        deltaPct,
        previousStartDate,
        previousEndDate,
    };
}

export function computePersonalReport(
    reportType: PersonalFinanceReportType,
    movements: PersonalMovement[],
    categories: PersonalCategory[],
    startDate: string,
    endDate: string,
    accountId: string | 'all' = 'all',
): ComputedPersonalReport {
    const ranged = filterMovements(movements, {
        startDate,
        endDate,
        accountId,
        excludeTransfers: true,
    });
    const catMap = new Map<string, PersonalCategory>();
    for (const c of categories) catMap.set(c.id, c);

    const totalIncome = ranged
        .filter((m) => m.kind === 'income')
        .reduce((acc, m) => acc + (Number(m.amount) || 0), 0);
    const totalExpense = ranged
        .filter((m) => m.kind === 'expense')
        .reduce((acc, m) => acc + (Number(m.amount) || 0), 0);

    if (reportType === 'expenses_vs_income') {
        const sumBoth = totalIncome + totalExpense;
        const items: ReportSeriesItem[] = [
            {
                key: 'income',
                label: 'Ingresos del período',
                icon: 'income',
                colorHex: '#3D6346',
                amount: totalIncome,
                incomeAmount: totalIncome,
                percentage: sumBoth > 0 ? Math.round((totalIncome / sumBoth) * 1000) / 10 : 0,
                count: ranged.filter((m) => m.kind === 'income').length,
            },
            {
                key: 'expense',
                label: 'Gastos del período',
                icon: 'expenses',
                colorHex: '#9E3B3B',
                amount: totalExpense,
                expenseAmount: totalExpense,
                percentage: sumBoth > 0 ? Math.round((totalExpense / sumBoth) * 1000) / 10 : 0,
                count: ranged.filter((m) => m.kind === 'expense').length,
            },
        ];

        return {
            type: reportType,
            title: 'Gastos contra Ingresos',
            subtitle: 'Balance comparativo entre entradas y salidas en el período seleccionado.',
            startDate,
            endDate,
            totalAmount: totalIncome - totalExpense,
            totalIncome,
            totalExpense,
            items,
        };
    }

    if (reportType === 'monthly_expenses' || reportType === 'monthly_income') {
        const targetKind = reportType === 'monthly_expenses' ? 'expense' : 'income';
        const filtered = ranged.filter((m) => m.kind === targetKind);
        const byMonth = new Map<string, { amount: number; count: number }>();

        for (const mov of filtered) {
            const mk = mov.movement_date.slice(0, 7);
            const cur = byMonth.get(mk) || { amount: 0, count: 0 };
            cur.amount += Number(mov.amount) || 0;
            cur.count += 1;
            byMonth.set(mk, cur);
        }

        const totalAmount = filtered.reduce((acc, m) => acc + (Number(m.amount) || 0), 0);
        const items: ReportSeriesItem[] = Array.from(byMonth.entries())
            .sort((a, b) => (a[0] > b[0] ? 1 : -1))
            .map(([monthKey, stats]) => ({
                key: monthKey,
                label: formatMonthTitleEs(monthKey),
                icon: 'calendar',
                colorHex: targetKind === 'income' ? '#3D6346' : '#9E3B3B',
                amount: stats.amount,
                incomeAmount: targetKind === 'income' ? stats.amount : undefined,
                expenseAmount: targetKind === 'expense' ? stats.amount : undefined,
                percentage: totalAmount > 0 ? Math.round((stats.amount / totalAmount) * 1000) / 10 : 0,
                count: stats.count,
            }));

        return {
            type: reportType,
            title: targetKind === 'expense' ? 'Gastos Mensuales' : 'Ingresos Mensuales',
            subtitle:
                targetKind === 'expense'
                    ? 'Evolución mensual de tus gastos personales.'
                    : 'Evolución mensual de tus ingresos personales.',
            startDate,
            endDate,
            totalAmount,
            totalIncome,
            totalExpense,
            items,
        };
    }

    if (reportType === 'expenses_by_category' || reportType === 'income_by_category') {
        const targetKind = reportType === 'expenses_by_category' ? 'expense' : 'income';
        const filtered = ranged.filter((m) => m.kind === targetKind);
        const byCat = new Map<
            string,
            { label: string; icon: string; colorHex: string; amount: number; count: number }
        >();

        for (const mov of filtered) {
            const cat = mov.category_id ? catMap.get(mov.category_id) : undefined;
            const key = cat ? cat.id : '__sin_categoria__';
            const existing = byCat.get(key) || {
                label: cat ? cat.name : 'Sin categoría',
                icon: cat ? cat.icon : '•',
                colorHex: cat ? cat.color_hex : '#766B62',
                amount: 0,
                count: 0,
            };
            existing.amount += Number(mov.amount) || 0;
            existing.count += 1;
            byCat.set(key, existing);
        }

        const totalAmount = filtered.reduce((acc, m) => acc + (Number(m.amount) || 0), 0);
        const items: ReportSeriesItem[] = Array.from(byCat.entries())
            .sort((a, b) => b[1].amount - a[1].amount)
            .map(([key, stats], idx) => ({
                key,
                label: stats.label,
                icon: stats.icon,
                colorHex: stats.colorHex || REPORT_COLORS[idx % REPORT_COLORS.length],
                amount: stats.amount,
                percentage: totalAmount > 0 ? Math.round((stats.amount / totalAmount) * 1000) / 10 : 0,
                count: stats.count,
            }));

        return {
            type: reportType,
            title: targetKind === 'expense' ? 'Gastos por Categorías' : 'Categorías de Ingresos',
            subtitle:
                targetKind === 'expense'
                    ? 'Distribución de gastos según categoría personal.'
                    : 'Distribución de ingresos según categoría personal.',
            startDate,
            endDate,
            totalAmount,
            totalIncome,
            totalExpense,
            items,
        };
    }

    // expenses_by_beneficiary | income_by_payer
    const isExpense = reportType === 'expenses_by_beneficiary';
    const targetKind = isExpense ? 'expense' : 'income';
    const filtered = ranged.filter((m) => m.kind === targetKind);
    const byContact = new Map<string, { label: string; amount: number; count: number }>();

    for (const mov of filtered) {
        const cleanName = (mov.contact_name || '').trim();
        const key = mov.contact_id || (cleanName ? `name:${cleanName.toLowerCase()}` : '__sin_registro__');
        const label = cleanName || (isExpense ? 'Sin beneficiario' : 'Sin pagador');
        const cur = byContact.get(key) || { label, amount: 0, count: 0 };
        cur.amount += Number(mov.amount) || 0;
        cur.count += 1;
        byContact.set(key, cur);
    }

    const totalAmount = filtered.reduce((acc, m) => acc + (Number(m.amount) || 0), 0);
    const items: ReportSeriesItem[] = Array.from(byContact.entries())
        .sort((a, b) => b[1].amount - a[1].amount)
        .map(([key, stats], idx) => ({
            key,
            label: stats.label,
            icon: isExpense ? '↗' : '↙',
            colorHex: REPORT_COLORS[idx % REPORT_COLORS.length],
            amount: stats.amount,
            percentage: totalAmount > 0 ? Math.round((stats.amount / totalAmount) * 1000) / 10 : 0,
            count: stats.count,
        }));

    return {
        type: reportType,
        title: isExpense ? 'Gastos por Beneficiario' : 'Ingresos por Pagador',
        subtitle: isExpense
            ? 'Total desembolsado por cada beneficiario en el período.'
            : 'Total recibido por cada pagador o fuente en el período.',
        startDate,
        endDate,
        totalAmount,
        totalIncome,
        totalExpense,
        items,
    };
}

export function advanceRecurrenceDate(
    isoDate: string,
    frequency: PersonalRecurrenceFrequency,
    intervalCount: number = 1,
): string {
    const step = Math.max(1, Math.floor(intervalCount || 1));
    const parts = parseIsoDateParts(isoDate);
    if (!parts) return isoDate;

    if (frequency === 'daily') {
        return addDaysToIso(isoDate, step);
    }
    if (frequency === 'weekly') {
        return addDaysToIso(isoDate, 7 * step);
    }
    if (frequency === 'biweekly') {
        return addDaysToIso(isoDate, 14 * step);
    }

    const monthsToAdd = frequency === 'yearly' ? 12 * step : step;
    const totalMonths = parts.year * 12 + (parts.month - 1) + monthsToAdd;
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth = (totalMonths % 12) + 1;
    const maxDayInMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
    const targetDay = Math.min(parts.day, maxDayInMonth);

    return `${targetYear}-${pad2(targetMonth)}-${pad2(targetDay)}`;
}

/**
 * Calcula ocurrencias pendientes hasta `upToDateIso` sin duplicar ocurrencias
 * que ya existan registradas en `existingMovements`.
 */
export function computeDueRecurrenceOccurrences(
    recurrences: PersonalRecurrence[],
    existingMovements: PersonalMovement[],
    upToDateIso: string = getTodayIsoLocal(),
    maxPerRecurrence: number = 36,
): PendingRecurrenceOccurrence[] {
    const existingKeys = new Set<string>();
    for (const mov of existingMovements) {
        if (mov.recurrence_id && mov.recurrence_occurrence_date) {
            existingKeys.add(`${mov.recurrence_id}::${mov.recurrence_occurrence_date}`);
        }
    }

    const pending: PendingRecurrenceOccurrence[] = [];

    for (const rec of recurrences) {
        if (!rec.is_active) continue;
        let cursor = rec.next_run_date || rec.start_date;
        let safety = 0;

        while (cursor && cursor <= upToDateIso && safety < maxPerRecurrence) {
            if (rec.end_date && cursor > rec.end_date) {
                break;
            }
            const key = `${rec.id}::${cursor}`;
            if (!existingKeys.has(key)) {
                pending.push({ recurrence: rec, occurrenceDate: cursor });
                existingKeys.add(key);
            }
            const next = advanceRecurrenceDate(cursor, rec.frequency, rec.interval_count);
            if (next <= cursor) break;
            cursor = next;
            safety += 1;
        }
    }

    return pending;
}

function escapeCsvCell(raw: string | number | null | undefined): string {
    const str = String(raw ?? '');
    if (/[",\r\n;]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

export function buildPersonalMovementsCsv(
    movements: PersonalMovement[],
    accounts: PersonalAccount[],
    categories: PersonalCategory[],
    preferences: Pick<PersonalFinancePreferences, 'currency_code' | 'date_format'>,
): string {
    const accountMap = new Map<string, string>();
    for (const a of accounts) accountMap.set(a.id, a.name);

    const catMap = new Map<string, string>();
    for (const c of categories) catMap.set(c.id, c.name);

    const headers = [
        'Fecha',
        'Tipo',
        'Categoría',
        'Beneficiario / Pagador',
        'Cuenta',
        `Valor (${preferences.currency_code})`,
        'Notas',
        'Origen',
    ];

    const lines = [headers.map(escapeCsvCell).join(',')];

    for (const mov of movements) {
        const isTransfer = isTransferMovement(mov);
        const tipoLabel = isTransfer
            ? mov.kind === 'expense'
                ? 'Traslado saliente'
                : 'Transferencia entrante'
            : mov.kind === 'income'
              ? 'Ingreso'
              : 'Gasto';
        const catName = isTransfer
            ? 'Entre cuentas'
            : (mov.category_id ? catMap.get(mov.category_id) : '') || 'Sin categoría';
        const accName = accountMap.get(mov.account_id) || 'Cuenta';
        const originLabel = isTransfer
            ? 'Traslado'
            : mov.recurrence_id
              ? 'Repetición'
              : mov.template_id
                ? 'Plantilla'
                : 'Manual';

        const row = [
            formatPersonalDate(mov.movement_date, preferences.date_format),
            tipoLabel,
            catName,
            mov.contact_name || '',
            accName,
            Number(mov.amount).toFixed(preferences.currency_code === 'COP' ? 0 : 2),
            mov.notes || '',
            originLabel,
        ];
        lines.push(row.map(escapeCsvCell).join(','));
    }

    return `\uFEFF${lines.join('\r\n')}`;
}
