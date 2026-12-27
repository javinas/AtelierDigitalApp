// ==============================================================================
// ATELIER DIGITAL — TARJETA REUTILIZABLE: DIAGNÓSTICO EJECUTIVO IA (M11 · M13)
// Archivo: src/components/ai/ExecutiveInsightAiCard.tsx
// ==============================================================================
// Envía únicamente métricas agregadas reales (cero datos personales) a la Edge
// Function `atelier-ai-copilot` y devuelve 4 hallazgos + acción prioritaria.
// ==============================================================================

import React, { useState } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { generateExecutiveInsightWithAi } from '../../services/atelierAiCopilotService';
import { typography } from '../../theme/typography';
import { ExecutiveInsightAiResult } from '../../utils/atelierAiCopilotHelpers';

export interface ExecutiveInsightAiCardProps {
    sourceModule: 'm11' | 'm13';
    periodLabel: string;
    buildMetrics: () => Record<string, unknown>;
}

export const ExecutiveInsightAiCard: React.FC<ExecutiveInsightAiCardProps> = ({
    sourceModule,
    periodLabel,
    buildMetrics,
}) => {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [insight, setInsight] = useState<ExecutiveInsightAiResult | null>(null);

    const handleRun = async () => {
        setBusy(true);
        setError(null);
        const res = await generateExecutiveInsightWithAi({
            sourceModule,
            periodLabel,
            metrics: buildMetrics(),
        });
        setBusy(false);
        if (!res.ok || !res.data) {
            setError(res.error || 'No se pudo generar el diagnóstico ejecutivo.');
            return;
        }
        setInsight(res.data);
    };

    return (
        <View style={s.card}>
            <View style={s.headerRow}>
                <View style={{ flex: 1, minWidth: 200 }}>
                    <Text style={s.eyebrow}>
                        ✦ {sourceModule === 'm13' ? 'M13 · INTELIGENCIA GA4' : 'M11 · DIAGNÓSTICO INTEGRAL'} · GEMINI IA
                    </Text>
                    <Text style={s.title}>
                        {insight ? insight.headline : '¿Qué dicen tus datos y qué deberías hacer ahora?'}
                    </Text>
                    <Text style={s.sub}>
                        Analiza únicamente cifras agregadas del período ({periodLabel}) — cero datos personales de clientas.
                    </Text>
                </View>

                <TouchableOpacity
                    style={[s.btn, busy && { opacity: 0.6 }]}
                    disabled={busy}
                    onPress={() => void handleRun()}
                    activeOpacity={0.85}
                >
                    {busy ? (
                        <ActivityIndicator size="small" color="#171411" />
                    ) : (
                        <Text style={s.btnText}>
                            {insight ? '↻ Actualizar análisis' : '✨ Explicar este período'}
                        </Text>
                    )}
                </TouchableOpacity>
            </View>

            {error ? <Text style={s.errText}>⚠ {error}</Text> : null}

            {insight ? (
                <View style={s.body}>
                    {insight.bullets.map((b, idx) => (
                        <View key={idx} style={s.bulletRow}>
                            <Text style={s.bulletDot}>✦</Text>
                            <Text style={s.bulletText}>{b}</Text>
                        </View>
                    ))}
                    {insight.priority_action ? (
                        <View style={s.priorityBox}>
                            <Text style={s.priorityLabel}>ACCIÓN #1 RECOMENDADA ESTA SEMANA</Text>
                            <Text style={s.priorityText}>{insight.priority_action}</Text>
                        </View>
                    ) : null}
                </View>
            ) : null}
        </View>
    );
};

const s = StyleSheet.create({
    card: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.55)',
        borderRadius: 14,
        padding: 15,
        gap: 10,
    },
    headerRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    eyebrow: {
        color: '#DFBD83',
        fontSize: 9.5,
        fontWeight: '800',
        letterSpacing: 1.3,
    },
    title: {
        color: '#FAF6EE',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: typography.serif,
        marginTop: 2,
    },
    sub: {
        color: '#C7BBA9',
        fontSize: 11.5,
        marginTop: 2,
    },
    btn: {
        backgroundColor: '#DFBD83',
        borderRadius: 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '800',
    },
    errText: {
        color: '#F6A5A5',
        fontSize: 12,
        fontWeight: '600',
    },
    body: {
        borderTopWidth: 1,
        borderTopColor: 'rgba(200, 168, 112, 0.25)',
        paddingTop: 10,
        gap: 7,
    },
    bulletRow: {
        flexDirection: 'row',
        gap: 8,
        alignItems: 'flex-start',
    },
    bulletDot: {
        color: '#DFBD83',
        fontSize: 11,
        marginTop: 2,
    },
    bulletText: {
        flex: 1,
        color: '#F2EAE0',
        fontSize: 12.5,
        lineHeight: 18,
    },
    priorityBox: {
        marginTop: 4,
        backgroundColor: 'rgba(223, 189, 131, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.45)',
        borderRadius: 8,
        padding: 10,
        gap: 2,
    },
    priorityLabel: {
        color: '#DFBD83',
        fontSize: 9.5,
        fontWeight: '800',
        letterSpacing: 1.2,
    },
    priorityText: {
        color: '#FAF6EE',
        fontSize: 12.5,
        fontWeight: '700',
    },
});
