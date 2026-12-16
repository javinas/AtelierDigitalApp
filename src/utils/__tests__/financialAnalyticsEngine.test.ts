// ==============================================================================
// ATELIER DIGITAL — PRUEBAS UNITARIAS: M07 INTELIGENCIA FINANCIERA 2.0
// Archivo: src/utils/__tests__/financialAnalyticsEngine.test.ts
// ==============================================================================

import { test, expect } from '@playwright/test';
import type {
    AtelierFinancialCreationItem,
    AtelierFinancialMovementPoint,
} from '../../types/commercial';
import {
    buildAnnualSummarySeries,
    buildTimeSeriesBuckets,
    buildYearVsYearMonthlySeries,
    computeCategoryProfitability,
    computeFinancialKpiSummary,
    computeFinancialProjections,
    extractAvailableYears,
    filterMovementsForScope,
    resolveFinancialPeriodRange,
    simulateGoalWhatIf,
} from '../financialAnalyticsEngine';

const SAMPLE_CREATIONS: AtelierFinancialCreationItem[] = [
    {
        id: 'cr-1',
        name: 'Vestido Novia Marfil',
        creation_code: 'BKC-001',
        creation_type: 'bridal',
        target_date: '2027-02-15',
        status: 'fitting',
        client_name: 'Camila Gómez',
        payment_status: 'partially_paid',
        contract_currency: 'COP',
        quoted_total: 10_000_000,
        advance_paid: 5_000_000,
        balance_pending: 5_000_000,
        created_at: '2026-10-10T10:00:00Z',
    },
    {
        id: 'cr-2',
        name: 'Vestido Gala Esmeralda',
        creation_code: 'BKC-002',
        creation_type: 'gala',
        target_date: '2026-12-01',
        status: 'completed',
        client_name: 'Sofía Vargas',
        payment_status: 'paid_in_full',
        contract_currency: 'COP',
        quoted_total: 4_000_000,
        advance_paid: 4_000_000,
        balance_pending: 0,
        created_at: '2025-11-05T10:00:00Z',
    },
    {
        id: 'cr-3',
        name: 'Bridal Silk Gown NYC',
        creation_code: 'BKC-003',
        creation_type: 'bridal',
        target_date: '2027-01-20',
        status: 'active',
        client_name: 'Elena Vance',
        payment_status: 'partially_paid',
        contract_currency: 'USD',
        quoted_total: 4_500,
        advance_paid: 2_000,
        balance_pending: 2_500,
        created_at: '2026-11-01T10:00:00Z',
    },
];

const SAMPLE_MOVEMENTS: AtelierFinancialMovementPoint[] = [
    {
        id: 'm-1',
        creation_id: 'cr-2',
        movement_type: 'advance',
        amount: 2_000_000,
        currency: 'COP',
        payment_method: 'transfer',
        movement_date: '2025-11-10',
    },
    {
        id: 'm-2',
        creation_id: 'cr-2',
        movement_type: 'final_payment',
        amount: 2_000_000,
        currency: 'COP',
        payment_method: 'wompi',
        movement_date: '2025-12-05',
    },
    {
        id: 'm-3',
        creation_id: 'cr-1',
        movement_type: 'advance',
        amount: 5_000_000,
        currency: 'COP',
        payment_method: 'transfer',
        movement_date: '2026-11-15',
    },
    {
        id: 'm-4',
        creation_id: 'cr-1',
        movement_type: 'material_purchase',
        amount: 1_500_000,
        currency: 'COP',
        payment_method: 'cash',
        movement_date: '2026-11-20',
    },
    {
        id: 'm-5',
        creation_id: 'cr-3',
        movement_type: 'advance',
        amount: 2_000,
        currency: 'USD',
        payment_method: 'card',
        movement_date: '2026-11-18',
    },
];

test('extractAvailableYears and resolveFinancialPeriodRange handle full history, specific year, and YoY', () => {
    const fixedNow = new Date('2026-12-15T15:00:00Z');
    const years = extractAvailableYears(SAMPLE_MOVEMENTS, SAMPLE_CREATIONS, fixedNow);
    expect(years).toEqual([2026, 2025]);

    const allHist = resolveFinancialPeriodRange({
        preset: 'all_history',
        movements: SAMPLE_MOVEMENTS,
        creations: SAMPLE_CREATIONS,
        nowDate: fixedNow,
    });
    expect(allHist.startDate).toBe('2025-11-05');
    expect(allHist.endDate).toBe('2026-12-15');
    expect(allHist.effectiveGranularity).toBe('month');

    const y2026Yoy = resolveFinancialPeriodRange({
        preset: 'specific_year',
        selectedYear: 2026,
        compareMode: 'yoy_same_period',
        nowDate: fixedNow,
    });
    expect(y2026Yoy.startDate).toBe('2026-01-01');
    expect(y2026Yoy.endDate).toBe('2026-12-15');
    expect(y2026Yoy.compareStartDate).toBe('2025-01-01');
    expect(y2026Yoy.compareEndDate).toBe('2025-12-15');
});

