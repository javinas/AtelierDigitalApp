// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: ENVÍO DE COTIZACIÓN COMERCIAL POR CORREO (M03)
// Archivo: supabase/functions/send-commercial-quote-email/index.ts
// ==============================================================================
// Despacha una cotización formal (commercial_quotes) a la clienta utilizando
// el transporte SMTP Zimbra compartido (purpose = 'commercial_quotes', M03).
// - Requiere JWT válido de usuario con rol 'admin' o 'designer'.
// - Respeta parametrización global: public.atelier_settings.quote_email_enabled
//   y la plantilla quote_email_subject_template.
// - Nunca confía en montos del cliente: lee siempre desde public.commercial_quotes.
// - Si SMTP acepta el mensaje (250 OK -> smtp_accepted), actualiza borrador -> 'sent'
//   y registra evento auditable en public.commercial_events.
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

const DEFAULT_SUBJECT_TEMPLATE =
    'Cotización Formal {cotizacion} · {prenda} — {atelier}';
const PORTAL_LOGIN_URL = 'https://www.bykatherinecarroll.com/login';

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

function formatMoney(amount: number, currency: string): string {
    const safe = Number.isFinite(amount) ? amount : 0;
    if (currency === 'USD') {
        return `$${safe.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        })} USD`;
    }
    return `$${Math.round(safe).toLocaleString('es-CO')} COP`;
}

function formatDateEs(value?: string | null): string {
    if (!value) return 'Por confirmar';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return value;
    return dt.toLocaleDateString('es-CO', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
    });
}

