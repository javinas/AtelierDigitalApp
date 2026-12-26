// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: CONSULTAS PÚBLICAS (/contacto · PROPUESTA E)
// Archivo: supabase/functions/send-contact-inquiry-email/index.ts
// ==============================================================================
// Persiste consultas públicas en public.contact_inquiries y despacha aviso por
// SMTP Zimbra corporativo (purpose: 'contact_support', moduleOrigin: 'contact')
// al buzón oficial del atelier, más acuse opcional a la clienta.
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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

function buildFolio(): string {
    const now = new Date();
    const y = now.getUTCFullYear().toString().slice(-2);
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    const rnd = Math.floor(1000 + Math.random() * 9000);
    return `CON-${y}${m}${d}-${rnd}`;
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

        if (!supabaseUrl || !serviceRoleKey) {
            return jsonResponse(
                { success: false, error: 'Servicio de servidor no configurado.' },
                500,
            );
        }

        let body: {
            nombre?: string;
            email?: string;
            telefono?: string;
            servicioId?: string;
            servicioNombre?: string;
            descripcion?: string;
            privacyAccepted?: boolean;
            marketingOptIn?: boolean;
            website?: string;
        } = {};

        try {
            body = await req.json();
        } catch {
            return jsonResponse({ success: false, error: 'Cuerpo JSON inválido.' }, 400);
        }

        // Honeypot silencioso anti-bots
        if (typeof body.website === 'string' && body.website.trim().length > 0) {
            return jsonResponse({
                success: true,
                folio: 'CON-VERIFIED',
                emailSent: false,
                emailReason: 'filtered',
            });
        }

        const nombre = (body.nombre || '').replace(/[\r\n]/g, ' ').trim().slice(0, 140);
        const email = (body.email || '').trim().toLowerCase();
        const telefono = (body.telefono || '').replace(/[\r\n]/g, ' ').trim().slice(0, 40);
        const servicioId = (body.servicioId || 'general')
            .replace(/[\r\n]/g, '')
            .trim()
            .slice(0, 80);
        const servicioNombre = (body.servicioNombre || servicioId)
            .replace(/[\r\n]/g, ' ')
            .trim()
            .slice(0, 160);
        const descripcion = (body.descripcion || '').trim().slice(0, 3000);

        if (!nombre || nombre.length < 2) {
            return jsonResponse({ success: false, error: 'Nombre requerido.' }, 400);
        }
        if (!EMAIL_REGEX.test(email) || hasHeaderInjection(email)) {
            return jsonResponse({ success: false, error: 'Correo electrónico inválido.' }, 400);
        }
        if (!descripcion || descripcion.length < 10) {
            return jsonResponse(
                { success: false, error: 'La descripción debe tener al menos 10 caracteres.' },
                400,
            );
        }
        if (body.privacyAccepted !== true) {
            return jsonResponse(
                { success: false, error: 'Se requiere aceptación de Política de Privacidad.' },
                400,
            );
        }

        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        const folio = buildFolio();
        const marketingOptIn = body.marketingOptIn === true;
        const nowIso = new Date().toISOString();

        const { data: insertedRow, error: insertErr } = await supabaseAdmin
            .from('contact_inquiries')
            .insert({
                folio,
                full_name: nombre,
                email,
                phone: telefono || null,
                service_id: servicioId,
                service_title: servicioNombre,
                message: descripcion,
                privacy_accepted: true,
                marketing_email_opt_in: marketingOptIn,
                marketing_opt_in_at: marketingOptIn ? nowIso : null,
                marketing_opt_in_source: marketingOptIn ? 'contact_form' : null,
                email_dispatched: false,
                email_status: 'queued',
            })
            .select('id, folio')
            .single();

        if (insertErr) {
            console.warn('[send-contact-inquiry-email] Error insertando consulta:', insertErr.code);
        }

        // Si autorizó expresamente comunicaciones comerciales (Ley 1581 & Ley 2300),
        // registrar evidencia auditable en marketing_email_preferences sin bloquear el formulario.
        if (marketingOptIn) {
            try {
                await supabaseAdmin.from('marketing_email_preferences').upsert(
                    {
                        email,
                        email_normalized: email,
                        full_name: nombre,
                        audience_type: 'lead',
                        status: 'subscribed',
                        allow_events_news: true,
                        allow_promotions: true,
                        opt_in_source: 'contact_form',
                        opt_in_evidence: `Casilla opcional marcada voluntariamente en /contacto (Folio ${folio})`,
                        opt_in_at: nowIso,
                        unsubscribed_at: null,
                        updated_at: nowIso,
                    },
                    { onConflict: 'email_normalized' },
                );
            } catch (prefErr) {
                console.warn('[send-contact-inquiry-email] Error registrando opt-in marketing:', prefErr);
            }
        }

        const { data: settingsRow } = await supabaseAdmin
            .from('atelier_settings')
            .select('commercial_name, contact_email')
            .eq('id', 1)
            .maybeSingle();

        const atelierName = (
            settingsRow?.commercial_name || 'Atelier de Autor · By Katherine Carroll'
        ).trim();
        const atelierRecipient =
            extractEmailAddress(settingsRow?.contact_email || '') || 'notificaciones@bykatherinecarroll.com';

        const subject = `Nueva Consulta Web (${folio}) · ${nombre} — ${servicioNombre}`;

        const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background-color:#F5EFE6;font-family:Georgia,'Times New Roman',serif;color:#171411;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E5D6BF;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#161310;padding:22px 26px;border-bottom:2px solid #C5A880;">
        <div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:2px;color:#C5A880;font-weight:700;text-transform:uppercase;">
          ${escapeHtml(atelierName)} · CONSULTA DESDE LANDING
        </div>
        <h1 style="margin:8px 0 4px 0;font-size:20px;color:#FAF6F0;font-weight:600;">
          Nueva Solicitud de Asesoría · ${escapeHtml(folio)}
        </h1>
      </td>
    </tr>
    <tr>
      <td style="padding:22px 26px;font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#2D2620;">
        <table width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px 0;background:#FAF7F2;border:1px solid #E6D9C8;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;width:36%;color:#5A4F45;"><strong>Nombre</strong></td>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;color:#171411;">${escapeHtml(nombre)}</td>
          </tr>
          <tr>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;color:#5A4F45;"><strong>Correo</strong></td>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;color:#171411;">${escapeHtml(email)}</td>
          </tr>
          <tr>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;color:#5A4F45;"><strong>Teléfono / WhatsApp</strong></td>
            <td style="padding:9px 14px;border-bottom:1px solid #ECE2D4;color:#171411;">${escapeHtml(telefono || 'No suministrado')}</td>
          </tr>
          <tr>
            <td style="padding:9px 14px;color:#5A4F45;"><strong>Línea / Servicio</strong></td>
            <td style="padding:9px 14px;color:#171411;">${escapeHtml(servicioNombre)}</td>
          </tr>
        </table>
        <div style="background:#FAF7F2;border-left:3px solid #C5A880;padding:12px 16px;border-radius:4px;color:#171411;">
          <div style="font-size:11px;font-weight:700;color:#7A6046;letter-spacing:1px;margin-bottom:6px;">MENSAJE DE LA CLIENTA</div>
          <div style="white-space:pre-wrap;">${escapeHtml(descripcion)}</div>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;

        const text = [
            `${atelierName} — Nueva Consulta Web (${folio})`,
            `Nombre: ${nombre}`,
            `Correo: ${email}`,
            `Teléfono / WhatsApp: ${telefono || 'No suministrado'}`,
            `Servicio: ${servicioNombre}`,
            '',
            'Mensaje:',
            descripcion,
        ].join('\n');

        const dispatchResult = await dispatchEmailByPurpose({
            purpose: 'contact_support',
            moduleOrigin: 'contact',
            trigger: 'manual',
            recipientEmail: atelierRecipient,
            subject,
            html,
            text,
            dedupeKey: `contact_inquiry_${insertedRow?.id || folio}`,
            supabaseAdmin,
        });

        let ackSent = false;
        if (dispatchResult.sent) {
            const ackHtml = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background-color:#F5EFE6;font-family:Georgia,'Times New Roman',serif;color:#171411;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E5D6BF;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#161310;padding:22px 26px;border-bottom:2px solid #C5A880;">
        <div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:2px;color:#C5A880;font-weight:700;">
          ${escapeHtml(atelierName)}
        </div>
        <h1 style="margin:8px 0 4px 0;font-size:20px;color:#FAF6F0;font-weight:600;">
          Hemos recibido tu consulta · ${escapeHtml(folio)}
        </h1>
      </td>
    </tr>
    <tr>
      <td style="padding:22px 26px;font-family:Arial,sans-serif;font-size:14px;line-height:1.65;color:#2D2620;">
        <p>Hola <strong>${escapeHtml(nombre)}</strong>,</p>
        <p>Gracias por comunicarte con <strong>By Katherine Carroll</strong>. Recibimos tu solicitud sobre <strong>${escapeHtml(servicioNombre)}</strong> y nuestro equipo te responderá personalmente a la brevedad.</p>
        <p style="font-size:12.5px;color:#6E6256;">Referencia de seguimiento: <strong>${escapeHtml(folio)}</strong></p>
      </td>
    </tr>
  </table>
</body>
</html>`;
            const ackRes = await dispatchEmailByPurpose({
                purpose: 'contact_support',
                moduleOrigin: 'contact',
                trigger: 'manual',
                recipientEmail: email,
                subject: `Confirmación de consulta ${folio} · ${atelierName}`,
                html: ackHtml,
                text: `Hola ${nombre}, hemos recibido tu consulta (${folio}) sobre ${servicioNombre} en ${atelierName}. Te responderemos pronto.`,
                dedupeKey: `contact_ack_${insertedRow?.id || folio}`,
                supabaseAdmin,
            });
            ackSent = ackRes.sent;
        }

        if (insertedRow?.id) {
            await supabaseAdmin
                .from('contact_inquiries')
                .update({
                    email_dispatched: dispatchResult.sent,
                    email_status: dispatchResult.status,
                    email_reason: dispatchResult.reason || null,
                })
                .eq('id', insertedRow.id);
        }

        return jsonResponse({
            success: Boolean(insertedRow?.id || dispatchResult.sent),
            folio,
            emailSent: dispatchResult.sent,
            ackSent,
            emailStatus: dispatchResult.status,
            emailReason: dispatchResult.reason || null,
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error inesperado al procesar consulta.';
        return jsonResponse({ success: false, error: msg }, 500);
    }
});