test('computeFinancialKpiSummary isolates COP vs USD and computes deltaPct accurately', () => {
    const fixedNow = new Date('2026-12-15T15:00:00Z');
    const period = resolveFinancialPeriodRange({
        preset: 'specific_year',
        selectedYear: 2026,
        compareMode: 'yoy_same_period',
        nowDate: fixedNow,
    });

    const curMov = filterMovementsForScope(
        SAMPLE_MOVEMENTS,
        null,
        period.startDate,
        period.endDate
    );
    const cmpMov = filterMovementsForScope(
        SAMPLE_MOVEMENTS,
        null,
        period.compareStartDate,
        period.compareEndDate
    );

    const kpiCop = computeFinancialKpiSummary(curMov, cmpMov, SAMPLE_CREATIONS, 'COP');
    expect(kpiCop.revenue.value).toBe(5_000_000);
    expect(kpiCop.expenses.value).toBe(1_500_000);
    expect(kpiCop.netProfit.value).toBe(3_500_000);
    expect(kpiCop.netMarginPct.value).toBe(70);
    expect(kpiCop.revenue.previousValue).toBe(4_000_000);
    expect(kpiCop.revenue.deltaPct).toBe(25);
    expect(kpiCop.pendingReceivables).toBe(5_000_000);

    const kpiUsd = computeFinancialKpiSummary(curMov, cmpMov, SAMPLE_CREATIONS, 'USD');
    expect(kpiUsd.revenue.value).toBe(2_000);
    expect(kpiUsd.expenses.value).toBe(0);
    expect(kpiUsd.pendingReceivables).toBe(2_500);
});

test('time series buckets, annual summary, year-vs-year, and category profitability compute accurately', () => {
    const fixedNow = new Date('2026-12-15T15:00:00Z');
    const qPeriod = resolveFinancialPeriodRange({
        preset: 'specific_year',
        selectedYear: 2026,
        granularity: 'quarter',
        nowDate: fixedNow,
    });
    const mov2026 = filterMovementsForScope(
        SAMPLE_MOVEMENTS,
        null,
        qPeriod.startDate,
        qPeriod.endDate
    );
    const qBuckets = buildTimeSeriesBuckets(mov2026, null, qPeriod, 'COP');
    expect(qBuckets).toHaveLength(4);
    expect(qBuckets[3].revenue).toBe(5_000_000);
    expect(qBuckets[3].expenses).toBe(1_500_000);

    const annual = buildAnnualSummarySeries(SAMPLE_MOVEMENTS, 'COP');
    expect(annual.map((a) => a.year)).toEqual([2026, 2025]);
    expect(annual[0].net).toBe(3_500_000);
    expect(annual[1].revenue).toBe(4_000_000);

    const yoyRows = buildYearVsYearMonthlySeries(SAMPLE_MOVEMENTS, 2026, 2025, 'COP');
    expect(yoyRows).toHaveLength(12);
    expect(yoyRows[10].yearARevenue).toBe(5_000_000);
    expect(yoyRows[10].yearBRevenue).toBe(2_000_000);
    expect(yoyRows[10].deltaPct).toBe(150);

    const cats = computeCategoryProfitability(SAMPLE_CREATIONS, SAMPLE_MOVEMENTS, 'COP');
    expect(cats).toHaveLength(2);
    expect(cats[0].categoryKey).toBe('bridal');
    expect(cats[0].collected).toBe(5_000_000);
    expect(cats[0].expenses).toBe(1_500_000);
    expect(cats[0].marginPct).toBe(70);
});

test('computeFinancialProjections combines committed receivables and honest run-rate without double counting', () => {
    const fixedNow = new Date('2026-12-15T15:00:00Z');
    const baseProj = computeFinancialProjections({
        allCleanMovements: SAMPLE_MOVEMENTS,
        visibleCreations: SAMPLE_CREATIONS,
        currency: 'COP',
        horizonMonths: 3,
        scenario: 'base',
        nowDate: fixedNow,
    });

    expect(baseProj.totalCommittedReceivables).toBe(5_000_000);
    expect(baseProj.runRateMonthlyRevenue).toBe(5_000_000);
    expect(baseProj.committedSchedule).toHaveLength(1);
    expect(baseProj.committedSchedule[0].monthKey).toBe('2027-02');
    expect(baseProj.committedSchedule[0].amount).toBe(5_000_000);
    expect(baseProj.points).toHaveLength(9); // 6 history + 3 future
    expect(baseProj.totalProjectedRevenue).toBe(15_000_000);

    const sim = simulateGoalWhatIf({
        targetMonthlyRevenue: 14_000_000,
        avgTicket: 7_000_000,
        historicalMarginPct: 70,
        baseMonthlyRevenue: 5_000_000,
    });
    expect(sim.requiredCreationsPerMonth).toBe(2);
    expect(sim.monthlyGap).toBe(9_000_000);
    expect(sim.estimatedMonthlyNetProfit).toBe(9_800_000);
});
