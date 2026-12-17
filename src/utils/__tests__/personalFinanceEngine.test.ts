// ==============================================================================
// ATELIER DIGITAL — PRUEBAS UNITARIAS Y DE AISLAMIENTO: M14 FINANZAS PERSONALES
// Archivo: src/utils/__tests__/personalFinanceEngine.test.ts
// ==============================================================================

import { test, expect } from '@playwright/test';
import type {
    PersonalAccount,
    PersonalBudget,
    PersonalCategory,
    PersonalMovement,
    PersonalRecurrence,
} from '../../types/personalFinance';
import {
    advanceRecurrenceDate,
    buildCalendarMonthGrid,
    buildPersonalMovementsCsv,
    computeAccountBalances,
    computeAccountLedger,
    computeBudgetProgress,
    computeDueRecurrenceOccurrences,
    computeOverviewSnapshot,
    computePeriodDelta,
    computePersonalReport,
    computePreviousDateRange,
    evaluateCalculatorExpression,
    filterMovements,
} from '../personalFinanceEngine';

declare const process: { cwd: () => string };
declare const require: (id: string) => {
    readFileSync: (filePath: string, encoding: string) => string;
    resolve: (...segments: string[]) => string;
};

const USER_ID = 'designer-katherine-uuid';

const ACCOUNTS: PersonalAccount[] = [
    {
        id: 'acc-bank',
        user_id: USER_ID,
        name: 'Bancolombia Personal',
        account_group: 'account',
        account_type: 'bank',
        custom_type_label: null,
        icon: '🏦',
        color_hex: '#A78350',
        display_order: 1,
        initial_balance: 1000000,
        is_active: true,
        notes: null,
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-01T08:00:00Z',
    },
    {
        id: 'acc-cash',
        user_id: USER_ID,
        name: 'Efectivo Cartera',
        account_group: 'account',
        account_type: 'cash',
        custom_type_label: null,
        icon: '💵',
        color_hex: '#3D6346',
        display_order: 2,
        initial_balance: 200000,
        is_active: true,
        notes: null,
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-01T08:00:00Z',
    },
    {
        id: 'acc-old',
        user_id: USER_ID,
        name: 'Cuenta Cerrada',
        account_group: 'pocket',
        account_type: 'savings',
        custom_type_label: null,
        icon: '👛',
        color_hex: '#8A6A4A',
        display_order: 3,
        initial_balance: 50000,
        is_active: false,
        notes: 'Histórico preservado',
        created_at: '2026-01-01T08:00:00Z',
        updated_at: '2026-06-01T08:00:00Z',
    },
];

const CATEGORIES: PersonalCategory[] = [
    {
        id: 'cat-food',
        user_id: USER_ID,
        kind: 'expense',
        name: 'Alimentación',
        icon: '🍽',
        color_hex: '#A78350',
        is_active: true,
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-01T08:00:00Z',
    },
    {
        id: 'cat-home',
        user_id: USER_ID,
        kind: 'expense',
        name: 'Vivienda',
        icon: '🏠',
        color_hex: '#8A6A4A',
        is_active: true,
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-01T08:00:00Z',
    },
    {
        id: 'cat-fee',
        user_id: USER_ID,
        kind: 'income',
        name: 'Honorarios Personales',
        icon: '💼',
        color_hex: '#3D6346',
        is_active: true,
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-01T08:00:00Z',
    },
];

