// ==============================================================================
// ATELIER DIGITAL — SUPABASE EDGE FUNCTION: PORTAL-MEDIA-SIGNER (M09 P2)
// Archivo: supabase/functions/portal-media-signer/index.ts
// ==============================================================================
// Pasarela server-side Zero Trust (solo lectura) para emisión de URLs firmadas
// efímeras sobre Storage privado (design-assets y commercial-assets):
//   - El cliente jamás envía bucket, storage_path, URL ni TTL arbitrario.
//   - Solo acepta POST { creation_id, media_kind, entity_id }.
//   - Rechaza parámetros inesperados, path traversal, URLs externas y client-photos.
//   - Valida JWT vía supabaseAdmin.auth.getUser(jwt), acceso 'active',
//     propiedad de creación, doble compuerta con deny-overrides y vínculo real en BD.
//   - Emite URLs con TTL fijo de 300 s (máximo duro 600 s) y Cache-Control: no-store.
//   - Cero registro de URLs firmadas, tokens o storage_path en logs.
// ==============================================================================

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

export const corsHeaders: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const DEFAULT_SIGNED_TTL_SECONDS = 300;
export const MAX_SIGNED_TTL_SECONDS = 600;

export const ALLOWED_MEDIA_KINDS = new Set(['moodboard_item', 'material_swatch'] as const);
export const ALLOWED_BUCKETS = new Set(['design-assets', 'commercial-assets'] as const);
export const ALLOWED_REQUEST_KEYS = new Set(['creation_id', 'media_kind', 'entity_id']);
export const ELIGIBLE_MOODBOARD_STATUSES = new Set(['in_review', 'approved']);
export const ELIGIBLE_PROPOSAL_STATUSES = new Set(['submitted', 'approved']);

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PortalSignerMediaKind = 'moodboard_item' | 'material_swatch';
export type PortalSignerBucket = 'design-assets' | 'commercial-assets';

function jsonResponse(payload: Record<string, unknown>, status: number): Response {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            ...corsHeaders,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            Pragma: 'no-cache',
        },
    });
}

/**
 * Valida y normaliza un storage_path proveniente exclusivamente de BD.
 * Rechaza traversal ('..'), barras invertidas, rutas absolutas, esquemas HTTP/DATA
 * y caracteres de control o query strings.
 */
