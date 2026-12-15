// ==============================================================================
// ATELIER DIGITAL — SERVICIO COPILOTO DE IA (OPCIONAL Y DESACOPLADO) (M02.13)
// Archivo: src/services/aiCopilotService.ts
// ==============================================================================
// Interfaz de integración futura de IA consultiva de alta costura.
//
// REGLAS INNEGOCIABLES DE SEGURIDAD Y PRECISIÓN:
// 1. La IA NUNCA dibuja directamente la geometría ni ejecuta fórmulas arbitrarias.
// 2. La IA no inventa mediciones corporales.
// 3. Toda sugerencia genera una propuesta estructurada que REQUIERE aprobación manual
//    de la diseñadora Katherine Carroll antes de aplicarse a los parámetros del motor.
// 4. No expone claves privadas ni secretos en el cliente.
// 5. Si no hay proveedor externo configurado, opera en modo de asistencia local
//    basado en reglas o permanece desactivado con indicación transparente.
// ==============================================================================

import { supabase } from '../supabase';
import { GarmentDesignParameters } from '../types/pattern/ease';
import { GarmentType } from '../types/pattern/pattern';

export interface AICopilotStatus {
    isConfigured: boolean;
    providerName: string;
    modelName: string;
    description: string;
}

export interface AIPatternSuggestion {
    suggestedGarmentType?: GarmentType;
    suggestedParameters: Partial<GarmentDesignParameters>;
    rationaleSpanish: string;
    confidenceScore: number;
    missingMeasurementsWarnings: string[];
}

export interface AIAnalyzeResult {
    suggestion: AIPatternSuggestion | null;
    interpretedDescription: string | null;
    usedExternalAI: boolean;
    notice: string | null;
}

export class AICopilotService {
    private static async extractFunctionErrorMessage(
        error: unknown,
        data: unknown,
        fallback: string
    ): Promise<string> {
        if (data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string') {
            const msg = ((data as { error: string }).error || '').trim();
            if (msg) return msg;
        }
        if (error && typeof error === 'object') {
            try {
                const ctx = (error as { context?: { json?: () => Promise<Record<string, unknown>> } }).context;
                if (ctx && typeof ctx.json === 'function') {
                    const errBody = await ctx.json();
                    if (typeof errBody?.error === 'string' && errBody.error.trim()) {
                        return errBody.error.trim();
                    }
                    if (typeof errBody?.message === 'string' && errBody.message.trim()) {
                        return errBody.message.trim();
                    }
                }
            } catch {
                // Conservar mensaje base si no se pudo parsear JSON
            }
            if (error instanceof Error && error.message.trim()) {
                return error.message.trim();
            }
        }
        return fallback;
    }

    /**
     * Reporta el modo híbrido del Copiloto (Visión IA en Edge Function segura
     * con respaldo determinístico local de taller).
     */
    static getStatus(): AICopilotStatus {
        return {
            isConfigured: true,
            providerName: 'Asistente Consultivo de Alta Costura (Visión IA + Motor Determinístico)',
            modelName: 'Gemini Vision + Reglas Sartoriales By Katherine Carroll',
            description:
                'Analiza fotografías y descripciones vía Edge Function segura en Supabase sin exponer claves ni alterar las fórmulas determinísticas del motor CAD.',
        };
    }

