// ==============================================================================
// ATELIER DIGITAL — MOTOR FP&A PURO: INTELIGENCIA FINANCIERA M07 2.0
// Archivo: src/utils/financialAnalyticsEngine.ts
// ==============================================================================
// Motor puro (sin dependencias React Native) para:
//   1. Resolución de períodos históricos (hoy, mes, trimestre, YTD, año, rango, historia total).
//   2. Comparativas contra período anterior, YoY (mismo período año anterior) y Año vs Año.
//   3. Series temporales dinámicas (Diario, Mensual, Trimestral, Anual).
//   4. Rentabilidad por línea de creación y rankings de clientas/creaciones.
//   5. Proyecciones honestas (cartera comprometida + tendencia histórica real) y simulador What-If.
// Estricta separación bimoneda nativa COP / USD sin conversiones ficticias.
// ==============================================================================

import type {
    AtelierFinancialCreationItem,
    AtelierFinancialMovementPoint,
    CommercialCurrency,
} from '../types/commercial';

export type FinancialPeriodPreset =
    | 'this_month'
    | 'last_month'
    | 'last_90d'
    | 'this_quarter'
    | 'ytd'
    | 'last_year'
    | 'all_history'
    | 'specific_year'
    | 'custom';

export type FinancialGranularity = 'auto' | 'day' | 'month' | 'quarter' | 'year';
export type ResolvedGranularity = 'day' | 'month' | 'quarter' | 'year';

export type FinancialCompareMode =
    | 'none'
    | 'previous_period'
    | 'yoy_same_period'
    | 'year_vs_year';

export type ProjectionScenario = 'conservative' | 'base' | 'optimistic';
export type ProjectionHorizonMonths = 3 | 6 | 12;

export interface ResolvedFinancialPeriod {
    preset: FinancialPeriodPreset;
    startDate: string;
    endDate: string;
    label: string;
    effectiveGranularity: ResolvedGranularity;
    compareMode: FinancialCompareMode;
    compareStartDate: string | null;
    compareEndDate: string | null;
    compareLabel: string | null;
}

export interface KpiMetricWithDelta {
    value: number;
    previousValue: number | null;
    deltaPct: number | null;
}

export interface FinancialKpiSummary {
    currency: CommercialCurrency;
    revenue: KpiMetricWithDelta;
    expenses: KpiMetricWithDelta;
    netProfit: KpiMetricWithDelta;
    netMarginPct: {
        value: number;
        previousValue: number | null;
        deltaPoints: number | null;
    };
    pendingReceivables: number;
    avgTicket: number;
    collectionRatePct: number;
    movementsCount: number;
}

export interface FinancialSeriesBucket {
    key: string;
    label: string;
    revenue: number;
    expenses: number;
    net: number;
    compareRevenue: number | null;
    compareNet: number | null;
}

export interface AnnualSummaryRow {
    year: number;
    revenue: number;
    expenses: number;
    net: number;
    marginPct: number;
    movementsCount: number;
}

export interface YearVsYearMonthRow {
    monthIndex: number;
    label: string;
    yearARevenue: number;
    yearANet: number;
    yearBRevenue: number;
    yearBNet: number;
    deltaPct: number | null;
}

export interface CategoryProfitabilityRow {
    categoryKey: string;
    label: string;
    creationsCount: number;
    quoted: number;
    collected: number;
    expenses: number;
    netProfit: number;
    marginPct: number;
}

export interface ClientRankingRow {
    clientName: string;
    creationsCount: number;
    quoted: number;
    collected: number;
    pending: number;
    collectionPct: number;
}

export interface CreationRankingRow {
    id: string;
    name: string;
    clientName: string;
    creationCode: string | null;
    quoted: number;
    collected: number;
    pending: number;
    collectionPct: number;
}

export interface ProjectionMonthPoint {
    monthKey: string;
    label: string;
    isProjection: boolean;
    actualRevenue: number | null;
    actualExpenses: number | null;
    committedReceivables: number;
    projectedRevenue: number | null;
    projectedExpenses: number | null;
    projectedNet: number | null;
}

export interface CommittedReceivableMonth {
    monthKey: string;
    label: string;
    amount: number;
    creationsCount: number;
}

export interface FinancialProjectionResult {
    currency: CommercialCurrency;
    horizonMonths: ProjectionHorizonMonths;
    scenario: ProjectionScenario;
    scenarioMultiplier: number;
    runRateMonthlyRevenue: number;
    runRateMonthlyExpenses: number;
    historicalMarginPct: number;
    activeAvgTicket: number;
    totalCommittedReceivables: number;
    unscheduledCommittedReceivables: number;
    unscheduledCommittedCount: number;
    totalProjectedRevenue: number;
    totalProjectedExpenses: number;
    totalProjectedNet: number;
    points: ProjectionMonthPoint[];
    committedSchedule: CommittedReceivableMonth[];
    methodologyNote: string;
}

