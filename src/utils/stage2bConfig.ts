// ==============================================================================
// ATELIER DIGITAL — HELPERS PUROS ETAPA 2B: PREFIJOS (C2) Y CHECKLIST M06 (C3)
// Archivo: src/utils/stage2bConfig.ts
// ==============================================================================
// Funciones puras sin dependencias de Storage ni cliente Supabase (preserva
// aislamiento M09 P2-T10). Espejan exactamente el contrato SQL preparado en
// supabase/migrations/20261206000000_stage2b_prefixes_and_delivery_checklist.sql.
// ==============================================================================

import {
    DEFAULT_DELIVERY_CHECKLIST_TEMPLATE,
    DEFAULT_PROJECT_NUMBER_PREFIX,
    DEFAULT_QUOTE_NUMBER_PREFIX,
    DELIVERY_CHECKLIST_KEY_REGEX,
    DELIVERY_CHECKLIST_MAX_ITEMS,
    DeliveryChecklistTemplateItem,
    DOCUMENT_PREFIX_REGEX,
    RESERVED_DELIVERY_CHECKLIST_KEYS,
} from '../types/settings';
import { FittingDeliveryChecklist } from '../types/fitting';

const LINE_BREAK_REGEX = /[\r\n]/;

// ==============================================================================
// C2: PREFIJOS DE NUMERACIÓN DOCUMENTAL (COT / PRJ)
// ==============================================================================