function applyTemplate(
    template: string,
    vars: Record<string, string>
): string {
    let out = template;
    for (const [k, v] of Object.entries(vars)) {
        out = out.split(`{${k}}`).join(v);
    }
    return out;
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

    // 1. Verificar usuario autenticado y rol admin/designer
    const { data: userData, error: userErr } = await supabaseAuth.auth.getUser(jwt);
    if (userErr || !userData?.user) {
        return jsonResponse({ success: false, error: 'Token de sesión inválido o expirado.' }, 401);
    }

    const callerId = userData.user.id;
    const { data: profileRow, error: profileErr } = await supabaseAdmin
        .from('profiles')
        .select('role')
        .eq('id', callerId)
        .maybeSingle();

    if (profileErr || !profileRow || !['admin', 'designer'].includes(profileRow.role)) {
        return jsonResponse(
            { success: false, error: 'Acceso denegado: solo administración o diseñadora pueden enviar cotizaciones.' },
            403
        );
    }

    // 2. Parsear payload
    let body: {
        quote_id?: string;
        recipient_email?: string;
        display_mode?: string;
    } = {};
    try {
        body = await req.json();
    } catch {
        return jsonResponse({ success: false, error: 'Cuerpo JSON inválido.' }, 400);
    }

    const quoteId = (body.quote_id || '').trim();
    if (!UUID_REGEX.test(quoteId)) {
        return jsonResponse({ success: false, error: 'ID de cotización inválido.' }, 400);
    }

    // 3. Cargar configuración del atelier (verificar canal parametrizado)
    const { data: settingsRow } = await supabaseAdmin
        .from('atelier_settings')
        .select(
            'commercial_name, city, country, contact_email, contact_phone, creative_director_name, quote_email_enabled, quote_email_subject_template, quote_display_mode_default'
        )
        .eq('id', 1)
        .maybeSingle();

    if (settingsRow && settingsRow.quote_email_enabled === false) {
        return jsonResponse(
            {
                success: false,
                code: 'channel_disabled',
                error: 'El canal de envío de cotizaciones por correo está desactivado en Configuración → Parámetros Comerciales.',
            },
            403
        );
    }

    const displayMode: 'detailed' | 'consolidated' =
        body.display_mode === 'consolidated' || body.display_mode === 'detailed'
            ? body.display_mode
            : settingsRow?.quote_display_mode_default === 'consolidated'
              ? 'consolidated'
              : 'detailed';

    // 4. Cargar cotización + creación + clienta
    const { data: quoteRow, error: quoteErr } = await supabaseAdmin
        .from('commercial_quotes')
        .select(
            'id, creation_id, proposal_id, quote_number, currency, subtotal_gross, discount_amount, tax_rate_pct, tax_amount, total_price, advance_suggested_amount, estimated_delivery_days, valid_until, status, terms_and_conditions, payment_instructions, client_name_snapshot, client_email_snapshot, creation_name_snapshot, snapshot_data, created_at'
        )
        .eq('id', quoteId)
        .maybeSingle();

    if (quoteErr) {
        return jsonResponse(
            { success: false, error: `Error consultando cotización: ${quoteErr.message}` },
            500
        );
    }

    if (!quoteRow) {
        return jsonResponse({ success: false, error: 'Cotización no encontrada.' }, 404);
    }

    const { data: creationRow } = await supabaseAdmin
        .from('creations')
        .select('id, name, occasion, client_id')
        .eq('id', quoteRow.creation_id)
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
        (clientRow?.email || '') ||
        (quoteRow.client_email_snapshot || '')
    )
        .trim()
        .toLowerCase();

    if (!recipientEmail || !EMAIL_REGEX.test(recipientEmail) || hasHeaderInjection(recipientEmail)) {
        return jsonResponse(
            {
                success: false,
                code: 'missing_client_email',
                error: 'La clienta no tiene un correo electrónico válido registrado en su ficha.',
            },
            400
        );
    }

    // 5. Preparar contenido editorial HTML y texto plano
    const atelierName =
        (settingsRow?.commercial_name || 'Atelier de Autor · By Katherine Carroll').trim();
    const directorName = (settingsRow?.creative_director_name || 'Katherine Carroll').trim();
    const clientName =
        (clientRow?.full_name || quoteRow.client_name_snapshot || 'Estimada Clienta').trim();
    const creationName = (
        creationRow?.name ||
        quoteRow.creation_name_snapshot ||
        'Encargo de Alta Costura'
    ).trim();
    const currency = quoteRow.currency === 'USD' ? 'USD' : 'COP';
    const snap = (quoteRow.snapshot_data || {}) as Record<string, unknown>;
    const propSnap = (snap.proposal_snapshot || null) as
        | { materials?: Array<Record<string, unknown>>; materials_cost?: number }
        | null;
    let proposalMaterials: Array<Record<string, unknown>> = Array.isArray(propSnap?.materials)
        ? propSnap!.materials
        : [];
    if (proposalMaterials.length === 0 && quoteRow.proposal_id) {
        const { data: propRow } = await supabaseAdmin
            .from('creation_proposals')
            .select('snapshot_data')
            .eq('id', quoteRow.proposal_id)
            .maybeSingle();
        const rawPropSnap = (propRow?.snapshot_data || null) as
            | { materials?: Array<Record<string, unknown>> }
            | null;
        if (Array.isArray(rawPropSnap?.materials)) {
            proposalMaterials = rawPropSnap!.materials;
        }
    }

    const materialNamesOnly = proposalMaterials
        .map((m) => String(m.material_name || m.name || '').trim())
        .filter(Boolean);
    const materialsListConsolidatedHtml =
        materialNamesOnly.length > 0
            ? `<div style="margin-top:6px;font-size:12px;color:#5C5248;">${materialNamesOnly
                  .map((n) => `• ${escapeHtml(n)}`)
                  .join('<br/>')}</div>`
            : '';
    const materialsListDetailedHtml =
        proposalMaterials.length > 0
            ? `<div style="margin-top:6px;font-size:12px;color:#5C5248;">${proposalMaterials
                  .map((m) => {
                      const n = String(m.material_name || m.name || '').trim();
                      const qty = Number(m.billable_quantity ?? m.billable_qty ?? 1);
                      const unit = String(m.unit || 'm');
                      const sub = formatMoney(Number(m.subtotal || 0), currency);
                      return `• ${escapeHtml(n)} (${qty} ${escapeHtml(unit)}): ${escapeHtml(sub)}`;
                  })
                  .join('<br/>')}</div>`
            : '';

    const isResend = quoteRow.status === 'sent' || quoteRow.status === 'accepted';
    const breakdownRowsHtml =
        displayMode === 'consolidated'
            ? `<tr>
            <td style="padding:12px 16px;border-bottom:1px solid #ECE2D4;color:#2D2620;">
              <strong>1. Telas Principales, Forros & Avíos de Costura</strong>
              <div style="font-size:12px;color:#6E6256;margin-top:2px;">Materiales según catálogo textil y metraje técnico facturable</div>
              ${materialsListConsolidatedHtml}
            </td>
            <td align="right" valign="top" style="padding:12px 16px;border-bottom:1px solid #ECE2D4;color:#8A7E72;font-size:12px;">Incluido</td>
          </tr>
          <tr>
            <td style="padding:12px 16px;border-bottom:1px solid #ECE2D4;color:#2D2620;">
              <strong>2. Modelado Anatómico, Patronaje CAD & Confección</strong>
              <div style="font-size:12px;color:#6E6256;margin-top:2px;">Trazado paramétrico, corte sastre y sesiones de fitting de prueba</div>
            </td>
            <td align="right" valign="top" style="padding:12px 16px;border-bottom:1px solid #ECE2D4;font-weight:700;white-space:nowrap;">${escapeHtml(totalStr)}</td>
          </tr>`
            : `<tr>
            <td style="padding:12px 16px;border-bottom:1px solid #ECE2D4;color:#2D2620;">
              <strong>1. Telas Principales, Forros & Avíos de Costura</strong>
              <div style="font-size:12px;color:#6E6256;margin-top:2px;">Materiales según catálogo textil y metraje técnico facturable</div>
              ${materialsListDetailedHtml}
            </td>
            <td align="right" valign="top" style="padding:12px 16px;border-bottom:1px solid #ECE2D4;font-weight:700;white-space:nowrap;">${escapeHtml(materialsStr)}</td>
          </tr>
          <tr>
            <td style="padding:12px 16px;border-bottom:1px solid #ECE2D4;color:#2D2620;">
              <strong>2. Modelado Anatómico, Patronaje CAD & Confección</strong>
              <div style="font-size:12px;color:#6E6256;margin-top:2px;">Trazado paramétrico, corte sastre y sesiones de fitting de prueba</div>
            </td>
            <td align="right" valign="top" style="padding:12px 16px;border-bottom:1px solid #ECE2D4;font-weight:700;white-space:nowrap;">${escapeHtml(laborStr)}</td>
          </tr>
          ${
              taxAmount > 0
                  ? `<tr>
            <td style="padding:12px 16px;border-bottom:1px solid #ECE2D4;color:#6E6256;">Impuestos</td>
            <td align="right" style="padding:12px 16px;border-bottom:1px solid #ECE2D4;font-weight:700;">${escapeHtml(taxStr)}</td>
          </tr>`
                  : ''
          }`;

    const materialsVal = Number(snap.materials_subtotal ?? 0);
    const laborVal = Number(snap.labor_subtotal ?? 0);
    const totalNum = Number(snap.total ?? quoteRow.total_price ?? 0);
    const taxAmount = Number(snap.tax_amount ?? quoteRow.tax_amount ?? 0);
    const advanceAmountNum = Number(
        snap.suggested_advance_amount ??
            quoteRow.advance_suggested_amount ??
            totalNum * 0.5
    );
    const advancePct = Number(
        snap.suggested_advance_percentage ??
            (totalNum > 0 ? Math.round((advanceAmountNum / totalNum) * 100) : 50)
    );

    const materialsStr = formatMoney(materialsVal, currency);
    const laborStr = formatMoney(laborVal, currency);
    const taxStr = formatMoney(taxAmount, currency);
    const totalStr = formatMoney(totalNum, currency);
    const advanceStr = formatMoney(advanceAmountNum, currency);
    const validUntilStr = formatDateEs(quoteRow.valid_until);
    const deliveryDays = quoteRow.estimated_delivery_days
        ? `${quoteRow.estimated_delivery_days} días estimados`
        : 'Según cronograma de atelier';

    const subjectTpl =
        (settingsRow?.quote_email_subject_template || '').trim() || DEFAULT_SUBJECT_TEMPLATE;
    const rawSubject = applyTemplate(subjectTpl, {
        clienta: clientName,
        cotizacion: quoteRow.quote_number,
        prenda: creationName,
        total: totalStr,
        anticipo: advanceStr,
        vigencia: validUntilStr,
        portal_url: PORTAL_LOGIN_URL,
        atelier: atelierName,
    }).replace(/[\r\n]+/g, ' ');

    const safeTermsHtml = quoteRow.terms_and_conditions
        ? escapeHtml(String(quoteRow.terms_and_conditions)).replace(/\n/g, '<br/>')
        : '';
    const safePaymentHtml = quoteRow.payment_instructions
        ? escapeHtml(String(quoteRow.payment_instructions)).replace(/\n/g, '<br/>')
        : '';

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
        <h1 style="margin:8px 0 4px 0;font-size:24px;color:#FAF6F0;font-weight:600;">
          Cotización Formal ${escapeHtml(quoteRow.quote_number)}
        </h1>
        <div style="font-family:Arial,sans-serif;font-size:13px;color:#D7C7B2;">
          ${escapeHtml(creationName)}
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:28px 32px;font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#2D2620;">
        <p style="margin-top:0;">Hola <strong>${escapeHtml(clientName)}</strong>,</p>
        <p>Nos complace compartir contigo el presupuesto formal de alta costura para tu creación <strong>${escapeHtml(creationName)}</strong>:</p>
        <table width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;background:#FAF7F2;border:1px solid #E6D9C8;border-radius:8px;">
          ${breakdownRowsHtml}
          <tr>
            <td style="padding:14px 16px;background:#161310;color:#FAF6F0;font-weight:700;">TOTAL COTIZADO</td>
            <td align="right" style="padding:14px 16px;background:#161310;color:#E5C99B;font-size:16px;font-weight:700;">${escapeHtml(totalStr)}</td>
          </tr>
        </table>
        <table width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 20px 0;font-size:13px;color:#5A4F45;">
          <tr>
            <td style="padding:4px 0;"><strong>Anticipo sugerido (${advancePct}%):</strong> ${escapeHtml(advanceStr)}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Vigencia de la oferta:</strong> ${escapeHtml(validUntilStr)}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;"><strong>Plazo estimado de entrega:</strong> ${escapeHtml(deliveryDays)}</td>
          </tr>
        </table>
        ${
            safePaymentHtml
                ? `<div style="margin:16px 0;padding:12px 14px;background:#FCF9F3;border-left:3px solid #C5A880;font-size:12px;color:#4A4036;"><strong>Instrucciones de pago:</strong><br/>${safePaymentHtml}</div>`
                : ''
        }
        ${
            safeTermsHtml
                ? `<div style="margin:16px 0;font-size:12px;color:#6E6256;"><strong>Términos del Atelier:</strong><br/>${safeTermsHtml}</div>`
                : ''
        }
        <div style="text-align:center;margin:26px 0 12px 0;">
          <a href="${PORTAL_LOGIN_URL}" style="display:inline-block;background:#161310;color:#F5E7CE;text-decoration:none;font-weight:700;font-size:13px;padding:12px 24px;border-radius:6px;border:1px solid #C5A880;">
            Consultar en mi Portal Privado →
          </a>
        </div>
        <p style="font-size:12px;color:#7A6E62;margin-top:22px;border-top:1px solid #EDE6DB;padding-top:14px;">
          Con afecto,<br/><strong>${escapeHtml(directorName)}</strong> · ${escapeHtml(atelierName)}
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const text =
        displayMode === 'consolidated'
            ? [
                  `${atelierName} — Cotización Formal ${quoteRow.quote_number}`,
                  `Hola ${clientName},`,
                  `Compartimos tu cotización formal para "${creationName}":`,
                  `1. Telas Principales, Forros & Avíos de Costura:`,
                  ...materialNamesOnly.map((n) => `   • ${n}`),
                  `2. Modelado Anatómico, Patronaje CAD & Confección`,
                  `- VALOR TOTAL COTIZADO: ${totalStr}`,
                  `- Anticipo sugerido (${advancePct}%): ${advanceStr}`,
                  `- Vigencia: ${validUntilStr}`,
                  `- Plazo estimado: ${deliveryDays}`,
                  `Portal Privado: ${PORTAL_LOGIN_URL}`,
              ].join('\n')
            : [
                  `${atelierName} — Cotización Formal ${quoteRow.quote_number}`,
                  `Hola ${clientName},`,
                  `Compartimos tu cotización formal para "${creationName}":`,
                  `- Telas e Insumos: ${materialsStr}`,
                  `- Patronaje CAD y Confección: ${laborStr}`,
                  ...(taxAmount > 0 ? [`- Impuestos: ${taxStr}`] : []),
                  `- TOTAL COTIZADO: ${totalStr}`,
                  `- Anticipo sugerido (${advancePct}%): ${advanceStr}`,
                  `- Vigencia: ${validUntilStr}`,
                  `- Plazo estimado: ${deliveryDays}`,
                  `Portal Privado: ${PORTAL_LOGIN_URL}`,
              ].join('\n');

    // 6. Despachar mediante el despachador SMTP Zimbra compartido (M03 / commercial_quotes)
    const dispatchResult = await dispatchEmailByPurpose({
        purpose: 'commercial_quotes',
        moduleOrigin: 'M03',
        trigger: 'manual',
        recipientEmail,
        subject: rawSubject,
        html,
        text,
        supabaseAdmin,
    });

    if (!dispatchResult.sent) {
        const friendlyError =
            dispatchResult.reason === 'account_inactive' ||
            dispatchResult.reason === 'account_not_found' ||
            dispatchResult.reason === 'missing_credentials'
                ? 'La cuenta SMTP «Cotizaciones Comerciales (M03)» aún no está activa o configurada en Panel Admin → Comunicaciones & Correo (ej. gerente@bykatherinecarroll.com).'
                : dispatchResult.error ||
                  'No fue posible despachar el correo en este momento. Verifica la configuración SMTP en Comunicaciones.';

        return jsonResponse(
            {
                success: false,
                code: dispatchResult.reason || 'smtp_dispatch_failed',
                status: dispatchResult.status,
                error: friendlyError,
            },
            dispatchResult.reason === 'm03_dispatch_disabled' ? 403 : 422
        );
    }

    // 7. Si estaba en borrador, promover automáticamente a 'sent' + registrar bitácora
    let newStatus = quoteRow.status;
    if (quoteRow.status === 'draft') {
        const { error: updErr } = await supabaseAdmin
            .from('commercial_quotes')
            .update({ status: 'sent', updated_at: new Date().toISOString() })
            .eq('id', quoteRow.id);
        if (!updErr) {
            newStatus = 'sent';
        }
    }

    await supabaseAdmin.from('commercial_events').insert({
        creation_id: quoteRow.creation_id,
        quote_id: quoteRow.id,
        event_type: 'quote',
        title: isResend
            ? `Cotización ${quoteRow.quote_number} reenviada por correo`
            : `Cotización ${quoteRow.quote_number} enviada por correo`,
        description: `Formato: ${displayMode === 'consolidated' ? 'Valor único' : 'Detallado'} · SMTP aceptado hacia ${recipientEmail} (log ${dispatchResult.logId || 'N/A'}).`,
        created_by: callerId,
    });

    return jsonResponse({
        success: true,
        status: dispatchResult.status,
        quote_status: newStatus,
        display_mode: displayMode,
        recipient_email: recipientEmail,
        from_email: dispatchResult.fromEmail,
        log_id: dispatchResult.logId,
        message: `${isResend ? 'Cotización reenviada' : 'Cotización enviada'} (${quoteRow.quote_number} · ${displayMode === 'consolidated' ? 'Valor único' : 'Con detalle'}) a ${recipientEmail}.`,
    });
    } catch (unexpectedErr) {
        const errMsg =
            unexpectedErr instanceof Error
                ? unexpectedErr.message
                : 'Error inesperado al procesar el envío de la cotización.';
        return jsonResponse({ success: false, error: errMsg }, 500);
    }
});
