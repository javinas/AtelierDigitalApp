// ==============================================================================
// ATELIER DIGITAL — SERVICIO: BANDEJA DE SOLICITUDES & REGISTROS PENDIENTES (M09)
// Archivo: src/services/registrationReviewService.ts
// ==============================================================================
// Gestiona la notificación al atelier tras auto-registro y las acciones de
// revisión (vincular a clienta existente, crear ficha M01 y aprobar, archivar
// o restaurar) mediante Edge Functions autenticadas.
// ==============================================================================

import { supabase } from '../supabase';

export type RegistrationReviewStatus = 'pending' | 'approved' | 'rejected';

export interface RegistrationMatchingClient {
    id: string;
    full_name: string;
    email: string | null;
    phone: string | null;
    city: string | null;
    status: string;
}

export interface RegistrationReviewItem {
    auth_user_id: string;
    full_name: string;
    email: string;
    phone_contact: string | null;
    created_at: string;
    email_confirmed_at: string | null;
    has_required_consents: boolean;
    marketing_opt_in: boolean;
    status: RegistrationReviewStatus;
    portal_access_status: string | null;
    linked_client_id: string | null;
    linked_client_name: string | null;
    matching_client: RegistrationMatchingClient | null;
    review_notes: string | null;
    atelier_notified_at: string | null;
    welcome_email_sent_at: string | null;
    reviewed_at: string | null;
}

export interface RegistrationReviewCounts {
    pending: number;
    approved: number;
    rejected: number;
}

export interface RegistrationReviewListResult {
    success: boolean;
    items: RegistrationReviewItem[];
    counts: RegistrationReviewCounts;
    error?: string;
}

export interface RegistrationActionResult {
    success: boolean;
    client_id?: string;
    portal_access_status?: string;
    welcome_email_sent?: boolean;
    welcome_email_error?: string | null;
    message?: string;
    error?: string;
}

async function extractEdgeError(error: unknown): Promise<string | null> {
    if (!error || typeof error !== 'object') return null;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
        try {
            const cloned = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
            const parsed = (await cloned.json()) as { error?: string; message?: string };
            const serverMsg = (parsed?.error || parsed?.message || '').trim();
            if (serverMsg) return serverMsg;
        } catch {
            // Intentar como texto
        }
        try {
            const clonedText = typeof ctx.clone === 'function' ? ctx.clone() : ctx;
            const txt = (await clonedText.text()).trim();
            if (txt) return txt.slice(0, 260);
        } catch {
            // Fallback al mensaje base
        }
    }
    const msg = (error as { message?: string }).message;
    return msg ? msg.trim() : null;
}

/**
 * Notifica al atelier tras completar un auto-registro público (/register).
 * Tolerante a fallos: nunca interrumpe el registro si el correo no se despacha.
 */
export async function notifyNewClientRegistration(params: {
    userId?: string | null;
    email: string;
    fullName: string;
    phone?: string;
}): Promise<void> {
    if (!params.userId) return;
    try {
        await supabase.functions.invoke('notify-new-client-registration', {
            body: {
                user_id: params.userId,
                email: params.email.trim(),
                full_name: params.fullName.trim(),
                phone: params.phone?.trim() || undefined,
            },
        });
    } catch {
        // Silencioso para no afectar experiencia de registro de la clienta
    }
}

export async function fetchRegistrationReviews(): Promise<RegistrationReviewListResult> {
    try {
        const { data, error } = await supabase.functions.invoke('manage-client-registration', {
            body: { action: 'list' },
        });
        if (error) {
            const detail = await extractEdgeError(error);
            return {
                success: false,
                items: [],
                counts: { pending: 0, approved: 0, rejected: 0 },
                error: detail || 'No fue posible consultar las solicitudes de registro.',
            };
        }
        const parsed = (data || {}) as RegistrationReviewListResult;
        if (!parsed.success) {
            return {
                success: false,
                items: [],
                counts: { pending: 0, approved: 0, rejected: 0 },
                error: parsed.error || 'No fue posible cargar la bandeja de solicitudes.',
            };
        }
        return {
            success: true,
            items: Array.isArray(parsed.items) ? parsed.items : [],
            counts: parsed.counts || { pending: 0, approved: 0, rejected: 0 },
        };
    } catch (err) {
        return {
            success: false,
            items: [],
            counts: { pending: 0, approved: 0, rejected: 0 },
            error:
                err instanceof Error
                    ? err.message
                    : 'Error de conexión al consultar solicitudes pendientes.',
        };
    }
}

