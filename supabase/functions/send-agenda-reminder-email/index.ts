// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: ENVÍO DE RECORDATORIO DE CITA (M08 / M06)
// Archivo: supabase/functions/send-agenda-reminder-email/index.ts
// ==============================================================================
// Envía por SMTP Zimbra corporativo (purpose: 'agenda_reminders') el
// recordatorio personalizado de cita a la clienta, con invitación de calendario
// estándar .ics adjunta (Google Calendar, Apple Calendar, Outlook) y botón
// directo para agendar en Google Calendar.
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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_REGEX = /^(\d{1,2}):(\d{2})$/;

const WEEKDAYS_ES = [
    'Domingo',
    'Lunes',
    'Martes',
    'Miércoles',
    'Jueves',
    'Viernes',
    'Sábado',
];

const MONTHS_ES = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
];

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

function escapeIcsText(value: string): string {
    return String(value || '')
        .replace(/\\/g, '\\\\')
        .replace(/\r?\n/g, '\\n')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,');
}

function pad2(n: number): string {
    return String(n).padStart(2, '0');
}

function normalizeTimeHHMM(raw: string, fallback = '09:00'): string {
    const match = TIME_REGEX.exec((raw || '').trim());
    if (!match) return fallback;
    const hh = Math.min(23, Math.max(0, Number(match[1])));
    const mm = Math.min(59, Math.max(0, Number(match[2])));
    return `${pad2(hh)}:${pad2(mm)}`;
}

function formatBogotaDateEs(isoDate: string): string {
    const match = DATE_REGEX.exec(isoDate.trim());
    if (!match) return isoDate;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const utcDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    const weekday = WEEKDAYS_ES[utcDate.getUTCDay()] || '';
    const monthName = MONTHS_ES[month - 1] || '';
    if (!monthName) return isoDate;
    return `${weekday}, ${day} de ${monthName} de ${year}`;
}

function resolveStartAndEndStamps(
    bogotaDate: string,
    startTime: string,
    endTime: string
): {
    startCompact: string;
    endCompact: string;
    startFormatted: string;
    endFormatted: string;
} {
    const normStart = normalizeTimeHHMM(startTime, '09:00');
    let normEnd = normalizeTimeHHMM(endTime, '10:00');

    const startMs = new Date(`${bogotaDate}T${normStart}:00-05:00`).getTime();
    let endDate = bogotaDate;
    let endMs = new Date(`${bogotaDate}T${normEnd}:00-05:00`).getTime();

    if (!Number.isNaN(startMs) && (Number.isNaN(endMs) || endMs <= startMs)) {
        endMs = startMs + 60 * 60_000;
        const shifted = new Date(endMs - 5 * 3600_000);
        endDate = `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
        normEnd = `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}`;
    }

    const startCompact = `${bogotaDate.replace(/-/g, '')}T${normStart.replace(/:/g, '')}00`;
    const endCompact = `${endDate.replace(/-/g, '')}T${normEnd.replace(/:/g, '')}00`;

    return {
        startCompact,
        endCompact,
        startFormatted: normStart,
        endFormatted: normEnd,
    };
}

function buildGoogleCalendarUrl(params: {
    summary: string;
    startCompact: string;
    endCompact: string;
    location: string;
    details: string;
}): string {
    const urlParams = new URLSearchParams({
        action: 'TEMPLATE',
        text: params.summary,
        dates: `${params.startCompact}/${params.endCompact}`,
        ctz: 'America/Bogota',
        location: params.location,
        details: params.details,
    });
    return `https://calendar.google.com/calendar/render?${urlParams.toString()}`;
}

function formatUtcStampNow(): string {
    const now = new Date();
    return (
        `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}` +
        `T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`
    );
}