const MOVEMENTS: PersonalMovement[] = [
    {
        id: 'mov-1',
        user_id: USER_ID,
        kind: 'income',
        amount: 3000000,
        movement_date: '2026-12-16',
        account_id: 'acc-bank',
        category_id: 'cat-fee',
        contact_id: 'cnt-payer-1',
        contact_name: 'Honorarios Diciembre',
        notes: 'Ingreso quincenal',
        template_id: null,
        recurrence_id: null,
        recurrence_occurrence_date: null,
        transfer_group_id: null,
        transfer_counterpart_account_id: null,
        created_at: '2026-12-16T09:00:00Z',
        updated_at: '2026-12-16T09:00:00Z',
    },
    {
        id: 'mov-2',
        user_id: USER_ID,
        kind: 'expense',
        amount: 250000,
        movement_date: '2026-12-16',
        account_id: 'acc-cash',
        category_id: 'cat-food',
        contact_id: 'cnt-ben-1',
        contact_name: 'Carulla',
        notes: 'Mercado semana',
        template_id: null,
        recurrence_id: null,
        recurrence_occurrence_date: null,
        transfer_group_id: null,
        transfer_counterpart_account_id: null,
        created_at: '2026-12-16T11:00:00Z',
        updated_at: '2026-12-16T11:00:00Z',
    },
    {
        id: 'mov-3',
        user_id: USER_ID,
        kind: 'expense',
        amount: 1200000,
        movement_date: '2026-12-12',
        account_id: 'acc-bank',
        category_id: 'cat-home',
        contact_id: 'cnt-ben-2',
        contact_name: 'Administración Edificio',
        notes: 'Cuota mensual',
        template_id: null,
        recurrence_id: 'rec-1',
        recurrence_occurrence_date: '2026-12-12',
        transfer_group_id: null,
        transfer_counterpart_account_id: null,
        created_at: '2026-12-12T10:00:00Z',
        updated_at: '2026-12-12T10:00:00Z',
    },
    {
        id: 'mov-4',
        user_id: USER_ID,
        kind: 'expense',
        amount: 20000,
        movement_date: '2026-11-20',
        account_id: 'acc-old',
        category_id: 'cat-food',
        contact_id: null,
        contact_name: 'Café del Parque',
        notes: 'Café noviembre',
        template_id: null,
        recurrence_id: null,
        recurrence_occurrence_date: null,
        transfer_group_id: null,
        transfer_counterpart_account_id: null,
        created_at: '2026-11-20T15:00:00Z',
        updated_at: '2026-11-20T15:00:00Z',
    },
];

test('1-3. Saldos de cuentas, edición sin doble impacto y preservación de inactivas', () => {
    // Simulamos accidentalmente un movimiento duplicado por ID en memoria
    const withDuplicateId = [...MOVEMENTS, MOVEMENTS[0]];
    const { items, totals } = computeAccountBalances(ACCOUNTS, withDuplicateId);

    const bank = items.find((i) => i.account.id === 'acc-bank')!;
    const cash = items.find((i) => i.account.id === 'acc-cash')!;
    const closed = items.find((i) => i.account.id === 'acc-old')!;

    // Bank: 1.000.000 + 3.000.000 - 1.200.000 = 2.800.000 (sin sumar dos veces mov-1)
    expect(bank.currentBalance).toBe(2800000);
    // Cash: 200.000 - 250.000 = -50.000
    expect(cash.currentBalance).toBe(-50000);
    // Closed: 50.000 - 20.000 = 30.000 (no se pierde historial)
    expect(closed.currentBalance).toBe(30000);

    // Total activo excluye acc-old: 2.800.000 - 50.000 = 2.750.000
    expect(totals.activeBalance).toBe(2750000);
    expect(totals.allAccountsBalance).toBe(2780000);
    expect(totals.activeCount).toBe(2);
    expect(totals.inactiveCount).toBe(1);

    // Simular edición de mov-2 de 250.000 a 150.000
    const edited = MOVEMENTS.map((m) => (m.id === 'mov-2' ? { ...m, amount: 150000 } : m));
    const afterEdit = computeAccountBalances(ACCOUNTS, edited);
    expect(afterEdit.totals.activeBalance).toBe(2850000);
});

test('4. Filtros por fecha y categoría y visión de conjunto separando saldo en cuentas', () => {
    const decExpenses = filterMovements(MOVEMENTS, {
        kind: 'expense',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
    });
    expect(decExpenses.map((m) => m.id)).toEqual(['mov-2', 'mov-3']);

    const onlyFood = filterMovements(MOVEMENTS, {
        kind: 'expense',
        categoryId: 'cat-food',
    });
    expect(onlyFood.map((m) => m.id)).toEqual(['mov-2', 'mov-4']);

    const overview = computeOverviewSnapshot(ACCOUNTS, MOVEMENTS, '2026-12-16');
    // Hoy (2026-12-16): ingreso 3.000.000, gasto 250.000 -> neto 2.750.000
    expect(overview.today.income).toBe(3000000);
    expect(overview.today.expense).toBe(250000);
    expect(overview.today.netBalance).toBe(2750000);
    // Últimos 7 días (2026-12-10..2026-12-16): incluye mov-3 (1.200.000) -> neto 1.550.000
    expect(overview.last7Days.expense).toBe(1450000);
    expect(overview.last7Days.netBalance).toBe(1550000);
    // Mes actual = 1.550.000 neto, Año actual incluye mov-4 (20.000) -> 1.530.000 neto
    expect(overview.currentMonth.netBalance).toBe(1550000);
    expect(overview.currentYear.netBalance).toBe(1530000);
    // Saldo disponible en cuentas activas difiere del balance del año (incluye saldos iniciales)
    expect(overview.activeAccountsBalance).toBe(2750000);
});

