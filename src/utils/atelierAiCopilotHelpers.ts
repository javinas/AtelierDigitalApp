// ==============================================================================
// ATELIER DIGITAL — UTILIDADES PURAS: COPILOTO IA CENTRAL (FASE 1)
// Archivo: src/utils/atelierAiCopilotHelpers.ts
// ==============================================================================

import { CreationType } from '../types/creation';
import {
    FittingAdjustmentKind,
    FittingAdjustmentSeverity,
    FittingAdjustmentZoneCode,
} from '../types/fitting';

export interface FittingAiProposal {
    zone_code: FittingAdjustmentZoneCode;
    adjustment_kind: FittingAdjustmentKind;
    severity: FittingAdjustmentSeverity;
    delta_mm: number | null;
    description: string;
    workshop_notes: string;
    client_summary: string;
    requires_cad_update: boolean;
}

export interface CreationBriefAiProposal {
    name: string;
    creation_type: CreationType;
    occasion: string;
    garment_type: string;
    description: string;
    notes: string;
    whatsapp_draft: string;
    suggested_days: number | null;
}

export interface PersonalMovementAiProposal {
    amount: number | null;
    movement_date: string;
    account_id: string | null;
    category_id: string | null;
    contact_name: string | null;
    notes: string;
    confidence_note: string;
}

export function addDaysToLocalIso(days: number, baseDate: Date = new Date()): string {
    const d = new Date(baseDate.getTime());
    d.setDate(d.getDate() + Math.max(0, Math.round(days)));
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

export function formatDeltaMmLabel(deltaMm: number | null): string {
    if (deltaMm === null || !Number.isFinite(deltaMm)) return 'Sin medida';
    if (deltaMm === 0) return '0 mm';
    const sign = deltaMm > 0 ? '+' : '';
    const cm = Math.round((deltaMm / 10) * 10) / 10;
    return `${sign}${deltaMm} mm (${sign}${cm} cm)`;
}

/**
 * Extrae monto numérico simple de expresiones colombianas si se usa como
 * comprobación o ayuda visual (ej. "85 mil" -> 85000, "1.2 millones" -> 1200000).
 */
export function parseQuickColombianAmount(text: string): number | null {
    const clean = (text || '').toLowerCase().replace(/,/g, '.');
    const millones = clean.match(/(\d+(?:\.\d+)?)\s*(?:millón|millones|mm|m)\b/);
    if (millones) {
        const val = Number(millones[1]) * 1_000_000;
        return Number.isFinite(val) && val > 0 ? Math.round(val) : null;
    }
    const mil = clean.match(/(\d+(?:\.\d+)?)\s*(?:mil|k)\b/);
    if (mil) {
        const val = Number(mil[1]) * 1_000;
        return Number.isFinite(val) && val > 0 ? Math.round(val) : null;
    }
    const plain = clean.match(/\$?\s*(\d{1,3}(?:\.\d{3})+|\d{4,9})/);
    if (plain) {
        const normalized = Number(plain[1].replace(/\./g, ''));
        return Number.isFinite(normalized) && normalized > 0 ? normalized : null;
    }
    return null;
}

export function buildWorkshopNoteWithClientSummary(
    workshopNotes: string,
    clientSummary: string,
): string {
    const w = workshopNotes.trim();
    const c = clientSummary.trim();
    if (w && c) return `${w}\n\nResumen amable para clienta:\n${c}`;
    return w || (c ? `Resumen amable para clienta:\n${c}` : '');
}
