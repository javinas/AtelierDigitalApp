// ==============================================================================
// ATELIER DIGITAL — SERVICIO DE PERFIL PROPIO Y CONTRASEÑA EN SESIÓN (ETAPA 1B + 2C)
// Archivo: src/services/profileSelfService.ts
// ==============================================================================
// - Actualización de campos personales permitidos (full_name y phone) sobre
//   public.profiles (RLS auth.uid() = id + enforce_no_role_escalation).
// - Etapa 2C (C4): Cambio de contraseña autenticado en sesión con verificación
//   previa de contraseña actual mediante cliente Supabase efímero en memoria
//   (persistSession: false), sin alterar AuthContext ni flujos de recuperación.
// ==============================================================================

import { createClient } from '@supabase/supabase-js';
import { supabase } from '../supabase';

export const PASSWORD_MIN_LENGTH = 8;

export interface PasswordChangeInput {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
}

export interface PasswordChangeValidationResult {
    isValid: boolean;
    errors: Record<string, string>;
}

export interface PasswordChangeServiceOptions {
    dbClient?: any;
    verifierClient?: any;
}

export interface SelfProfileUpdateInput {
    full_name: string;
    phone?: string | null;
}

export interface SelfProfileValidationResult {
    isValid: boolean;
    errors: Record<string, string>;
}

export interface ProfileSelfServiceOptions {
    dbClient?: any;
}

const LINE_BREAK_REGEX = /[\r\n]/;

export function validateSelfProfileInput(
    input: SelfProfileUpdateInput,
): SelfProfileValidationResult {
    const errors: Record<string, string> = {};
    const fullName = (input.full_name || '').trim();
    const phone = (input.phone || '').trim();

    if (!fullName) {
        errors.full_name = 'El nombre completo es obligatorio.';
    } else if (fullName.length < 2 || fullName.length > 120 || LINE_BREAK_REGEX.test(fullName)) {
        errors.full_name = 'Ingresa un nombre válido (2 a 120 caracteres).';
    }

    if (phone && (phone.length < 7 || phone.length > 30 || LINE_BREAK_REGEX.test(phone))) {
        errors.phone = 'Ingresa un teléfono válido (7 a 30 caracteres).';
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
    };
}

/**
 * Actualiza únicamente full_name y phone del usuario autenticado actual.
 * Nunca acepta targetUserId, role ni email (imposibilita editar perfiles de
 * terceros incluso si un cliente llamara mal el servicio).
 */
export async function updateMyProfile(
    input: SelfProfileUpdateInput,
    options?: ProfileSelfServiceOptions,
): Promise<{
    success: boolean;
    data?: { id: string; full_name: string; phone: string | null };
    error: string | null;
}> {
    const validation = validateSelfProfileInput(input);
    if (!validation.isValid) {
        return {
            success: false,
            error: Object.values(validation.errors)[0],
        };
    }

    const client = options?.dbClient || supabase;

    try {
        const { data: authData, error: authErr } = await client.auth.getUser();
        if (authErr || !authData?.user?.id) {
            return {
                success: false,
                error: 'Sesión no válida o expirada. Inicia sesión nuevamente.',
            };
        }

        const currentUserId = authData.user.id;
        const cleanFullName = input.full_name.trim();
        const cleanPhone = (input.phone || '').trim() || null;

        const { data, error } = await client
            .from('profiles')
            .update({
                full_name: cleanFullName,
                phone: cleanPhone,
            })
            .eq('id', currentUserId)
            .select('id, full_name, phone')
            .single();

        if (error) {
            return {
                success: false,
                error: `No se pudo actualizar tu perfil: ${error.message}`,
            };
        }

        return {
            success: true,
            data: data as { id: string; full_name: string; phone: string | null },
            error: null,
        };
    } catch (err: any) {
        return {
            success: false,
            error: err?.message || 'Error inesperado actualizando tu perfil.',
        };
    }
}

