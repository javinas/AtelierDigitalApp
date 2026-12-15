// ==============================================================================
// ATELIER DIGITAL — EDGE FUNCTION: GESTIÓN DE REGISTROS PENDIENTES (M09)
// Archivo: supabase/functions/manage-client-registration/index.ts
// ==============================================================================
// Permite a Diseñadora y Administrador listar cuentas auto-registradas
// (profiles.role = 'client'), aprobarlas vinculando una ficha existente o
// creando una nueva ficha en M01 + activar su acceso en client_portal_access,
// rechazar/archivar o restaurar solicitudes y enviar bienvenida SMTP Zimbra.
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

async function sendWelcomePortalEmail(params: {
    supabaseAdmin: any;
    recipientEmail: string;
    clientName: string;
}): Promise<{ sent: boolean; error: string | null }> {
    const cleanEmail = params.recipientEmail.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail) || hasHeaderInjection(cleanEmail)) {
        return { sent: false, error: 'Correo de destinataria inválido.' };
    }

    const { data: settingsRow } = await params.supabaseAdmin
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

    const subject = `Tu Acceso al Portal Privado ya está Activo — ${atelierName}`;
    const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background-color:#F5EFE6;font-family:Georgia,'Times New Roman',serif;color:#171411;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E5D6BF;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#161310;padding:26px 30px;border-bottom:2px solid #C5A880;">
        <div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:2px;color:#C5A880;font-weight:700;text-transform:uppercase;">
          ${escapeHtml(atelierName)} · PORTAL PRIVADO
        </div>
        <h1 style="margin:8px 0 4px 0;font-size:22px;color:#FAF6F0;font-weight:600;">
          Bienvenida a tu Portal Exclusivo
        </h1>
        <div style="font-family:Arial,sans-serif;font-size:13px;color:#D7C7B2;">
          Tu solicitud de acceso ha sido aprobada personalmente por nuestro atelier.
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 30px;font-family:Arial,sans-serif;font-size:14px;line-height:1.65;color:#2D2620;">
        <p style="margin-top:0;">Hola <strong>${escapeHtml(params.clientName)}</strong>,</p>
        <p>Nos alegra confirmar que tu cuenta en <strong>${escapeHtml(atelierName)}</strong> ya se encuentra habilitada y vinculada de forma privada.</p>
        <p>Desde ahora podrás consultar en línea tus encargos, avances de diseño, citas programadas y comunicaciones autorizadas por tu diseñadora.</p>
        <div style="text-align:center;margin:24px 0 12px 0;">
          <a href="${PORTAL_LOGIN_URL}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#161310;color:#F5E7CE;text-decoration:none;font-weight:700;font-size:13px;padding:12px 26px;border-radius:8px;border:1px solid #C5A880;">
            Ingresar a mi Portal Privado →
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

    const text = [
        `Hola ${params.clientName},`,
        '',
        `Tu acceso al Portal Privado de ${atelierName} ha sido aprobado.`,
        `Ingresa con tu correo registrado en: ${PORTAL_LOGIN_URL}`,
        '',
        `Con afecto,`,
        `${directorName} · ${atelierName}`,
    ].join('\n');

    const res = await dispatchEmailByPurpose({
        purpose: 'portal_invitations',
        moduleOrigin: 'M09',
        trigger: 'manual',
        recipientEmail: cleanEmail,
        subject,
        html,
        text,
        supabaseAdmin: params.supabaseAdmin,
    });

    return {
        sent: res.sent,
        error: res.sent ? null : res.error || 'No fue posible despachar el correo de bienvenida.',
    };
}