function buildIcsContent(params: {
    uidSeed: string;
    startCompact: string;
    endCompact: string;
    summary: string;
    location: string;
    description: string;
    atelierName: string;
    clientName: string;
    recipientEmail: string;
}): string {
    const cleanSeed =
        params.uidSeed.replace(/[^a-zA-Z0-9._-]/g, '') || `${Date.now()}`;
    const uid = `${cleanSeed}@bykatherinecarroll.com`;
    const dtstamp = formatUtcStampNow();

    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//By Katherine Carroll//Atelier Digital M08//ES',
        'CALSCALE:GREGORIAN',
        'METHOD:REQUEST',
        'BEGIN:VTIMEZONE',
        'TZID:America/Bogota',
        'BEGIN:STANDARD',
        'TZOFFSETFROM:-0500',
        'TZOFFSETTO:-0500',
        'TZNAME:COT',
        'DTSTART:19700101T000000',
        'END:STANDARD',
        'END:VTIMEZONE',
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART;TZID=America/Bogota:${params.startCompact}`,
        `DTEND;TZID=America/Bogota:${params.endCompact}`,
        `SUMMARY:${escapeIcsText(params.summary)}`,
        `LOCATION:${escapeIcsText(params.location)}`,
        `DESCRIPTION:${escapeIcsText(params.description)}`,
        `ORGANIZER;CN=${escapeIcsText(params.atelierName)}:mailto:notificaciones@bykatherinecarroll.com`,
        `ATTENDEE;CN=${escapeIcsText(params.clientName)};RSVP=TRUE:mailto:${params.recipientEmail}`,
        'STATUS:CONFIRMED',
        'SEQUENCE:0',
        'END:VEVENT',
        'END:VCALENDAR',
    ];

    return `${lines.join('\r\n')}\r\n`;
}

interface AgendaReminderRequestBody {
    recipient_email?: string;
    client_name?: string;
    subject?: string;
    message_body?: string;
    appointment_title?: string;
    appointment_type_label?: string;
    creation_name?: string | null;
    bogota_date?: string;
    bogota_start_time?: string;
    bogota_end_time?: string;
    location_display?: string;
    include_calendar_invite?: boolean;
    agenda_item_id?: string;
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
                    error: 'Acceso denegado: solo administración o diseñadora pueden enviar recordatorios de cita.',
                },
                403
            );
        }

        let body: AgendaReminderRequestBody = {};
        try {
            body = await req.json();
        } catch {
            return jsonResponse({ success: false, error: 'Cuerpo JSON inválido.' }, 400);
        }

        const recipientEmail = (body.recipient_email || '').trim().toLowerCase();
        if (!recipientEmail || !EMAIL_REGEX.test(recipientEmail) || hasHeaderInjection(recipientEmail)) {
            return jsonResponse(
                {
                    success: false,
                    error: 'Ingresa un correo electrónico válido para la clienta antes de enviar.',
                },
                400
            );
        }

        const subject = (body.subject || '').trim();
        if (!subject || hasHeaderInjection(subject)) {
            return jsonResponse(
                {
                    success: false,
                    error: 'El asunto del correo es obligatorio y no debe contener saltos de línea.',
                },
                400
            );
        }

        const messageBody = (body.message_body || '').trim();
        if (!messageBody) {
            return jsonResponse(
                { success: false, error: 'El mensaje para la clienta no puede estar vacío.' },
                400
            );
        }

        const bogotaDate = (body.bogota_date || '').trim();
        if (!DATE_REGEX.test(bogotaDate)) {
            return jsonResponse(
                { success: false, error: 'La fecha de la cita (YYYY-MM-DD) es inválida.' },
                400
            );
        }

        const startTimeRaw = (body.bogota_start_time || '').trim();
        const endTimeRaw = (body.bogota_end_time || '').trim();
        if (!TIME_REGEX.test(startTimeRaw)) {
            return jsonResponse(
                { success: false, error: 'La hora de inicio de la cita es inválida.' },
                400
            );
        }

        const { data: settingsRow } = await supabaseAdmin
            .from('atelier_settings')
            .select('commercial_name, creative_director_name')
            .eq('id', 1)
            .maybeSingle();

        const atelierName = (
            settingsRow?.commercial_name || 'Atelier de Autor · By Katherine Carroll'
        ).trim();
        const directorName = (
            settingsRow?.creative_director_name || 'Katherine Carroll'
        ).trim();

        const clientName = (body.client_name || 'Estimada Clienta').trim();
        const typeLabel = (body.appointment_type_label || 'Cita de Atelier').trim();
        const creationName = (body.creation_name || '').trim();
        const locationDisplay = (
            body.location_display || 'Atelier By Katherine Carroll'
        ).trim();
        const includeCalendarInvite = body.include_calendar_invite !== false;

        const { startCompact, endCompact, startFormatted, endFormatted } =
            resolveStartAndEndStamps(bogotaDate, startTimeRaw, endTimeRaw);
        const dateHeadingEs = formatBogotaDateEs(bogotaDate);

        const calendarSummary = creationName
            ? `Cita Atelier · ${typeLabel} (${creationName})`
            : `Cita Atelier · ${typeLabel}`;
        const calendarDescription = [
            `Cita confirmada en ${atelierName}`,
            `Motivo: ${typeLabel}`,
            ...(creationName ? [`Pieza / Encargo: ${creationName}`] : []),
            `Espacio: ${locationDisplay}`,
            `Horario: ${startFormatted} – ${endFormatted} (hora Colombia UTC-5)`,
        ].join('\n');

        const googleCalendarUrl = buildGoogleCalendarUrl({
            summary: calendarSummary,
            startCompact,
            endCompact,
            location: locationDisplay,
            details: calendarDescription,
        });

        const icsContent = includeCalendarInvite
            ? buildIcsContent({
                  uidSeed: body.agenda_item_id || `${bogotaDate}-${startFormatted}`,
                  startCompact,
                  endCompact,
                  summary: calendarSummary,
                  location: locationDisplay,
                  description: calendarDescription,
                  atelierName,
                  clientName,
                  recipientEmail,
              })
            : '';

        const headerTitle = (
            body.appointment_title || `${typeLabel}${creationName ? ` · ${creationName}` : ''}`
        ).trim();

        const creationRowHtml = creationName
            ? `<tr>
                 <td style="padding:8px 14px;border-bottom:1px solid #ECE2D4;font-size:13px;color:#5A4F45;width:36%;"><strong>Pieza / Encargo</strong></td>
                 <td style="padding:8px 14px;border-bottom:1px solid #ECE2D4;font-size:13px;color:#171411;">${escapeHtml(creationName)}</td>
               </tr>`
            : '';

        const calendarBlockHtml = includeCalendarInvite
            ? `<div style="text-align:center;margin:24px 0 12px 0;">
                 <a href="${escapeHtml(googleCalendarUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#161310;color:#F5E7CE;text-decoration:none;font-weight:700;font-size:13px;padding:12px 24px;border-radius:8px;border:1px solid #C5A880;">
                   📅 Agregar a Google Calendar
                 </a>
                 <div style="margin-top:10px;font-size:12px;color:#7A6E62;">
                   También adjuntamos el archivo <strong>cita-atelier.ics</strong> compatible con Google Calendar, Apple Calendar y Outlook.
                 </div>
               </div>`
            : '';

        const messageHtml = escapeHtml(messageBody).replace(/\r?\n/g, '<br/>');

        const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background-color:#F5EFE6;font-family:Georgia,'Times New Roman',serif;color:#171411;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;margin:0 auto;background:#FFFFFF;border:1px solid #E5D6BF;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#161310;padding:26px 30px;border-bottom:2px solid #C5A880;">
        <div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:2px;color:#C5A880;font-weight:700;text-transform:uppercase;">
          ${escapeHtml(atelierName)} · CONFIRMACIÓN DE CITA
        </div>
        <h1 style="margin:8px 0 4px 0;font-size:22px;color:#FAF6F0;font-weight:600;">
          ${escapeHtml(headerTitle)}
        </h1>
        <div style="font-family:Arial,sans-serif;font-size:13px;color:#D7C7B2;">
          ${escapeHtml(dateHeadingEs)} · ${escapeHtml(startFormatted)} – ${escapeHtml(endFormatted)} (hora Colombia)
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 30px;font-family:Arial,sans-serif;font-size:14px;line-height:1.65;color:#2D2620;">
        <div style="margin-bottom:20px;">${messageHtml}</div>
        <table width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;background:#FAF7F2;border:1px solid #E6D9C8;border-radius:8px;overflow:hidden;">
          <tr>
            <td colspan="2" style="padding:10px 14px;background:#161310;color:#E5C99B;font-size:11px;font-weight:700;letter-spacing:1px;">
              RESUMEN DE TU CITA
            </td>
          </tr>
          <tr>
            <td style="padding:8px 14px;border-bottom:1px solid #ECE2D4;font-size:13px;color:#5A4F45;width:36%;"><strong>Motivo</strong></td>
            <td style="padding:8px 14px;border-bottom:1px solid #ECE2D4;font-size:13px;color:#171411;">${escapeHtml(typeLabel)}</td>
          </tr>
          ${creationRowHtml}
          <tr>
            <td style="padding:8px 14px;border-bottom:1px solid #ECE2D4;font-size:13px;color:#5A4F45;"><strong>Fecha</strong></td>
            <td style="padding:8px 14px;border-bottom:1px solid #ECE2D4;font-size:13px;color:#171411;">${escapeHtml(dateHeadingEs)}</td>
          </tr>
          <tr>
            <td style="padding:8px 14px;border-bottom:1px solid #ECE2D4;font-size:13px;color:#5A4F45;"><strong>Horario</strong></td>
            <td style="padding:8px 14px;border-bottom:1px solid #ECE2D4;font-size:13px;color:#171411;">${escapeHtml(startFormatted)} – ${escapeHtml(endFormatted)} (Colombia UTC-5)</td>
          </tr>
          <tr>
            <td style="padding:8px 14px;font-size:13px;color:#5A4F45;"><strong>Espacio</strong></td>
            <td style="padding:8px 14px;font-size:13px;color:#171411;">${escapeHtml(locationDisplay)}</td>
          </tr>
        </table>
        ${calendarBlockHtml}
        <p style="font-size:12px;color:#7A6E62;margin-top:22px;border-top:1px solid #EDE6DB;padding-top:14px;">
          Atentamente,<br/><strong>${escapeHtml(directorName)}</strong> · ${escapeHtml(atelierName)}
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

        const textLines = [
            messageBody,
            '',
            '--- RESUMEN DE TU CITA ---',
            `Motivo: ${typeLabel}`,
            ...(creationName ? [`Pieza / Encargo: ${creationName}`] : []),
            `Fecha: ${dateHeadingEs}`,
            `Horario: ${startFormatted} – ${endFormatted} (Colombia UTC-5)`,
            `Espacio: ${locationDisplay}`,
            ...(includeCalendarInvite
                ? [
                      '',
                      `Agregar a Google Calendar: ${googleCalendarUrl}`,
                      'Se adjunta el archivo cita-atelier.ics para agregar la cita a tu calendario.',
                  ]
                : []),
        ];

        const dispatchResult = await dispatchEmailByPurpose({
            purpose: 'agenda_reminders',
            moduleOrigin: 'M08',
            trigger: 'manual',
            recipientEmail,
            subject,
            html,
            text: textLines.join('\n'),
            attachments: includeCalendarInvite
                ? [
                      {
                          filename: 'cita-atelier.ics',
                          content: icsContent,
                          contentType: 'text/calendar; charset=utf-8; method=REQUEST',
                      },
                  ]
                : undefined,
            supabaseAdmin,
        });

        if (!dispatchResult.sent) {
            const friendlyError =
                dispatchResult.reason === 'm08_dispatch_disabled'
                    ? 'El envío de recordatorios de agenda (M08) está deshabilitado en el servidor (M08_REMINDER_EMAIL_DISPATCH_ENABLED).'
                    : dispatchResult.reason === 'account_inactive' ||
                        dispatchResult.reason === 'account_not_found' ||
                        dispatchResult.reason === 'missing_smtp_credentials'
                      ? 'La cuenta SMTP «Recordatorios de Agenda (M08)» (notificaciones@bykatherinecarroll.com) aún no está activa o configurada en Panel Admin → Comunicaciones & Correo.'
                      : dispatchResult.error ||
                        'No fue posible despachar el recordatorio de cita por correo.';

            return jsonResponse(
                {
                    success: false,
                    code: dispatchResult.reason || 'smtp_dispatch_failed',
                    error: friendlyError,
                },
                dispatchResult.reason === 'm08_dispatch_disabled' ? 403 : 422
            );
        }

        return jsonResponse({
            success: true,
            recipient_email: recipientEmail,
            log_id: dispatchResult.logId,
            calendar_attached: includeCalendarInvite,
            google_calendar_url: googleCalendarUrl,
            message: includeCalendarInvite
                ? `Recordatorio e invitación de calendario (.ics) enviados a ${recipientEmail}.`
                : `Recordatorio enviado por correo a ${recipientEmail}.`,
        });
    } catch (unexpectedErr) {
        const msg =
            unexpectedErr instanceof Error
                ? unexpectedErr.message
                : 'Error inesperado al enviar el recordatorio de cita.';
        return jsonResponse({ success: false, error: msg }, 500);
    }
});
