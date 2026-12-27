// ==============================================================================
// ATELIER DIGITAL — UTILIDADES PURAS: COPILOTO IA CENTRAL (FASE 1)
// Archivo: src/utils/atelierAiCopilotHelpers.ts
// ==============================================================================

import {
    MaterialCategory,
    MaterialDrapeProfile,
    MaterialUnit,
} from '../types/commercial';
import { CreationType } from '../types/creation';
import { DesignLibraryCategory } from '../types/design';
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

export interface MaterialAiProposal {
    name: string;
    category: MaterialCategory;
    unit: MaterialUnit;
    unit_price_cop: number | null;
    unit_price_usd: number | null;
    composition: string;
    width_cm: number | null;
    weight_gsm: number | null;
    drape_profile: MaterialDrapeProfile | null;
    color_name: string;
    color_code: string | null;
    care_instructions: string;
    tags: string[];
    supplier_name: string;
    notes: string;
}

export interface DesignResourceAiProposal {
    title: string;
    subtitle: string;
    category: Exclude<DesignLibraryCategory, 'color_palette'>;
    description: string;
    technical_notes: string;
    tags: string[];
}

export interface ExecutiveInsightAiResult {
    headline: string;
    bullets: string[];
    priority_action: string;
}

export function mergeUniqueTags(existingCsv: string, incomingTags: string[]): string {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of [
        ...existingCsv.split(','),
        ...incomingTags,
    ]) {
        const clean = raw.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(clean);
    }
    return out.join(', ');
}

export interface ClientBriefAiResult {
    headline: string;
    style_preferences: string;
    preparation_tips: string[];
    follow_up_message: string;
}

export interface CollectionAiResult {
    summary: string;
    whatsapp_reminder: string;
    email_subject: string;
    email_body: string;
}

export interface AppointmentDraftAiResult {
    subject: string;
    body: string;
}

/**
 * Construye contexto creativo 100% ANONIMIZADO para M01 Clienteling (Ley 1581):
 * excluye explícitamente nombre, documento, correo, teléfono y dirección.
 */
export function buildAnonymizedClientBriefContext(params: {
    isInstitutional: boolean;
    personsCount: number;
    sessionsTotal: number;
    sessionsCompleted: number;
    garmentTypes: string[];
    occasions: string[];
    creationStatuses: string[];
    styleNotes?: string | null;
}): Record<string, unknown> {
    return {
        client_kind: params.isInstitutional ? 'institutional_group' : 'individual_vip',
        measured_persons_count: params.personsCount,
        sessions_total: params.sessionsTotal,
        sessions_completed: params.sessionsCompleted,
        garment_types: Array.from(new Set(params.garmentTypes.filter(Boolean))).slice(0, 12),
        occasions: Array.from(new Set(params.occasions.filter(Boolean))).slice(0, 10),
        creation_statuses: Array.from(new Set(params.creationStatuses.filter(Boolean))).slice(0, 10),
        style_notes_excerpt: (params.styleNotes || '')
            .replace(/[\w.-]+@[\w.-]+\.\w+/g, '[correo]')
            .replace(/\+?\d[\d\s()-]{6,}\d/g, '[tel]')
            .trim()
            .slice(0, 350),
    };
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
