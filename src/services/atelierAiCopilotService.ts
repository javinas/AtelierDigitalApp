// ==============================================================================
// ATELIER DIGITAL — SERVICIO CLIENTE: COPILOTO IA CENTRAL (FASE 1)
// Archivo: src/services/atelierAiCopilotService.ts
// ==============================================================================

import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '../supabase';
import {
    CreationBriefAiProposal,
    FittingAiProposal,
    PersonalMovementAiProposal,
} from '../utils/atelierAiCopilotHelpers';

export interface AiCopilotResult<T> {
    ok: boolean;
    data?: T;
    provider?: string;
    error?: string;
}

async function extractEdgeError(error: unknown, fallback: string): Promise<string> {
    if (error instanceof FunctionsHttpError) {
        try {
            const payload = await error.context.json();
            if (payload?.error) return String(payload.error);
        } catch {
            // ignorar
        }
        return `El Copiloto IA respondió con estado ${error.context.status}.`;
    }
    if (error instanceof Error) return error.message;
    return fallback;
}

export async function analyzeFittingVoiceNote(params: {
    noteText?: string;
    audioBase64?: string;
    audioMimeType?: string;
    roundLabel?: string;
}): Promise<AiCopilotResult<FittingAiProposal>> {
    try {
        const { data, error } = await supabase.functions.invoke('atelier-ai-copilot', {
            body: {
                action: 'm06_voice_fitting_note',
                noteText: params.noteText || '',
                audioBase64: params.audioBase64 || undefined,
                audioMimeType: params.audioMimeType || undefined,
                roundLabel: params.roundLabel || '',
            },
        });
        if (error) {
            return { ok: false, error: await extractEdgeError(error, 'Error consultando Copiloto M06.') };
        }
        if (!data?.ok || !data?.data) {
            return { ok: false, error: data?.error || 'Gemini no devolvió una propuesta válida.' };
        }
        return { ok: true, data: data.data as FittingAiProposal, provider: String(data.provider || 'Gemini') };
    } catch (err) {
        return { ok: false, error: await extractEdgeError(err, 'No fue posible conectar con el Copiloto IA.') };
    }
}

export async function generateCreationBrief(params: {
    briefText: string;
}): Promise<AiCopilotResult<CreationBriefAiProposal>> {
    try {
        const { data, error } = await supabase.functions.invoke('atelier-ai-copilot', {
            body: {
                action: 'm03_creation_brief',
                briefText: params.briefText,
            },
        });
        if (error) {
            return { ok: false, error: await extractEdgeError(error, 'Error consultando Copiloto M03.') };
        }
        if (!data?.ok || !data?.data) {
            return { ok: false, error: data?.error || 'Gemini no devolvió una propuesta válida.' };
        }
        return { ok: true, data: data.data as CreationBriefAiProposal, provider: String(data.provider || 'Gemini') };
    } catch (err) {
        return { ok: false, error: await extractEdgeError(err, 'No fue posible conectar con el Copiloto IA.') };
    }
}

export async function parsePersonalMovementWithAi(params: {
    kind: 'expense' | 'income';
    text?: string;
    imageBase64?: string;
    imageMimeType?: string;
    todayIso: string;
    currencyCode: string;
    accounts: { id: string; name: string }[];
    categories: { id: string; name: string }[];
}): Promise<AiCopilotResult<PersonalMovementAiProposal>> {
    try {
        const { data, error } = await supabase.functions.invoke('atelier-ai-copilot', {
            body: {
                action: 'm14_parse_movement',
                kind: params.kind,
                text: params.text || '',
                imageBase64: params.imageBase64 || undefined,
                imageMimeType: params.imageMimeType || undefined,
                todayIso: params.todayIso,
                currencyCode: params.currencyCode,
                accounts: params.accounts,
                categories: params.categories,
            },
        });
        if (error) {
            return { ok: false, error: await extractEdgeError(error, 'Error consultando Copiloto M14.') };
        }
        if (!data?.ok || !data?.data) {
            return { ok: false, error: data?.error || 'Gemini no pudo extraer datos del movimiento.' };
        }
        return { ok: true, data: data.data as PersonalMovementAiProposal, provider: String(data.provider || 'Gemini') };
    } catch (err) {
        return { ok: false, error: await extractEdgeError(err, 'No fue posible conectar con el Copiloto IA.') };
    }
}
