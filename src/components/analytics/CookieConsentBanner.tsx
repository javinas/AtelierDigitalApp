// ==============================================================================
// ATELIER DIGITAL — BANNER DE CONSENTIMIENTO OPT-IN (GOOGLE CONSENT MODE V2)
// Archivo: src/components/analytics/CookieConsentBanner.tsx
// ==============================================================================
// Se muestra únicamente en Web, en rutas públicas de la landing, y solo cuando
// aún no existe preferencia guardada ni tráfico interno de taller.
// ==============================================================================

import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import type { AnalyticsConsentState } from '../../types/webAnalytics';
import {
    getConfiguredGa4MeasurementId,
    getStoredAnalyticsConsent,
    setAnalyticsConsent,
    subscribeAnalyticsConsent,
} from '../../services/webAnalyticsTracker';
import { isInternalStaffRole, isTrackablePublicRoute } from '../../utils/webAnalyticsHelpers';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';

interface CookieConsentBannerProps {
    pathname?: string | null;
    role?: string | null;
    authLoading: boolean;
}

export function CookieConsentBanner({
    pathname,
    role,
    authLoading,
}: CookieConsentBannerProps) {
    const [consent, setConsent] = useState<AnalyticsConsentState>(() =>
        getStoredAnalyticsConsent(),
    );

    useEffect(() => {
        return subscribeAnalyticsConsent((next) => setConsent(next));
    }, []);

    if (Platform.OS !== 'web') return null;
    if (authLoading) return null;
    if (!getConfiguredGa4MeasurementId()) return null;
    if (isInternalStaffRole(role)) return null;
    if (!isTrackablePublicRoute(pathname)) return null;
    if (consent !== null) return null;

    return (
        <View style={styles.wrapper} pointerEvents="box-none">
            <View style={styles.card}>
                <View style={styles.textCol}>
                    <Text style={styles.eyebrow}>PRIVACIDAD Y ANALÍTICA · OPT-IN</Text>
                    <Text style={styles.body}>
                        Utilizamos cookies analíticas opcionales (Google Analytics 4) únicamente
                        para comprender de forma agregada qué colecciones y artículos interesan
                        más. Nunca registramos datos personales sin tu autorización.
                    </Text>
                </View>

                <View style={styles.actionsRow}>
                    <TouchableOpacity
                        onPress={() => router.push('/politica-cookies' as any)}
                        style={styles.linkBtn}
                        activeOpacity={0.75}
                    >
                        <Text style={styles.linkBtnText}>Política de Cookies</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => setAnalyticsConsent('denied')}
                        style={styles.secondaryBtn}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.secondaryBtnText}>Solo esenciales</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => setAnalyticsConsent('granted')}
                        style={styles.primaryBtn}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.primaryBtnText}>Aceptar analítica</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        position: 'absolute',
        left: 16,
        right: 16,
        bottom: 16,
        zIndex: 9500,
        alignItems: 'center',
    },
    card: {
        width: '100%',
        maxWidth: 980,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.45)',
        borderRadius: 10,
        paddingHorizontal: 18,
        paddingVertical: 14,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 14,
        ...Platform.select({
            web: {
                boxShadow: '0 10px 28px rgba(0, 0, 0, 0.35)',
            },
        }),
    },
    textCol: {
        flex: 1,
        minWidth: 240,
        gap: 4,
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: '#A78350',
        fontFamily: typography.sans,
    },
    body: {
        fontSize: 12,
        lineHeight: 18,
        color: '#E6D9C8',
        fontFamily: typography.sans,
    },
    actionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    linkBtn: {
        paddingHorizontal: 8,
        paddingVertical: 8,
    },
    linkBtnText: {
        fontSize: 12,
        color: '#A78350',
        textDecorationLine: 'underline',
        fontWeight: '600',
    },
    secondaryBtn: {
        borderWidth: 1,
        borderColor: '#766B62',
        borderRadius: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: 'transparent',
    },
    secondaryBtnText: {
        fontSize: 12,
        color: '#F8F2E9',
        fontWeight: '600',
    },
    primaryBtn: {
        backgroundColor: '#A78350',
        borderRadius: 6,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    primaryBtnText: {
        fontSize: 12,
        color: colors.atelierBlack,
        fontWeight: '700',
    },
});