async function upsertPortalAccessActive(params: {
    supabaseAdmin: any;
    clientId: string;
    authUserId: string;
    callerId: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    const { supabaseAdmin, clientId, authUserId, callerId } = params;

    const { data: existingForUser } = await supabaseAdmin
        .from('client_portal_access')
        .select('id, client_id, status')
        .eq('auth_user_id', authUserId)
        .maybeSingle();

    if (existingForUser && existingForUser.client_id !== clientId) {
        return {
            ok: false,
            status: 409,
            error: 'Esta cuenta de usuario ya está vinculada a otra clienta en el Portal M09.',
        };
    }

    const { data: existingForClient } = await supabaseAdmin
        .from('client_portal_access')
        .select('id, auth_user_id, status')
        .eq('client_id', clientId)
        .maybeSingle();

    if (
        existingForClient &&
        existingForClient.auth_user_id &&
        existingForClient.auth_user_id !== authUserId
    ) {
        return {
            ok: false,
            status: 409,
            error: 'La ficha de clienta seleccionada ya tiene otra cuenta vinculada en el Portal M09.',
        };
    }

    if (existingForClient) {
        const { error: updErr } = await supabaseAdmin
            .from('client_portal_access')
            .update({
                auth_user_id: authUserId,
                status: 'active',
                updated_by: callerId,
            })
            .eq('id', existingForClient.id);

        if (updErr) {
            return {
                ok: false,
                status: 422,
                error: updErr.message || 'No se pudo activar el acceso en client_portal_access.',
            };
        }
        return { ok: true };
    }

    const { error: insErr } = await supabaseAdmin
        .from('client_portal_access')
        .insert({
            client_id: clientId,
            auth_user_id: authUserId,
            status: 'active',
            created_by: callerId,
            updated_by: callerId,
        });

    if (insErr) {
        return {
            ok: false,
            status: 422,
            error: insErr.message || 'No se pudo crear el acceso en client_portal_access.',
        };
    }

    return { ok: true };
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
        const { data: callerProfile, error: profileErr } = await supabaseAdmin
            .from('profiles')
            .select('role')
            .eq('id', callerId)
            .maybeSingle();

        if (
            profileErr ||
            !callerProfile ||
            !['admin', 'designer'].includes(callerProfile.role)
        ) {
            return jsonResponse(
                {
                    success: false,
                    error: 'Acceso denegado: solo Diseñadora o Administrador pueden gestionar solicitudes.',
                },
                403
            );
        }

        let body: Record<string, unknown> = {};
        try {
            body = await req.json();
        } catch {
            return jsonResponse({ success: false, error: 'Cuerpo JSON inválido.' }, 400);
        }

        const action = String(body.action || 'list').trim();

        // ------------------------------------------------------------------
        // 1. LISTAR SOLICITUDES Y CUENTAS AUTO-REGISTRADAS
        // ------------------------------------------------------------------
        if (action === 'list') {
            const [profilesRes, accessRes, reviewsRes, clientsRes, consentsRes, authListRes] =
                await Promise.all([
                    supabaseAdmin
                        .from('profiles')
                        .select('id, full_name, email, role, created_at')
                        .eq('role', 'client')
                        .order('created_at', { ascending: false }),
                    supabaseAdmin
                        .from('client_portal_access')
                        .select('id, client_id, auth_user_id, status, created_at'),
                    supabaseAdmin
                        .from('client_registration_reviews')
                        .select('*'),
                    supabaseAdmin
                        .from('clients')
                        .select('id, full_name, email, phone, city, status'),
                    supabaseAdmin
                        .from('user_legal_consents')
                        .select('user_id, consent_type, status')
                        .eq('status', 'granted'),
                    supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
                ]);

            if (profilesRes.error) {
                return jsonResponse(
                    { success: false, error: profilesRes.error.message },
                    500
                );
            }

            const accessByAuthId = new Map<string, any>();
            const linkedClientIds = new Set<string>();
            for (const row of accessRes.data || []) {
                if (row.auth_user_id) {
                    accessByAuthId.set(row.auth_user_id, row);
                }
                if (row.client_id && row.auth_user_id) {
                    linkedClientIds.add(row.client_id);
                }
            }

            const reviewByAuthId = new Map<string, any>();
            for (const row of reviewsRes.data || []) {
                reviewByAuthId.set(row.auth_user_id, row);
            }

            const clientById = new Map<string, any>();
            const unlinkedClientByEmail = new Map<string, any>();
            for (const c of clientsRes.data || []) {
                clientById.set(c.id, c);
                const emailKey = (c.email || '').trim().toLowerCase();
                if (emailKey && !linkedClientIds.has(c.id) && !unlinkedClientByEmail.has(emailKey)) {
                    unlinkedClientByEmail.set(emailKey, c);
                }
            }

            const consentsByUser = new Map<string, Set<string>>();
            for (const row of consentsRes.data || []) {
                if (!consentsByUser.has(row.user_id)) {
                    consentsByUser.set(row.user_id, new Set<string>());
                }
                consentsByUser.get(row.user_id)!.add(row.consent_type);
            }

            const emailConfirmedMap = new Map<string, string | null>();
            const authMetaPhoneMap = new Map<string, string | null>();
            for (const au of authListRes.data?.users || []) {
                emailConfirmedMap.set(au.id, au.email_confirmed_at || null);
                const metaPhone =
                    typeof au.user_metadata?.phone === 'string'
                        ? au.user_metadata.phone.trim()
                        : null;
                authMetaPhoneMap.set(au.id, metaPhone || null);
            }

            const items: any[] = [];
            let pendingCount = 0;
            let approvedCount = 0;
            let rejectedCount = 0;

            for (const p of profilesRes.data || []) {
                const portalAccess = accessByAuthId.get(p.id) || null;
                const review = reviewByAuthId.get(p.id) || null;

                // Si ya estaba vinculado en M09 sin pasar por esta bandeja, no se muestra como pendiente
                if (portalAccess && review?.status !== 'approved') {
                    continue;
                }

                let derivedStatus: 'pending' | 'approved' | 'rejected' = 'pending';
                if (portalAccess && review?.status === 'approved') {
                    derivedStatus = 'approved';
                } else if (review?.status === 'rejected') {
                    derivedStatus = 'rejected';
                } else {
                    derivedStatus = 'pending';
                }

                if (derivedStatus === 'pending') pendingCount += 1;
                if (derivedStatus === 'approved') approvedCount += 1;
                if (derivedStatus === 'rejected') rejectedCount += 1;

                const emailKey = (p.email || '').trim().toLowerCase();
                const linkedClientId =
                    portalAccess?.client_id || review?.linked_client_id || null;
                const linkedClient = linkedClientId ? clientById.get(linkedClientId) || null : null;
                const matchingClient =
                    !linkedClient && emailKey ? unlinkedClientByEmail.get(emailKey) || null : null;

                const userConsentSet = consentsByUser.get(p.id) || new Set<string>();
                const hasRequiredConsents =
                    userConsentSet.has('AGE_CONFIRMATION') &&
                    userConsentSet.has('TERMS_OF_SERVICE') &&
                    userConsentSet.has('PRIVACY_POLICY');

                items.push({
                    auth_user_id: p.id,
                    full_name: p.full_name || emailKey.split('@')[0] || 'Clienta',
                    email: p.email || '',
                    phone_contact: review?.phone_contact || authMetaPhoneMap.get(p.id) || null,
                    created_at: p.created_at,
                    email_confirmed_at: emailConfirmedMap.get(p.id) || null,
                    has_required_consents: hasRequiredConsents,
                    marketing_opt_in: userConsentSet.has('MARKETING_OPT_IN'),
                    status: derivedStatus,
                    portal_access_status: portalAccess?.status || null,
                    linked_client_id: linkedClientId,
                    linked_client_name: linkedClient?.full_name || null,
                    matching_client: matchingClient
                        ? {
                              id: matchingClient.id,
                              full_name: matchingClient.full_name,
                              email: matchingClient.email,
                              phone: matchingClient.phone,
                              city: matchingClient.city,
                              status: matchingClient.status,
                          }
                        : null,
                    review_notes: review?.review_notes || null,
                    atelier_notified_at: review?.atelier_notified_at || null,
                    welcome_email_sent_at: review?.welcome_email_sent_at || null,
                    reviewed_at: review?.reviewed_at || null,
                });
            }

            return jsonResponse({
                success: true,
                items,
                counts: {
                    pending: pendingCount,
                    approved: approvedCount,
                    rejected: rejectedCount,
                },
            });
        }

        const authUserId = String(body.auth_user_id || '').trim();
        if (!UUID_REGEX.test(authUserId)) {
            return jsonResponse({ success: false, error: 'auth_user_id inválido.' }, 400);
        }

        const { data: targetProfile } = await supabaseAdmin
            .from('profiles')
            .select('id, full_name, email, role')
            .eq('id', authUserId)
            .maybeSingle();

        if (!targetProfile || targetProfile.role !== 'client') {
            return jsonResponse(
                {
                    success: false,
                    error: 'La cuenta indicada no corresponde a una cuenta de clienta.',
                },
                404
            );
        }

        // ------------------------------------------------------------------
        // 2. APROBAR VINCULANDO A CLIENTA EXISTENTE EN M01
        // ------------------------------------------------------------------
        if (action === 'approve_existing') {
            const clientId = String(body.client_id || '').trim();
            if (!UUID_REGEX.test(clientId)) {
                return jsonResponse({ success: false, error: 'client_id inválido.' }, 400);
            }

            const { data: clientRow } = await supabaseAdmin
                .from('clients')
                .select('id, full_name, email')
                .eq('id', clientId)
                .maybeSingle();

            if (!clientRow) {
                return jsonResponse(
                    { success: false, error: 'La ficha de clienta seleccionada no existe.' },
                    404
                );
            }

            const portalLink = await upsertPortalAccessActive({
                supabaseAdmin,
                clientId,
                authUserId,
                callerId,
            });
            if (!portalLink.ok) {
                return jsonResponse(
                    { success: false, error: portalLink.error },
                    portalLink.status
                );
            }

            const nowIso = new Date().toISOString();
            const reviewNotes =
                typeof body.review_notes === 'string' && body.review_notes.trim()
                    ? body.review_notes.trim().slice(0, 400)
                    : null;

            const shouldSendWelcome = body.send_welcome_email !== false;
            const recipientEmail = (targetProfile.email || clientRow.email || '').trim();
            const welcomeRes = shouldSendWelcome
                ? await sendWelcomePortalEmail({
                      supabaseAdmin,
                      recipientEmail,
                      clientName: clientRow.full_name || targetProfile.full_name || 'Estimada Clienta',
                  })
                : { sent: false, error: null };

            await supabaseAdmin.from('client_registration_reviews').upsert(
                {
                    auth_user_id: authUserId,
                    status: 'approved',
                    linked_client_id: clientId,
                    review_notes: reviewNotes,
                    welcome_email_sent_at: welcomeRes.sent ? nowIso : null,
                    reviewed_by: callerId,
                    reviewed_at: nowIso,
                },
                { onConflict: 'auth_user_id' }
            );

            return jsonResponse({
                success: true,
                client_id: clientId,
                portal_access_status: 'active',
                welcome_email_sent: welcomeRes.sent,
                welcome_email_error: welcomeRes.error,
                message: welcomeRes.sent
                    ? `Ingreso aprobado y vinculado a ${clientRow.full_name}. Correo de bienvenida enviado.`
                    : `Ingreso aprobado y vinculado a ${clientRow.full_name}.`,
            });
        }

        // ------------------------------------------------------------------
        // 3. CREAR FICHA EN M01 Y APROBAR INGRESO AL PORTAL
        // ------------------------------------------------------------------
        if (action === 'approve_create_client') {
            const targetEmail = (targetProfile.email || '').trim().toLowerCase();
            const resolvedName = (
                (typeof body.full_name === 'string' && body.full_name.trim()) ||
                targetProfile.full_name ||
                targetEmail.split('@')[0] ||
                'Nueva Clienta'
            )
                .trim()
                .slice(0, 140);
            const resolvedPhone =
                typeof body.phone === 'string' && body.phone.trim()
                    ? body.phone.trim().slice(0, 40)
                    : null;
            const resolvedCity =
                typeof body.city === 'string' && body.city.trim()
                    ? body.city.trim().slice(0, 80)
                    : null;

            let clientId: string | null = null;
            let resolvedClientName = resolvedName;

            if (targetEmail) {
                const { data: existingByEmail } = await supabaseAdmin
                    .from('clients')
                    .select('id, full_name, email')
                    .ilike('email', targetEmail)
                    .limit(1)
                    .maybeSingle();

                if (existingByEmail) {
                    const { data: existingAccess } = await supabaseAdmin
                        .from('client_portal_access')
                        .select('id, auth_user_id')
                        .eq('client_id', existingByEmail.id)
                        .maybeSingle();

                    if (!existingAccess || !existingAccess.auth_user_id || existingAccess.auth_user_id === authUserId) {
                        clientId = existingByEmail.id;
                        resolvedClientName = existingByEmail.full_name || resolvedName;
                    }
                }
            }

            if (!clientId) {
                const { data: insertedClient, error: insertClientErr } = await supabaseAdmin
                    .from('clients')
                    .insert({
                        full_name: resolvedName,
                        email: targetEmail || null,
                        phone: resolvedPhone,
                        city: resolvedCity,
                        status: 'active',
                        created_by: callerId,
                    })
                    .select('id, full_name')
                    .single();

                if (insertClientErr || !insertedClient) {
                    return jsonResponse(
                        {
                            success: false,
                            error:
                                insertClientErr?.message ||
                                'No se pudo crear la ficha en M01 Clientas.',
                        },
                        422
                    );
                }

                clientId = insertedClient.id;
                resolvedClientName = insertedClient.full_name;
            }

            const portalLink = await upsertPortalAccessActive({
                supabaseAdmin,
                clientId,
                authUserId,
                callerId,
            });
            if (!portalLink.ok) {
                return jsonResponse(
                    { success: false, error: portalLink.error },
                    portalLink.status
                );
            }

            const nowIso = new Date().toISOString();
            const reviewNotes =
                typeof body.review_notes === 'string' && body.review_notes.trim()
                    ? body.review_notes.trim().slice(0, 400)
                    : null;
            const shouldSendWelcome = body.send_welcome_email !== false;

            const welcomeRes = shouldSendWelcome
                ? await sendWelcomePortalEmail({
                      supabaseAdmin,
                      recipientEmail: targetEmail,
                      clientName: resolvedClientName,
                  })
                : { sent: false, error: null };

            await supabaseAdmin.from('client_registration_reviews').upsert(
                {
                    auth_user_id: authUserId,
                    status: 'approved',
                    linked_client_id: clientId,
                    phone_contact: resolvedPhone,
                    review_notes: reviewNotes,
                    welcome_email_sent_at: welcomeRes.sent ? nowIso : null,
                    reviewed_by: callerId,
                    reviewed_at: nowIso,
                },
                { onConflict: 'auth_user_id' }
            );

            return jsonResponse({
                success: true,
                client_id: clientId,
                portal_access_status: 'active',
                welcome_email_sent: welcomeRes.sent,
                welcome_email_error: welcomeRes.error,
                message: welcomeRes.sent
                    ? `Ficha creada para ${resolvedClientName}, acceso M09 activado y correo de bienvenida enviado.`
                    : `Ficha creada para ${resolvedClientName} y acceso M09 activado.`,
            });
        }

        // ------------------------------------------------------------------
        // 4. RECHAZAR / ARCHIVAR SOLICITUD (PORTAL SIGUE BLOQUEADO)
        // ------------------------------------------------------------------
        if (action === 'reject') {
            const nowIso = new Date().toISOString();
            const reviewNotes =
                typeof body.review_notes === 'string' && body.review_notes.trim()
                    ? body.review_notes.trim().slice(0, 400)
                    : 'Solicitud archivada desde bandeja de revisión.';

            const { error: rejErr } = await supabaseAdmin
                .from('client_registration_reviews')
                .upsert(
                    {
                        auth_user_id: authUserId,
                        status: 'rejected',
                        review_notes: reviewNotes,
                        reviewed_by: callerId,
                        reviewed_at: nowIso,
                    },
                    { onConflict: 'auth_user_id' }
                );

            if (rejErr) {
                return jsonResponse({ success: false, error: rejErr.message }, 500);
            }

            return jsonResponse({
                success: true,
                message: 'Solicitud archivada. La cuenta permanece bloqueada bajo M09 Zero Trust.',
            });
        }

        // ------------------------------------------------------------------
        // 5. RESTAURAR A PENDIENTES
        // ------------------------------------------------------------------
        if (action === 'restore') {
            const nowIso = new Date().toISOString();
            const { error: resErr } = await supabaseAdmin
                .from('client_registration_reviews')
                .upsert(
                    {
                        auth_user_id: authUserId,
                        status: 'pending',
                        reviewed_by: callerId,
                        reviewed_at: nowIso,
                    },
                    { onConflict: 'auth_user_id' }
                );

            if (resErr) {
                return jsonResponse({ success: false, error: resErr.message }, 500);
            }

            return jsonResponse({
                success: true,
                message: 'Solicitud restaurada a la bandeja de pendientes.',
            });
        }

        return jsonResponse({ success: false, error: `Acción no soportada: ${action}` }, 400);
    } catch (unexpectedErr) {
        const msg =
            unexpectedErr instanceof Error
                ? unexpectedErr.message
                : 'Error inesperado al gestionar solicitudes de registro.';
        return jsonResponse({ success: false, error: msg }, 500);
    }
});
