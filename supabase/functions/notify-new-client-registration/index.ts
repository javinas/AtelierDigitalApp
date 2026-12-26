// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: AVISO DE NUEVO REGISTRO PÚBLICO (M09)
// Archivo: supabase/functions/notify-new-client-registration/index.ts
// ==============================================================================
// Registra la solicitud pendiente en public.client_registration_reviews y envía
// una notificación por SMTP Zimbra al atelier cuando una nueva clienta crea
// cuenta desde la landing pública (/register).
// Validación anti-abuso en servidor: confirma que user_id existe en auth.users,
// que su correo coincide, que es rol 'client' recién creado (<= 15 min) y que
// no se haya notificado previamente (idempotencia 1 correo por cuenta).
// ==============================================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import {
    dispatchEmailByPurpose,
    extractEmailAddress,
    hasHeaderInjection,
} from '../_shared/emailDispatcher.ts';

const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers':
        'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RECENT_WINDOW_MS = 15 * 60_000;
const INBOX_URL =
    'https://www.bykatherinecarroll.com/clients?tab=pending_registrations';

function jsonResponse(data: unknown, status = 200): Response {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
        },
    });
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatBogotaDateTimeEs(isoString: string): string {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return isoString;
    try {
        return dt.toLocaleString('es-CO', {
            timeZone: 'America/Bogota',
            day: '2-digit',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        });
    } catch {
        return isoString;
    }
}

serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (req.method !== 'POST') {
        return jsonResponse({ notified: false, error: 'Método no permitido.' }, 405);
    }

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
        const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

        if (!supabaseUrl || !serviceRoleKey) {
            return jsonResponse({ notified: false, reason: 'server_not_configured' }, 200);
        }

        let body: {
            user_id?: string;
            email?: string;
            full_name?: string;
            phone?: string;
        } = {};
        try {
            body = await req.json();
        } catch {
            return jsonResponse({ notified: false, error: 'Cuerpo JSON inválido.' }, 400);
        }

        const userId = (body.user_id || '').trim();
        const email = (body.email || '').trim().toLowerCase();
        const rawPhone = (body.phone || '').replace(/[\r\n]/g, ' ').trim().slice(0, 40);

        if (!UUID_REGEX.test(userId) || !EMAIL_REGEX.test(email) || hasHeaderInjection(email)) {
            return jsonResponse({ notified: false, reason: 'invalid_payload' }, 400);
        }

        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        const { data: userLookup, error: userErr } =
            await supabaseAdmin.auth.admin.getUserById(userId);
        const authUser = userLookup?.user;
        if (userErr || !authUser) {
            return jsonResponse({ notified: false, reason: 'user_not_found' }, 200);
        }

        if ((authUser.email || '').trim().toLowerCase() !== email) {
            return jsonResponse({ notified: false, reason: 'email_mismatch' }, 200);
        }

        const createdMs = new Date(authUser.created_at).getTime();
        if (Number.isNaN(createdMs) || Date.now() - createdMs > RECENT_WINDOW_MS) {
            return jsonResponse({ notified: false, reason: 'registration_window_expired' }, 200);
        }

        const { data: profileRow } = await supabaseAdmin
            .from('profiles')
            .select('id, role, full_name')
            .eq('id', userId)
            .maybeSingle();

        if (profileRow && profileRow.role !== 'client') {
            return jsonResponse({ notified: false, reason: 'non_client_role' }, 200);
        }

        const { data: existingReview } = await supabaseAdmin
            .from('client_registration_reviews')
            .select('auth_user_id, atelier_notified_at')
            .eq('auth_user_id', userId)
            .maybeSingle();

        if (existingReview?.atelier_notified_at) {
            return jsonResponse({ notified: false, reason: 'already_notified' }, 200);
        }

        await supabaseAdmin.from('client_registration_reviews').upsert(
            {
                auth_user_id: userId,
                status: 'pending',
                phone_contact: rawPhone || null,
            },
            { onConflict: 'auth_user_id' }
        );

        const { data: settingsRow } = await supabaseAdmin
            .from('atelier_settings')
            .select('commercial_name, contact_email')
            .eq('id', 1)
            .maybeSingle();

        const { data: designerRows } = await supabaseAdmin
            .from('profiles')
            .select('email')
            .eq('role', 'designer')
            .order('created_at', { ascending: true })
            .limit(3);

        const settingsEmail = extractEmailAddress(settingsRow?.contact_email || '');
        const designerEmail = Array.isArray(designerRows)
            ? designerRows
                  .map((r) => extractEmailAddress(String(r?.email || '')))
                  .find((e): e is string => Boolean(e)) || null
            : null;
        const atelierRecipient =
            settingsEmail || designerEmail || 'notificaciones@bykatherinecarroll.com';

        const atelierName = (
            settingsRow?.commercial_name || 'Atelier de Autor · By Katherine Carroll'
        ).trim();

        const resolvedName = (
            body.full_name ||
            profileRow?.full_name ||
            (authUser.user_metadata?.full_name as string | undefined) ||
            email.split('@')[0]
        )
            .replace(/[\r\n]/g, ' ')
            .trim();

        const registeredDateEs = formatBogotaDateTimeEs(authUser.created_at);
        const subject = `Nuevo Registro Pendiente de Aprobación · ${resolvedName} — Atelier Digital`;

        const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background-color:#F5EFE6;font-family:Georgia,'Times New Roman',serif;color:#171411;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E5D6BF;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#161310;padding:24px 28px;border-bottom:2px solid #C5A880;">
        <div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:2px;color:#C5A880;font-weight:700;text-transform:uppercase;">
          ${escapeHtml(atelierName)} · SEGURIDAD M09
        </div>
        <h1 style="margin:8px 0 4px 0;font-size:21px;color:#FAF6F0;font-weight:600;">
          Nuevo Registro Pendiente de Aprobación
        </h1>
        <div style="font-family:Arial,sans-serif;font-size:13px;color:#D7C7B2;">
          Una persona creó cuenta desde la landing pública y permanece bloqueada hasta tu autorización.
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#2D2620;">
        <table width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 18px 0;background:#FAF7F2;border:1px solid #E6D9C8;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;width:36%;color:#5A4F45;"><strong>Nombre</strong></td>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;color:#171411;">${escapeHtml(resolvedName)}</td>
          </tr>
          <tr>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;color:#5A4F45;"><strong>Correo</strong></td>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;color:#171411;">${escapeHtml(email)}</td>
          </tr>
          <tr>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;color:#5A4F45;"><strong>Teléfono / WhatsApp</strong></td>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;color:#171411;">${escapeHtml(rawPhone || 'No registrado')}</td>
          </tr>
          <tr>
            <td style="padding:9px 14px;color:#5A4F45;"><strong>Fecha de registro</strong></td>
            <td style="padding:9px 14px;color:#171411;">${escapeHtml(registeredDateEs)} (Colombia)</td>
          </tr>
        </table>
        <p style="font-size:13px;color:#5A4F45;">
          Bajo el modelo <strong>Zero Trust (Doble Candado M09)</strong>, esta cuenta no puede ver datos internos ni expedientes hasta que apruebes su ingreso desde la bandeja de <strong>Clientas → Solicitudes Pendientes</strong>.
        </p>
        <div style="text-align:center;margin:22px 0 10px 0;">
          <a href="${INBOX_URL}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#161310;color:#F5E7CE;text-decoration:none;font-weight:700;font-size:13px;padding:12px 24px;border-radius:8px;border:1px solid #C5A880;">
            Revisar Solicitudes Pendientes →
          </a>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;

        const text = [
            `${atelierName} — Nuevo Registro Pendiente de Aprobación`,
            `Nombre: ${resolvedName}`,
            `Correo: ${email}`,
            `Teléfono / WhatsApp: ${rawPhone || 'No registrado'}`,
            `Fecha: ${registeredDateEs} (Colombia)`,
            '',
            'La cuenta permanece bloqueada bajo Zero Trust M09 hasta su aprobación.',
            `Revisar bandeja: ${INBOX_URL}`,
        ].join('\n');

        const dispatchResult = await dispatchEmailByPurpose({
            purpose: 'portal_invitations',
            moduleOrigin: 'M09',
            trigger: 'manual',
            recipientEmail: atelierRecipient,
            subject,
            html,
            text,
            dedupeKey: `new_client_reg_${userId}`,
            supabaseAdmin,
        });

        if (dispatchResult.sent) {
            await supabaseAdmin
                .from('client_registration_reviews')
                .update({ atelier_notified_at: new Date().toISOString() })
                .eq('auth_user_id', userId);
        }

        return jsonResponse({
            notified: dispatchResult.sent,
            reason: dispatchResult.reason || null,
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error inesperado';
        return jsonResponse({ notified: false, reason: 'unexpected_error', detail: msg }, 200);
    }
});
