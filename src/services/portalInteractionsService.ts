// ==============================================================================
// ATELIER DIGITAL — SERVICIO M09 P4: APROBACIONES Y OBSERVACIONES DE CLIENTA
// Archivo: src/services/portalInteractionsService.ts
// ==============================================================================
// Opera estrictamente sobre:
//   - Clienta: vista SECURITY BARRIER `v_portal_creation_interactions` y RPC
//     Zero Trust `submit_portal_client_interaction_m09`.
//   - Diseñadora/Admin: tabla protegida `client_portal_interactions` (RLS
//     `is_admin_or_designer()`) y RPC `acknowledge_portal_interaction_m09`.
// Cero dependencias de M03/M04/M05 ni acceso directo a almacenamiento (compatible P2-T10).
// ==============================================================================

import { supabase } from '../supabase';
import {
    DesignerPortalInteractionRecord,
    PortalCreationInteractionView,
    PortalInteractionStatus,
    PortalInteractionTopic,
    PortalInteractionType,
    PortalViewReadResult,
} from '../types/portal';

export type { DesignerPortalInteractionRecord };

export interface PortalInteractionsServiceOptions {
    dbClient?: any;
}

export const PORTAL_INTERACTION_MIN_CHARS = 3;
export const PORTAL_INTERACTION_MAX_CHARS = 1500;
export const PORTAL_DESIGNER_NOTE_MAX_CHARS = 1000;

export const VALID_PORTAL_INTERACTION_TYPES: readonly PortalInteractionType[] = [
    'sketch_approval',
    'fabric_approval',
    'quotation_approval',
    'client_observation',
];

