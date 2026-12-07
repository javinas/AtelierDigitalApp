// ==============================================================================
// ATELIER DIGITAL — PRUEBAS M09 P4: APROBACIONES Y OBSERVACIONES DE CLIENTA
// Archivo: src/utils/__tests__/portalP4ClientInteractions.test.ts
// ==============================================================================
// 100% aisladas en memoria / archivos locales (CERO escrituras remotas).
// ==============================================================================

import { test, expect } from '@playwright/test';
import {
    acknowledgePortalInteraction,
    fetchClientInteractionsForDesigner,
    fetchPortalCreationInteractionsView,
    formatPortalInteractionTopicLabel,
    formatPortalInteractionTypeLabel,
    PORTAL_DESIGNER_NOTE_MAX_CHARS,
    PORTAL_INTERACTION_MAX_CHARS,
    submitPortalClientInteraction,
    validateClientInteractionInput,
} from '../../services/portalInteractionsService';

declare const require: (id: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const VALID_CREATION_UUID = '90215c93-666b-45e7-9b52-08a35f4d5e5b';
const VALID_CLIENT_UUID = '754e096a-989f-4338-bb71-966ccd236043';
const VALID_INTERACTION_UUID = '11111111-2222-4333-8444-555555555555';

test.describe('M09 P4 — Aprobaciones y Observaciones Auditadas de Clienta', () => {
    test('P4-T01: Auditoría estática SQL PG 17, Zero Trust, inmutabilidad y preservación C15', () => {
        const sqlPath = path.join(
            ROOT,
            'supabase/migrations/20261207150000_m09_p4_client_interactions.sql',
        );
        const sql = fs.readFileSync(sqlPath, 'utf8').replace(/\r\n/g, '\n');

        expect(sql).toContain('BEGIN;');
        expect(sql).toContain('COMMIT;');
        expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.client_portal_interactions');
        expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
        expect(sql).toContain('protect_portal_interaction_content');
        expect(sql).toContain('security_barrier = true, security_invoker = false');
        expect(sql).toContain('ALTER VIEW public.v_portal_creation_interactions OWNER TO atelier_portal_reader');
        expect(sql).toContain('REVOKE CREATE ON SCHEMA public FROM atelier_portal_reader');
        expect(sql).toContain('submit_portal_client_interaction_m09');
        expect(sql).toContain('acknowledge_portal_interaction_m09');
        expect(sql).toContain('SET search_path = \'\'');
        expect(sql).toContain('141693a0-01e8-498a-bbb3-1c4f98036543');
        expect(sql).toContain('v_all_views_count <> 12');
        expect(sql).not.toMatch(/GRANT\s+USAGE\s+ON\s+SCHEMA\s+auth\s+TO\s+atelier_portal_reader/i);
        expect(sql).not.toMatch(/portal_owns_creation\s*\(/i);
    });

    test('P4-T02: Validación de entrada, lectura curada y envío Zero Trust (42501 / PGRST205 / éxito)', async () => {
        expect(
            validateClientInteractionInput({
                creationId: 'not-a-uuid',
                interactionType: 'client_observation',
                message: 'Hola atelier',
            }).valid,
        ).toBe(false);

        expect(
            validateClientInteractionInput({
                creationId: VALID_CREATION_UUID,
                interactionType: 'client_observation',
                message: 'ab',
            }).valid,
        ).toBe(false);

        expect(
            validateClientInteractionInput({
                creationId: VALID_CREATION_UUID,
                interactionType: 'sketch_approval',
                message: 'x'.repeat(PORTAL_INTERACTION_MAX_CHARS + 1),
            }).valid,
        ).toBe(false);

        expect(
            validateClientInteractionInput({
                creationId: VALID_CREATION_UUID,
                interactionType: 'sketch_approval',
                topic: 'sketches',
                message: 'Apruebo los bocetos presentados.',
            }).valid,
        ).toBe(true);

        // Pre-migración (PGRST205) degradada honestamente
        const mockMissingView = {
            from: () => ({
                select: () => ({
                    eq: () => ({
                        order: async () => ({
                            data: null,
                            error: { code: 'PGRST205', message: 'Could not find the table' },
                        }),
                    }),
                }),
            }),
        };
        const missingRes = await fetchPortalCreationInteractionsView(VALID_CREATION_UUID, {
            dbClient: mockMissingView,
        });
        expect(missingRes.ok).toBe(false);
        expect(missingRes.status).toBe('backend_unavailable');

        // Permiso denegado (42501) en RPC Zero Trust
        const mockDeniedRpc = {
            rpc: async () => ({
                data: null,
                error: { code: '42501', message: 'permission denied' },
            }),
        };
        const deniedRes = await submitPortalClientInteraction(
            {
                creationId: VALID_CREATION_UUID,
                interactionType: 'sketch_approval',
                topic: 'sketches',
                message: 'Apruebo boceto',
            },
            { dbClient: mockDeniedRpc },
        );
        expect(deniedRes.ok).toBe(false);
        expect(deniedRes.errorCode).toBe('42501');

        // Envío exitoso
        let capturedRpcArgs: any = null;
        const mockOkRpc = {
            rpc: async (fn: string, args: any) => {
                capturedRpcArgs = { fn, args };
                return {
                    data: {
                        id: VALID_INTERACTION_UUID,
                        creation_id: VALID_CREATION_UUID,
                        interaction_type: 'sketch_approval',
                        topic: 'sketches',
                        message: 'Apruebo boceto',
                        status: 'pending_review',
                        designer_note: null,
                        reviewed_at: null,
                        created_at: '2026-12-07T14:00:00Z',
                    },
                    error: null,
                };
            },
        };
        const okRes = await submitPortalClientInteraction(
            {
                creationId: VALID_CREATION_UUID,
                interactionType: 'sketch_approval',
                topic: 'sketches',
                message: '  Apruebo boceto  ',
            },
            { dbClient: mockOkRpc },
        );
        expect(okRes.ok).toBe(true);
        expect(okRes.data?.status).toBe('pending_review');
        expect(capturedRpcArgs).toEqual({
            fn: 'submit_portal_client_interaction_m09',
            args: {
                p_creation_id: VALID_CREATION_UUID,
                p_interaction_type: 'sketch_approval',
                p_topic: 'sketches',
                p_message: 'Apruebo boceto',
            },
        });
    });

    test('P4-T03: Flujo de Diseñadora/Admin (lectura, acuse de recibo e integración UI)', async () => {
        const mockDesignerDb = {
            from: () => ({
                select: () => ({
                    eq: () => ({
                        order: () => ({
                            limit: async () => ({
                                data: [
                                    {
                                        id: VALID_INTERACTION_UUID,
                                        portal_access_id: '4a2ad242-32b1-4db0-a55e-d02adf41dc1a',
                                        client_id: VALID_CLIENT_UUID,
                                        creation_id: VALID_CREATION_UUID,
                                        interaction_type: 'client_observation',
                                        topic: 'fabrics',
                                        message: 'Me encantó el mikado marfil',
                                        status: 'pending_review',
                                        designer_note: null,
                                        reviewed_at: null,
                                        created_at: '2026-12-07T14:10:00Z',
                                    },
                                ],
                                error: null,
                            }),
                        }),
                    }),
                }),
            }),
            rpc: async () => ({ data: { id: VALID_INTERACTION_UUID, status: 'acknowledged' }, error: null }),
        };

        const listRes = await fetchClientInteractionsForDesigner(VALID_CLIENT_UUID, {
            dbClient: mockDesignerDb,
        });
        expect(listRes.error).toBeNull();
        expect(listRes.data.length).toBe(1);
        expect(formatPortalInteractionTypeLabel(listRes.data[0].interaction_type)).toContain('Observación');
        expect(formatPortalInteractionTopicLabel(listRes.data[0].topic)).toContain('Telas');

        const tooLongAck = await acknowledgePortalInteraction(
            {
                interactionId: VALID_INTERACTION_UUID,
                designerNote: 'a'.repeat(PORTAL_DESIGNER_NOTE_MAX_CHARS + 5),
            },
            { dbClient: mockDesignerDb },
        );
        expect(tooLongAck.ok).toBe(false);

        const okAck = await acknowledgePortalInteraction(
            {
                interactionId: VALID_INTERACTION_UUID,
                designerNote: '¡Gracias! Avanzamos con el mikado marfil.',
            },
            { dbClient: mockDesignerDb },
        );
        expect(okAck.ok).toBe(true);

        // Integración UI en DossierPortalTab y Portal Cliente
        const dossierSrc = fs.readFileSync(
            path.join(ROOT, 'src/components/clients/dossier/DossierPortalTab.tsx'),
            'utf8',
        );
        const creationDetailSrc = fs.readFileSync(
            path.join(ROOT, 'app/(client)/creation/[id].tsx'),
            'utf8',
        );

        expect(dossierSrc).toContain("'sketches:approve'");
        expect(dossierSrc).toContain("'messaging:observe'");
        expect(dossierSrc).toContain('acknowledgePortalInteraction');
        expect(creationDetailSrc).toContain('CreationInteractionPanel');
        expect(creationDetailSrc).toContain('can_approve_sketches || creation.can_send_observations');
    });
});
