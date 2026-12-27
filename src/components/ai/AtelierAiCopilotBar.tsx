// ==============================================================================
// ATELIER DIGITAL — COMPONENTE REUTILIZABLE: BARRA COPILOTO IA (VOZ/TEXTO/FOTO)
// Archivo: src/components/ai/AtelierAiCopilotBar.tsx
// ==============================================================================
// Estética Obsidian + Marfil + Champagne Gold.
// - Dictado por voz nativo en navegador (Web Speech API es-CO, cero dependencias).
// - Adjunto opcional de foto de recibo/etiqueta en Web (abre cámara en móvil).
// - Principio Human-in-the-Loop: nunca guarda sin revisión explícita.
// ==============================================================================

import React, { useRef, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { typography } from '../../theme/typography';

export interface PickedAiImage {
    base64: string;
    mimeType: string;
    fileName: string;
}

export interface AtelierAiCopilotBarProps {
    eyebrow: string;
    title: string;
    placeholder: string;
    actionLabel: string;
    busy: boolean;
    errorText?: string | null;
    allowImage?: boolean;
    imageButtonLabel?: string;
    onSubmit: (payload: { text: string; image?: PickedAiImage | null }) => void | Promise<void>;
    children?: React.ReactNode;
}

function getSpeechRecognitionCtor(): any {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    const w = window as any;
    return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export const AtelierAiCopilotBar: React.FC<AtelierAiCopilotBarProps> = ({
    eyebrow,
    title,
    placeholder,
    actionLabel,
    busy,
    errorText,
    allowImage = false,
    imageButtonLabel = '📷 Foto recibo',
    onSubmit,
    children,
}) => {
    const [text, setText] = useState('');
    const [listening, setListening] = useState(false);
    const [voiceHint, setVoiceHint] = useState<string | null>(null);
    const [pickedImage, setPickedImage] = useState<PickedAiImage | null>(null);
    const recognitionRef = useRef<any>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const handleToggleVoice = () => {
        if (listening && recognitionRef.current) {
            try {
                recognitionRef.current.stop();
            } catch {
                // ignore
            }
            setListening(false);
            return;
        }
        const Ctor = getSpeechRecognitionCtor();
        if (!Ctor) {
            setVoiceHint('Tu navegador no admite dictado directo; escribe una frase breve aquí.');
            return;
        }
        setVoiceHint(null);
        const rec = new Ctor();
        rec.lang = 'es-CO';
        rec.continuous = false;
        rec.interimResults = false;
        rec.onresult = (event: any) => {
            const transcript = Array.from(event.results || [])
                .map((r: any) => r?.[0]?.transcript || '')
                .join(' ')
                .trim();
            if (transcript) {
                setText((prev) => (prev ? `${prev.trim()} ${transcript}` : transcript));
            }
        };
        rec.onerror = () => {
            setListening(false);
            setVoiceHint('No se pudo capturar el audio. Verifica el permiso del micrófono.');
        };
        rec.onend = () => {
            setListening(false);
        };
        recognitionRef.current = rec;
        setListening(true);
        try {
            rec.start();
        } catch {
            setListening(false);
            setVoiceHint('No fue posible iniciar el micrófono.');
        }
    };

    const handleFileSelected = (e: any) => {
        const file: File | undefined = e?.target?.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const result = String(reader.result || '');
            const commaIdx = result.indexOf(',');
            const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
            setPickedImage({
                base64,
                mimeType: file.type || 'image/jpeg',
                fileName: file.name || 'recibo.jpg',
            });
            setVoiceHint(null);
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    const canRun = !busy && (text.trim().length > 0 || Boolean(pickedImage));

    return (
        <View style={s.card}>
            <View style={s.headerRow}>
                <View style={{ flex: 1 }}>
                    <Text style={s.eyebrow}>✦ {eyebrow}</Text>
                    <Text style={s.title}>{title}</Text>
                </View>
                <View style={s.badge}>
                    <Text style={s.badgeText}>Gemini IA</Text>
                </View>
            </View>

            <TextInput
                style={s.input}
                value={text}
                onChangeText={setText}
                placeholder={placeholder}
                placeholderTextColor="#9D8E7A"
                multiline
                editable={!busy}
            />

            {pickedImage ? (
                <View style={s.imageChipRow}>
                    <Text style={s.imageChipText} numberOfLines={1}>
                        📎 {pickedImage.fileName}
                    </Text>
                    <TouchableOpacity onPress={() => setPickedImage(null)} style={s.removeImgBtn}>
                        <Text style={s.removeImgText}>✕ Quitar</Text>
                    </TouchableOpacity>
                </View>
            ) : null}

            <View style={s.actionsRow}>
                {Platform.OS === 'web' && (
                    <TouchableOpacity
                        style={[s.ghostBtn, listening && s.listeningBtn]}
                        onPress={handleToggleVoice}
                        disabled={busy}
                        activeOpacity={0.82}
                    >
                        <Text style={[s.ghostBtnText, listening && s.listeningBtnText]}>
                            {listening ? '■ Detener voz' : '🎙 Dictar'}
                        </Text>
                    </TouchableOpacity>
                )}

                {allowImage && Platform.OS === 'web' && (
                    <>
                        <TouchableOpacity
                            style={s.ghostBtn}
                            onPress={() => fileInputRef.current?.click()}
                            disabled={busy}
                            activeOpacity={0.82}
                        >
                            <Text style={s.ghostBtnText}>{imageButtonLabel}</Text>
                        </TouchableOpacity>
                        <input
                            ref={fileInputRef as any}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            style={{ display: 'none' }}
                            onChange={handleFileSelected}
                        />
                    </>
                )}

                <TouchableOpacity
                    style={[s.primaryBtn, !canRun && s.primaryBtnDisabled]}
                    disabled={!canRun}
                    onPress={() => void onSubmit({ text: text.trim(), image: pickedImage })}
                    activeOpacity={0.85}
                >
                    {busy ? (
                        <ActivityIndicator size="small" color="#171411" />
                    ) : (
                        <Text style={s.primaryBtnText}>✨ {actionLabel}</Text>
                    )}
                </TouchableOpacity>
            </View>

            {voiceHint ? <Text style={s.hintText}>ℹ {voiceHint}</Text> : null}
            {errorText ? <Text style={s.errorText}>⚠ {errorText}</Text> : null}

            {children}
        </View>
    );
};

const s = StyleSheet.create({
    card: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.55)',
        borderRadius: 12,
        padding: 13,
        marginBottom: 14,
        gap: 9,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 8,
    },
    eyebrow: {
        color: '#DFBD83',
        fontSize: 9.5,
        fontWeight: '800',
        letterSpacing: 1.3,
    },
    title: {
        color: '#FAF6EE',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: typography.serif,
        marginTop: 1,
    },
    badge: {
        backgroundColor: 'rgba(223, 189, 131, 0.16)',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    badgeText: {
        color: '#F3DFB6',
        fontSize: 10,
        fontWeight: '700',
    },
    input: {
        backgroundColor: '#231F1A',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.35)',
        borderRadius: 8,
        color: '#FAF6EE',
        paddingHorizontal: 11,
        paddingVertical: 9,
        fontSize: 13,
        minHeight: 46,
    },
    actionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        alignItems: 'center',
    },
    ghostBtn: {
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.5)',
        borderRadius: 8,
        paddingHorizontal: 11,
        paddingVertical: 8,
    },
    ghostBtnText: {
        color: '#F3DFB6',
        fontSize: 12,
        fontWeight: '700',
    },
    listeningBtn: {
        backgroundColor: '#8B2626',
        borderColor: '#F3B6B6',
    },
    listeningBtnText: {
        color: '#FFFFFF',
    },
    primaryBtn: {
        flexGrow: 1,
        backgroundColor: '#DFBD83',
        borderRadius: 8,
        paddingHorizontal: 13,
        paddingVertical: 9,
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 150,
    },
    primaryBtnDisabled: {
        opacity: 0.45,
    },
    primaryBtnText: {
        color: '#171411',
        fontSize: 12.5,
        fontWeight: '800',
    },
    imageChipRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#26211B',
        borderRadius: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        gap: 8,
    },
    imageChipText: {
        color: '#EBD9B7',
        fontSize: 11.5,
        flex: 1,
    },
    removeImgBtn: {
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    removeImgText: {
        color: '#F3A8A8',
        fontSize: 11,
        fontWeight: '700',
    },
    hintText: {
        color: '#D8C9B0',
        fontSize: 11.5,
    },
    errorText: {
        color: '#F6A5A5',
        fontSize: 11.5,
        fontWeight: '600',
    },
});
