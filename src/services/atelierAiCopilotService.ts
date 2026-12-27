// ==============================================================================
// ATELIER DIGITAL — SERVICIO CLIENTE: COPILOTO IA CENTRAL (FASE 1)
// Archivo: src/services/atelierAiCopilotService.ts
// ==============================================================================

import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '../supabase';
import {
    AppointmentDraftAiResult,
    ClientBriefAiResult,
    CollectionAiResult,
    CreationBriefAiProposal,
    DesignResourceAiProposal,
    ExecutiveInsightAiResult,
    FittingAiProposal,
    MaterialAiProposal,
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

export async function parseMaterialWithAi(params: {
    text?: string;
    imageBase64?: string;
    imageMimeType?: string;
}): Promise<AiCopilotResult<MaterialAiProposal>> {
    try {
        const { data, error } = await supabase.functions.invoke('atelier-ai-copilot', {
            body: {
                action: 'm05_parse_material',
                text: params.text || '',
                imageBase64: params.imageBase64 || undefined,
                imageMimeType: params.imageMimeType || undefined,
            },
        });
        if (error) {
            return { ok: false, error: await extractEdgeError(error, 'Error consultando Copiloto M05.') };
        }
        if (!data?.ok || !data?.data) {
            return { ok: false, error: data?.error || 'Gemini no pudo extraer datos del material.' };
        }
        return { ok: true, data: data.data as MaterialAiProposal, provider: String(data.provider || 'Gemini') };
    } catch (err) {
        return { ok: false, error: await extractEdgeError(err, 'No fue posible conectar con el Copiloto IA.') };
    }
}

export async function curateDesignResourceWithAi(params: {
    text?: string;
    imageBase64?: string;
    imageMimeType?: string;
}): Promise<AiCopilotResult<DesignResourceAiProposal>> {
    try {
        const { data, error } = await supabase.functions.invoke('atelier-ai-copilot', {
            body: {
                action: 'm04_curate_design_resource',
                text: params.text || '',
                imageBase64: params.imageBase64 || undefined,
                imageMimeType: params.imageMimeType || undefined,
            },
        });
        if (error) {
            return { ok: false, error: await extractEdgeError(error, 'Error consultando Copiloto M04.') };
        }
        if (!data?.ok || !data?.data) {
            return { ok: false, error: data?.error || 'Gemini no pudo curar la referencia.' };
        }
        return { ok: true, data: data.data as DesignResourceAiProposal, provider: String(data.provider || 'Gemini') };
    } catch (err) {
        return { ok: false, error: await extractEdgeError(err, 'No fue posible conectar con el Copiloto IA.') };
    }
}

export async function generateExecutiveInsightWithAi(params: {
    sourceModule: 'm11' | 'm13';
    periodLabel: string;
    metrics: Record<string, unknown>;
}): Promise<AiCopilotResult<ExecutiveInsightAiResult>> {
    try {
        const { data, error } = await supabase.functions.invoke('atelier-ai-copilot', {
            body: {
                action: 'executive_insight',
                sourceModule: params.sourceModule,
                periodLabel: params.periodLabel,
                metrics: params.metrics,
            },
        });
        if (error) {
            return { ok: false, error: await extractEdgeError(error, 'Error generando diagnóstico IA.') };
        }
        if (!data?.ok || !data?.data) {
            return { ok: false, error: data?.error || 'Gemini no devolvió un diagnóstico válido.' };
        }
        return { ok: true, data: data.data as ExecutiveInsightAiResult, provider: String(data.provider || 'Gemini') };
    } catch (err) {
        return { ok: false, error: await extractEdgeError(err, 'No fue posible conectar con el Copiloto IA.') };
    }
}

export async function generateClientBriefWithAi(
    context: Record<string, unknown>,
): Promise<AiCopilotResult<ClientBriefAiResult>> {
    try {
        const { data, error } = await supabase.functions.invoke('atelier-ai-copilot', {
            body: { action: 'm01_client_brief', context },
        });
        if (error) {
            return { ok: false, error: await extractEdgeError(error, 'Error generando brief pre-cita.') };
        }
        if (!data?.ok || !data?.data) {
            return { ok: false, error: data?.error || 'Gemini no devolvió un brief válido.' };
        }
        return { ok: true, data: data.data as ClientBriefAiResult, provider: String(data.provider || 'Gemini') };
    } catch (err) {
        return { ok: false, error: await extractEdgeError(err, 'No fue posible conectar con el Copiloto IA.') };
    }
}

export async function generateCollectionMessageWithAi(params: {
    metrics: Record<string, unknown>;
    balanceContext?: string;
}): Promise<AiCopilotResult<CollectionAiResult>> {
    try {
        const { data, error } = await supabase.functions.invoke('atelier-ai-copilot', {
            body: {
                action: 'm07_collection_message',
                metrics: params.metrics,
                balanceContext: params.balanceContext || '',
            },
        });
        if (error) {
            return { ok: false, error: await extractEdgeError(error, 'Error generando mensaje cordial M07.') };
        }
        if (!data?.ok || !data?.data) {
            return { ok: false, error: data?.error || 'Gemini no devolvió un mensaje válido.' };
        }
        return { ok: true, data: data.data as CollectionAiResult, provider: String(data.provider || 'Gemini') };
    } catch (err) {
        return { ok: false, error: await extractEdgeError(err, 'No fue posible conectar con el Copiloto IA.') };
    }
}

export async function generateAppointmentDraftWithAi(params: {
    tone: 'confirm' | 'reminder' | 'reschedule';
    details: Record<string, unknown>;
}): Promise<AiCopilotResult<AppointmentDraftAiResult>> {
    try {
        const { data, error } = await supabase.functions.invoke('atelier-ai-copilot', {
            body: {
                action: 'm08_appointment_message',
                tone: params.tone,
                details: params.details,
            },
        });
        if (error) {
            return { ok: false, error: await extractEdgeError(error, 'Error redactando mensaje de cita.') };
        }
        if (!data?.ok || !data?.data) {
            return { ok: false, error: data?.error || 'Gemini no devolvió un borrador válido.' };
        }
        return { ok: true, data: data.data as AppointmentDraftAiResult, provider: String(data.provider || 'Gemini') };
    } catch (err) {
        return { ok: false, error: await extractEdgeError(err, 'No fue posible conectar con el Copiloto IA.') };
    }
}

export async function generateP4ReplyDraftWithAi(params: {
    topic: string;
    interactionType: string;
    clientMessage: string;
}): Promise<AiCopilotResult<{ reply: string }>> {
    try {
        const { data, error } = await supabase.functions.invoke('atelier-ai-copilot', {
            body: {
                action: 'm09_p4_reply_draft',
                topic: params.topic,
                interactionType: params.interactionType,
                clientMessage: params.clientMessage,
            },
        });
        if (error) {
            return { ok: false, error: await extractEdgeError(error, 'Error sugiriendo respuesta P4.') };
        }
        if (!data?.ok || !data?.data?.reply) {
            return { ok: false, error: data?.error || 'Gemini no devolvió una respuesta sugerida.' };
        }
        return { ok: true, data: { reply: String(data.data.reply) }, provider: String(data.provider || 'Gemini') };
    } catch (err) {
        return { ok: false, error: await extractEdgeError(err, 'No fue posible conectar con el Copiloto IA.') };
    }
}
