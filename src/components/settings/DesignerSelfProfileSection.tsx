// ==============================================================================
// ATELIER DIGITAL — SECCIÓN: MI PERFIL (ETAPA 1B — DECISIÓN D5)
// Archivo: src/components/settings/DesignerSelfProfileSection.tsx
// ==============================================================================
// Permite a la diseñadora consultar su cuenta y actualizar únicamente sus campos
// personales permitidos (full_name y phone) en public.profiles (RLS auth.uid() = id).
//
// DECISIÓN D5: NO implementa cambio de contraseña en esta etapa; conserva
// intactos los flujos de autenticación y recuperación existentes.
// ==============================================================================

import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { FormButton } from '../FormButton';
import { FormInput } from '../FormInput';
import {
    updateMyProfile,
    validateSelfProfileInput,
} from '../../services/profileSelfService';

export const DesignerSelfProfileSection: React.FC = () => {
    const { user, profile, role, refreshProfile } = useAuth();

    // Derivación reactiva del perfil autenticado: evita quedarse vacío si profile
    // hidrata de forma asíncrona después del primer render.
    const baseFullName = profile?.full_name || user?.user_metadata?.full_name || '';
    const basePhone = profile?.phone || '';

    const [draftFullName, setDraftFullName] = useState<string | null>(null);
    const [draftPhone, setDraftPhone] = useState<string | null>(null);
    const [saving, setSaving] = useState<boolean>(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

    const fullName = draftFullName ?? baseFullName;
    const phone = draftPhone ?? basePhone;
    const hasChanges =
        fullName.trim() !== baseFullName.trim() || phone.trim() !== basePhone.trim();

    const handleDiscard = () => {
        setDraftFullName(null);
        setDraftPhone(null);
        setFieldErrors({});
        setFeedback(null);
    };

    const handleSaveProfile = async () => {
        setFeedback(null);
        const validation = validateSelfProfileInput({ full_name: fullName, phone });
        if (!validation.isValid) {
            setFieldErrors(validation.errors);
            setFeedback({
                text: Object.values(validation.errors)[0] || 'Revisa los datos ingresados.',
                isError: true,
            });
            return;
        }

        setFieldErrors({});
        setSaving(true);
        const res = await updateMyProfile({ full_name: fullName, phone });
        setSaving(false);

        if (!res.success) {
            setFeedback({
                text: res.error || 'No se pudo actualizar tu perfil.',
                isError: true,
            });
            return;
        }

        await refreshProfile();
        setDraftFullName(null);
        setDraftPhone(null);
        setFeedback({
            text: 'Tu perfil personal fue actualizado exitosamente.',
            isError: false,
        });
    };

    const roleLabel =
        role === 'admin' ? 'ADMINISTRADOR' : role === 'designer' ? 'DISEÑADORA' : 'USUARIA';

    return (
        <View style={styles.root}>
            <View style={styles.card}>
                <View style={styles.headerBlock}>
                    <Text style={styles.eyebrow}>SECCIÓN 4 · CUENTA PERSONAL</Text>
                    <Text style={styles.title}>Mi Perfil en el Atelier</Text>
                    <Text style={styles.description}>
                        Actualiza tus datos personales visibles en el encabezado del taller. Solo puedes modificar tu propia cuenta.
                    </Text>
                </View>

                {/* Metadatos de cuenta en solo lectura */}
                <View style={styles.identitySummary}>
                    <View style={styles.identityCol}>
                        <Text style={styles.metaLabel}>CORREO DE ACCESO (SOLO LECTURA)</Text>
                        <Text style={styles.metaValue}>{profile?.email || user?.email || '—'}</Text>
                    </View>
                    <View style={styles.roleBadge}>
                        <Text style={styles.roleBadgeText}>ROL: {roleLabel}</Text>
                    </View>
                </View>

                {feedback ? (
                    <View
                        style={[
                            styles.feedbackBanner,
                            feedback.isError ? styles.feedbackError : styles.feedbackSuccess,
                        ]}
                    >
                        <Text
                            style={[
                                styles.feedbackText,
                                feedback.isError
                                    ? styles.feedbackErrorText
                                    : styles.feedbackSuccessText,
                            ]}
                        >
                            {feedback.isError ? '⚠ ' : '✦ '}
                            {feedback.text}
                        </Text>
                    </View>
                ) : null}

                <FormInput
                    label="Nombre completo *"
                    placeholder="Katherine Carroll"
                    value={fullName}
                    onChangeText={(text) => {
                        setDraftFullName(text);
                        if (fieldErrors.full_name) {
                            setFieldErrors((prev) => ({ ...prev, full_name: '' }));
                        }
                    }}
                    editable={!saving}
                    error={fieldErrors.full_name}
                />

                <FormInput
                    label="Teléfono personal (opcional)"
                    placeholder="+57 305 243 0400"
                    value={phone}
                    onChangeText={(text) => {
                        setDraftPhone(text);
                        if (fieldErrors.phone) {
                            setFieldErrors((prev) => ({ ...prev, phone: '' }));
                        }
                    }}
                    keyboardType="phone-pad"
                    editable={!saving}
                    error={fieldErrors.phone}
                />

                <View style={styles.actionsRow}>
                    <View style={styles.primaryActionWrap}>
                        <FormButton
                            title={saving ? 'Guardando perfil...' : 'Guardar Mi Perfil'}
                            onPress={handleSaveProfile}
                            loading={saving}
                            disabled={saving || !hasChanges}
                        />
                    </View>
                    {hasChanges ? (
                        <TouchableOpacity
                            style={styles.discardBtn}
                            onPress={handleDiscard}
                            disabled={saving}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.discardBtnText}>Descartar</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>
            </View>

            {/* Aviso explícito Decisión D5: sin cambio de contraseña en esta etapa */}
            <View style={styles.securityNoticeCard}>
                <Text style={styles.noticeEyebrow}>SEGURIDAD DE ACCESO (DECISIÓN D5)</Text>
                <Text style={styles.noticeTitle}>Cambio de contraseña en sesión — Etapa posterior</Text>
                <Text style={styles.noticeText}>
                    Por política de seguridad de esta etapa, el cambio directo de contraseña dentro de la sesión permanece planificado para una fase posterior. Los mecanismos actuales de inicio de sesión y recuperación de contraseña desde la pantalla de acceso continúan operando sin modificaciones.
                </Text>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    root: {
        gap: 18,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 24,
        gap: 14,
    },
    headerBlock: {
        borderBottomWidth: 1,
        borderBottomColor: colors.sand,
        paddingBottom: 14,
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: colors.champagneGold,
        marginBottom: 4,
    },
    title: {
        fontFamily: typography.serif,
        fontSize: 22,
        color: colors.atelierBlack,
        marginBottom: 4,
    },
    description: {
        fontSize: 13,
        lineHeight: 19,
        color: colors.textSecondary,
    },
    identitySummary: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 14,
    },
    identityCol: {
        gap: 2,
    },
    metaLabel: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: colors.textMuted,
    },
    metaValue: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    roleBadge: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    roleBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.8,
        color: colors.ivoryWarm,
    },
    feedbackBanner: {
        borderRadius: 4,
        borderWidth: 1,
        padding: 12,
    },
    feedbackSuccess: {
        backgroundColor: colors.successBg,
        borderColor: colors.successBorder,
    },
    feedbackError: {
        backgroundColor: colors.errorBg,
        borderColor: colors.errorBorder,
    },
    feedbackText: {
        fontSize: 13,
        lineHeight: 18,
    },
    feedbackSuccessText: {
        color: colors.success,
    },
    feedbackErrorText: {
        color: colors.error,
    },
    securityNoticeCard: {
        backgroundColor: '#FBF8F3',
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 20,
        gap: 6,
    },
    noticeEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: colors.bronze,
    },
    noticeTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    noticeText: {
        fontSize: 12,
        lineHeight: 18,
        color: colors.textSecondary,
    },
    actionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
    },
    primaryActionWrap: {
        flex: 1,
        minWidth: 200,
    },
    discardBtn: {
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    discardBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
    },
});
