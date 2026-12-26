// ==============================================================================
// ATELIER DIGITAL — PÁGINA PÚBLICA DE BAJA Y PREFERENCIAS DE COMUNICACIONES
// Archivo: app/baja-comunicaciones.tsx
// ==============================================================================
// Cumplimiento Ley 1581 de 2012, Ley 2300 de 2023 y RFC 8058 (1-Click Opt-Out).
// Permite cancelar suscripciones o ajustar preferencias sin iniciar sesión.
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { typography } from '../src/theme/typography';

const TRACK_BASE_URL = `${(process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://trgoqqvsprknswobvniu.supabase.co').replace(/\/+$/, '')}/functions/v1/marketing-email-track`;

export default function UnsubscribePreferencesPage() {
    const params = useLocalSearchParams<{ t?: string; demo?: string }>();
    const token = typeof params.t === 'string' ? params.t : params.demo ? 'demo' : '';

    const [loading, setLoading] = useState(Boolean(token));
    const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
    const [status, setStatus] = useState<string>('subscribed');
    const [submitting, setSubmitting] = useState(false);
    const [feedback, setFeedback] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(
        token
            ? null
            : 'Abre este enlace directamente desde el pie de un correo de By Katherine Carroll, o gestiona tus preferencias desde tu Salón Privado VIP.',
    );

    useEffect(() => {
        if (!token) return;
        let active = true;
        fetch(`${TRACK_BASE_URL}?action=pref_info&t=${encodeURIComponent(token)}`)
            .then((r) => r.json())
            .then((data) => {
                if (!active) return;
                if (!data?.ok) {
                    setErrorMsg(data?.error || 'No encontramos una suscripción asociada a este enlace.');
                } else {
                    setMaskedEmail(data.maskedEmail || null);
                    setStatus(data.status || 'subscribed');
                }
            })
            .catch(() => {
                if (active) setErrorMsg('No se pudo consultar el estado en este momento.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [token]);

    const applyAction = async (scope: 'all' | 'promotions' | 'resubscribe') => {
        if (!token) return;
        setSubmitting(true);
        setErrorMsg(null);
        setFeedback(null);
        try {
            const res = await fetch(`${TRACK_BASE_URL}?action=unsubscribe`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, scope }),
            });
            const data = await res.json();
            if (!data?.ok) {
                setErrorMsg(data?.error || 'No se pudo procesar tu solicitud.');
            } else {
                setStatus(data.status || (scope === 'all' ? 'unsubscribed' : 'subscribed'));
                setFeedback(data.message || 'Tus preferencias fueron actualizadas.');
            }
        } catch {
            setErrorMsg('Error de conexión al procesar la solicitud.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <View style={s.page}>
            <ScrollView contentContainerStyle={s.container}>
                <View style={s.card}>
                    <View style={s.header}>
                        <Text style={s.eyebrow}>✦ HABEAS DATA · LEY 1581 DE 2012 & LEY 2300 DE 2023</Text>
                        <Text style={s.title}>Preferencias de Comunicaciones</Text>
                        <Text style={s.brand}>BY KATHERINE CARROLL · ATELIER DIGITAL</Text>
                    </View>

                    <View style={s.body}>
                        {loading ? (
                            <ActivityIndicator size="large" color="#C8A870" />
                        ) : (
                            <>
                                {maskedEmail && (
                                    <Text style={s.emailLabel}>
                                        Correo titular: <Text style={{ fontWeight: '800' }}>{maskedEmail}</Text>
                                    </Text>
                                )}

                                {errorMsg && (
                                    <View style={s.errBox}>
                                        <Text style={s.errText}>{errorMsg}</Text>
                                    </View>
                                )}

                                {feedback && (
                                    <View style={s.okBox}>
                                        <Text style={s.okText}>✓ {feedback}</Text>
                                    </View>
                                )}

                                {token ? (
                                    <View style={{ gap: 10, marginTop: 6 }}>
                                        <TouchableOpacity
                                            style={s.primaryBtn}
                                            disabled={submitting}
                                            onPress={() => applyAction('all')}
                                        >
                                            <Text style={s.primaryBtnText}>
                                                {submitting
                                                    ? 'Procesando...'
                                                    : '✕ Cancelar TODAS las comunicaciones comerciales y boletines'}
                                            </Text>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={s.secondaryBtn}
                                            disabled={submitting}
                                            onPress={() => applyAction('promotions')}
                                        >
                                            <Text style={s.secondaryBtnText}>
                                                Desactivar solo promociones (mantener eventos y prensa)
                                            </Text>
                                        </TouchableOpacity>

                                        {status === 'unsubscribed' && (
                                            <TouchableOpacity
                                                style={s.ghostBtn}
                                                disabled={submitting}
                                                onPress={() => applyAction('resubscribe')}
                                            >
                                                <Text style={s.ghostBtnText}>
                                                    Volver a activar mis comunicaciones
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                ) : null}

                                <Text style={s.legalNote}>
                                    Esta gestión es gratuita, inmediata y no afecta en ningún caso tus procesos activos de confección, citas, cotizaciones ni tu acceso al Salón Privado VIP. También puedes escribir a notificaciones@bykatherinecarroll.com.
                                </Text>

                                <TouchableOpacity
                                    style={[s.secondaryBtn, { alignSelf: 'center', marginTop: 8 }]}
                                    onPress={() => router.replace('/' as any)}
                                >
                                    <Text style={s.secondaryBtnText}>← Volver a www.bykatherinecarroll.com</Text>
                                </TouchableOpacity>
                            </>
                        )}
                    </View>
                </View>
            </ScrollView>
        </View>
    );
}

const s = StyleSheet.create({
    page: { flex: 1, backgroundColor: '#F5F0E8' },
    container: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
    card: {
        width: '100%',
        maxWidth: 560,
        backgroundColor: '#FFFDF9',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#D6BE93',
        overflow: 'hidden',
    },
    header: {
        backgroundColor: '#171411',
        padding: 22,
        alignItems: 'center',
        borderBottomWidth: 2,
        borderBottomColor: '#C8A870',
        gap: 4,
    },
    eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.3, color: '#C8A870', textAlign: 'center' },
    title: { fontSize: 22, fontWeight: '700', color: '#FAF6EE', fontFamily: typography.serif, textAlign: 'center' },
    brand: { fontSize: 11, color: '#D4C5AE', letterSpacing: 1.2 },
    body: { padding: 22, gap: 12 },
    emailLabel: { fontSize: 14, color: '#171411', textAlign: 'center' },
    errBox: { backgroundColor: '#FDEEEE', borderWidth: 1, borderColor: '#F2B8B8', borderRadius: 8, padding: 12 },
    errText: { color: '#9C1C28', fontSize: 12.5, textAlign: 'center' },
    okBox: { backgroundColor: '#EEF7F0', borderWidth: 1, borderColor: '#B9DEC2', borderRadius: 8, padding: 12 },
    okText: { color: '#215B32', fontSize: 13, fontWeight: '700', textAlign: 'center' },
    primaryBtn: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C8A870',
        paddingVertical: 13,
        paddingHorizontal: 16,
        borderRadius: 8,
        alignItems: 'center',
    },
    primaryBtnText: { color: '#F5E7CE', fontSize: 12.5, fontWeight: '800', textAlign: 'center' },
    secondaryBtn: {
        backgroundColor: '#FAF6EE',
        borderWidth: 1,
        borderColor: '#D6C2A3',
        paddingVertical: 11,
        paddingHorizontal: 14,
        borderRadius: 8,
        alignItems: 'center',
    },
    secondaryBtnText: { color: '#171411', fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
    ghostBtn: { paddingVertical: 8, alignItems: 'center' },
    ghostBtnText: { color: '#8D6A35', fontSize: 12.5, fontWeight: '700', textDecorationLine: 'underline' },
    legalNote: { fontSize: 11.5, lineHeight: 18, color: '#6E6359', textAlign: 'center', marginTop: 6 },
});