export interface WhatIfSimulationResult {
    targetMonthlyRevenue: number;
    requiredCreationsPerMonth: number;
    monthlyGap: number;
    gapPct: number | null;
    estimatedMonthlyNetProfit: number;
    estimatedAnnualRevenue: number;
    estimatedAnnualNetProfit: number;
}

const MONTHS_ES_SHORT = [
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Sep',
    'Oct',
    'Nov',
    'Dic',
];

const CREATION_TYPE_LABELS: Record<string, string> = {
    bridal: 'Novia & Nupcial',
    gala: 'Gala & Alfombra Roja',
    bespoke: 'Alta Costura a Medida',
    pret_a_couture: 'Prêt-à-Couture',
    couture_collection: 'Colección Atelier',
    corporate: 'Corporativo de Autor',
    fantasy: 'Fantasía & Escénico',
    alteration: 'Transformación / Ajuste',
};

function pad2(n: number): string {
    return String(n).padStart(2, '0');
}

function getBogotaTodayIso(nowDate: Date = new Date()): string {
    try {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Bogota',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).formatToParts(nowDate);
        const y = parts.find((p) => p.type === 'year')?.value;
        const m = parts.find((p) => p.type === 'month')?.value;
        const d = parts.find((p) => p.type === 'day')?.value;
        if (y && m && d) return `${y}-${m}-${d}`;
    } catch {
        // Fallback UTC-5
    }
    const shifted = new Date(nowDate.getTime() - 5 * 3600_000);
    return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

function addDaysIso(isoDate: string, deltaDays: number): string {
    const ms = new Date(`${isoDate}T12:00:00Z`).getTime();
    if (Number.isNaN(ms)) return isoDate;
    const dt = new Date(ms + deltaDays * 86_400_000);
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function diffDaysInclusive(startIso: string, endIso: string): number {
    const s = new Date(`${startIso}T12:00:00Z`).getTime();
    const e = new Date(`${endIso}T12:00:00Z`).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
    return Math.round((e - s) / 86_400_000) + 1;
}

function lastDayOfMonth(year: number, month1Based: number): number {
    return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function shiftIsoYear(isoDate: string, deltaYears: number): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    if (!match) return isoDate;
    const targetYear = Number(match[1]) + deltaYears;
    const month = Number(match[2]);
    const day = Math.min(Number(match[3]), lastDayOfMonth(targetYear, month));
    return `${targetYear}-${pad2(month)}-${pad2(day)}`;
}

function computeDeltaPct(current: number, previous: number | null): number | null {
    if (previous === null || previous === 0) return null;
    return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

export function isExpenseMovement(
    movementType: AtelierFinancialMovementPoint['movement_type']
): boolean {
    return (
        movementType === 'material_purchase' ||
        movementType === 'workshop_expense' ||
        movementType === 'refund'
    );
}

export function extractAvailableYears(
    movements: AtelierFinancialMovementPoint[],
    creations: AtelierFinancialCreationItem[],
    nowDate: Date = new Date()
): number[] {
    const today = getBogotaTodayIso(nowDate);
    const currentYear = Number(today.slice(0, 4));
    const years = new Set<number>([currentYear]);

    for (const m of movements) {
        const y = Number((m.movement_date || '').slice(0, 4));
        if (Number.isInteger(y) && y >= 2000 && y <= 2100) {
            years.add(y);
        }
    }
    for (const c of creations) {
        const y = Number((c.created_at || '').slice(0, 4));
        if (Number.isInteger(y) && y >= 2000 && y <= 2100) {
            years.add(y);
        }
    }

    return Array.from(years).sort((a, b) => b - a);
}

export function resolveFinancialPeriodRange(params: {
    preset: FinancialPeriodPreset;
    selectedYear?: number;
    customStartDate?: string;
    customEndDate?: string;
    granularity?: FinancialGranularity;
    compareMode?: FinancialCompareMode;
    movements?: AtelierFinancialMovementPoint[];
    creations?: AtelierFinancialCreationItem[];
    nowDate?: Date;
}): ResolvedFinancialPeriod {
    const today = getBogotaTodayIso(params.nowDate);
    const curYear = Number(today.slice(0, 4));
    const curMonth = Number(today.slice(5, 7));

    let startDate = `${curYear}-${pad2(curMonth)}-01`;
    let endDate = today;
    let label = 'Este mes';

    switch (params.preset) {
        case 'this_month': {
            startDate = `${curYear}-${pad2(curMonth)}-01`;
            endDate = today;
            label = `${MONTHS_ES_SHORT[curMonth - 1]} ${curYear}`;
            break;
        }
        case 'last_month': {
            const prevMonth = curMonth === 1 ? 12 : curMonth - 1;
            const prevYear = curMonth === 1 ? curYear - 1 : curYear;
            startDate = `${prevYear}-${pad2(prevMonth)}-01`;
            endDate = `${prevYear}-${pad2(prevMonth)}-${pad2(lastDayOfMonth(prevYear, prevMonth))}`;
            label = `${MONTHS_ES_SHORT[prevMonth - 1]} ${prevYear}`;
            break;
        }
        case 'last_90d': {
            startDate = addDaysIso(today, -89);
            endDate = today;
            label = 'Últimos 90 días';
            break;
        }
        case 'this_quarter': {
            const qStartMonth = Math.floor((curMonth - 1) / 3) * 3 + 1;
            const qNum = Math.floor((curMonth - 1) / 3) + 1;
            startDate = `${curYear}-${pad2(qStartMonth)}-01`;
            endDate = today;
            label = `Q${qNum} ${curYear}`;
            break;
        }
        case 'ytd': {
            startDate = `${curYear}-01-01`;
            endDate = today;
            label = `Año ${curYear} (YTD)`;
            break;
        }
        case 'last_year': {
            const ly = curYear - 1;
            startDate = `${ly}-01-01`;
            endDate = `${ly}-12-31`;
            label = `Año ${ly}`;
            break;
        }
        case 'specific_year': {
            const yr = params.selectedYear || curYear;
            startDate = `${yr}-01-01`;
            endDate = yr === curYear ? today : `${yr}-12-31`;
            label = `Año ${yr}`;
            break;
        }
        case 'custom': {
            const validStart = /^\d{4}-\d{2}-\d{2}$/.test((params.customStartDate || '').trim())
                ? params.customStartDate!.trim()
                : `${curYear}-01-01`;
            const validEnd = /^\d{4}-\d{2}-\d{2}$/.test((params.customEndDate || '').trim())
                ? params.customEndDate!.trim()
                : today;
            if (validStart <= validEnd) {
                startDate = validStart;
                endDate = validEnd;
            } else {
                startDate = validEnd;
                endDate = validStart;
            }
            label = `${startDate} → ${endDate}`;
            break;
        }
        case 'all_history':
        default: {
            let earliest = `${curYear}-01-01`;
            for (const m of params.movements || []) {
                const d = (m.movement_date || '').slice(0, 10);
                if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < earliest) {
                    earliest = d;
                }
            }
            for (const c of params.creations || []) {
                const d = (c.created_at || '').slice(0, 10);
                if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < earliest) {
                    earliest = d;
                }
            }
            startDate = earliest;
            endDate = today;
            label = `Toda la historia (${earliest.slice(0, 4)}–${today.slice(0, 4)})`;
            break;
        }
    }

    const totalDays = diffDaysInclusive(startDate, endDate);
    const requestedGranularity = params.granularity || 'auto';
    let effectiveGranularity: ResolvedGranularity;
    if (requestedGranularity !== 'auto') {
        effectiveGranularity = requestedGranularity;
    } else if (totalDays <= 45) {
        effectiveGranularity = 'day';
    } else if (totalDays <= 560) {
        effectiveGranularity = 'month';
    } else if (totalDays <= 1460) {
        effectiveGranularity = 'quarter';
    } else {
        effectiveGranularity = 'year';
    }

    const compareMode = params.compareMode || 'none';
    let compareStartDate: string | null = null;
    let compareEndDate: string | null = null;
    let compareLabel: string | null = null;

    if (compareMode === 'previous_period' && params.preset !== 'all_history') {
        compareEndDate = addDaysIso(startDate, -1);
        compareStartDate = addDaysIso(compareEndDate, -(totalDays - 1));
        compareLabel = `Período anterior (${compareStartDate} → ${compareEndDate})`;
    } else if (compareMode === 'yoy_same_period' && params.preset !== 'all_history') {
        compareStartDate = shiftIsoYear(startDate, -1);
        compareEndDate = shiftIsoYear(endDate, -1);
        compareLabel = `Mismo período año ant. (${compareStartDate} → ${compareEndDate})`;
    }

    return {
        preset: params.preset,
        startDate,
        endDate,
        label,
        effectiveGranularity,
        compareMode,
        compareStartDate,
        compareEndDate,
        compareLabel,
    };
}

export function filterMovementsForScope(
    movements: AtelierFinancialMovementPoint[],
    allowedCreationIds: Set<string> | null,
    startDate?: string | null,
    endDate?: string | null
): AtelierFinancialMovementPoint[] {
    return movements.filter((m) => {
        if (allowedCreationIds && !allowedCreationIds.has(m.creation_id)) {
            return false;
        }
        const dt = (m.movement_date || '').slice(0, 10);
        if (!dt) return false;
        if (startDate && dt < startDate) return false;
        if (endDate && dt > endDate) return false;
        return true;
    });
}

function sumMovementsByCurrency(
    movements: AtelierFinancialMovementPoint[],
    currency: CommercialCurrency
): { revenue: number; expenses: number; net: number; count: number } {
    let revenue = 0;
    let expenses = 0;
    let count = 0;

    for (const m of movements) {
        if (m.currency !== currency) continue;
        count += 1;
        if (isExpenseMovement(m.movement_type)) {
            expenses += m.amount;
        } else {
            revenue += m.amount;
        }
    }

    return {
        revenue,
        expenses,
        net: revenue - expenses,
        count,
    };
}

export function computeFinancialKpiSummary(
    currentMovements: AtelierFinancialMovementPoint[],
    compareMovements: AtelierFinancialMovementPoint[] | null,
    visibleCreations: AtelierFinancialCreationItem[],
    currency: CommercialCurrency
): FinancialKpiSummary {
    const cur = sumMovementsByCurrency(currentMovements, currency);
    const hasCompare = Boolean(compareMovements);
    const prev = compareMovements ? sumMovementsByCurrency(compareMovements, currency) : null;

    const curMargin = cur.revenue > 0 ? Math.round((cur.net / cur.revenue) * 1000) / 10 : 0;
    const prevMargin =
        prev && prev.revenue > 0 ? Math.round((prev.net / prev.revenue) * 1000) / 10 : null;

    const currencyCreations = visibleCreations.filter(
        (c) => c.contract_currency === currency && c.status !== 'cancelled'
    );
    const quotedCreations = currencyCreations.filter((c) => c.quoted_total > 0);
    const totalQuoted = quotedCreations.reduce((acc, c) => acc + c.quoted_total, 0);
    const totalPaidOnQuoted = quotedCreations.reduce((acc, c) => acc + c.advance_paid, 0);
    const pendingReceivables = currencyCreations.reduce(
        (acc, c) => acc + Math.max(0, c.balance_pending),
        0
    );

    const avgTicket =
        quotedCreations.length > 0 ? Math.round(totalQuoted / quotedCreations.length) : 0;
    const collectionRatePct =
        totalQuoted > 0 ? Math.min(100, Math.round((totalPaidOnQuoted / totalQuoted) * 100)) : 0;

    return {
        currency,
        revenue: {
            value: cur.revenue,
            previousValue: hasCompare && prev ? prev.revenue : null,
            deltaPct: hasCompare && prev ? computeDeltaPct(cur.revenue, prev.revenue) : null,
        },
        expenses: {
            value: cur.expenses,
            previousValue: hasCompare && prev ? prev.expenses : null,
            deltaPct: hasCompare && prev ? computeDeltaPct(cur.expenses, prev.expenses) : null,
        },
        netProfit: {
            value: cur.net,
            previousValue: hasCompare && prev ? prev.net : null,
            deltaPct: hasCompare && prev ? computeDeltaPct(cur.net, prev.net) : null,
        },
        netMarginPct: {
            value: curMargin,
            previousValue: prevMargin,
            deltaPoints:
                prevMargin !== null ? Math.round((curMargin - prevMargin) * 10) / 10 : null,
        },
        pendingReceivables,
        avgTicket,
        collectionRatePct,
        movementsCount: cur.count,
    };
}

function generateBucketKeys(
    startDate: string,
    endDate: string,
    granularity: ResolvedGranularity
): { key: string; label: string }[] {
    const buckets: { key: string; label: string }[] = [];
    if (granularity === 'day') {
        const totalDays = Math.min(92, diffDaysInclusive(startDate, endDate));
        for (let i = 0; i < totalDays; i += 1) {
            const d = addDaysIso(startDate, i);
            buckets.push({
                key: d,
                label: `${Number(d.slice(8, 10))} ${MONTHS_ES_SHORT[Number(d.slice(5, 7)) - 1]}`,
            });
        }
        return buckets;
    }

    if (granularity === 'month') {
        let y = Number(startDate.slice(0, 4));
        let m = Number(startDate.slice(5, 7));
        const endY = Number(endDate.slice(0, 4));
        const endM = Number(endDate.slice(5, 7));
        let guard = 0;
        while ((y < endY || (y === endY && m <= endM)) && guard < 120) {
            buckets.push({
                key: `${y}-${pad2(m)}`,
                label: `${MONTHS_ES_SHORT[m - 1]} '${String(y).slice(2)}`,
            });
            m += 1;
            if (m > 12) {
                m = 1;
                y += 1;
            }
            guard += 1;
        }
        return buckets;
    }

    if (granularity === 'quarter') {
        let y = Number(startDate.slice(0, 4));
        let q = Math.floor((Number(startDate.slice(5, 7)) - 1) / 3) + 1;
        const endY = Number(endDate.slice(0, 4));
        const endQ = Math.floor((Number(endDate.slice(5, 7)) - 1) / 3) + 1;
        let guard = 0;
        while ((y < endY || (y === endY && q <= endQ)) && guard < 60) {
            buckets.push({
                key: `${y}-Q${q}`,
                label: `T${q} '${String(y).slice(2)}`,
            });
            q += 1;
            if (q > 4) {
                q = 1;
                y += 1;
            }
            guard += 1;
        }
        return buckets;
    }

    const startY = Number(startDate.slice(0, 4));
    const endY = Number(endDate.slice(0, 4));
    for (let y = startY; y <= endY; y += 1) {
        buckets.push({ key: String(y), label: String(y) });
    }
    return buckets;
}

function getBucketKeyForDate(isoDate: string, granularity: ResolvedGranularity): string {
    const clean = isoDate.slice(0, 10);
    if (granularity === 'day') return clean;
    if (granularity === 'month') return clean.slice(0, 7);
    if (granularity === 'quarter') {
        const y = clean.slice(0, 4);
        const q = Math.floor((Number(clean.slice(5, 7)) - 1) / 3) + 1;
        return `${y}-Q${q}`;
    }
    return clean.slice(0, 4);
}

export function buildTimeSeriesBuckets(
    currentMovements: AtelierFinancialMovementPoint[],
    compareMovements: AtelierFinancialMovementPoint[] | null,
    period: ResolvedFinancialPeriod,
    currency: CommercialCurrency
): FinancialSeriesBucket[] {
    const defs = generateBucketKeys(
        period.startDate,
        period.endDate,
        period.effectiveGranularity
    );
    const buckets: FinancialSeriesBucket[] = defs.map((d) => ({
        key: d.key,
        label: d.label,
        revenue: 0,
        expenses: 0,
        net: 0,
        compareRevenue: compareMovements && period.compareStartDate ? 0 : null,
        compareNet: compareMovements && period.compareStartDate ? 0 : null,
    }));

    const bucketMap = new Map<string, FinancialSeriesBucket>();
    for (const b of buckets) {
        bucketMap.set(b.key, b);
    }

    for (const m of currentMovements) {
        if (m.currency !== currency) continue;
        const bKey = getBucketKeyForDate(m.movement_date, period.effectiveGranularity);
        const target = bucketMap.get(bKey);
        if (!target) continue;
        if (isExpenseMovement(m.movement_type)) {
            target.expenses += m.amount;
        } else {
            target.revenue += m.amount;
        }
        target.net = target.revenue - target.expenses;
    }

    if (compareMovements && period.compareStartDate && period.compareEndDate) {
        const cmpDefs = generateBucketKeys(
            period.compareStartDate,
            period.compareEndDate,
            period.effectiveGranularity
        );
        const cmpMap = new Map<string, { revenue: number; expenses: number }>();
        for (const d of cmpDefs) {
            cmpMap.set(d.key, { revenue: 0, expenses: 0 });
        }
        for (const m of compareMovements) {
            if (m.currency !== currency) continue;
            const cKey = getBucketKeyForDate(m.movement_date, period.effectiveGranularity);
            const acc = cmpMap.get(cKey);
            if (!acc) continue;
            if (isExpenseMovement(m.movement_type)) acc.expenses += m.amount;
            else acc.revenue += m.amount;
        }
        for (let i = 0; i < buckets.length; i += 1) {
            const cmpDef = cmpDefs[i];
            if (!cmpDef) continue;
            const agg = cmpMap.get(cmpDef.key) || { revenue: 0, expenses: 0 };
            buckets[i].compareRevenue = agg.revenue;
            buckets[i].compareNet = agg.revenue - agg.expenses;
        }
    }

    return buckets;
}

export function buildAnnualSummarySeries(
    allCleanMovements: AtelierFinancialMovementPoint[],
    currency: CommercialCurrency
): AnnualSummaryRow[] {
    const yearMap = new Map<number, { revenue: number; expenses: number; count: number }>();

    for (const m of allCleanMovements) {
        if (m.currency !== currency) continue;
        const year = Number((m.movement_date || '').slice(0, 4));
        if (!Number.isInteger(year) || year < 2000) continue;
        const row = yearMap.get(year) || { revenue: 0, expenses: 0, count: 0 };
        row.count += 1;
        if (isExpenseMovement(m.movement_type)) {
            row.expenses += m.amount;
        } else {
            row.revenue += m.amount;
        }
        yearMap.set(year, row);
    }

    return Array.from(yearMap.entries())
        .sort((a, b) => b[0] - a[0])
        .map(([year, row]) => {
            const net = row.revenue - row.expenses;
            const marginPct = row.revenue > 0 ? Math.round((net / row.revenue) * 1000) / 10 : 0;
            return {
                year,
                revenue: row.revenue,
                expenses: row.expenses,
                net,
                marginPct,
                movementsCount: row.count,
            };
        });
}

export function buildYearVsYearMonthlySeries(
    allCleanMovements: AtelierFinancialMovementPoint[],
    yearA: number,
    yearB: number,
    currency: CommercialCurrency
): YearVsYearMonthRow[] {
    const rows: YearVsYearMonthRow[] = MONTHS_ES_SHORT.map((label, idx) => ({
        monthIndex: idx + 1,
        label,
        yearARevenue: 0,
        yearANet: 0,
        yearBRevenue: 0,
        yearBNet: 0,
        deltaPct: null,
    }));

    const expA = new Array(12).fill(0);
    const expB = new Array(12).fill(0);

    for (const m of allCleanMovements) {
        if (m.currency !== currency) continue;
        const y = Number((m.movement_date || '').slice(0, 4));
        const mIdx = Number((m.movement_date || '').slice(5, 7)) - 1;
        if (mIdx < 0 || mIdx > 11) continue;

        if (y === yearA) {
            if (isExpenseMovement(m.movement_type)) expA[mIdx] += m.amount;
            else rows[mIdx].yearARevenue += m.amount;
        } else if (y === yearB) {
            if (isExpenseMovement(m.movement_type)) expB[mIdx] += m.amount;
            else rows[mIdx].yearBRevenue += m.amount;
        }
    }

    for (let i = 0; i < 12; i += 1) {
        rows[i].yearANet = rows[i].yearARevenue - expA[i];
        rows[i].yearBNet = rows[i].yearBRevenue - expB[i];
        rows[i].deltaPct = computeDeltaPct(rows[i].yearARevenue, rows[i].yearBRevenue);
    }

    return rows;
}

export function computeCategoryProfitability(
    visibleCreations: AtelierFinancialCreationItem[],
    periodMovements: AtelierFinancialMovementPoint[],
    currency: CommercialCurrency
): CategoryProfitabilityRow[] {
    const creationById = new Map<string, AtelierFinancialCreationItem>();
    const map = new Map<string, CategoryProfitabilityRow>();

    const getOrCreate = (key: string): CategoryProfitabilityRow => {
        const cleanKey = key || 'unspecified';
        let row = map.get(cleanKey);
        if (!row) {
            row = {
                categoryKey: cleanKey,
                label: CREATION_TYPE_LABELS[cleanKey] || 'Sin categoría',
                creationsCount: 0,
                quoted: 0,
                collected: 0,
                expenses: 0,
                netProfit: 0,
                marginPct: 0,
            };
            map.set(cleanKey, row);
        }
        return row;
    };

    for (const c of visibleCreations) {
        creationById.set(c.id, c);
        if (c.contract_currency !== currency || c.status === 'cancelled') continue;
        if (c.quoted_total <= 0 && c.advance_paid <= 0) continue;
        const row = getOrCreate(c.creation_type || 'unspecified');
        row.creationsCount += 1;
        row.quoted += c.quoted_total;
    }

    for (const m of periodMovements) {
        if (m.currency !== currency) continue;
        const c = creationById.get(m.creation_id);
        const catKey = c?.creation_type || 'unspecified';
        const row = getOrCreate(catKey);
        if (isExpenseMovement(m.movement_type)) {
            row.expenses += m.amount;
        } else {
            row.collected += m.amount;
        }
    }

    return Array.from(map.values())
        .filter((r) => r.quoted > 0 || r.collected > 0 || r.expenses > 0)
        .map((r) => {
            const net = r.collected - r.expenses;
            const marginPct =
                r.collected > 0 ? Math.round((net / r.collected) * 1000) / 10 : 0;
            return {
                ...r,
                netProfit: net,
                marginPct,
            };
        })
        .sort((a, b) => b.collected - a.collected || b.quoted - a.quoted);
}

export function computeTopClientRankings(
    visibleCreations: AtelierFinancialCreationItem[],
    periodMovements: AtelierFinancialMovementPoint[],
    currency: CommercialCurrency,
    limit = 5
): ClientRankingRow[] {
    const creationById = new Map<string, AtelierFinancialCreationItem>();
    const map = new Map<string, ClientRankingRow>();

    const getOrCreate = (clientName: string): ClientRankingRow => {
        const clean = (clientName || 'Sin clienta').trim();
        const key = clean.toLowerCase();
        let row = map.get(key);
        if (!row) {
            row = {
                clientName: clean,
                creationsCount: 0,
                quoted: 0,
                collected: 0,
                pending: 0,
                collectionPct: 0,
            };
            map.set(key, row);
        }
        return row;
    };

    for (const c of visibleCreations) {
        creationById.set(c.id, c);
        if (c.contract_currency !== currency || c.status === 'cancelled') continue;
        if (c.quoted_total <= 0 && c.advance_paid <= 0) continue;
        const row = getOrCreate(c.client_name);
        row.creationsCount += 1;
        row.quoted += c.quoted_total;
        row.pending += Math.max(0, c.balance_pending);
    }

    for (const m of periodMovements) {
        if (m.currency !== currency || isExpenseMovement(m.movement_type)) continue;
        const c = creationById.get(m.creation_id);
        if (!c) continue;
        const row = getOrCreate(c.client_name);
        row.collected += m.amount;
    }

    return Array.from(map.values())
        .filter((r) => r.collected > 0 || r.quoted > 0)
        .map((r) => ({
            ...r,
            collectionPct:
                r.quoted > 0 ? Math.min(100, Math.round((r.collected / r.quoted) * 100)) : 100,
        }))
        .sort((a, b) => b.collected - a.collected || b.quoted - a.quoted)
        .slice(0, limit);
}

export function computeTopCreationRankings(
    visibleCreations: AtelierFinancialCreationItem[],
    currency: CommercialCurrency,
    limit = 5
): CreationRankingRow[] {
    return visibleCreations
        .filter(
            (c) =>
                c.contract_currency === currency &&
                c.status !== 'cancelled' &&
                (c.quoted_total > 0 || c.advance_paid > 0)
        )
        .map((c) => {
            const pct =
                c.quoted_total > 0
                    ? Math.min(100, Math.round((c.advance_paid / c.quoted_total) * 100))
                    : c.advance_paid > 0
                      ? 100
                      : 0;
            return {
                id: c.id,
                name: c.name,
                clientName: c.client_name,
                creationCode: c.creation_code || null,
                quoted: c.quoted_total,
                collected: c.advance_paid,
                pending: Math.max(0, c.balance_pending),
                collectionPct: pct,
            };
        })
        .sort((a, b) => b.quoted - a.quoted || b.collected - a.collected)
        .slice(0, limit);
}

export function computeFinancialProjections(params: {
    allCleanMovements: AtelierFinancialMovementPoint[];
    visibleCreations: AtelierFinancialCreationItem[];
    currency: CommercialCurrency;
    horizonMonths: ProjectionHorizonMonths;
    scenario: ProjectionScenario;
    nowDate?: Date;
}): FinancialProjectionResult {
    const { allCleanMovements, visibleCreations, currency, horizonMonths, scenario, nowDate } =
        params;
    const today = getBogotaTodayIso(nowDate);
    const curYear = Number(today.slice(0, 4));
    const curMonth = Number(today.slice(5, 7));

    const scenarioMultiplier =
        scenario === 'conservative' ? 0.85 : scenario === 'optimistic' ? 1.15 : 1.0;

    // 1. Últimos 6 meses reales en moneda seleccionada
    const historyKeys: { monthKey: string; label: string }[] = [];
    for (let i = 5; i >= 0; i -= 1) {
        let y = curYear;
        let m = curMonth - i;
        while (m <= 0) {
            m += 12;
            y -= 1;
        }
        historyKeys.push({
            monthKey: `${y}-${pad2(m)}`,
            label: `${MONTHS_ES_SHORT[m - 1]} '${String(y).slice(2)}`,
        });
    }

    const histBuckets = new Map<string, { rev: number; exp: number }>();
    for (const h of historyKeys) {
        histBuckets.set(h.monthKey, { rev: 0, exp: 0 });
    }

    for (const m of allCleanMovements) {
        if (m.currency !== currency) continue;
        const mk = (m.movement_date || '').slice(0, 7);
        const bucket = histBuckets.get(mk);
        if (!bucket) continue;
        if (isExpenseMovement(m.movement_type)) bucket.exp += m.amount;
        else bucket.rev += m.amount;
    }

    // Meses activos dentro de los últimos 6 meses (evita diluir el promedio por meses previos sin operación)
    const activeHistMonths = Array.from(histBuckets.values()).filter(
        (b) => b.rev > 0 || b.exp > 0
    );
    const divisor = activeHistMonths.length;
    const sumHistRev = activeHistMonths.reduce((acc, b) => acc + b.rev, 0);
    const sumHistExp = activeHistMonths.reduce((acc, b) => acc + b.exp, 0);

    const runRateMonthlyRevenue = divisor > 0 ? Math.round(sumHistRev / divisor) : 0;
    const runRateMonthlyExpenses = divisor > 0 ? Math.round(sumHistExp / divisor) : 0;
    const historicalMarginPct =
        sumHistRev > 0
            ? Math.round(((sumHistRev - sumHistExp) / sumHistRev) * 1000) / 10
            : 35;

    const currencyCreations = visibleCreations.filter(
        (c) => c.contract_currency === currency && c.status !== 'cancelled'
    );
    const quotedWithValue = currencyCreations.filter((c) => c.quoted_total > 0);
    const activeAvgTicket =
        quotedWithValue.length > 0
            ? Math.round(
                  quotedWithValue.reduce((acc, c) => acc + c.quoted_total, 0) /
                      quotedWithValue.length
              )
            : 0;

    // 2. Meses futuros del horizonte (desde el mes siguiente al actual)
    const futureKeys: { monthKey: string; label: string }[] = [];
    for (let i = 1; i <= horizonMonths; i += 1) {
        let y = curYear;
        let m = curMonth + i;
        while (m > 12) {
            m -= 12;
            y += 1;
        }
        futureKeys.push({
            monthKey: `${y}-${pad2(m)}`,
            label: `${MONTHS_ES_SHORT[m - 1]} '${String(y).slice(2)}`,
        });
    }
    const futureMonthSet = new Set(futureKeys.map((f) => f.monthKey));
    const firstFutureMonth = futureKeys[0]?.monthKey || `${curYear}-${pad2(curMonth)}`;

    // 3. Cartera comprometida real (balance_pending > 0 por target_date)
    const committedByMonth = new Map<string, { amount: number; count: number }>();
    let totalCommittedReceivables = 0;
    let unscheduledCommittedReceivables = 0;
    let unscheduledCommittedCount = 0;

    for (const c of currencyCreations) {
        const pending = Math.max(0, c.balance_pending);
        if (pending <= 0) continue;
        totalCommittedReceivables += pending;

        const targetMonth = (c.target_date || '').slice(0, 7);
        if (targetMonth && futureMonthSet.has(targetMonth)) {
            const cur = committedByMonth.get(targetMonth) || { amount: 0, count: 0 };
            cur.amount += pending;
            cur.count += 1;
            committedByMonth.set(targetMonth, cur);
        } else {
            unscheduledCommittedReceivables += pending;
            unscheduledCommittedCount += 1;
        }
    }

    const points: ProjectionMonthPoint[] = [];
    for (const h of historyKeys) {
        const agg = histBuckets.get(h.monthKey) || { rev: 0, exp: 0 };
        points.push({
            monthKey: h.monthKey,
            label: h.label,
            isProjection: false,
            actualRevenue: agg.rev,
            actualExpenses: agg.exp,
            committedReceivables: 0,
            projectedRevenue: null,
            projectedExpenses: null,
            projectedNet: null,
        });
    }

    const committedSchedule: CommittedReceivableMonth[] = [];
    let totalProjectedRevenue = 0;
    let totalProjectedExpenses = 0;

    for (const f of futureKeys) {
        const committedDirect = committedByMonth.get(f.monthKey) || { amount: 0, count: 0 };
        const extraUnscheduled =
            f.monthKey === firstFutureMonth ? unscheduledCommittedReceivables : 0;
        const committedForChart = committedDirect.amount + extraUnscheduled;

        const trendRevenue = Math.round(runRateMonthlyRevenue * scenarioMultiplier);
        const projectedRev = Math.max(committedForChart, trendRevenue);
        const expenseRatio =
            runRateMonthlyRevenue > 0 ? runRateMonthlyExpenses / runRateMonthlyRevenue : 0.35;
        const projectedExp =
            runRateMonthlyExpenses > 0
                ? Math.max(
                      Math.round(runRateMonthlyExpenses * scenarioMultiplier),
                      Math.round(projectedRev * expenseRatio)
                  )
                : 0;

        totalProjectedRevenue += projectedRev;
        totalProjectedExpenses += projectedExp;

        if (committedDirect.amount > 0) {
            committedSchedule.push({
                monthKey: f.monthKey,
                label: f.label,
                amount: committedDirect.amount,
                creationsCount: committedDirect.count,
            });
        }

        points.push({
            monthKey: f.monthKey,
            label: f.label,
            isProjection: true,
            actualRevenue: null,
            actualExpenses: null,
            committedReceivables: committedForChart,
            projectedRevenue: projectedRev,
            projectedExpenses: projectedExp,
            projectedNet: projectedRev - projectedExp,
        });
    }

    const scenarioText =
        scenario === 'conservative'
            ? 'Conservador (-15 % sobre ritmo histórico)'
            : scenario === 'optimistic'
              ? 'Optimista (+15 % sobre ritmo histórico)'
              : 'Base (100 % ritmo histórico real)';

    return {
        currency,
        horizonMonths,
        scenario,
        scenarioMultiplier,
        runRateMonthlyRevenue,
        runRateMonthlyExpenses,
        historicalMarginPct,
        activeAvgTicket,
        totalCommittedReceivables,
        unscheduledCommittedReceivables,
        unscheduledCommittedCount,
        totalProjectedRevenue,
        totalProjectedExpenses,
        totalProjectedNet: totalProjectedRevenue - totalProjectedExpenses,
        points,
        committedSchedule,
        methodologyNote:
            `Escenario ${scenarioText}. Toma el mayor valor entre la cartera ya contratada por cobrar (fecha objetivo) y el ritmo promedio de meses con actividad real en los últimos 6 meses, evitando doble conteo.`,
    };
}

export function simulateGoalWhatIf(params: {
    targetMonthlyRevenue: number;
    avgTicket: number;
    historicalMarginPct: number;
    baseMonthlyRevenue: number;
}): WhatIfSimulationResult {
    const target = Math.max(0, Math.round(params.targetMonthlyRevenue || 0));
    const ticket = Math.max(0, params.avgTicket || 0);
    const marginRatio = Math.max(0, Math.min(100, params.historicalMarginPct)) / 100;
    const baseRev = Math.max(0, params.baseMonthlyRevenue || 0);

    const requiredCreationsPerMonth =
        ticket > 0 && target > 0 ? Math.ceil((target / ticket) * 10) / 10 : 0;
    const monthlyGap = target - baseRev;
    const gapPct =
        baseRev > 0 ? Math.round(((target - baseRev) / baseRev) * 1000) / 10 : null;
    const estimatedMonthlyNetProfit = Math.round(target * marginRatio);

    return {
        targetMonthlyRevenue: target,
        requiredCreationsPerMonth,
        monthlyGap,
        gapPct,
        estimatedMonthlyNetProfit,
        estimatedAnnualRevenue: target * 12,
        estimatedAnnualNetProfit: estimatedMonthlyNetProfit * 12,
    };
}
