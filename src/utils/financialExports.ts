// ==============================================================================
// ATELIER DIGITAL — MÓDULO 07: UTILIDADES CONTABLES, AGRUPACIÓN Y EXPORTACIÓN
// Archivo: src/utils/financialExports.ts
// ==============================================================================
// Estándares contables Colombia (Excel multi-hoja .xlsx, CSV UTF-8 con BOM
// compatible con Siigo / Alegra / Excel, y Reporte A4 imprimible/PDF).
// Estricta separación bimoneda COP / USD sin conversiones retroactivas ficticias.
// ==============================================================================

import { Platform } from 'react-native';
import * as XLSX from 'xlsx';
import {
    AtelierFinancialCreationItem,
    AtelierFinancialMovementPoint,
    AtelierFinancialOverview,
    CommercialCurrency,
} from '../types/commercial';

const TEST_OR_DEMO_PATTERNS = [
    /^\[test/i,
    /^\[piloto/i,
    /^\[pilot/i,
    /^\[e2e/i,
    /^\[qa/i,
    /^\[demo/i,
    /colegio\s+demostraci[oó]n/i,
    /demostraci[oó]n\s+atelier/i,
    /clienta?\s+prueba/i,
    /prueba\s+bkc/i,
    /identidad\s+deshabilitada/i,
];

/**
 * Determina si una creación corresponde a un registro de prueba, piloto o demostración.
 */
export function isTestOrDemoFinancialItem(item: AtelierFinancialCreationItem): boolean {
    const haystack = `${item.name || ''} ${item.client_name || ''} ${item.creation_code || ''}`.trim();
    if (!haystack) return false;
    return TEST_OR_DEMO_PATTERNS.some((rx) => rx.test(haystack));
}

export interface ClientFinancialGroup {
    key: string;
    clientName: string;
    clientPhone: string | null;
    items: AtelierFinancialCreationItem[];
    totalQuotedCop: number;
    totalPaidCop: number;
    totalPendingCop: number;
    totalQuotedUsd: number;
    totalPaidUsd: number;
    totalPendingUsd: number;
    clearedCount: number;
    partialCount: number;
    unpaidCount: number;
    isTestGroup: boolean;
}

/**
 * Agrupa creaciones por clienta / tercero contable manteniendo totales COP y USD separados.
 */
export function groupCreationsByClient(
    items: AtelierFinancialCreationItem[]
): ClientFinancialGroup[] {
    const map = new Map<string, ClientFinancialGroup>();

    for (const item of items) {
        const cleanName = (item.client_name || 'Sin clienta asociada').trim();
        const key = cleanName.toLowerCase();
        let group = map.get(key);

        if (!group) {
            group = {
                key,
                clientName: cleanName,
                clientPhone: item.client_phone || null,
                items: [],
                totalQuotedCop: 0,
                totalPaidCop: 0,
                totalPendingCop: 0,
                totalQuotedUsd: 0,
                totalPaidUsd: 0,
                totalPendingUsd: 0,
                clearedCount: 0,
                partialCount: 0,
                unpaidCount: 0,
                isTestGroup: isTestOrDemoFinancialItem(item),
            };
            map.set(key, group);
        }

        group.items.push(item);
        if (!group.clientPhone && item.client_phone) {
            group.clientPhone = item.client_phone;
        }
        if (item.contract_currency === 'USD') {
            group.totalQuotedUsd += item.quoted_total;
            group.totalPaidUsd += item.advance_paid;
            group.totalPendingUsd += Math.max(0, item.balance_pending);
        } else {
            group.totalQuotedCop += item.quoted_total;
            group.totalPaidCop += item.advance_paid;
            group.totalPendingCop += Math.max(0, item.balance_pending);
        }

        if (item.payment_status === 'paid_in_full') group.clearedCount += 1;
        else if (item.payment_status === 'partially_paid') group.partialCount += 1;
        else group.unpaidCount += 1;
    }

    return Array.from(map.values()).sort((a, b) => {
        const aScore = a.totalPendingCop + a.totalPendingUsd * 4000 + a.totalQuotedCop + a.totalQuotedUsd * 4000;
        const bScore = b.totalPendingCop + b.totalPendingUsd * 4000 + b.totalQuotedCop + b.totalQuotedUsd * 4000;
        if (bScore !== aScore) return bScore - aScore;
        return a.clientName.localeCompare(b.clientName, 'es');
    });
}

const PAYMENT_STATUS_ES: Record<AtelierFinancialCreationItem['payment_status'], string> = {
    paid_in_full: 'Paz y Salvo',
    partially_paid: 'Con Anticipo',
    unpaid: 'Sin Pagos',
};

const MOVEMENT_TYPE_ES: Record<AtelierFinancialMovementPoint['movement_type'], string> = {
    advance: 'Anticipo',
    installment: 'Abono parcial',
    final_payment: 'Pago final',
    material_purchase: 'Compra de telas/insumos',
    workshop_expense: 'Egreso de taller',
    refund: 'Devolución',
};

const PAYMENT_METHOD_ES: Record<AtelierFinancialMovementPoint['payment_method'], string> = {
    transfer: 'Transferencia',
    wompi: 'Wompi',
    bold: 'Bold',
    card: 'Tarjeta',
    cash: 'Efectivo',
    other: 'Otro',
};

function todayStamp(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatMoneyText(amount: number, currency: CommercialCurrency): string {
    try {
        const formatted = new Intl.NumberFormat(currency === 'USD' ? 'en-US' : 'es-CO', {
            style: 'currency',
            currency,
            minimumFractionDigits: currency === 'USD' ? 2 : 0,
            maximumFractionDigits: currency === 'USD' ? 2 : 0,
        }).format(amount);
        return `${formatted} ${currency}`;
    } catch {
        return `${currency} ${amount.toLocaleString()}`;
    }
}

function escapeCsvCell(value: unknown): string {
    const raw = value === null || value === undefined ? '' : String(value);
    if (/[",\r\n;]/.test(raw)) {
        return `"${raw.replace(/"/g, '""')}"`;
    }
    return raw;
}

function triggerWebBlobDownload(blob: Blob, filename: string): void {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') {
        throw new Error('La descarga directa de archivos contables está disponible en la versión Web.');
    }
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
        window.URL.revokeObjectURL(url);
    }, 1500);
}

/**
 * 1. Exporta Excel Contable Multi-Hoja (.xlsx) con 4 pestañas estructuradas:
 *    - Resumen Ejecutivo
 *    - Cartera por Clienta (Tercero)
 *    - Detalle por Prenda
 *    - Libro de Movimientos (6M)
 */
export function exportAccountingExcelWorkbook(params: {
    overview: AtelierFinancialOverview | null;
    creations: AtelierFinancialCreationItem[];
    movements: AtelierFinancialMovementPoint[];
    filterSummary: string;
}): { filename: string } {
    const { overview, creations, movements, filterSummary } = params;
    const stamp = todayStamp();
    const groups = groupCreationsByClient(creations);

    const totalQuotedCop = creations
        .filter((c) => c.contract_currency === 'COP')
        .reduce((acc, c) => acc + c.quoted_total, 0);
    const totalPaidCop = creations
        .filter((c) => c.contract_currency === 'COP')
        .reduce((acc, c) => acc + c.advance_paid, 0);
    const totalPendingCop = creations
        .filter((c) => c.contract_currency === 'COP')
        .reduce((acc, c) => acc + Math.max(0, c.balance_pending), 0);

    const totalQuotedUsd = creations
        .filter((c) => c.contract_currency === 'USD')
        .reduce((acc, c) => acc + c.quoted_total, 0);
    const totalPaidUsd = creations
        .filter((c) => c.contract_currency === 'USD')
        .reduce((acc, c) => acc + c.advance_paid, 0);
    const totalPendingUsd = creations
        .filter((c) => c.contract_currency === 'USD')
        .reduce((acc, c) => acc + Math.max(0, c.balance_pending), 0);

    const wb = XLSX.utils.book_new();

    // Hoja 1: Resumen Ejecutivo
    const summaryRows = [
        ['BY KATHERINE CARROLL · ATELIER DE AUTOR', ''],
        ['REPORTE CONTABLE & CARTERA MÓDULO 07', ''],
        ['Fecha de corte', stamp],
        ['Filtro aplicado', filterSummary],
        ['Clientas / Terceros en reporte', groups.length],
        ['Prendas / Creaciones en reporte', creations.length],
        ['Movimientos vigentes en período', movements.length],
        ['', ''],
        ['INDICADOR (COP)', 'VALOR'],
        ['Recaudos del mes (COP)', Number(overview?.total_revenue_month_cop || 0)],
        ['Egresos del mes (COP)', Number(overview?.total_expenses_month_cop || 0)],
        ['Total Cotizado en vista (COP)', totalQuotedCop],
        ['Total Recaudado en vista (COP)', totalPaidCop],
        ['Saldo Pendiente en vista (COP)', totalPendingCop],
        ['', ''],
        ['INDICADOR (USD)', 'VALOR'],
        ['Recaudos del mes (USD)', Number(overview?.total_revenue_month_usd || 0)],
        ['Egresos del mes (USD)', Number(overview?.total_expenses_month_usd || 0)],
        ['Total Cotizado en vista (USD)', totalQuotedUsd],
        ['Total Recaudado en vista (USD)', totalPaidUsd],
        ['Saldo Pendiente en vista (USD)', totalPendingUsd],
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
    wsSummary['!cols'] = [{ wch: 38 }, { wch: 24 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen Ejecutivo');

    // Hoja 2: Cartera por Clienta (Tercero)
    const clientRows = groups.map((g) => ({
        Clienta_Tercero: g.clientName,
        Telefono: g.clientPhone || '',
        Cantidad_Prendas: g.items.length,
        Paz_y_Salvo: g.clearedCount,
        Con_Anticipo: g.partialCount,
        Sin_Pagos: g.unpaidCount,
        Cotizado_COP: g.totalQuotedCop,
        Recaudado_COP: g.totalPaidCop,
        Saldo_Pendiente_COP: g.totalPendingCop,
        Cotizado_USD: g.totalQuotedUsd,
        Recaudado_USD: g.totalPaidUsd,
        Saldo_Pendiente_USD: g.totalPendingUsd,
    }));
    const wsClients = XLSX.utils.json_to_sheet(
        clientRows.length > 0
            ? clientRows
            : [{ Clienta_Tercero: 'Sin registros para el filtro seleccionado' }]
    );
    wsClients['!cols'] = [
        { wch: 30 },
        { wch: 16 },
        { wch: 16 },
        { wch: 12 },
        { wch: 13 },
        { wch: 11 },
        { wch: 16 },
        { wch: 16 },
        { wch: 20 },
        { wch: 15 },
        { wch: 15 },
        { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, wsClients, 'Cartera por Clienta');

    // Hoja 3: Detalle por Prenda
    const detailRows = creations.map((c) => ({
        Fecha_Creacion: c.created_at ? c.created_at.slice(0, 10) : '',
        Codigo_Proyecto: c.creation_code || '',
        Cotizacion: c.quote_number || '',
        Clienta: c.client_name,
        Telefono: c.client_phone || '',
        Prenda_Creacion: c.name,
        Estado_Pago: PAYMENT_STATUS_ES[c.payment_status] || c.payment_status,
        Moneda: c.contract_currency,
        Valor_Cotizado: c.quoted_total,
        Valor_Recaudado: c.advance_paid,
        Saldo_Pendiente: Math.max(0, c.balance_pending),
        Porcentaje_Cobrado:
            c.quoted_total > 0 ? Math.min(100, Math.round((c.advance_paid / c.quoted_total) * 100)) : 0,
    }));
    const wsDetails = XLSX.utils.json_to_sheet(
        detailRows.length > 0
            ? detailRows
            : [{ Fecha_Creacion: 'Sin registros para el filtro seleccionado' }]
    );
    wsDetails['!cols'] = [
        { wch: 14 },
        { wch: 16 },
        { wch: 16 },
        { wch: 28 },
        { wch: 16 },
        { wch: 32 },
        { wch: 15 },
        { wch: 9 },
        { wch: 16 },
        { wch: 16 },
        { wch: 16 },
        { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDetails, 'Detalle por Prenda');

    // Hoja 4: Libro de Movimientos del período
    const creationNameById = new Map<string, { name: string; client: string }>();
    for (const c of creations) {
        creationNameById.set(c.id, { name: c.name, client: c.client_name });
    }
    const movRows = movements.map((m) => {
        const ref = creationNameById.get(m.creation_id);
        return {
            Fecha_Movimiento: m.movement_date,
            Tipo_Movimiento: MOVEMENT_TYPE_ES[m.movement_type] || m.movement_type,
            Metodo_Pago: PAYMENT_METHOD_ES[m.payment_method] || m.payment_method,
            Moneda: m.currency,
            Monto: m.amount,
            Clienta: ref?.client || '',
            Prenda: ref?.name || '',
            Creation_ID: m.creation_id,
        };
    });
    const wsMovs = XLSX.utils.json_to_sheet(
        movRows.length > 0
            ? movRows
            : [{ Fecha_Movimiento: 'Sin movimientos registrados en el período seleccionado' }]
    );
    wsMovs['!cols'] = [
        { wch: 16 },
        { wch: 24 },
        { wch: 16 },
        { wch: 9 },
        { wch: 16 },
        { wch: 26 },
        { wch: 28 },
        { wch: 36 },
    ];
    XLSX.utils.book_append_sheet(wb, wsMovs, 'Libro Movimientos');

    const wbOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbOut], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const filename = `Atelier_ByKatherineCarroll_Contabilidad_M07_${stamp}.xlsx`;
    triggerWebBlobDownload(blob, filename);
    return { filename };
}

/**
 * 2. Exporta CSV UTF-8 con BOM (\uFEFF) de Cartera por Prenda
 *    Compatible con Excel Colombia, Siigo y Alegra sin pérdida de tildes ni ñ.
 */
export function exportReceivablesCsvUtf8Bom(
    creations: AtelierFinancialCreationItem[]
): { filename: string } {
    const stamp = todayStamp();
    const headers = [
        'Fecha_Creacion',
        'Codigo_Proyecto',
        'Numero_Cotizacion',
        'Clienta_Tercero',
        'Telefono',
        'Prenda_Creacion',
        'Estado_Pago',
        'Moneda',
        'Valor_Cotizado',
        'Valor_Recaudado',
        'Saldo_Pendiente',
        'Porcentaje_Cobrado',
    ];

    const lines = [headers.join(',')];
    for (const c of creations) {
        const pct =
            c.quoted_total > 0 ? Math.min(100, Math.round((c.advance_paid / c.quoted_total) * 100)) : 0;
        lines.push(
            [
                c.created_at ? c.created_at.slice(0, 10) : '',
                c.creation_code || '',
                c.quote_number || '',
                c.client_name,
                c.client_phone || '',
                c.name,
                PAYMENT_STATUS_ES[c.payment_status] || c.payment_status,
                c.contract_currency,
                c.quoted_total,
                c.advance_paid,
                Math.max(0, c.balance_pending),
                `${pct}%`,
            ]
                .map(escapeCsvCell)
                .join(',')
        );
    }

    const csvContent = `\uFEFF${lines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const filename = `Atelier_Cartera_M07_${stamp}.csv`;
    triggerWebBlobDownload(blob, filename);
    return { filename };
}

/**
 * 3. Exporta CSV UTF-8 con BOM (\uFEFF) del Libro de Movimientos Financieros (Caja & Egresos).
 */
export function exportMovementsCsvUtf8Bom(
    movements: AtelierFinancialMovementPoint[],
    creations: AtelierFinancialCreationItem[]
): { filename: string } {
    const stamp = todayStamp();
    const refMap = new Map<string, { name: string; client: string }>();
    for (const c of creations) {
        refMap.set(c.id, { name: c.name, client: c.client_name });
    }

    const headers = [
        'Fecha_Movimiento',
        'Tipo_Movimiento',
        'Metodo_Pago',
        'Moneda',
        'Monto',
        'Clienta_Tercero',
        'Prenda',
        'ID_Movimiento',
    ];

    const lines = [headers.join(',')];
    for (const m of movements) {
        const ref = refMap.get(m.creation_id);
        lines.push(
            [
                m.movement_date,
                MOVEMENT_TYPE_ES[m.movement_type] || m.movement_type,
                PAYMENT_METHOD_ES[m.payment_method] || m.payment_method,
                m.currency,
                m.amount,
                ref?.client || '',
                ref?.name || '',
                m.id,
            ]
                .map(escapeCsvCell)
                .join(',')
        );
    }

    const csvContent = `\uFEFF${lines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const filename = `Atelier_Movimientos_M07_${stamp}.csv`;
    triggerWebBlobDownload(blob, filename);
    return { filename };
}

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * 4. Abre un Reporte Contable Ejecutivo A4 imprimible / Guardar como PDF
 *    con cabecera institucional By Katherine Carroll · Atelier de Autor.
 */
export function openPrintableAccountingReportA4(params: {
    overview: AtelierFinancialOverview | null;
    creations: AtelierFinancialCreationItem[];
    movements: AtelierFinancialMovementPoint[];
    filterSummary: string;
}): void {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
        throw new Error('La vista imprimible PDF A4 está disponible en navegador Web.');
    }

    const { overview, creations, movements, filterSummary } = params;
    const stamp = todayStamp();
    const groups = groupCreationsByClient(creations);

    const totalQuotedCop = creations
        .filter((c) => c.contract_currency === 'COP')
        .reduce((acc, c) => acc + c.quoted_total, 0);
    const totalPaidCop = creations
        .filter((c) => c.contract_currency === 'COP')
        .reduce((acc, c) => acc + c.advance_paid, 0);
    const totalPendingCop = creations
        .filter((c) => c.contract_currency === 'COP')
        .reduce((acc, c) => acc + Math.max(0, c.balance_pending), 0);

    const totalQuotedUsd = creations
        .filter((c) => c.contract_currency === 'USD')
        .reduce((acc, c) => acc + c.quoted_total, 0);
    const totalPaidUsd = creations
        .filter((c) => c.contract_currency === 'USD')
        .reduce((acc, c) => acc + c.advance_paid, 0);
    const totalPendingUsd = creations
        .filter((c) => c.contract_currency === 'USD')
        .reduce((acc, c) => acc + Math.max(0, c.balance_pending), 0);

    const clientRowsHtml =
        groups.length === 0
            ? `<tr><td colspan="6" style="text-align:center;color:#777;padding:18px;">Sin registros para los filtros seleccionados.</td></tr>`
            : groups
                  .map(
                      (g) => `
                <tr>
                    <td><strong>${escapeHtml(g.clientName)}</strong>${g.clientPhone ? `<br/><span class="muted">${escapeHtml(g.clientPhone)}</span>` : ''}</td>
                    <td class="num">${g.items.length}</td>
                    <td class="num">${g.totalQuotedCop > 0 ? formatMoneyText(g.totalQuotedCop, 'COP') : '—'}${g.totalQuotedUsd > 0 ? `<br/>${formatMoneyText(g.totalQuotedUsd, 'USD')}` : ''}</td>
                    <td class="num green">${g.totalPaidCop > 0 ? formatMoneyText(g.totalPaidCop, 'COP') : '—'}${g.totalPaidUsd > 0 ? `<br/>${formatMoneyText(g.totalPaidUsd, 'USD')}` : ''}</td>
                    <td class="num gold">${g.totalPendingCop > 0 ? formatMoneyText(g.totalPendingCop, 'COP') : '—'}${g.totalPendingUsd > 0 ? `<br/>${formatMoneyText(g.totalPendingUsd, 'USD')}` : ''}</td>
                    <td class="num">${g.clearedCount} al día · ${g.partialCount} ant. · ${g.unpaidCount} pend.</td>
                </tr>`
                  )
                  .join('');

    const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Reporte Contable M07 — By Katherine Carroll (${stamp})</title>
<style>
    @page { size: A4; margin: 16mm; }
    body { font-family: Georgia, "Times New Roman", serif; color: #171411; background: #fff; margin: 0; padding: 24px; }
    .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #C9A46C; padding-bottom: 14px; margin-bottom: 20px; }
    .eyebrow { font-family: Arial, sans-serif; font-size: 10px; letter-spacing: 2px; color: #8A6A4A; font-weight: 700; text-transform: uppercase; }
    h1 { margin: 4px 0 2px; font-size: 22px; }
    .meta { font-family: Arial, sans-serif; font-size: 11px; color: #5C5349; text-align: right; line-height: 1.5; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 22px; }
    .kpi { border: 1px solid #E5DDD2; border-radius: 8px; padding: 12px; background: #FAF7F2; }
    .kpi-label { font-family: Arial, sans-serif; font-size: 9px; font-weight: 700; letter-spacing: 1px; color: #7A6E61; text-transform: uppercase; }
    .kpi-val { font-family: Arial, sans-serif; font-size: 15px; font-weight: 800; margin-top: 6px; color: #171411; }
    .kpi-sub { font-family: Arial, sans-serif; font-size: 11px; color: #8A6A4A; margin-top: 2px; }
    h2 { font-size: 15px; margin: 20px 0 8px; border-left: 3px solid #C9A46C; padding-left: 10px; }
    table { width: 100%; border-collapse: collapse; font-family: Arial, sans-serif; font-size: 11px; }
    th { background: #171411; color: #FAF7F2; text-align: left; padding: 8px 10px; font-size: 10px; letter-spacing: 0.5px; text-transform: uppercase; }
    td { border-bottom: 1px solid #EFECE6; padding: 8px 10px; vertical-align: top; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .green { color: #2E6B46; font-weight: 700; }
    .gold { color: #8A6A4A; font-weight: 700; }
    .muted { color: #7A6E61; font-size: 10px; }
    .footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #E5DDD2; font-family: Arial, sans-serif; font-size: 10px; color: #7A6E61; display: flex; justify-content: space-between; }
    .print-bar { margin-bottom: 16px; text-align: right; }
    .print-btn { background: #171411; color: #DFBD83; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; font-family: Arial, sans-serif; font-size: 12px; }
    @media print { .print-bar { display: none; } body { padding: 0; } }
</style>
</head>
<body>
    <div class="print-bar">
        <button class="print-btn" onclick="window.print()">Imprimir / Guardar PDF A4</button>
    </div>
    <div class="header">
        <div>
            <div class="eyebrow">By Katherine Carroll · Atelier de Autor</div>
            <h1>Estado Contable & Cartera del Atelier (M07)</h1>
        </div>
        <div class="meta">
            <div><strong>Fecha de corte:</strong> ${stamp}</div>
            <div><strong>Filtro:</strong> ${escapeHtml(filterSummary)}</div>
            <div><strong>Registros:</strong> ${groups.length} clientas · ${creations.length} prendas · ${movements.length} movimientos</div>
        </div>
    </div>

    <div class="kpi-grid">
        <div class="kpi">
            <div class="kpi-label">Recaudos del Mes</div>
            <div class="kpi-val">${formatMoneyText(Number(overview?.total_revenue_month_cop || 0), 'COP')}</div>
            ${Number(overview?.total_revenue_month_usd || 0) > 0 ? `<div class="kpi-sub">+ ${formatMoneyText(Number(overview?.total_revenue_month_usd || 0), 'USD')}</div>` : ''}
        </div>
        <div class="kpi">
            <div class="kpi-label">Cotizado en Vista</div>
            <div class="kpi-val">${formatMoneyText(totalQuotedCop, 'COP')}</div>
            ${totalQuotedUsd > 0 ? `<div class="kpi-sub">+ ${formatMoneyText(totalQuotedUsd, 'USD')}</div>` : ''}
        </div>
        <div class="kpi">
            <div class="kpi-label">Recaudado en Vista</div>
            <div class="kpi-val green">${formatMoneyText(totalPaidCop, 'COP')}</div>
            ${totalPaidUsd > 0 ? `<div class="kpi-sub">+ ${formatMoneyText(totalPaidUsd, 'USD')}</div>` : ''}
        </div>
        <div class="kpi">
            <div class="kpi-label">Cartera Pendiente</div>
            <div class="kpi-val gold">${formatMoneyText(totalPendingCop, 'COP')}</div>
            ${totalPendingUsd > 0 ? `<div class="kpi-sub">+ ${formatMoneyText(totalPendingUsd, 'USD')}</div>` : ''}
        </div>
    </div>

    <h2>Resumen de Cartera Agrupado por Clienta (Tercero)</h2>
    <table>
        <thead>
            <tr>
                <th>Clienta / Tercero</th>
                <th class="num">Prendas</th>
                <th class="num">Cotizado</th>
                <th class="num">Recaudado</th>
                <th class="num">Saldo Pendiente</th>
                <th class="num">Estado</th>
            </tr>
        </thead>
        <tbody>
            ${clientRowsHtml}
        </tbody>
    </table>

    <div class="footer">
        <span>Documento generado desde Atelier Digital · Módulo 07 (Bimoneda nativa COP/USD sin conversiones forzadas)</span>
        <span>Corte: ${stamp}</span>
    </div>
</body>
</html>`;

    const reportWindow = window.open('', '_blank', 'width=980,height=780');
    if (!reportWindow) {
        throw new Error('Tu navegador bloqueó la ventana emergente del reporte PDF A4. Permite pop-ups para este sitio e intenta nuevamente.');
    }
    reportWindow.document.open();
    reportWindow.document.write(html);
    reportWindow.document.close();
}