test('5-6. Informes completos (7 tipos), presupuestos básicos y calendario mensual', () => {
    const expCat = computePersonalReport(
        'expenses_by_category',
        MOVEMENTS,
        CATEGORIES,
        '2026-12-01',
        '2026-12-31',
    );
    expect(expCat.totalAmount).toBe(1450000);
    expect(expCat.items[0].label).toBe('Vivienda');
    expect(expCat.items[0].amount).toBe(1200000);

    const incCat = computePersonalReport(
        'income_by_category',
        MOVEMENTS,
        CATEGORIES,
        '2026-12-01',
        '2026-12-31',
    );
    expect(incCat.totalAmount).toBe(3000000);
    expect(incCat.items[0].label).toBe('Honorarios Personales');

    const byBen = computePersonalReport(
        'expenses_by_beneficiary',
        MOVEMENTS,
        CATEGORIES,
        '2026-12-01',
        '2026-12-31',
    );
    expect(byBen.items.map((i) => i.label)).toEqual(['Administración Edificio', 'Carulla']);

    const byPayer = computePersonalReport(
        'income_by_payer',
        MOVEMENTS,
        CATEGORIES,
        '2026-12-01',
        '2026-12-31',
    );
    expect(byPayer.items[0].label).toBe('Honorarios Diciembre');

    const vsReport = computePersonalReport(
        'expenses_vs_income',
        MOVEMENTS,
        CATEGORIES,
        '2026-12-01',
        '2026-12-31',
    );
    expect(vsReport.totalIncome).toBe(3000000);
    expect(vsReport.totalExpense).toBe(1450000);
    expect(vsReport.totalAmount).toBe(1550000);

    const monthlyExp = computePersonalReport(
        'monthly_expenses',
        MOVEMENTS,
        CATEGORIES,
        '2026-11-01',
        '2026-12-31',
    );
    expect(monthlyExp.items.map((i) => i.key)).toEqual(['2026-11', '2026-12']);
    expect(monthlyExp.totalAmount).toBe(1470000);

    const monthlyInc = computePersonalReport(
        'monthly_income',
        MOVEMENTS,
        CATEGORIES,
        '2026-11-01',
        '2026-12-31',
    );
    expect(monthlyInc.items.map((i) => i.key)).toEqual(['2026-12']);
    expect(monthlyInc.totalAmount).toBe(3000000);

    // Presupuesto básico de diciembre
    const budgets: PersonalBudget[] = [
        {
            id: 'bud-food',
            user_id: USER_ID,
            name: 'Tope Alimentación',
            period_month: '2026-12',
            category_id: 'cat-food',
            limit_amount: 500000,
            is_active: true,
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
        },
    ];
    const progress = computeBudgetProgress(budgets, MOVEMENTS, CATEGORIES, '2026-12');
    expect(progress[0].spentAmount).toBe(250000);
    expect(progress[0].availableAmount).toBe(250000);
    expect(progress[0].usedPct).toBe(50);
    expect(progress[0].isOverBudget).toBe(false);

    // Calendario mensual diciembre 2026
    const grid = buildCalendarMonthGrid('2026-12', 1, MOVEMENTS, '2026-12-16');
    expect(grid.length).toBe(42);
    const day16 = grid.find((c) => c.dateIso === '2026-12-16')!;
    expect(day16.isToday).toBe(true);
    expect(day16.income).toBe(3000000);
    expect(day16.expense).toBe(250000);
});