    /**
     * Analiza descripción y/o foto usando la Edge Function `pattern-design-copilot`.
     * Si la Edge Function o su clave aún no están activas, respalda con reglas locales.
     */
    static async analyzeWithAI(params: {
        prompt: string;
        imageBase64?: string | null;
        imageMimeType?: string | null;
        garmentType: GarmentType;
    }): Promise<AIAnalyzeResult> {
        const cleanPrompt = params.prompt.trim();
        const cleanImage = (params.imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();

        try {
            const { data, error } = await supabase.functions.invoke('pattern-design-copilot', {
                body: {
                    action: 'analyze_garment',
                    prompt: cleanPrompt,
                    image_base64: cleanImage || undefined,
                    image_mime_type: params.imageMimeType || undefined,
                    garment_type: params.garmentType,
                },
            });

            if (!error && data?.success) {
                return {
                    suggestion: {
                        suggestedGarmentType: params.garmentType,
                        suggestedParameters: (data.suggested_parameters || {}) as Partial<GarmentDesignParameters>,
                        rationaleSpanish:
                            data.rationale_spanish ||
                            'Propuesta sartorial generada por análisis especialista de alta costura.',
                        confidenceScore: 0.96,
                        missingMeasurementsWarnings: [],
                    },
                    interpretedDescription: data.interpreted_description || null,
                    usedExternalAI: true,
                    notice: null,
                };
            }

            const serverMsg = await this.extractFunctionErrorMessage(
                error,
                data,
                'No fue posible analizar la fotografía automáticamente.'
            );

            if (cleanPrompt) {
                const localSuggestion = await this.interpretGarmentPrompt(
                    cleanPrompt,
                    params.garmentType
                );
                return {
                    suggestion: localSuggestion,
                    interpretedDescription: null,
                    usedExternalAI: false,
                    notice: cleanImage
                        ? `${serverMsg} (se interpretó tu descripción con el motor local de reglas).`
                        : null,
                };
            }

            return {
                suggestion: null,
                interpretedDescription: null,
                usedExternalAI: false,
                notice: serverMsg,
            };
        } catch {
            if (cleanPrompt) {
                const localSuggestion = await this.interpretGarmentPrompt(
                    cleanPrompt,
                    params.garmentType
                );
                return {
                    suggestion: localSuggestion,
                    interpretedDescription: null,
                    usedExternalAI: false,
                    notice: cleanImage
                        ? 'Servicio de Visión IA no disponible en este entorno; se aplicó interpretación local sobre tu texto.'
                        : null,
                };
            }

            return {
                suggestion: null,
                interpretedDescription: null,
                usedExternalAI: false,
                notice:
                    'No fue posible conectar con el servicio de Visión IA. Verifica la configuración del servidor o escribe la descripción en el cuadro de texto.',
            };
        }
    }

    /**
     * Solicita a la Edge Function generar un figurín editorial estilo By Katherine Carroll.
     */
    static async generateFigurinImage(params: {
        prompt: string;
        parametersSummaryEs: string;
    }): Promise<{ imageDataUrl: string | null; error: string | null }> {
        try {
            const { data, error } = await supabase.functions.invoke('pattern-design-copilot', {
                body: {
                    action: 'generate_figurin',
                    prompt: params.prompt.trim(),
                    parameters_summary_es: params.parametersSummaryEs,
                },
            });

            if (!error && data?.success && typeof data.image_data_url === 'string') {
                return { imageDataUrl: data.image_data_url, error: null };
            }

            const serverMsg = await this.extractFunctionErrorMessage(
                error,
                data,
                'No fue posible generar el figurín editorial en este momento.'
            );

            return { imageDataUrl: null, error: serverMsg };
        } catch {
            return {
                imageDataUrl: null,
                error: 'No fue posible conectar con el servicio de generación de figurines IA.',
            };
        }
    }

    /**
     * Interpreta una descripción de prenda en lenguaje natural y propone
     * parámetros estructurados para aprobación de la diseñadora.
     */
    static async interpretGarmentPrompt(
        prompt: string,
        currentGarmentType: GarmentType
    ): Promise<AIPatternSuggestion> {
        const text = prompt.toLowerCase();
        const suggestedParams: Partial<GarmentDesignParameters> = {};
        const missingWarnings: string[] = [];
        let rationale = '';

        // Análisis heurístico controlado alineado con M04 + M02 (sin riesgo de alucinación geométrica)
        if (text.includes('línea a') || text.includes('linea a') || text.includes('vuelo') || text.includes('evasé') || text.includes('evase') || text.includes('princesa')) {
            suggestedParams.skirt_silhouette = 'a_line';
            suggestedParams.skirt_flare_per_side_mm =
                text.includes('mucho vuelo') || text.includes('princesa') ? 90 : 60;
            rationale += 'Se propone silueta Línea A / Evasé con compensación de caída. ';
        } else if (text.includes('lápiz') || text.includes('lapiz') || text.includes('tubo') || text.includes('sirena')) {
            suggestedParams.skirt_silhouette = 'pencil';
            rationale += 'Se propone silueta Lápiz / Sirena entallada. ';
        } else if (text.includes('recta')) {
            suggestedParams.skirt_silhouette = 'straight';
            rationale += 'Se propone silueta Recta clásica. ';
        }

        if (text.includes('imperio') || text.includes('talle alto')) {
            suggestedParams.waist_position_offset_mm = 40;
            suggestedParams.bust_dart_transfer = 'waist';
            rationale += 'Cintura elevada estilo Imperio (+40 mm) con pinza en cintura. ';
        } else if (text.includes('talle bajo') || text.includes('cadera')) {
            suggestedParams.waist_position_offset_mm = -35;
            rationale += 'Talle descendido (-35 mm) hacia cadera alta. ';
        }

        if (text.includes('pinza francesa') || text.includes('dior')) {
            suggestedParams.bust_dart_transfer = 'french';
            rationale += 'Traslado de pinza de busto a corte francés / Dior. ';
        } else if (text.includes('pinza costado')) {
            suggestedParams.bust_dart_transfer = 'side_seam';
            rationale += 'Pinza de busto orientada al costado. ';
        }

        if (text.includes('midi') || text.includes('bajo la rodilla')) {
            suggestedParams.skirt_length_mm = 750;
            rationale += 'Largo configurado a formato Midi (750 mm). ';
        } else if (text.includes('largo') || text.includes('maxi') || text.includes('fiesta') || text.includes('gala')) {
            suggestedParams.skirt_length_mm = 1050;
            rationale += 'Largo configurado a formato Maxi de fiesta/gala (1050 mm). ';
        } else if (text.includes('corta') || text.includes('mini')) {
            suggestedParams.skirt_length_mm = 450;
            rationale += 'Largo configurado a formato Corto (450 mm). ';
        }

        if (text.includes('manga larga') || text.includes('sastre')) {
            suggestedParams.sleeve_type = 'classic';
            suggestedParams.sleeve_length_mm = 600;
            rationale += 'Manga clásica larga sastre (600 mm). ';
        } else if (text.includes('manga corta')) {
            suggestedParams.sleeve_type = 'short';
            suggestedParams.sleeve_length_mm = 240;
            rationale += 'Largo de manga adaptado a corta (240 mm). ';
        } else if (text.includes('manga tres cuartos') || text.includes('francesa')) {
            suggestedParams.sleeve_type = 'three_quarter';
            suggestedParams.sleeve_length_mm = 420;
            rationale += 'Manga tres cuartos francesa (420 mm). ';
        } else if (text.includes('casquillo') || text.includes('japonesa') || text.includes('capa')) {
            suggestedParams.sleeve_type = 'cap';
            suggestedParams.sleeve_length_mm = 140;
            rationale += 'Manga corta tipo casquillo / capa ligera (140 mm). ';
        }

        if (text.includes('escote v') || text.includes('escote en v')) {
            suggestedParams.neckline_drop_mm = 80;
            suggestedParams.neckline_style = 'v_neck';
            rationale += 'Profundidad de escote en V de 80 mm. ';
        } else if (text.includes('barco') || text.includes('bateau') || text.includes('hombros caídos')) {
            suggestedParams.neckline_style = 'boat';
            suggestedParams.neckline_width_mm = 35;
            suggestedParams.neckline_drop_mm = 25;
            rationale += 'Escote Barco / Bateau con abertura lateral (+35 mm). ';
        } else if (text.includes('cuadrado') || text.includes('corazón') || text.includes('corazon')) {
            suggestedParams.neckline_style = 'square';
            suggestedParams.neckline_drop_mm = 65;
            rationale += 'Escote cuadrado / corazón estructurado (65 mm). ';
        } else if (text.includes('redondo') || text.includes('caja')) {
            suggestedParams.neckline_style = 'crew';
            suggestedParams.neckline_drop_mm = 25;
            rationale += 'Escote redondo clásico a la caja (25 mm). ';
        }

        if (!rationale) {
            rationale =
                'La descripción no alteró parámetros estándar de patronaje. Se conservan los valores base del atelier.';
        }

        return {
            suggestedGarmentType: currentGarmentType,
            suggestedParameters: suggestedParams,
            rationaleSpanish: rationale.trim(),
            confidenceScore: 0.95,
            missingMeasurementsWarnings: missingWarnings,
        };
    }

    /**
     * Traduce las advertencias matemáticas del motor en explicaciones
     * claras en español con recomendaciones de ajuste de taller.
     */
    static explainEngineWarnings(warnings: string[]): string[] {
        return warnings.map((w) => {
            if (w.includes('Embebido de copa ajustado')) {
                return `Explicación Técnica: La curva superior de la manga es casi igual al contorno de la sisa. En alta costura, se necesitan entre 20 y 30 mm de embebido para que el hombro tenga caída redonda natural sin arrugas.`;
            }
            if (w.includes('Embebido de copa elevado')) {
                return `Explicación Técnica: La cabeza de la manga tiene demasiado volumen para esta sisa. Si la tela no tiene flexibilidad, formará frunces no deseados al montar la copa.`;
            }
            if (w.includes('Diferencia en costados')) {
                return `Explicación Técnica: Las longitudes de costado delantero y espalda difieren. Antes de cortar, verifique si la diferencia se debe a la curvatura de busto o si requiere emparejar los piquetes de cadera.`;
            }
            return `Aviso del Motor: ${w}`;
        });
    }
}

export interface CopilotFormattedParam {
    label: string;
    valueLabel: string;
    technicalKey: string;
}

const PARAM_LABELS_ES: Record<string, string> = {
    skirt_silhouette: 'Silueta de falda',
    skirt_flare_per_side_mm: 'Amplitud / Vuelo por costado',
    skirt_length_mm: 'Largo de falda',
    bust_dart_transfer: 'Traslado de pinza de busto',
    sleeve_type: 'Tipo de manga',
    sleeve_length_mm: 'Largo de manga',
    sleeve_wrist_opening_mm: 'Abertura de puño',
    neckline_style: 'Estilo de escote',
    neckline_width_mm: 'Abertura lateral de escote',
    neckline_drop_mm: 'Profundidad de escote',
    waist_position_offset_mm: 'Posición de talle / cintura',
};

const PARAM_VALUE_LABELS_ES: Record<string, Record<string, string>> = {
    skirt_silhouette: {
        a_line: 'Línea A / Evasé',
        pencil: 'Lápiz / Sirena',
        straight: 'Recta clásica',
    },
    bust_dart_transfer: {
        french: 'Corte francés / Dior',
        waist: 'Pinza en cintura',
        side_seam: 'Pinza al costado',
        armhole: 'Pinza a sisa',
    },
    sleeve_type: {
        classic: 'Clásica sastre',
        three_quarter: 'Tres cuartos / Francesa',
        short: 'Corta',
        cap: 'Casquillo / Capa ligera',
    },
    neckline_style: {
        boat: 'Barco / Bateau',
        v_neck: 'En V',
        square: 'Cuadrado / Corazón',
        crew: 'Redondo a la caja',
    },
};

export function formatCopilotParameterEs(
    key: string,
    value: unknown
): CopilotFormattedParam {
    const label = PARAM_LABELS_ES[key] || key;
    const strVal = String(value);

    if (key === 'waist_position_offset_mm') {
        const num = Number(value);
        if (!Number.isNaN(num)) {
            if (num > 0) {
                return {
                    label,
                    valueLabel: `Talle alto / Imperio (+${num} mm)`,
                    technicalKey: key,
                };
            }
            if (num < 0) {
                return {
                    label,
                    valueLabel: `Talle bajo (${num} mm)`,
                    technicalKey: key,
                };
            }
            return {
                label,
                valueLabel: 'Cintura anatómica estándar (0 mm)',
                technicalKey: key,
            };
        }
    }

    if (key === 'skirt_flare_per_side_mm' || key === 'neckline_width_mm') {
        const num = Number(value);
        return {
            label,
            valueLabel: !Number.isNaN(num) && num >= 0 ? `+${num} mm` : `${strVal} mm`,
            technicalKey: key,
        };
    }

    if (
        key === 'skirt_length_mm' ||
        key === 'sleeve_length_mm' ||
        key === 'sleeve_wrist_opening_mm' ||
        key === 'neckline_drop_mm'
    ) {
        return {
            label,
            valueLabel: `${strVal} mm`,
            technicalKey: key,
        };
    }

    const mappedValue = PARAM_VALUE_LABELS_ES[key]?.[strVal];
    return {
        label,
        valueLabel: mappedValue || strVal,
        technicalKey: key,
    };
}
