// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: ENVÍO DE ACTA DE ENTREGA CEREMONIAL (M06)
// Archivo: supabase/functions/send-delivery-certificate-email/index.ts
// ==============================================================================
// Envía el comprobante formal de Ceremonial de Entrega Final a la clienta
// usando el transporte SMTP Zimbra compartido.
// ==============================================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import {
    dispatchEmailByPurpose,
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
const PORTAL_LOGIN_URL = 'https://www.bykatherinecarroll.com/login';

const DEFAULT_CHECKLIST_LABELS: Record<string, string> = {
    calce_general: 'Calce y postura anatómica impecable comprobada en prueba final.',
    ruedo_bastilla: 'Bastilla y largo de ruedo nivelados con el calzado de ocasión.',
    cremallera_botones: 'Cierres, corchetes, botonadura y ojales verificados.',
    limpieza_planchado: 'Planchado sastre de alta costura y limpieza textil completada.',
    empaque_perchas: 'Empaque de autor, percha de madera y porta-trajes de protección.',
    accesorios_entregados: 'Accesorios de autor incluidos.',
    client_satisfaction_confirmed: 'Conformidad y satisfacción expresa confirmada por la clienta.',
};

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

function formatDateEs(value?: string | null): string {
    if (!value) return 'Fecha confirmada';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return value;
    return dt.toLocaleDateString('es-CO', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
    });
}

serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (req.method !== 'POST') {
        return jsonResponse({ success: false, error: 'Método no permitido.' }, 405);
    }

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
        const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
        const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';

        if (!supabaseUrl || !serviceRoleKey) {
            return jsonResponse(
                { success: false, error: 'Configuración de servidor incompleta.' },
                500
            );
        }

        const authHeader = req.headers.get('Authorization') || '';
        const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
        if (!jwt) {
            return jsonResponse({ success: false, error: 'Sesión no autorizada.' }, 401);
        }

        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });
        const supabaseAuth = createClient(supabaseUrl, anonKey || serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        const { data: userData, error: userErr } = await supabaseAuth.auth.getUser(jwt);
        if (userErr || !userData?.user) {
            return jsonResponse(
                { success: false, error: 'Token de sesión inválido o expirado.' },
                401
            );
        }

        const callerId = userData.user.id;
        const { data: profileRow, error: profileErr } = await supabaseAdmin
            .from('profiles')
            .select('role')
            .eq('id', callerId)
            .maybeSingle();

        if (profileErr || !profileRow || !['admin', 'designer'].includes(profileRow.role)) {
            return jsonResponse(
                {
                    success: false,
                    error: 'Acceso denegado: solo administración o diseñadora pueden enviar actas de entrega.',
                },
                403
            );
        }

        let body: { fitting_session_id?: string; recipient_email?: string } = {};
        try {
            body = await req.json();
        } catch {
            return jsonResponse({ success: false, error: 'Cuerpo JSON inválido.' }, 400);
        }

        const fittingSessionId = (body.fitting_session_id || '').trim();
        if (!UUID_REGEX.test(fittingSessionId)) {
            return jsonResponse({ success: false, error: 'ID de sesión de entrega inválido.' }, 400);
        }

        const { data: sessionRow, error: sessErr } = await supabaseAdmin
            .from('atelier_fitting_sessions')
            .select(
                'id, creation_id, title, delivery_confirmed_at, delivery_confirmed_by_name, delivery_notes, delivery_checklist'
            )
            .eq('id', fittingSessionId)
            .maybeSingle();

        if (sessErr || !sessionRow) {
            return jsonResponse({ success: false, error: 'Sesión de entrega no encontrada.' }, 404);
        }

        if (!sessionRow.delivery_confirmed_at) {
            return jsonResponse(
                { success: false, error: 'Esta sesión aún no tiene ceremonial de entrega confirmado.' },
                400
            );
        }

        const { data: creationRow } = await supabaseAdmin
            .from('creations')
            .select('id, name, occasion, client_id')
            .eq('id', sessionRow.creation_id)
            .maybeSingle();

        const { data: clientRow } = creationRow?.client_id
            ? await supabaseAdmin
                  .from('clients')
                  .select('id, full_name, email')
                  .eq('id', creationRow.client_id)
                  .maybeSingle()
            : { data: null };

        const recipientEmail = (
            (typeof body.recipient_email === 'string' && body.recipient_email.trim()) ||
            (clientRow?.email || '')
        )
            .trim()
            .toLowerCase();

        if (!recipientEmail || !EMAIL_REGEX.test(recipientEmail) || hasHeaderInjection(recipientEmail)) {
            return jsonResponse(
                {
                    success: false,
                    error: 'La clienta no tiene un correo electrónico válido registrado en su ficha.',
                },
                400
            );
        }

        const { data: settingsRow } = await supabaseAdmin
            .from('atelier_settings')
            .select('commercial_name, creative_director_name, delivery_checklist_template')
            .eq('id', 1)
            .maybeSingle();

        const atelierName = (
            settingsRow?.commercial_name || 'Atelier de Autor · By Katherine Carroll'
        ).trim();
        const directorName = (settingsRow?.creative_director_name || 'Katherine Carroll').trim();
        const clientName = (clientRow?.full_name || 'Estimada Clienta').trim();
        const creationName = (creationRow?.name || 'Pieza de Alta Costura').trim();
        const deliveredDateStr = formatDateEs(sessionRow.delivery_confirmed_at);
        const authorizedBy = (sessionRow.delivery_confirmed_by_name || directorName).trim();

        const templateItems = Array.isArray(settingsRow?.delivery_checklist_template)
            ? (settingsRow!.delivery_checklist_template as Array<{ key?: string; label?: string }>)
            : [];
        const labelMap: Record<string, string> = { ...DEFAULT_CHECKLIST_LABELS };
        for (const item of templateItems) {
            if (item?.key && item?.label) {
                labelMap[item.key] = item.label;
            }
        }

        const checklistObj = (sessionRow.delivery_checklist || {}) as Record<string, unknown>;
        const checkedLabels: string[] = [];
        for (const [k, v] of Object.entries(checklistObj)) {
            if (v === true && k !== 'notes') {
                checkedLabels.push(labelMap[k] || k);
            }
        }

        const checklistHtml =
            checkedLabels.length > 0
                ? checkedLabels
                      .map(
                          (lbl) =>
                              `<tr><td style="padding:7px 12px;border-bottom:1px solid #ECE2D4;font-size:13px;color:#2D2620;">✓ ${escapeHtml(lbl)}</td></tr>`
                      )
                      .join('')
                : `<tr><td style="padding:7px 12px;font-size:13px;color:#2D2620;">✓ Prenda verificada y entregada a entera satisfacción.</td></tr>`;

        const deliveryNotesHtml = sessionRow.delivery_notes
            ? `<div style="margin:16px 0;padding:12px 14px;background:#FCF9F3;border-left:3px solid #C5A880;font-size:12px;color:#4A4036;"><strong>Notas de Entrega:</strong><br/>${escapeHtml(String(sessionRow.delivery_notes)).replace(/\n/g, '<br/>')}</div>`
            : '';

        const subject = `Acta Formal de Entrega · ${creationName} — ${atelierName}`;
        const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background-color:#F5EFE6;font-family:Georgia,'Times New Roman',serif;color:#171411;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;margin:0 auto;background:#FFFFFF;border:1px solid #E5D6BF;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#161310;padding:28px 32px;border-bottom:2px solid #C5A880;">
        <div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:2px;color:#C5A880;font-weight:700;text-transform:uppercase;">
          ${escapeHtml(atelierName)}
        </div>
        <h1 style="margin:8px 0 4px 0;font-size:23px;color:#FAF6F0;font-weight:600;">
          Acta Oficial de Entrega Final
        </h1>
        <div style="font-family:Arial,sans-serif;font-size:13px;color:#D7C7B2;">
          ${escapeHtml(creationName)}
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:28px 32px;font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#2D2620;">
        <p style="margin-top:0;">Hola <strong>${escapeHtml(clientName)}</strong>,</p>
        <p>Confirmamos formalmente la entrega de tu pieza de alta costura <strong>${escapeHtml(creationName)}</strong> realizada el <strong>${escapeHtml(deliveredDateStr)}</strong>.</p>
        <table width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;background:#FAF7F2;border:1px solid #E6D9C8;border-radius:8px;">
          <tr>
            <td style="padding:10px 14px;background:#161310;color:#E5C99B;font-size:11px;font-weight:700;letter-spacing:1px;">
              VERIFICACIÓN DE ENTREGA Y CALCE
            </td>
          </tr>
          ${checklistHtml}
        </table>
        ${deliveryNotesHtml}
        <p style="font-size:13px;color:#5A4F45;">
          <strong>Autorizado por:</strong> ${escapeHtml(authorizedBy)}<br/>
          <strong>Fecha de cierre ceremonial:</strong> ${escapeHtml(deliveredDateStr)}
        </p>
        <div style="text-align:center;margin:24px 0 12px 0;">
          <a href="${PORTAL_LOGIN_URL}" style="display:inline-block;background:#161310;color:#F5E7CE;text-decoration:none;font-weight:700;font-size:13px;padding:12px 24px;border-radius:6px;border:1px solid #C5A880;">
            Consultar mi Portal Privado →
          </a>
        </div>
        <p style="font-size:12px;color:#7A6E62;margin-top:22px;border-top:1px solid #EDE6DB;padding-top:14px;">
          Gracias por confiar tu estilo a nuestra casa,<br/><strong>${escapeHtml(directorName)}</strong> · ${escapeHtml(atelierName)}
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

        const text = [
            `${atelierName} — Acta Oficial de Entrega Final`,
            `Clienta: ${clientName}`,
            `Creación: ${creationName}`,
            `Fecha de entrega: ${deliveredDateStr}`,
            `Autorizado por: ${authorizedBy}`,
            ...checkedLabels.map((l) => `✓ ${l}`),
            ...(sessionRow.delivery_notes ? [`Notas: ${sessionRow.delivery_notes}`] : []),
            `Portal Privado: ${PORTAL_LOGIN_URL}`,
        ].join('\n');

        const dispatchResult = await dispatchEmailByPurpose({
            purpose: 'commercial_quotes',
            moduleOrigin: 'M03',
            trigger: 'manual',
            recipientEmail,
            subject,
            html,
            text,
            supabaseAdmin,
        });

        if (!dispatchResult.sent) {
            const friendlyError =
                dispatchResult.reason === 'account_inactive' ||
                dispatchResult.reason === 'account_not_found' ||
                dispatchResult.reason === 'missing_credentials'
                    ? 'La cuenta SMTP «Cotizaciones Comerciales (M03)» aún no está activa o configurada en Panel Admin → Comunicaciones & Correo.'
                    : dispatchResult.error ||
                      'No fue posible despachar el acta de entrega por correo.';

            return jsonResponse(
                {
                    success: false,
                    code: dispatchResult.reason || 'smtp_dispatch_failed',
                    error: friendlyError,
                },
                dispatchResult.reason === 'm03_dispatch_disabled' ? 403 : 422
            );
        }

        return jsonResponse({
            success: true,
            recipient_email: recipientEmail,
            log_id: dispatchResult.logId,
            message: `Acta de Entrega enviada por correo a ${recipientEmail}.`,
        });
    } catch (unexpectedErr) {
        const msg =
            unexpectedErr instanceof Error
                ? unexpectedErr.message
                : 'Error inesperado al enviar el acta de entrega.';
        return jsonResponse({ success: false, error: msg }, 500);
    }
});
