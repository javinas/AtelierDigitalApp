// ==============================================================================
// ATELIER DIGITAL — COMPONENTE: PREFERENCIAS DE COMUNICACIONES (PORTAL CLIENTA)
// Archivo: src/components/portalClient/PortalEmailPreferencesCard.tsx
// ==============================================================================
// Permite a cada clienta autenticada gestionar en cualquier momento su
// autorización de correos comerciales y editoriales (Ley 1581/2012 y Ley 2300/2023).
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Switch,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { PortalResponsiveMetrics } from '../../types/portal';
import {
    loadMyPortalEmailPreferences,
    updateMyPortalEmailPreferences,
} from '../../services/marketingCampaignService';

export interface PortalEmailPreferencesCardProps {
    email?: string | null;
    fullName?: string | null;
    responsive: PortalResponsiveMetrics;
    isDemoMode?: boolean;
}

export const PortalEmailPreferencesCard: React.FC<PortalEmailPreferencesCardProps> = ({
    email,
    fullName,
    responsive,
    isDemoMode = false,
}) => {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const [loading, setLoading] = useState(Boolean(normalizedEmail && !isDemoMode));
    const [saving, setSaving] = useState(false);
    const [editorialOn, setEditorialOn] = useState(false);
    const [promoOn, setPromoOn] = useState(false);
    const [feedback, setFeedback] = useState<string | null>(null);

    useEffect(() => {
        if (!normalizedEmail || isDemoMode) return;
        let active = true;
        loadMyPortalEmailPreferences(normalizedEmail)
            .then((row) => {
                if (!active) return;
                const isSub = row.status === 'subscribed';
                setEditorialOn(Boolean(isSub && row.allowEventsNews));
                setPromoOn(Boolean(isSub && row.allowPromotions));
            })
            .catch(() => {
                // No bloquea el Salón Privado si falla la lectura de preferencias
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [normalizedEmail, isDemoMode]);

    if (!normalizedEmail) return null;

    const persistPreferences = async (nextEditorial: boolean, nextPromo: boolean) => {
        if (isDemoMode) {
            setEditorialOn(nextEditorial);
            setPromoOn(nextPromo);
            setFeedback('Vista de demostración: las preferencias se guardan en cuentas activas.');
            return;
        }
        setSaving(true);
        setFeedback(null);
        const anyEnabled = nextEditorial || nextPromo;
        try {
            const result = await updateMyPortalEmailPreferences({
                email: normalizedEmail,
                fullName: (fullName || normalizedEmail).trim(),
                allowEventsNews: nextEditorial,
                allowPromotions: nextPromo,
            });
            if (!result.ok) {
                setFeedback(result.error || 'No fue posible actualizar tus preferencias ahora.');
            } else {
                setEditorialOn(nextEditorial);
                setPromoOn(nextPromo);
                setFeedback(
                    anyEnabled
                        ? 'Tus preferencias de comunicación fueron actualizadas.'
                        : 'Has revocado las comunicaciones comerciales. Solo recibirás avisos esenciales de tus encargos.',
                );
            }
        } catch (err: any) {
            setFeedback(err?.message || 'No fue posible actualizar tus preferencias ahora.');
        } finally {
            setSaving(false);
        }
    };

    const isSubscribed = editorialOn || promoOn;

    return (
        <View style={[styles.card, { padding: responsive.cardPadding }]}>
            <View style={styles.headerRow}>
                <Text style={styles.eyebrow}>
                    COMUNICACIONES & BOLETINES · LEY 1581 & LEY 2300
                </Text>
                <View style={[styles.badge, isSubscribed ? styles.badgeOn : styles.badgeOff]}>
                    <Text style={[styles.badgeText, isSubscribed ? styles.badgeTextOn : styles.badgeTextOff]}>
                        {isSubscribed ? 'Autorizado' : 'Sin envíos comerciales'}
                    </Text>
                </View>
            </View>

            <Text style={styles.title}>Preferencias de Correo del Atelier</Text>
            <Text style={styles.desc}>
                Controla si deseas recibir invitaciones, noticias editoriales o promociones de By
                Katherine Carroll en <Text style={styles.emailInline}>{normalizedEmail}</Text>.
                Respetamos estrictamente la Ley 2300 de 2023 (L–V 7am–7pm, Sáb 8am–3pm, sin
                domingos ni festivos). Desactivar esto no afecta avisos sobre tus prendas o citas.
            </Text>

            {loading ? (
                <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={colors.accent} />
                    <Text style={styles.loadingText}>Consultando tus preferencias...</Text>
                </View>
            ) : (
                <View style={styles.togglesWrap}>
                    <View style={styles.toggleRow}>
                        <View style={styles.toggleTextCol}>
                            <Text style={styles.toggleLabel}>
                                Eventos, Noticias, Prensa & The Journal
                            </Text>
                            <Text style={styles.toggleHint}>
                                Invitaciones a pasarelas, entrevistas y novedades editoriales.
                            </Text>
                        </View>
                        <Switch
                            value={editorialOn}
                            disabled={saving}
                            onValueChange={(val) => persistPreferences(val, promoOn)}
                            trackColor={{ false: '#D8CFC4', true: '#C5A880' }}
                            thumbColor={editorialOn ? '#171411' : '#FAF7F2'}
                        />
                    </View>

                    <View style={styles.toggleRow}>
                        <View style={styles.toggleTextCol}>
                            <Text style={styles.toggleLabel}>
                                Promociones, Cápsulas & Futuro E-commerce
                            </Text>
                            <Text style={styles.toggleHint}>
                                Lanzamientos exclusivos, preventas y beneficios especiales.
                            </Text>
                        </View>
                        <Switch
                            value={promoOn}
                            disabled={saving}
                            onValueChange={(val) => persistPreferences(editorialOn, val)}
                            trackColor={{ false: '#D8CFC4', true: '#C5A880' }}
                            thumbColor={promoOn ? '#171411' : '#FAF7F2'}
                        />
                    </View>

                    {isSubscribed ? (
                        <TouchableOpacity
                            style={styles.revokeBtn}
                            disabled={saving}
                            onPress={() => persistPreferences(false, false)}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.revokeBtnText}>
                                {saving
                                    ? 'Guardando...'
                                    : 'Desactivar todos los correos comerciales (1 clic)'}
                            </Text>
                        </TouchableOpacity>
                    ) : null}

                    {feedback ? <Text style={styles.feedbackText}>{feedback}</Text> : null}
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        marginTop: 12,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 8,
    },
    eyebrow: {
        color: colors.accent,
        fontSize: 9.5,
        fontWeight: '700',
        letterSpacing: 1.5,
        flexShrink: 1,
    },
    badge: {
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderWidth: 1,
    },
    badgeOn: {
        backgroundColor: '#EDF6F0',
        borderColor: '#B8DEC5',
    },
    badgeOff: {
        backgroundColor: colors.surfaceSubtle,
        borderColor: colors.border,
    },
    badgeText: { fontSize: 10.5, fontWeight: '700' },
    badgeTextOn: { color: '#1F6A45' },
    badgeTextOff: { color: colors.textMuted },
    title: {
        color: colors.textPrimary,
        fontSize: 17,
        fontWeight: '600',
        fontFamily: typography.serif,
        marginBottom: 6,
    },
    desc: {
        color: colors.textSecondary,
        fontSize: 12.5,
        lineHeight: 19,
        marginBottom: 14,
    },
    emailInline: { fontWeight: '700', color: colors.textPrimary },
    loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
    loadingText: { color: colors.textMuted, fontSize: 12 },
    togglesWrap: { gap: 10 },
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    toggleTextCol: { flex: 1 },
    toggleLabel: { color: colors.textPrimary, fontSize: 13, fontWeight: '700' },
    toggleHint: { color: colors.textMuted, fontSize: 11.5, marginTop: 2, lineHeight: 16 },
    revokeBtn: {
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderColor: '#E5B4AE',
        backgroundColor: '#FDF3F2',
        borderRadius: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginTop: 2,
    },
    revokeBtnText: { color: '#9D3B32', fontSize: 11.5, fontWeight: '700' },
    feedbackText: {
        color: '#1F6A45',
        fontSize: 12,
        fontWeight: '600',
        marginTop: 4,
    },
    metaText: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
});