test('7-8. Repeticiones sin duplicados y exportación CSV respetando filtros', () => {
    expect(advanceRecurrenceDate('2026-01-31', 'monthly', 1)).toBe('2026-02-28');

    const recurrences: PersonalRecurrence[] = [
        {
            id: 'rec-1',
            user_id: USER_ID,
            kind: 'expense',
            title: 'Administración',
            amount: 1200000,
            category_id: 'cat-home',
            account_id: 'acc-bank',
            contact_id: 'cnt-ben-2',
            contact_name: 'Administración Edificio',
            notes: 'Cuota mensual',
            frequency: 'monthly',
            interval_count: 1,
            start_date: '2026-12-12',
            end_date: null,
            next_run_date: '2026-12-12', // ya existe mov-3 para 2026-12-12
            is_active: true,
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
        },
    ];

    // Al 2026-12-16 no debe generar duplicado de 2026-12-12
    const dueDec = computeDueRecurrenceOccurrences(recurrences, MOVEMENTS, '2026-12-16');
    expect(dueDec).toHaveLength(0);

    // Al 2027-01-15 solo debe generar la ocurrencia 2027-01-12
    const dueJan = computeDueRecurrenceOccurrences(recurrences, MOVEMENTS, '2027-01-15');
    expect(dueJan.map((d) => d.occurrenceDate)).toEqual(['2027-01-12']);

    // CSV respetando filtros y formato DD/MM/YYYY
    const filtered = filterMovements(MOVEMENTS, {
        kind: 'expense',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
    });
    const csv = buildPersonalMovementsCsv(filtered, ACCOUNTS, CATEGORIES, {
        currency_code: 'COP',
        date_format: 'DD/MM/YYYY',
    });
    expect(csv).toContain('16/12/2026,Gasto,Alimentación,Carulla,Efectivo Cartera,250000');
    expect(csv).not.toContain('Café del Parque');
});

test('9. Aislamiento estricto RLS entre usuarios y rol exclusivo designer', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const migrationPath = path.resolve(
        process.cwd(),
        'supabase/migrations/20261216160000_m14_personal_finance_foundation.sql',
    );
    const sql = fs.readFileSync(migrationPath, 'utf8');

    expect(sql).toContain("AND role = 'designer'");
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('auth.uid() = user_id AND public.is_designer_user()');
    expect(sql).toContain('REVOKE ALL ON public.%I FROM anon');
    expect(sql).not.toContain('is_admin_or_designer');
    expect(sql).not.toContain("role = 'admin'");
    expect(sql).not.toContain("role = 'client'");

    const routePath = path.resolve(process.cwd(), 'app/(designer)/personal-finance.tsx');
    const routeCode = fs.readFileSync(routePath, 'utf8');
    expect(routeCode).toContain("role !== 'designer' || !user?.id");
});

