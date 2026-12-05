// ==============================================================================
// ATELIER DIGITAL — SERVICIO DE PERFIL PROPIO (ETAPA 1B — DECISIÓN D5)
// Archivo: src/services/profileSelfService.ts
// ==============================================================================
// Permite exclusivamente actualizar los campos personales permitidos (full_name
// y phone) del usuario autenticado actual sobre public.profiles (respaldado por
// RLS auth.uid() = id y trigger enforce_no_role_escalation).
//
// DECISIÓN D5: NO implementa cambio de contraseña ni altera Auth/sesiones.
// ==============================================================================

import { supabase } from '../supabase';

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