export async function approveRegistrationLinkExisting(params: {
    authUserId: string;
    clientId: string;
    sendWelcomeEmail?: boolean;
    reviewNotes?: string;
}): Promise<RegistrationActionResult> {
    try {
        const { data, error } = await supabase.functions.invoke('manage-client-registration', {
            body: {
                action: 'approve_existing',
                auth_user_id: params.authUserId,
                client_id: params.clientId,
                send_welcome_email: params.sendWelcomeEmail !== false,
                review_notes: params.reviewNotes?.trim() || undefined,
            },
        });
        if (error) {
            return {
                success: false,
                error: (await extractEdgeError(error)) || 'No se pudo aprobar y vincular la cuenta.',
            };
        }
        const parsed = (data || {}) as RegistrationActionResult;
        if (!parsed.success) {
            return {
                success: false,
                error: parsed.error || 'No se pudo aprobar y vincular la cuenta.',
            };
        }
        return parsed;
    } catch (err) {
        return {
            success: false,
            error: err instanceof Error ? err.message : 'Error inesperado al vincular la cuenta.',
        };
    }
}

export async function approveRegistrationCreateClient(params: {
    authUserId: string;
    fullName: string;
    phone?: string;
    city?: string;
    sendWelcomeEmail?: boolean;
    reviewNotes?: string;
}): Promise<RegistrationActionResult> {
    try {
        const { data, error } = await supabase.functions.invoke('manage-client-registration', {
            body: {
                action: 'approve_create_client',
                auth_user_id: params.authUserId,
                full_name: params.fullName.trim(),
                phone: params.phone?.trim() || undefined,
                city: params.city?.trim() || undefined,
                send_welcome_email: params.sendWelcomeEmail !== false,
                review_notes: params.reviewNotes?.trim() || undefined,
            },
        });
        if (error) {
            return {
                success: false,
                error: (await extractEdgeError(error)) || 'No se pudo crear la ficha y aprobar.',
            };
        }
        const parsed = (data || {}) as RegistrationActionResult;
        if (!parsed.success) {
            return {
                success: false,
                error: parsed.error || 'No se pudo crear la ficha y aprobar.',
            };
        }
        return parsed;
    } catch (err) {
        return {
            success: false,
            error: err instanceof Error ? err.message : 'Error inesperado al crear ficha y aprobar.',
        };
    }
}

export async function rejectRegistrationRequest(params: {
    authUserId: string;
    reviewNotes?: string;
}): Promise<RegistrationActionResult> {
    try {
        const { data, error } = await supabase.functions.invoke('manage-client-registration', {
            body: {
                action: 'reject',
                auth_user_id: params.authUserId,
                review_notes: params.reviewNotes?.trim() || undefined,
            },
        });
        if (error) {
            return {
                success: false,
                error: (await extractEdgeError(error)) || 'No se pudo archivar la solicitud.',
            };
        }
        const parsed = (data || {}) as RegistrationActionResult;
        return parsed.success
            ? parsed
            : { success: false, error: parsed.error || 'No se pudo archivar la solicitud.' };
    } catch (err) {
        return {
            success: false,
            error: err instanceof Error ? err.message : 'Error inesperado al archivar la solicitud.',
        };
    }
}

export async function restoreRegistrationRequest(params: {
    authUserId: string;
}): Promise<RegistrationActionResult> {
    try {
        const { data, error } = await supabase.functions.invoke('manage-client-registration', {
            body: {
                action: 'restore',
                auth_user_id: params.authUserId,
            },
        });
        if (error) {
            return {
                success: false,
                error: (await extractEdgeError(error)) || 'No se pudo restaurar la solicitud.',
            };
        }
        const parsed = (data || {}) as RegistrationActionResult;
        return parsed.success
            ? parsed
            : { success: false, error: parsed.error || 'No se pudo restaurar la solicitud.' };
    } catch (err) {
        return {
            success: false,
            error: err instanceof Error ? err.message : 'Error inesperado al restaurar la solicitud.',
        };
    }
}
