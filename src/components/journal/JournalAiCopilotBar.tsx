// ==============================================================================
// ATELIER DIGITAL — COMPONENTE: BARRA COPILOTO IA & TRADUCCIÓN ES→EN (JOURNAL)
// Archivo: src/components/journal/JournalAiCopilotBar.tsx
// ==============================================================================

import React, { useState } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';

export interface JournalAiCopilotBarProps {
    mode: 'event' | 'post' | 'source';
    placeholder?: string;
    loading: boolean;
    translating?: boolean;
    statusMessage?: string | null;
    onGenerate: (promptText: string) => Promise<void>;
    onTranslateEmpty?: () => Promise<void>;
    onRetranslateAll?: () => Promise<void>;
}

export const JournalAiCopilotBar: React.FC<JournalAiCopilotBarProps> = ({
    mode,
    placeholder,
    loading,
    translating = false,
    statusMessage,
    onGenerate,
    onTranslateEmpty,
    onRetranslateAll,
}) => {
    const [prompt, setPrompt] = useState('');

    const titleLabel =
        mode === 'event'
            ? 'COPILOTO IA · GENERAR O COMPLEMENTAR EVENTO (ES + EN)'
            : mode === 'post'
              ? 'COPILOTO IA · REDACTAR NOTICIA O PRENSA (ES + EN)'
              : 'COPILOTO IA · CONFIGURAR FUENTE OFICIAL RSS / ATOM / WP';

    const subtitleLabel =
        mode === 'source'
            ? 'Describe el medio o pega su URL para sugerir nombre, tipo de feed y filtro de palabras clave.'
            : 'Escribe una idea breve: la IA genera o complementa título, subtítulo, resumen, contenido bilingüe y SEO sin inventar fechas ni direcciones.';

    const defaultPlaceholder =
        mode === 'event'
            ? 'Ej. Presentación colección Barranquilla Alma del Caribe en Runway 7 NYFW...'
            : mode === 'post'
              ? 'Ej. Nota de prensa destacando la selección de Katherine Carroll en Made in Colombia...'
              : 'Ej. Feed oficial de noticias de Runway 7 Fashion Week...';

    return (
        <View style={styles.card}>
            <View style={styles.headerRow}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.eyebrow}>✦ {titleLabel}</Text>
                    <Text style={styles.subtitle}>{subtitleLabel}</Text>
                </View>
                {onTranslateEmpty || onRetranslateAll ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}>
                        {onTranslateEmpty ? (
                            <TouchableOpacity
                                style={styles.translateBtn}
                                onPress={() => void onTranslateEmpty()}
                                disabled={translating || loading}
                            >
                                {translating ? (
                                    <ActivityIndicator size="small" color="#171411" />
                                ) : (
                                    <Text style={styles.translateBtnText}>🌐 Traducir vacíos → EN</Text>
                                )}
                            </TouchableOpacity>
                        ) : null}
                        {onRetranslateAll ? (
                            <TouchableOpacity
                                style={[
                                    styles.translateBtn,
                                    { backgroundColor: 'rgba(197, 168, 128, 0.2)', borderWidth: 1, borderColor: colors.champagneGold },
                                ]}
                                onPress={() => void onRetranslateAll()}
                                disabled={translating || loading}
                            >
                                {translating ? (
                                    <ActivityIndicator size="small" color="#F5E7CE" />
                                ) : (
                                    <Text style={[styles.translateBtnText, { color: '#F5E7CE' }]}>
                                        ↻ Re-traducir todo ES → EN
                                    </Text>
                                )}
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : null}
            </View>

            <TextInput
                style={styles.input}
                value={prompt}
                onChangeText={setPrompt}
                placeholder={placeholder || defaultPlaceholder}
                placeholderTextColor="#9A8C78"
                multiline
            />

            <View style={styles.actionsRow}>
                <Text style={styles.hint}>
                    Los campos en inglés vacíos también se traducen automáticamente al guardar.
                </Text>
                <TouchableOpacity
                    style={[styles.generateBtn, (loading || !prompt.trim()) && styles.btnDisabled]}
                    disabled={loading || !prompt.trim()}
                    onPress={() => void onGenerate(prompt.trim())}
                >
                    {loading ? (
                        <ActivityIndicator size="small" color="#171411" />
                    ) : (
                        <Text style={styles.generateBtnText}>✦ Generar con IA</Text>
                    )}
                </TouchableOpacity>
            </View>

            {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#171411',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.5)',
        padding: 14,
        gap: 10,
    },
    headerRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.2,
        color: colors.champagneGold,
        fontFamily: typography.sans,
    },
    subtitle: {
        fontSize: 11.5,
        color: '#D5C7B2',
        marginTop: 2,
        lineHeight: 16,
        fontFamily: typography.sans,
    },
    translateBtn: {
        backgroundColor: '#F3E5CA',
        borderRadius: 8,
        paddingHorizontal: 11,
        paddingVertical: 7,
    },
    translateBtnText: {
        color: '#171411',
        fontSize: 11,
        fontWeight: '800',
        fontFamily: typography.sans,
    },
    input: {
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.35)',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 9,
        color: '#FBF8F3',
        fontSize: 13,
        minHeight: 54,
        textAlignVertical: 'top',
        fontFamily: typography.sans,
    },
    actionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    hint: {
        flex: 1,
        minWidth: 180,
        fontSize: 10.5,
        color: '#BDAE98',
        fontFamily: typography.sans,
    },
    generateBtn: {
        backgroundColor: colors.champagneGold,
        borderRadius: 8,
        paddingHorizontal: 14,
        paddingVertical: 9,
        minWidth: 142,
        alignItems: 'center',
    },
    generateBtnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '800',
        fontFamily: typography.sans,
    },
    btnDisabled: {
        opacity: 0.5,
    },
    statusText: {
        fontSize: 11.5,
        color: '#E9CFA0',
        fontWeight: '600',
        fontFamily: typography.sans,
    },
});