test('10-11. Calculadora segura, traslados entre cuentas/bolsillos y extracto con saldo corrido', () => {
    expect(evaluateCalculatorExpression('85000+65000')).toBe(150000);
    expect(evaluateCalculatorExpression('100000*2-50000/2')).toBe(175000);
    expect(evaluateCalculatorExpression('10÷0')).toBeNull();

    const pocketAccount: PersonalAccount = {
        id: 'acc-pocket',
        user_id: USER_ID,
        name: 'Bolsillo Viajes',
        account_group: 'pocket',
        account_type: 'pocket',
        custom_type_label: null,
        icon: '✈',
        color_hex: '#2E7D6B',
        display_order: 4,
        initial_balance: 0,
        is_active: true,
        notes: null,
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-01T08:00:00Z',
    };

    const accountsWithPocket = [...ACCOUNTS, pocketAccount];
    const transferOut: PersonalMovement = {
        id: 'mov-tx-out',
        user_id: USER_ID,
        kind: 'expense',
        amount: 200000,
        movement_date: '2026-12-11',
        account_id: 'acc-bank',
        category_id: null,
        contact_id: null,
        contact_name: 'Bolsillo Viajes',
        notes: 'abono',
        template_id: null,
        recurrence_id: null,
        recurrence_occurrence_date: null,
        transfer_group_id: 'tx-grp-1',
        transfer_counterpart_account_id: 'acc-pocket',
        created_at: '2026-12-11T10:00:00Z',
        updated_at: '2026-12-11T10:00:00Z',
    };
    const transferIn: PersonalMovement = {
        id: 'mov-tx-in',
        user_id: USER_ID,
        kind: 'income',
        amount: 200000,
        movement_date: '2026-12-11',
        account_id: 'acc-pocket',
        category_id: null,
        contact_id: null,
        contact_name: 'Bancolombia Personal',
        notes: 'abono',
        template_id: null,
        recurrence_id: null,
        recurrence_occurrence_date: null,
        transfer_group_id: 'tx-grp-1',
        transfer_counterpart_account_id: 'acc-bank',
        created_at: '2026-12-11T10:00:00Z',
        updated_at: '2026-12-11T10:00:00Z',
    };

    const withTransfer = [...MOVEMENTS, transferOut, transferIn];

    // Los saldos individuales cambian: Bancolombia baja 200k (2.600.000) y Bolsillo sube a 200.000
    // Pero el saldo total activo (2.750.000) se conserva intacto
    const { items, totals } = computeAccountBalances(accountsWithPocket, withTransfer);
    expect(items.find((i) => i.account.id === 'acc-bank')!.currentBalance).toBe(2600000);
    expect(items.find((i) => i.account.id === 'acc-pocket')!.currentBalance).toBe(200000);
    expect(totals.activeBalance).toBe(2750000);
    expect(totals.pocketsBalance).toBe(200000);
    expect(totals.normalAccountsBalance).toBe(2550000);

    // Visión de conjunto y reportes NO inflan gastos ni ingresos por el traslado
    const overview = computeOverviewSnapshot(accountsWithPocket, withTransfer, '2026-12-16');
    expect(overview.currentMonth.income).toBe(3000000);
    expect(overview.currentMonth.expense).toBe(1450000);

    // Extracto de Bancolombia muestra traslado + movimientos con saldo corrido exacto:
    // Inicial: 1.000.000 -> Dic 11 (-200k) = 800.000 -> Dic 12 (-1.2M) = -400.000 -> Dic 16 (+3M) = 2.600.000
    const bankLedger = computeAccountLedger(
        ACCOUNTS[0],
        accountsWithPocket,
        withTransfer,
        CATEGORIES,
        '2026-12',
    );
    expect(bankLedger.currentBalance).toBe(2600000);
    expect(bankLedger.dayGroups.map((g) => g.dateIso)).toEqual([
        '2026-12-16',
        '2026-12-12',
        '2026-12-11',
    ]);
    expect(bankLedger.dayGroups[0].endOfDayBalance).toBe(2600000);
    expect(bankLedger.dayGroups[1].endOfDayBalance).toBe(-400000);
    expect(bankLedger.dayGroups[2].endOfDayBalance).toBe(800000);
    expect(bankLedger.dayGroups[2].entries[0].title).toBe('Traslado al Bolsillo Viajes');
});

test('12. Deltas comparativos entre períodos, filtro de cuenta en informes y RLS de espacios/pruebas', () => {
    const prev = computePreviousDateRange('2026-12-01', '2026-12-10');
    expect(prev).toEqual({ startDate: '2026-11-21', endDate: '2026-11-30' });

    const delta = computePeriodDelta(1500000, 1000000, prev.startDate, prev.endDate);
    expect(delta.deltaAmount).toBe(500000);
    expect(delta.deltaPct).toBe(50);

    // Informe filtrado únicamente a Efectivo (acc-cash solo tiene mov-2 de 250.000)
    const cashReport = computePersonalReport(
        'expenses_by_category',
        MOVEMENTS,
        CATEGORIES,
        '2026-12-01',
        '2026-12-31',
        'acc-cash',
    );
    expect(cashReport.totalAmount).toBe(250000);
    expect(cashReport.items.length).toBe(1);
    expect(cashReport.items[0].label).toBe('Alimentación');

    // Verificar RLS estricto de diseñadora en la migración de workspaces
    const fs = require('fs') as { readFileSync: (p: string, e: string) => string };
    const path = require('path') as { resolve: (...s: string[]) => string };
    const wsSqlPath = path.resolve(
        process.cwd(),
        'supabase/migrations/20261216194500_m14_workspaces_and_sandbox.sql',
    );
    const wsSql = fs.readFileSync(wsSqlPath, 'utf8');
    expect(wsSql).toContain('CREATE TABLE IF NOT EXISTS public.personal_finance_workspaces');
    expect(wsSql).toContain('auth.uid() = user_id AND public.is_designer_user()');
});
