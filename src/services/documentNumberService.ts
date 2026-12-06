// ==============================================================================
// ATELIER DIGITAL — SERVICIO DE NUMERACIÓN ATÓMICA DOCUMENTAL (ETAPA 2B · C2)
// Archivo: src/services/documentNumberService.ts
// ==============================================================================
// Invoca la RPC atómica public.next_atelier_document_number(p_doc_type, p_period_year)
// definida en 20261206000000_stage2b_prefixes_and_delivery_checklist.sql.
// - Fail-closed ante errores de autorización (42501 / acceso denegado).
// - Degradación controlada EXCLUSIVAMENTE cuando la función RPC aún no está
//   aplicada en la BD remota (42883 / PGRST202), para no romper M03 antes del
//   despliegue SQL autorizado.
// ==============================================================================

import { supabase } from '../supabase';
import {
    DEFAULT_PROJECT_NUMBER_PREFIX,
    DEFAULT_QUOTE_NUMBER_PREFIX,
} from '../types/settings';
import { resolveSafeDocumentPrefix } from '../utils/stage2bConfig';

export type AtelierDocumentNumberType = 'quote' | 'project';

export interface GenerateDocumentNumberOptions {
    dbClient?: any;
    periodYear?: number;
    fallbackPrefix?: string | null;
    allowLegacyFallbackOnMissingRpc?: boolean;
}

export interface GenerateDocumentNumberResult {
    documentNumber: string | null;
    source: 'rpc_sequence' | 'legacy_fallback' | 'error';
    error: string | null;
}

function isRpcMissingError(error: { code?: string; message?: string } | null | undefined): boolean {
    if (!error) return false;
    const code = String(error.code || '').toUpperCase();
    const msg = String(error.message || '');
    return (
        code === '42883' ||
        code === 'PGRST202' ||
        /could not find the function.*next_atelier_document_number/i.test(msg) ||
        /function .*next_atelier_document_number.* does not exist/i.test(msg)
    );
}

function isPermissionDeniedError(
    error: { code?: string; message?: string } | null | undefined,
): boolean {
    if (!error) return false;
    const code = String(error.code || '').toUpperCase();
    const msg = String(error.message || '');
    return (
        code === '42501' ||
        /acceso denegado|permission denied|not authorized|insufficient_privilege/i.test(msg)
    );
}

export async function generateNextDocumentNumber(
    docType: AtelierDocumentNumberType,
    options?: GenerateDocumentNumberOptions,
): Promise<GenerateDocumentNumberResult> {
    const client = options?.dbClient || supabase;
    const defaultPrefix: 'COT' | 'PRJ' =
        docType === 'quote' ? DEFAULT_QUOTE_NUMBER_PREFIX : DEFAULT_PROJECT_NUMBER_PREFIX;
    const allowFallback = options?.allowLegacyFallbackOnMissingRpc ?? true;

    const rpcParams: Record<string, unknown> = {
        p_doc_type: docType,
        ...(typeof options?.periodYear === 'number'
            ? { p_period_year: Math.round(options.periodYear) }
            : {}),
    };

    try {
        if (typeof client?.rpc === 'function') {
            const { data, error } = await client.rpc(
                'next_atelier_document_number',
                rpcParams,
            );

            if (!error && typeof data === 'string' && data.trim().length > 0) {
                return {
                    documentNumber: data.trim(),
                    source: 'rpc_sequence',
                    error: null,
                };
            }

            if (error) {
                // Fail-closed estricto ante denegación de permisos (42501)
                if (isPermissionDeniedError(error)) {
                    return {
                        documentNumber: null,
                        source: 'error',
                        error:
                            error.message ||
                            'Acceso denegado para generar numeración oficial del atelier.',
                    };
                }

                // Fallback acotado únicamente si la migración SQL 2B aún no fue aplicada
                if (allowFallback && isRpcMissingError(error)) {
                    const year = options?.periodYear ?? new Date().getFullYear();
                    const prefix = resolveSafeDocumentPrefix(
                        options?.fallbackPrefix,
                        defaultPrefix,
                    );
                    const randCode = Math.floor(1000 + Math.random() * 9000);
                    return {
                        documentNumber: `${prefix}-${year}-${randCode}`,
                        source: 'legacy_fallback',
                        error: null,
                    };
                }

                return {
                    documentNumber: null,
                    source: 'error',
                    error:
                        error.message ||
                        'No se pudo generar el número consecutivo del documento.',
                };
            }
        }

        // Mock ligero sin método rpc() (compatibilidad con tests aislados previos)
        if (allowFallback) {
            const year = options?.periodYear ?? new Date().getFullYear();
            const prefix = resolveSafeDocumentPrefix(options?.fallbackPrefix, defaultPrefix);
            const randCode = Math.floor(1000 + Math.random() * 9000);
            return {
                documentNumber: `${prefix}-${year}-${randCode}`,
                source: 'legacy_fallback',
                error: null,
            };
        }

        return {
            documentNumber: null,
            source: 'error',
            error: 'RPC next_atelier_document_number no disponible en el cliente actual.',
        };
    } catch (err: unknown) {
        const message =
            err instanceof Error
                ? err.message
                : 'Error inesperado generando la numeración documental.';
        return {
            documentNumber: null,
            source: 'error',
            error: message,
        };
    }
}