export function normalizeDocumentPrefixInput(raw?: string | null): string {
    return (raw ?? '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 10);
}

export function isValidDocumentPrefix(raw?: string | null): boolean {
    const cleaned = (raw ?? '').trim().toUpperCase();
    return DOCUMENT_PREFIX_REGEX.test(cleaned);
}

export function resolveSafeDocumentPrefix(
    raw: string | null | undefined,
    fallback: 'COT' | 'PRJ' = DEFAULT_QUOTE_NUMBER_PREFIX,
): string {
    const cleaned = (raw ?? '').trim().toUpperCase();
    return DOCUMENT_PREFIX_REGEX.test(cleaned) ? cleaned : fallback;
}

export function formatDocumentNumberPreview(
    prefix: string | null | undefined,
    fallback: 'COT' | 'PRJ' = DEFAULT_PROJECT_NUMBER_PREFIX,
    year: number = new Date().getFullYear(),
    sequence: number = 1,
): string {
    const safePrefix = resolveSafeDocumentPrefix(prefix, fallback);
    const safeSeq = Math.max(1, Math.round(Number.isFinite(sequence) ? sequence : 1));
    const seqStr = safeSeq < 10000 ? String(safeSeq).padStart(4, '0') : String(safeSeq);
    return `${safePrefix}-${year}-${seqStr}`;
}

// ==============================================================================
// C3: PLANTILLA EDITABLE DEL CHECKLIST CEREMONIAL DE ENTREGA M06
// ==============================================================================

export function cloneDefaultDeliveryChecklistTemplate(): DeliveryChecklistTemplateItem[] {
    return DEFAULT_DELIVERY_CHECKLIST_TEMPLATE.map((item) => ({ ...item }));
}

export function isReservedDeliveryChecklistKey(key: string): boolean {
    return (RESERVED_DELIVERY_CHECKLIST_KEYS as readonly string[]).includes(key);
}

/**
 * Genera una clave snake_case válida y única (^[a-z][a-z0-9_]{1,49}$) a partir
 * de la etiqueta ingresada, bloqueando claves reservadas del sistema M06.
 */
export function slugifyDeliveryChecklistKey(
    label: string,
    existingKeys: readonly string[],
): string {
    const ascii = (label || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .replace(/_+/g, '_');

    let base = ascii;
    if (!base || !/^[a-z]/.test(base)) {
        base = `item_${base || 'entrega'}`;
    }
    if (base.length < 2) {
        base = `${base}_item`;
    }
    base = base.slice(0, 44).replace(/_+$/g, '');

    if (isReservedDeliveryChecklistKey(base)) {
        base = `custom_${base}`.slice(0, 44);
    }

    const used = new Set<string>([
        ...existingKeys,
        ...RESERVED_DELIVERY_CHECKLIST_KEYS,
    ]);
    if (!used.has(base) && DELIVERY_CHECKLIST_KEY_REGEX.test(base)) {
        return base;
    }

    let suffix = 2;
    while (suffix <= 999) {
        const candidate = `${base.slice(0, 44)}_${suffix}`;
        if (!used.has(candidate) && DELIVERY_CHECKLIST_KEY_REGEX.test(candidate)) {
            return candidate;
        }
        suffix += 1;
    }
    return `item_${Date.now().toString(36).slice(-8)}`;
}

/**
 * Normaliza la plantilla leída desde BD o defaults, ordenándola por sort_order
 * y re-indexando 1..N. Descarta claves reservadas o inválidas y recae al seed
 * canónico de 6 ítems si el origen no contiene ningún ítem válido.
 */
export function normalizeDeliveryChecklistTemplate(
    raw: unknown,
): DeliveryChecklistTemplateItem[] {
    if (!Array.isArray(raw)) {
        return cloneDefaultDeliveryChecklistTemplate();
    }

    const seen = new Set<string>();
    const validItems: DeliveryChecklistTemplateItem[] = [];

    for (const entry of raw) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const obj = entry as Record<string, unknown>;
        const key = typeof obj.key === 'string' ? obj.key.trim() : '';
        const label = typeof obj.label === 'string' ? obj.label.trim() : '';
        const active = typeof obj.active === 'boolean' ? obj.active : true;
        const rawOrder = Number(obj.sort_order);

        if (!DELIVERY_CHECKLIST_KEY_REGEX.test(key)) continue;
        if (isReservedDeliveryChecklistKey(key) || seen.has(key)) continue;
        if (label.length < 3 || label.length > 180 || LINE_BREAK_REGEX.test(label)) continue;

        seen.add(key);
        validItems.push({
            key,
            label,
            active,
            sort_order:
                Number.isFinite(rawOrder) && rawOrder >= 1 && rawOrder <= 100
                    ? Math.round(rawOrder)
                    : validItems.length + 1,
        });

        if (validItems.length >= DELIVERY_CHECKLIST_MAX_ITEMS) break;
    }

    if (validItems.length === 0) {
        return cloneDefaultDeliveryChecklistTemplate();
    }

    validItems.sort((a, b) => a.sort_order - b.sort_order);
    const reindexed = validItems.map((item, idx) => ({
        ...item,
        sort_order: idx + 1,
    }));

    if (!reindexed.some((item) => item.active)) {
        reindexed[0] = { ...reindexed[0], active: true };
    }

    return reindexed;
}

/**
 * Valida la plantilla exactamente con las mismas reglas que la función SQL
 * public.is_valid_delivery_checklist_template(JSONB).
 */
export function validateDeliveryChecklistTemplate(
    items: unknown,
): { isValid: boolean; error: string | null } {
    if (!Array.isArray(items)) {
        return { isValid: false, error: 'La plantilla del checklist debe ser una lista válida.' };
    }
    if (items.length < 1) {
        return {
            isValid: false,
            error: 'El checklist de entrega debe contener al menos 1 ítem configurable.',
        };
    }
    if (items.length > DELIVERY_CHECKLIST_MAX_ITEMS) {
        return {
            isValid: false,
            error: `El checklist de entrega admite como máximo ${DELIVERY_CHECKLIST_MAX_ITEMS} ítems configurables.`,
        };
    }

    const seenKeys = new Set<string>();
    let activeCount = 0;

    for (let i = 0; i < items.length; i += 1) {
        const entry = items[i] as Record<string, unknown> | null | undefined;
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
            return { isValid: false, error: `El ítem #${i + 1} del checklist tiene un formato inválido.` };
        }
        const key = typeof entry.key === 'string' ? entry.key : '';
        const rawLabel = typeof entry.label === 'string' ? entry.label : '';
        const hasLineBreak = LINE_BREAK_REGEX.test(rawLabel);
        const label = rawLabel.trim();
        const active = entry.active;
        const sortOrder = entry.sort_order;

        if (!DELIVERY_CHECKLIST_KEY_REGEX.test(key)) {
            return {
                isValid: false,
                error: `La clave interna del ítem #${i + 1} no es válida.`,
            };
        }
        if (isReservedDeliveryChecklistKey(key)) {
            return {
                isValid: false,
                error: 'La compuerta client_satisfaction_confirmed es reservada e inmutable del sistema M06.',
            };
        }
        if (seenKeys.has(key)) {
            return {
                isValid: false,
                error: `Clave duplicada en la plantilla del checklist: "${key}".`,
            };
        }
        seenKeys.add(key);

        if (
            typeof entry.label !== 'string' ||
            hasLineBreak ||
            label.length < 3 ||
            label.length > 180
        ) {
            return {
                isValid: false,
                error: `El ítem #${i + 1} debe tener una descripción entre 3 y 180 caracteres en una sola línea.`,
            };
        }
        if (typeof active !== 'boolean') {
            return { isValid: false, error: `El estado activo del ítem #${i + 1} debe ser booleano.` };
        }
        if (
            typeof sortOrder !== 'number' ||
            !Number.isFinite(sortOrder) ||
            !Number.isInteger(sortOrder) ||
            sortOrder < 1 ||
            sortOrder > 100
        ) {
            return {
                isValid: false,
                error: `El orden del ítem #${i + 1} debe ser un entero entre 1 y 100.`,
            };
        }

        if (active) activeCount += 1;
    }

    if (activeCount < 1) {
        return {
            isValid: false,
            error: 'Debe permanecer activo al menos 1 ítem de verificación en el checklist de entrega.',
        };
    }

    return { isValid: true, error: null };
}

export function getActiveDeliveryChecklistItems(
    template?: readonly DeliveryChecklistTemplateItem[] | null,
): DeliveryChecklistTemplateItem[] {
    const normalized = normalizeDeliveryChecklistTemplate(template);
    const active = normalized.filter((item) => item.active);
    return active.length > 0 ? active : cloneDefaultDeliveryChecklistTemplate();
}