export function normalizeAndValidateStoragePath(rawPath: unknown): string | null {
    if (typeof rawPath !== 'string') return null;
    const trimmed = rawPath.trim();
    if (!trimmed || trimmed.length > 512) return null;
    if (/[\r\n\0?\\#]/.test(trimmed)) return null;
    if (trimmed.startsWith('/')) return null;

    const lower = trimmed.toLowerCase();
    if (
        lower.startsWith('http://') ||
        lower.startsWith('https://') ||
        lower.startsWith('data:') ||
        lower.startsWith('file:') ||
        lower.includes('%2e') ||
        lower.includes('%2f') ||
        lower.includes('%5c')
    ) {
        return null;
    }

    const segments = trimmed.split('/');
    if (segments.length < 2) return null;
    for (const seg of segments) {
        if (!seg || seg === '.' || seg === '..' || seg.includes('..')) {
            return null;
        }
    }

    if (!/^[a-zA-Z0-9][a-zA-Z0-9/_\-.]*$/.test(trimmed)) {
        return null;
    }

    return trimmed;
}

/**
 * Paridad estricta con public.has_portal_permission() para recursos scoped por creación
 * ('creations', 'sketches', 'fabrics') con precedencia de deny-overrides.
 */
export function evaluateCreationPermissionWithDenyOverride(
    permissions: Array<{
        creation_id?: string | null;
        resource?: string | null;
        action?: string | null;
        is_granted?: boolean | null;
    }>,
    resource: 'creations' | 'sketches' | 'fabrics',
    creationId: string
): boolean {
    const targetCreation = creationId.toLowerCase();
    const matchingRows = permissions.filter(
        (row) =>
            typeof row.creation_id === 'string' &&
            row.creation_id.toLowerCase() === targetCreation &&
            row.resource === resource &&
            row.action === 'view'
    );

    if (matchingRows.length === 0) {
        return false;
    }

    // Deny-override explícito: cualquier fila con is_granted !== true deniega
    if (matchingRows.some((row) => row.is_granted !== true)) {
        return false;
    }

    return true;
}

export interface PortalMediaSignerDependencies {
    supabaseAdmin: any;
    ttlSeconds?: number;
}

export async function handlePortalMediaSignRequest(
    req: Request,
    deps?: PortalMediaSignerDependencies
): Promise<Response> {
    if (req.method === 'OPTIONS') {
        return new Response(null, {
            status: 204,
            headers: {
                ...corsHeaders,
                'Cache-Control': 'no-store',
            },
        });
    }

    if (req.method !== 'POST') {
        return jsonResponse(
            {
                ok: false,
                code: 'METHOD_NOT_ALLOWED',
                message: 'Método HTTP no permitido.',
            },
            405
        );
    }

    // Compuerta 1: Validación estricta de payload sin parámetros inesperados
    let rawBody: unknown;
    try {
        const rawText = await req.text();
        if (!rawText || rawText.length > 4096) {
            return jsonResponse(
                {
                    ok: false,
                    code: 'INVALID_REQUEST',
                    message: 'Solicitud de recurso inválida.',
                },
                400
            );
        }
        rawBody = JSON.parse(rawText);
    } catch {
        return jsonResponse(
            {
                ok: false,
                code: 'INVALID_REQUEST',
                message: 'Solicitud de recurso inválida.',
            },
            400
        );
    }

    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
        return jsonResponse(
            {
                ok: false,
                code: 'INVALID_REQUEST',
                message: 'Solicitud de recurso inválida.',
            },
            400
        );
    }

    const bodyRecord = rawBody as Record<string, unknown>;
    const bodyKeys = Object.keys(bodyRecord);
    if (
        bodyKeys.length !== ALLOWED_REQUEST_KEYS.size ||
        bodyKeys.some((k) => !ALLOWED_REQUEST_KEYS.has(k))
    ) {
        return jsonResponse(
            {
                ok: false,
                code: 'INVALID_REQUEST',
                message: 'Solicitud de recurso inválida.',
            },
            400
        );
    }

    const creationId =
        typeof bodyRecord.creation_id === 'string' ? bodyRecord.creation_id.trim() : '';
    const entityId =
        typeof bodyRecord.entity_id === 'string' ? bodyRecord.entity_id.trim() : '';
    const mediaKindRaw =
        typeof bodyRecord.media_kind === 'string' ? bodyRecord.media_kind.trim() : '';

    if (
        !UUID_REGEX.test(creationId) ||
        !UUID_REGEX.test(entityId) ||
        !ALLOWED_MEDIA_KINDS.has(mediaKindRaw as PortalSignerMediaKind)
    ) {
        return jsonResponse(
            {
                ok: false,
                code: 'INVALID_REQUEST',
                message: 'Solicitud de recurso inválida.',
            },
            400
        );
    }

    const mediaKind = mediaKindRaw as PortalSignerMediaKind;

    // Compuerta 2: JWT Bearer obligatorio validado contra auth.getUser(jwt)
    const authHeader = req.headers.get('authorization') || '';
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    const jwt = bearerMatch ? bearerMatch[1].trim() : '';

    if (!jwt) {
        return jsonResponse(
            {
                ok: false,
                code: 'UNAUTHORIZED',
                message: 'Sesión de portal requerida o expirada.',
            },
            401
        );
    }

    const supabaseAdmin = deps?.supabaseAdmin ?? createSupabaseAdminClientFromEnv();
    if (!supabaseAdmin) {
        return jsonResponse(
            {
                ok: false,
                code: 'SIGNING_UNAVAILABLE',
                message: 'Servicio de firma temporal no disponible.',
            },
            503
        );
    }

    const requestedTtl = deps?.ttlSeconds ?? DEFAULT_SIGNED_TTL_SECONDS;
    const effectiveTtlSeconds =
        Number.isFinite(requestedTtl) && requestedTtl > 0
            ? Math.min(Math.floor(requestedTtl), MAX_SIGNED_TTL_SECONDS)
            : DEFAULT_SIGNED_TTL_SECONDS;

    try {
        const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(jwt);
        const authUserId = authData?.user?.id;
        if (authErr || typeof authUserId !== 'string' || !UUID_REGEX.test(authUserId)) {
            return jsonResponse(
                {
                    ok: false,
                    code: 'UNAUTHORIZED',
                    message: 'Sesión de portal requerida o expirada.',
                },
                401
            );
        }

        // Compuerta 3: Acceso de portal estrictamente 'active'
        const { data: accessRow, error: accessErr } = await supabaseAdmin
            .from('client_portal_access')
            .select('id, client_id, status')
            .eq('auth_user_id', authUserId)
            .maybeSingle();

        if (
            accessErr ||
            !accessRow ||
            accessRow.status !== 'active' ||
            typeof accessRow.client_id !== 'string'
        ) {
            return jsonResponse(
                {
                    ok: false,
                    code: 'FORBIDDEN',
                    message:
                        'No cuentas con autorización activa para consultar este recurso visual.',
                },
                403
            );
        }

        // Compuerta 4: Ownership de creación + doble compuerta + deny-overrides
        const { data: creationRow, error: creationErr } = await supabaseAdmin
            .from('creations')
            .select('id, client_id')
            .eq('id', creationId)
            .maybeSingle();

        if (
            creationErr ||
            !creationRow ||
            typeof creationRow.client_id !== 'string' ||
            creationRow.client_id.toLowerCase() !== accessRow.client_id.toLowerCase()
        ) {
            return jsonResponse(
                {
                    ok: false,
                    code: 'FORBIDDEN',
                    message:
                        'No cuentas con autorización activa para consultar este recurso visual.',
                },
                403
            );
        }

        const { data: permissionRows, error: permErr } = await supabaseAdmin
            .from('client_portal_permissions')
            .select('creation_id, resource, action, is_granted')
            .eq('portal_access_id', accessRow.id);

        if (permErr || !Array.isArray(permissionRows)) {
            return jsonResponse(
                {
                    ok: false,
                    code: 'FORBIDDEN',
                    message:
                        'No cuentas con autorización activa para consultar este recurso visual.',
                },
                403
            );
        }

        const canViewCreation = evaluateCreationPermissionWithDenyOverride(
            permissionRows,
            'creations',
            creationId
        );
        const requiredResource = mediaKind === 'moodboard_item' ? 'sketches' : 'fabrics';
        const canViewMediaResource = evaluateCreationPermissionWithDenyOverride(
            permissionRows,
            requiredResource,
            creationId
        );

        if (!canViewCreation || !canViewMediaResource) {
            return jsonResponse(
                {
                    ok: false,
                    code: 'FORBIDDEN',
                    message:
                        'No cuentas con autorización activa para consultar este recurso visual.',
                },
                403
            );
        }

        // Compuerta 5: Resolución autorizada de entidad + bucket allowlist + higiene de path
        let resolvedBucket: PortalSignerBucket | null = null;
        let resolvedPath: string | null = null;

        if (mediaKind === 'moodboard_item') {
            const { data: itemRow, error: itemErr } = await supabaseAdmin
                .from('moodboard_items')
                .select('id, moodboard_id, creation_id, item_type, storage_path')
                .eq('id', entityId)
                .maybeSingle();

            if (
                itemErr ||
                !itemRow ||
                typeof itemRow.creation_id !== 'string' ||
                itemRow.creation_id.toLowerCase() !== creationId.toLowerCase()
            ) {
                return jsonResponse(
                    {
                        ok: false,
                        code: 'MEDIA_NOT_AVAILABLE',
                        message: 'El recurso visual no está disponible en este dossier.',
                    },
                    404
                );
            }

            if (itemRow.item_type === 'editorial_note' || !itemRow.moodboard_id) {
                return jsonResponse(
                    {
                        ok: false,
                        code: 'MEDIA_NOT_AVAILABLE',
                        message: 'El recurso visual no está disponible en este dossier.',
                    },
                    404
                );
            }

            const { data: moodboardRow, error: mbErr } = await supabaseAdmin
                .from('creation_moodboards')
                .select('id, creation_id, status')
                .eq('id', itemRow.moodboard_id)
                .eq('creation_id', creationId)
                .maybeSingle();

            if (
                mbErr ||
                !moodboardRow ||
                !ELIGIBLE_MOODBOARD_STATUSES.has(String(moodboardRow.status || ''))
            ) {
                return jsonResponse(
                    {
                        ok: false,
                        code: 'MEDIA_NOT_AVAILABLE',
                        message: 'El recurso visual no está disponible en este dossier.',
                    },
                    404
                );
            }

            resolvedBucket = 'design-assets';
            resolvedPath = normalizeAndValidateStoragePath(itemRow.storage_path);
        } else {
            // mediaKind === 'material_swatch'
            const isLinkedToCreation = await verifyMaterialLinkedToCreation(
                supabaseAdmin,
                creationId,
                entityId
            );

            if (!isLinkedToCreation) {
                return jsonResponse(
                    {
                        ok: false,
                        code: 'MEDIA_NOT_AVAILABLE',
                        message: 'El recurso visual no está disponible en este dossier.',
                    },
                    404
                );
            }

            const { data: matRow, error: matErr } = await supabaseAdmin
                .from('atelier_materials')
                .select('id, is_active, storage_path')
                .eq('id', entityId)
                .maybeSingle();

            if (matErr || !matRow || matRow.is_active !== true) {
                return jsonResponse(
                    {
                        ok: false,
                        code: 'MEDIA_NOT_AVAILABLE',
                        message: 'El recurso visual no está disponible en este dossier.',
                    },
                    404
                );
            }

            resolvedBucket = 'commercial-assets';
            resolvedPath = normalizeAndValidateStoragePath(matRow.storage_path);
        }

        if (!resolvedBucket || !ALLOWED_BUCKETS.has(resolvedBucket) || !resolvedPath) {
            return jsonResponse(
                {
                    ok: false,
                    code: 'MEDIA_NOT_AVAILABLE',
                    message: 'El recurso visual no está disponible en este dossier.',
                },
                404
            );
        }

        // Compuerta 6: Emisión efímera (TTL <= 600s, sin persistencia ni logs sensibles)
        const { data: signedData, error: signedErr } = await supabaseAdmin.storage
            .from(resolvedBucket)
            .createSignedUrl(resolvedPath, effectiveTtlSeconds);

        if (signedErr || !signedData?.signedUrl) {
            return jsonResponse(
                {
                    ok: false,
                    code: 'SIGNING_UNAVAILABLE',
                    message: 'No fue posible preparar temporalmente la vista del archivo.',
                },
                502
            );
        }

        const expiresAt = new Date(Date.now() + effectiveTtlSeconds * 1000).toISOString();

        return jsonResponse(
            {
                ok: true,
                signedUrl: signedData.signedUrl,
                expiresAt,
                ttlSeconds: effectiveTtlSeconds,
                mediaKind,
                entityId,
            },
            200
        );
    } catch {
        console.error('[portal-media-signer] Error controlado al resolver recurso visual.');
        return jsonResponse(
            {
                ok: false,
                code: 'SIGNING_UNAVAILABLE',
                message: 'No fue posible preparar temporalmente la vista del archivo.',
            },
            500
        );
    }
}

async function verifyMaterialLinkedToCreation(
    supabaseAdmin: any,
    creationId: string,
    materialId: string
): Promise<boolean> {
    const targetMaterial = materialId.toLowerCase();

    // Ruta 1: creation_proposals (submitted/approved) -> creation_proposal_items (item_type = 'material')
    const { data: proposals } = await supabaseAdmin
        .from('creation_proposals')
        .select('id, status')
        .eq('creation_id', creationId);

    const eligibleProposalIds = Array.isArray(proposals)
        ? proposals
              .filter(
                  (p: any) =>
                      typeof p?.id === 'string' &&
                      ELIGIBLE_PROPOSAL_STATUSES.has(String(p?.status || ''))
              )
              .map((p: any) => p.id)
        : [];

    if (eligibleProposalIds.length > 0) {
        const { data: propItems } = await supabaseAdmin
            .from('creation_proposal_items')
            .select('id, proposal_id, item_type, material_id')
            .in('proposal_id', eligibleProposalIds);

        const matchedProposalItem = Array.isArray(propItems)
            ? propItems.some(
                  (item: any) =>
                      item?.item_type === 'material' &&
                      typeof item?.material_id === 'string' &&
                      item.material_id.toLowerCase() === targetMaterial
              )
            : false;

        if (matchedProposalItem) {
            return true;
        }
    }

    // Ruta 2: moodboard_items (item_type = 'fabric_swatch' con metadata.material_id) en moodboard elegible
    const { data: moodboard } = await supabaseAdmin
        .from('creation_moodboards')
        .select('id, status')
        .eq('creation_id', creationId)
        .maybeSingle();

    if (!moodboard || !ELIGIBLE_MOODBOARD_STATUSES.has(String(moodboard.status || ''))) {
        return false;
    }

    const { data: swatchItems } = await supabaseAdmin
        .from('moodboard_items')
        .select('id, moodboard_id, item_type, metadata')
        .eq('creation_id', creationId)
        .eq('moodboard_id', moodboard.id);

    if (!Array.isArray(swatchItems)) {
        return false;
    }

    return swatchItems.some((item: any) => {
        if (item?.item_type !== 'fabric_swatch') return false;
        const linkedId = item?.metadata?.material_id;
        return typeof linkedId === 'string' && linkedId.trim().toLowerCase() === targetMaterial;
    });
}

function createSupabaseAdminClientFromEnv(): any | null {
    if (typeof Deno === 'undefined') return null;
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    if (!supabaseUrl || !serviceRoleKey) return null;
    return createClient(supabaseUrl, serviceRoleKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
        },
    });
}

if (typeof Deno !== 'undefined' && Deno.env.get('DENO_DEPLOYMENT_ID')) {
    serve((req: Request) => handlePortalMediaSignRequest(req));
}