export const VALID_PORTAL_INTERACTION_TOPICS: readonly PortalInteractionTopic[] = [
    'general',
    'sketches',
    'fabrics',
    'fittings',
    'quotations',
];

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidInteractionUuid(value?: string | null): boolean {
    return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function validateClientInteractionInput(input: {
    creationId: string;
    interactionType: PortalInteractionType;
    topic?: PortalInteractionTopic;
    message: string;
}): { valid: boolean; error: string | null } {
    if (!isValidInteractionUuid(input.creationId)) {
        return { valid: false, error: 'Creación inválida para registrar la interacción.' };
    }

    if (!VALID_PORTAL_INTERACTION_TYPES.includes(input.interactionType)) {
        return { valid: false, error: 'Tipo de interacción no permitido.' };
    }

    const topic = input.topic || 'general';
    if (!VALID_PORTAL_INTERACTION_TOPICS.includes(topic)) {
        return { valid: false, error: 'Tema de interacción no permitido.' };
    }

    const cleanMessage = (input.message || '').trim();
    if (cleanMessage.length < PORTAL_INTERACTION_MIN_CHARS) {
        return {
            valid: false,
            error: `Escribe al menos ${PORTAL_INTERACTION_MIN_CHARS} caracteres en tu mensaje.`,
        };
    }

    if (cleanMessage.length > PORTAL_INTERACTION_MAX_CHARS) {
        return {
            valid: false,
            error: `El mensaje no puede superar ${PORTAL_INTERACTION_MAX_CHARS} caracteres.`,
        };
    }

    return { valid: true, error: null };
}

export function formatPortalInteractionTypeLabel(type: PortalInteractionType): string {
    switch (type) {
        case 'sketch_approval':
            return 'Visto bueno a bocetos y concepto';
        case 'fabric_approval':
            return 'Visto bueno a selección textil';
        case 'quotation_approval':
            return 'Confirmación de cotización';
        case 'client_observation':
            return 'Observación de clienta';
        default:
            return 'Interacción de clienta';
    }
}

export function formatPortalInteractionTopicLabel(topic: PortalInteractionTopic): string {
    switch (topic) {
        case 'sketches':
            return 'Bocetos y Moodboard';
        case 'fabrics':
            return 'Telas y Materiales';
        case 'fittings':
            return 'Pruebas de Calce';
        case 'quotations':
            return 'Cotización y Presupuesto';
        default:
            return 'General de la Creación';
    }
}

function sanitizeInteractionRow(raw: any): PortalCreationInteractionView {
    const rawType = String(raw?.interaction_type || 'client_observation') as PortalInteractionType;
    const rawTopic = String(raw?.topic || 'general') as PortalInteractionTopic;
    const rawStatus = String(raw?.status || 'pending_review') as PortalInteractionStatus;

    return {
        id: String(raw?.id || ''),
        creation_id: String(raw?.creation_id || ''),
        interaction_type: VALID_PORTAL_INTERACTION_TYPES.includes(rawType)
            ? rawType
            : 'client_observation',
        topic: VALID_PORTAL_INTERACTION_TOPICS.includes(rawTopic) ? rawTopic : 'general',
        message: String(raw?.message || ''),
        status: rawStatus === 'acknowledged' ? 'acknowledged' : 'pending_review',
        designer_note: typeof raw?.designer_note === 'string' ? raw.designer_note : null,
        reviewed_at: typeof raw?.reviewed_at === 'string' ? raw.reviewed_at : null,
        created_at: String(raw?.created_at || ''),
    };
}

function isMissingRelationError(err: any): boolean {
    const code = String(err?.code || '');
    const msg = String(err?.message || '').toLowerCase();
    return code === 'PGRST205' || code === '42P01' || msg.includes('could not find the table');
}

/**
 * Lector curado para Clienta sobre `public.v_portal_creation_interactions`.
 */
export async function fetchPortalCreationInteractionsView(
    creationId: string,
    options?: PortalInteractionsServiceOptions,
): Promise<PortalViewReadResult<PortalCreationInteractionView[]>> {
    if (!isValidInteractionUuid(creationId)) {
        return {
            ok: false,
            status: 'error',
            data: [],
            environment: 'production',
            errorCode: '22023',
            errorMessage: 'Identificador de creación inválido.',
        };
    }

    const db = options?.dbClient || supabase;
    try {
        const { data, error } = await db
            .from('v_portal_creation_interactions')
            .select(
                'id, creation_id, interaction_type, topic, message, status, designer_note, reviewed_at, created_at',
            )
            .eq('creation_id', creationId)
            .order('created_at', { ascending: false });

        if (error) {
            const code = String(error.code || '');
            if (isMissingRelationError(error)) {
                return {
                    ok: false,
                    status: 'backend_unavailable',
                    data: [],
                    environment: 'demo_unavailable',
                    errorCode: code || 'PGRST205',
                    errorMessage: 'Módulo de interacciones aún pendiente de migración SQL.',
                };
            }
            if (code === '42501') {
                return {
                    ok: false,
                    status: 'unauthorized',
                    data: [],
                    environment: 'production',
                    errorCode: '42501',
                    errorMessage: 'Sin autorización para consultar interacciones.',
                };
            }
            return {
                ok: false,
                status: 'error',
                data: [],
                environment: 'production',
                errorCode: code || 'ERROR',
                errorMessage: error.message || 'Error al consultar interacciones.',
            };
        }

        const rows = Array.isArray(data) ? data.map(sanitizeInteractionRow) : [];
        return {
            ok: true,
            status: 'ok',
            data: rows,
            environment: 'production',
            errorCode: null,
            errorMessage: null,
        };
    } catch (err: any) {
        return {
            ok: false,
            status: 'error',
            data: [],
            environment: 'production',
            errorCode: 'NETWORK_ERROR',
            errorMessage: err?.message || 'Error de conexión consultando interacciones.',
        };
    }
}

/**
 * Envía una aprobación formal o una observación de la clienta vía RPC Zero Trust.
 */
export async function submitPortalClientInteraction(
    input: {
        creationId: string;
        interactionType: PortalInteractionType;
        topic?: PortalInteractionTopic;
        message: string;
    },
    options?: PortalInteractionsServiceOptions,
): Promise<{
    ok: boolean;
    data: PortalCreationInteractionView | null;
    error: string | null;
    errorCode?: string | null;
}> {
    const check = validateClientInteractionInput(input);
    if (!check.valid) {
        return { ok: false, data: null, error: check.error, errorCode: '22023' };
    }

    const db = options?.dbClient || supabase;
    try {
        const { data, error } = await db.rpc('submit_portal_client_interaction_m09', {
            p_creation_id: input.creationId,
            p_interaction_type: input.interactionType,
            p_topic: input.topic || 'general',
            p_message: input.message.trim(),
        });

        if (error) {
            const code = String(error.code || '');
            if (code === '42501') {
                return {
                    ok: false,
                    data: null,
                    error: 'Esta acción no está habilitada para tu cuenta en esta creación.',
                    errorCode: '42501',
                };
            }
            return {
                ok: false,
                data: null,
                error: error.message || 'No se pudo registrar tu interacción.',
                errorCode: code || 'RPC_ERROR',
            };
        }

        return {
            ok: true,
            data: data ? sanitizeInteractionRow(data) : null,
            error: null,
            errorCode: null,
        };
    } catch (err: any) {
        return {
            ok: false,
            data: null,
            error: err?.message || 'Error inesperado al enviar tu interacción.',
            errorCode: 'NETWORK_ERROR',
        };
    }
}

/**
 * Lectura para Diseñadora / Admin en DossierPortalTab sobre `client_portal_interactions`.
 */
export async function fetchClientInteractionsForDesigner(
    clientId: string,
    options?: PortalInteractionsServiceOptions,
): Promise<{
    data: DesignerPortalInteractionRecord[];
    error: string | null;
    pendingMigration: boolean;
}> {
    if (!isValidInteractionUuid(clientId)) {
        return { data: [], error: null, pendingMigration: false };
    }

    const db = options?.dbClient || supabase;
    try {
        const { data, error } = await db
            .from('client_portal_interactions')
            .select(
                'id, portal_access_id, client_id, creation_id, interaction_type, topic, message, status, designer_note, reviewed_at, created_at',
            )
            .eq('client_id', clientId)
            .order('created_at', { ascending: false })
            .limit(40);

        if (error) {
            if (isMissingRelationError(error)) {
                return { data: [], error: null, pendingMigration: true };
            }
            return {
                data: [],
                error: error.message || 'No fue posible cargar las interacciones de la clienta.',
                pendingMigration: false,
            };
        }

        const rows: DesignerPortalInteractionRecord[] = Array.isArray(data)
            ? data.map((row: any) => ({
                  ...sanitizeInteractionRow(row),
                  client_id: String(row?.client_id || ''),
                  portal_access_id: String(row?.portal_access_id || ''),
              }))
            : [];

        return { data: rows, error: null, pendingMigration: false };
    } catch (err: any) {
        return {
            data: [],
            error: err?.message || 'Error de conexión cargando interacciones.',
            pendingMigration: false,
        };
    }
}

/**
 * Acuse de recibo y respuesta editorial de Diseñadora / Admin vía RPC `acknowledge_portal_interaction_m09`.
 */
export async function acknowledgePortalInteraction(
    input: {
        interactionId: string;
        designerNote?: string | null;
    },
    options?: PortalInteractionsServiceOptions,
): Promise<{
    ok: boolean;
    error: string | null;
}> {
    if (!isValidInteractionUuid(input.interactionId)) {
        return { ok: false, error: 'Identificador de interacción inválido.' };
    }

    const cleanNote = (input.designerNote || '').trim();
    if (cleanNote.length > PORTAL_DESIGNER_NOTE_MAX_CHARS) {
        return {
            ok: false,
            error: `La nota de respuesta no puede superar ${PORTAL_DESIGNER_NOTE_MAX_CHARS} caracteres.`,
        };
    }

    const db = options?.dbClient || supabase;
    try {
        const { error } = await db.rpc('acknowledge_portal_interaction_m09', {
            p_interaction_id: input.interactionId,
            p_designer_note: cleanNote || null,
        });

        if (error) {
            return {
                ok: false,
                error: error.message || 'No se pudo acusar recibo de la interacción.',
            };
        }

        return { ok: true, error: null };
    } catch (err: any) {
        return {
            ok: false,
            error: err?.message || 'Error inesperado acusando recibo.',
        };
    }
}

/**
 * Consulta consolidada para Diseñadora / Admin de todas las interacciones P4
 * en portales privados de clientas (aprobaciones de bocetos y observaciones).
 */
export async function fetchAllPortalInteractionsForDesigner(
    options?: PortalInteractionsServiceOptions,
): Promise<{
    data: DesignerPortalInteractionRecord[];
    error: string | null;
    pendingMigration: boolean;
}> {
    const db = options?.dbClient || supabase;
    try {
        const { data, error } = await db
            .from('client_portal_interactions')
            .select(
                'id, portal_access_id, client_id, creation_id, interaction_type, topic, message, status, designer_note, reviewed_at, created_at',
            )
            .order('created_at', { ascending: false })
            .limit(100);

        if (error) {
            if (isMissingRelationError(error)) {
                return { data: [], error: null, pendingMigration: true };
            }
            return {
                data: [],
                error: error.message || 'No fue posible cargar la bandeja P4 del atelier.',
                pendingMigration: false,
            };
        }

        const rows: DesignerPortalInteractionRecord[] = Array.isArray(data)
            ? data.map((row: any) => ({
                  ...sanitizeInteractionRow(row),
                  client_id: String(row?.client_id || ''),
                  portal_access_id: String(row?.portal_access_id || ''),
              }))
            : [];

        return { data: rows, error: null, pendingMigration: false };
    } catch (err: any) {
        return {
            data: [],
            error: err?.message || 'Error de conexión cargando bandeja P4.',
            pendingMigration: false,
        };
    }
}