export function buildInitialDeliveryChecklistState(
    activeItems: readonly DeliveryChecklistTemplateItem[],
): FittingDeliveryChecklist {
    const state: FittingDeliveryChecklist = {
        client_satisfaction_confirmed: true,
    };
    for (const item of activeItems) {
        if (!isReservedDeliveryChecklistKey(item.key)) {
            state[item.key] = true;
        }
    }
    return state;
}

export function addChecklistTemplateItem(
    items: readonly DeliveryChecklistTemplateItem[],
    rawLabel: string,
): { items: DeliveryChecklistTemplateItem[]; error: string | null } {
    const label = (rawLabel || '').trim();
    if (items.length >= DELIVERY_CHECKLIST_MAX_ITEMS) {
        return {
            items: [...items],
            error: `Ya alcanzaste el límite máximo de ${DELIVERY_CHECKLIST_MAX_ITEMS} ítems configurables.`,
        };
    }
    if (label.length < 3 || label.length > 180 || LINE_BREAK_REGEX.test(label)) {
        return {
            items: [...items],
            error: 'Ingresa una descripción válida entre 3 y 180 caracteres.',
        };
    }

    const key = slugifyDeliveryChecklistKey(
        label,
        items.map((i) => i.key),
    );
    const next = [
        ...items,
        {
            key,
            label,
            active: true,
            sort_order: items.length + 1,
        },
    ].map((item, idx) => ({ ...item, sort_order: idx + 1 }));

    return { items: next, error: null };
}

export function renameChecklistTemplateItem(
    items: readonly DeliveryChecklistTemplateItem[],
    key: string,
    newLabel: string,
): DeliveryChecklistTemplateItem[] {
    if (isReservedDeliveryChecklistKey(key)) return [...items];
    const sanitized = newLabel.replace(/[\r\n]+/g, ' ');
    return items.map((item) =>
        item.key === key ? { ...item, label: sanitized } : item,
    );
}

export function toggleChecklistTemplateItemActive(
    items: readonly DeliveryChecklistTemplateItem[],
    key: string,
): { items: DeliveryChecklistTemplateItem[]; error: string | null } {
    const target = items.find((i) => i.key === key);
    if (!target || isReservedDeliveryChecklistKey(key)) {
        return { items: [...items], error: null };
    }
    const activeCount = items.filter((i) => i.active).length;
    if (target.active && activeCount <= 1) {
        return {
            items: [...items],
            error: 'Debe permanecer al menos 1 ítem activo en el checklist de entrega.',
        };
    }
    return {
        items: items.map((item) =>
            item.key === key ? { ...item, active: !item.active } : item,
        ),
        error: null,
    };
}

export function moveChecklistTemplateItem(
    items: readonly DeliveryChecklistTemplateItem[],
    key: string,
    direction: 'up' | 'down',
): DeliveryChecklistTemplateItem[] {
    const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
    const idx = sorted.findIndex((i) => i.key === key);
    if (idx === -1) return sorted;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sorted.length) return sorted;

    const copy = [...sorted];
    const tmp = copy[idx];
    copy[idx] = copy[swapIdx];
    copy[swapIdx] = tmp;

    return copy.map((item, i) => ({ ...item, sort_order: i + 1 }));
}

export function removeChecklistTemplateItem(
    items: readonly DeliveryChecklistTemplateItem[],
    key: string,
): { items: DeliveryChecklistTemplateItem[]; error: string | null } {
    if (isReservedDeliveryChecklistKey(key)) {
        return {
            items: [...items],
            error: 'No se puede eliminar la compuerta obligatoria del sistema.',
        };
    }
    const remaining = items.filter((i) => i.key !== key);
    if (remaining.length < 1) {
        return {
            items: [...items],
            error: 'Debe quedar al menos 1 ítem configurable en el checklist de entrega.',
        };
    }
    if (!remaining.some((i) => i.active)) {
        return {
            items: [...items],
            error: 'No puedes eliminar el único ítem activo. Activa otro antes de eliminarlo.',
        };
    }
    return {
        items: remaining.map((item, idx) => ({ ...item, sort_order: idx + 1 })),
        error: null,
    };
}

export function areChecklistTemplatesEqual(
    a?: readonly DeliveryChecklistTemplateItem[] | null,
    b?: readonly DeliveryChecklistTemplateItem[] | null,
): boolean {
    const normA = (a ?? []).map((item, idx) => ({
        key: item.key,
        label: item.label.trim(),
        active: Boolean(item.active),
        sort_order: item.sort_order ?? idx + 1,
    }));
    const normB = (b ?? []).map((item, idx) => ({
        key: item.key,
        label: item.label.trim(),
        active: Boolean(item.active),
        sort_order: item.sort_order ?? idx + 1,
    }));
    if (normA.length !== normB.length) return false;
    for (let i = 0; i < normA.length; i += 1) {
        if (
            normA[i].key !== normB[i].key ||
            normA[i].label !== normB[i].label ||
            normA[i].active !== normB[i].active ||
            normA[i].sort_order !== normB[i].sort_order
        ) {
            return false;
        }
    }
    return true;
}