export function validatePasswordChangeInput(
    input: PasswordChangeInput,
): PasswordChangeValidationResult {
    const errors: Record<string, string> = {};
    const current = input.currentPassword || '';
    const next = input.newPassword || '';
    const confirm = input.confirmPassword || '';

    if (!current.trim()) {
        errors.currentPassword = 'Ingresa tu contraseña actual.';
    }

    if (!next) {
        errors.newPassword = 'Ingresa la nueva contraseña.';
    } else if (LINE_BREAK_REGEX.test(next) || next.trim().length === 0) {
        errors.newPassword = 'La nueva contraseña contiene caracteres no válidos.';
    } else if (next.length < PASSWORD_MIN_LENGTH) {
        errors.newPassword = `La nueva contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
    } else if (next.length > 128) {
        errors.newPassword = 'La nueva contraseña no puede superar 128 caracteres.';
    } else if (current && next === current) {
        errors.newPassword = 'La nueva contraseña debe ser diferente a la contraseña actual.';
    }

    if (!confirm) {
        errors.confirmPassword = 'Confirma tu nueva contraseña.';
    } else if (next && confirm !== next) {
        errors.confirmPassword = 'La confirmación no coincide con la nueva contraseña.';
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
    };
}

function translatePasswordUpdateError(rawMessage: string): string {
    const msg = (rawMessage || '').toLowerCase();
    if (msg.includes('invalid login credentials')) {
        return 'La contraseña actual es incorrecta.';
    }
    if (msg.includes('different from the old password') || msg.includes('same password')) {
        return 'La nueva contraseña debe ser diferente a la actual.';
    }
    if (msg.includes('at least') || msg.includes('weak') || msg.includes('short')) {
        return `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
    }
    if (msg.includes('rate limit') || msg.includes('too many requests')) {
        return 'Demasiados intentos en poco tiempo. Espera unos minutos e inténtalo de nuevo.';
    }
    return rawMessage || 'No se pudo actualizar la contraseña.';
}

function createEphemeralVerifierClient() {
    const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!supabaseUrl || !supabaseKey) {
        throw new Error('Configuración de autenticación incompleta en este entorno.');
    }
    return createClient(supabaseUrl, supabaseKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
        },
    });
}

/**
 * Etapa 2C (C4): Cambia la contraseña del usuario autenticado verificando primero
 * la contraseña actual en un cliente Supabase efímero sin persistencia, para nunca
 * corromper ni cerrar la sesión activa si el usuario ingresa una clave errónea.
 */
export async function changeMyPassword(
    input: PasswordChangeInput,
    options?: PasswordChangeServiceOptions,
): Promise<{
    success: boolean;
    error: string | null;
}> {
    const validation = validatePasswordChangeInput(input);
    if (!validation.isValid) {
        return {
            success: false,
            error: Object.values(validation.errors)[0],
        };
    }

    const client = options?.dbClient || supabase;

    try {
        const { data: authData, error: authErr } = await client.auth.getUser();
        const userEmail = authData?.user?.email;
        if (authErr || !authData?.user?.id || !userEmail) {
            return {
                success: false,
                error: 'Sesión no válida o expirada. Inicia sesión nuevamente.',
            };
        }

        const verifier = options?.verifierClient || createEphemeralVerifierClient();
        const { error: verifyErr } = await verifier.auth.signInWithPassword({
            email: userEmail,
            password: input.currentPassword,
        });

        if (verifyErr) {
            return {
                success: false,
                error: translatePasswordUpdateError(verifyErr.message || 'Invalid login credentials'),
            };
        }

        const { error: updateErr } = await client.auth.updateUser({
            password: input.newPassword,
        });

        if (updateErr) {
            return {
                success: false,
                error: translatePasswordUpdateError(updateErr.message || ''),
            };
        }

        return {
            success: true,
            error: null,
        };
    } catch (err: any) {
        return {
            success: false,
            error: translatePasswordUpdateError(err?.message || 'Error inesperado al cambiar la contraseña.'),
        };
    }
}
