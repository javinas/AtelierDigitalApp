// ==============================================================================
// ATELIER DIGITAL — CONFIGURACIÓN GLOBAL DE LA PLATAFORMA (ADMIN · ETAPA 1B)
// Archivo: app/(admin)/settings.tsx
// ==============================================================================
// Interfaz administrativa sincronizada con el Centro de Configuración del Atelier
// (misma fuente de verdad y mismas 3 secciones institucionales que la diseñadora).
// - Identidad del Atelier, Preferencias Generales y Parámetros Comerciales:
//   lectura/edición autorizada en PostgreSQL para admin y designer (D4).
// - Usuarios, roles, SMTP y bóveda (Vault): reservados estrictamente a admin.
// ==============================================================================

import React, { useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { useAtelierSettings } from '../../src/context/AtelierSettingsContext';
import {
    AtelierSettings,
    DEFAULT_ATELIER_SETTINGS,
    hasAtelierSettingsChanges,
    validateSettings,
} from '../../src/services/settingsService';
import { removeBrandLogo } from '../../src/services/brandLogoService';
import {
    AtelierSettingsEditor,
    DesignerSelfProfileSection,
    LandingConfigEditorPanel,
    SettingsSectionTab,
} from '../../src/components/settings';
import { colors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';

const BRAND_LOGO = require('../../assets/logo_transparent.png');

type AdminSettingsTab = SettingsSectionTab | 'profile' | 'landing';

const ADMIN_TABS: readonly {
    key: AdminSettingsTab;
    label: string;
    subtitle: string;
}[] = [
    {
        key: 'identity',
        label: '1. Identidad del Atelier',
        subtitle: 'Marca, logotipo, sede y NIT',
    },
    {
        key: 'preferences',
        label: '2. Preferencias Generales',
        subtitle: 'Hora, moneda y formatos',
    },
    {
        key: 'commercial',
        label: '3. Parámetros Comerciales',
        subtitle: 'Anticipo, impuesto y términos',
    },
    {
        key: 'profile',
        label: '4. Mi Perfil',
        subtitle: 'Cuenta personal y contraseña',
    },
    {
        key: 'landing',
        label: '5. Portada Web (A–F)',
        subtitle: 'Secciones, fotos y textos ES/EN',
    },
];

export default function SettingsScreen() {
    const { role, signOut } = useAuth();
    const {
        settings: contextSettings,
        isLoading,
        isDefault,
        schemaPendingMigration,
        error: contextError,
        refreshSettings,
        saveSettings,
    } = useAtelierSettings();
    const { width } = useWindowDimensions();
    const isDesktop = width >= 960;

    const [activeTab, setActiveTab] = useState<AdminSettingsTab>('identity');
    const [localDraft, setLocalDraft] = useState<AtelierSettings | null>(null);
    const [pendingUploadedLogoPath, setPendingUploadedLogoPath] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState<boolean>(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);

    const baseline = contextSettings ?? DEFAULT_ATELIER_SETTINGS;
    const draft = localDraft ?? baseline;
    const hasUnsavedChanges = hasAtelierSettingsChanges(draft, baseline);

    const handleDraftChange = (updater: (prev: AtelierSettings) => AtelierSettings) => {
        setLocalDraft((prev) => updater(prev ?? baseline));
    };

    // Guardia síncrona de rol administrativo
    if (role !== 'admin') {
        return null;
    }

    const handleDiscard = () => {
        if (
            pendingUploadedLogoPath &&
            pendingUploadedLogoPath !== (baseline.logo_storage_path || null)
        ) {
            removeBrandLogo(pendingUploadedLogoPath).catch(() => {});
        }
        setPendingUploadedLogoPath(null);
        setLocalDraft(null);
        setFieldErrors({});
        setBanner(null);
    };

    const handleSave = async () => {
        setBanner(null);
        const validation = validateSettings(draft);
        if (!validation.isValid) {
            setFieldErrors(validation.errors);
            const firstMsg = Object.values(validation.errors)[0];
            setBanner({
                text: firstMsg || 'Por favor corrige los campos indicados.',
                isError: true,
            });
            return;
        }

        const previousPersistedLogo = baseline.logo_storage_path || null;
        setFieldErrors({});
        setIsSaving(true);
        const result = await saveSettings(draft);
        setIsSaving(false);

        if (!result.success) {
            setBanner({
                text: result.error || 'No se pudo guardar la configuración global.',
                isError: true,
            });
            return;
        }

        const savedLogoPath = result.data?.logo_storage_path || null;
        // Limpieza diferida segura: eliminar el logotipo anterior solo después de confirmar en BD
        if (previousPersistedLogo && previousPersistedLogo !== savedLogoPath) {
            removeBrandLogo(previousPersistedLogo).catch(() => {});
        }
        if (
            pendingUploadedLogoPath &&
            pendingUploadedLogoPath !== savedLogoPath &&
            pendingUploadedLogoPath !== previousPersistedLogo
        ) {
            removeBrandLogo(pendingUploadedLogoPath).catch(() => {});
        }

        setPendingUploadedLogoPath(null);
        if (result.data) {
            setLocalDraft(null);
        }
        setBanner({
            text: 'Configuración global actualizada exitosamente.',
            isError: false,
        });
    };

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
        >
            <StatusBar style="dark" />

            {/* Cabecera Editorial de Lujo unificada con Panel de Administración */}
            <View style={styles.topEditorialHeader}>
                <View
                    style={[
                        styles.topEditorialInner,
                        !isDesktop && styles.topEditorialInnerMobile,
                    ]}
                >
                    <View style={styles.topBrandCluster}>
                        <View style={styles.topLogoMedallion}>
                            <Image
                                source={BRAND_LOGO}
                                style={styles.topLogoImg}
                                resizeMode="contain"
                            />
                        </View>
                        <View style={styles.topBrandTextCol}>
                            <Text style={styles.topEyebrowText}>
                                ✦ {draft.commercial_name.toUpperCase()} · ATELIER DIGITAL
                            </Text>
                            <Text style={styles.topTitle}>Configuración Global del Atelier</Text>
                            <Text style={styles.topSubtitle}>
                                Identidad, preferencias regionales, parámetros comerciales y Mi Perfil
                            </Text>
                        </View>
                    </View>

                    <View style={styles.topActionsCluster}>
                        <TouchableOpacity
                            onPress={() => router.replace('/(admin)')}
                            style={styles.topActionPill}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.topActionPillText}>← Administración</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => router.push('/(admin)/journal-admin' as any)}
                            style={styles.topActionPill}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.topActionPillText}>✦ The Journal</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => router.push('/(admin)/communications')}
                            style={styles.topActionPill}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.topActionPillText}>✉ SMTP</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => void signOut()}
                            style={styles.topSignOutPill}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.topSignOutPillText}>⎋ Cerrar Sesión</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            {/* Banda Editorial Oscura de Resumen en Vivo */}
            <View style={styles.darkContextBand}>
                <View
                    style={[
                        styles.contextGrid,
                        Platform.OS === 'web' &&
                            ({
                                display: 'grid',
                                gridTemplateColumns: isDesktop
                                    ? 'repeat(4, minmax(0, 1fr))'
                                    : 'repeat(2, minmax(0, 1fr))',
                                gap: 10,
                            } as any),
                    ]}
                >
                    <View style={styles.contextBox}>
                        <Text style={styles.contextLabel}>SEDE PÚBLICA</Text>
                        <Text style={styles.contextValue} numberOfLines={1}>
                            {draft.city || 'Barranquilla'}, {draft.country || 'Colombia'}
                        </Text>
                    </View>
                    <View style={styles.contextBox}>
                        <Text style={styles.contextLabel}>MONEDA & HORA</Text>
                        <Text style={styles.contextValue} numberOfLines={1}>
                            {draft.currency} · {draft.timezone}
                        </Text>
                    </View>
                    <View style={styles.contextBox}>
                        <Text style={styles.contextLabel}>PREFIJOS ATÓMICOS</Text>
                        <Text style={styles.contextValueGold}>
                            {draft.quote_number_prefix} / {draft.project_number_prefix}
                        </Text>
                    </View>
                    <View style={styles.contextBox}>
                        <Text style={styles.contextLabel}>CHECKLIST M06</Text>
                        <Text style={styles.contextValueGold}>
                            {draft.delivery_checklist_template.filter((i) => i.active).length} ítems activos
                        </Text>
                    </View>
                </View>
            </View>

            {/* Banner de error de lectura del contexto */}
            {!isLoading && contextError && !banner && (
                <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>⚠ {contextError}</Text>
                    <TouchableOpacity
                        onPress={() => refreshSettings()}
                        style={styles.dismissButton}
                    >
                        <Text style={styles.dismissTextError}>Reintentar</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* Banner informativo de migración / valores por defecto */}
            {(isDefault || schemaPendingMigration) && !isLoading && (
                <View style={styles.infoBanner}>
                    <Text style={styles.infoText}>
                        ℹ{' '}
                        {schemaPendingMigration
                            ? 'Algunos campos ampliados (Etapa 2B: prefijos y checklist M06) aún no están aplicados en la base de datos activa; se muestran sus valores por defecto locales.'
                            : 'Mostrando valores predeterminados del atelier. Al guardar se sincronizarán con el registro maestro.'}
                    </Text>
                </View>
            )}

            {/* Mensajes de éxito y error */}
            {banner && (
                <View style={banner.isError ? styles.errorBanner : styles.successBanner}>
                    <Text style={banner.isError ? styles.errorText : styles.successText}>
                        {banner.isError ? '⚠' : '✦'} {banner.text}
                    </Text>
                    <TouchableOpacity
                        onPress={() => setBanner(null)}
                        style={styles.dismissButton}
                    >
                        <Text style={banner.isError ? styles.dismissTextError : styles.dismissTextSuccess}>
                            ✕
                        </Text>
                    </TouchableOpacity>
                </View>
            )}

            {isLoading ? (
                <View style={styles.loadingBox}>
                    <ActivityIndicator color={colors.champagneGold} size="small" />
                    <Text style={styles.loadingText}>Cargando configuración del atelier...</Text>
                </View>
            ) : (
                <View style={[styles.workspace, isDesktop && styles.workspaceDesktop]}>
                    {/* Menú de secciones */}
                    <View style={[styles.sidebar, isDesktop && styles.sidebarDesktop]}>
                        {ADMIN_TABS.map((tab) => {
                            const active = activeTab === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    style={[
                                        styles.navItem,
                                        !isDesktop && styles.navItemCompact,
                                        active && styles.navItemActive,
                                    ]}
                                    onPress={() => {
                                        setActiveTab(tab.key);
                                        setBanner(null);
                                    }}
                                    activeOpacity={0.8}
                                >
                                    <Text style={[styles.navTitle, active && styles.navTitleActive]}>
                                        {tab.label}
                                    </Text>
                                    {isDesktop ? (
                                        <Text
                                            style={[
                                                styles.navSubtitle,
                                                active && styles.navSubtitleActive,
                                            ]}
                                        >
                                            {tab.subtitle}
                                        </Text>
                                    ) : null}
                                </TouchableOpacity>
                            );
                        })}

                        {/* Control de acceso y gobernanza D4 */}
                        <View style={styles.securityNoticeCard}>
                            <View style={styles.securityBadge}>
                                <Text style={styles.securityBadgeText}>PROTECCIÓN RLS DE SUPABASE</Text>
                            </View>
                            <Text style={styles.securityTitle}>Gobernanza por Rol (D4)</Text>
                            <Text style={styles.securityText}>
                                La lectura y edición de estas 3 secciones de configuración institucional se valida en PostgreSQL mediante public.is_admin_or_designer(). Usuarios, roles, SMTP y secretos en Vault permanecen restringidos exclusivamente a public.is_admin().
                            </Text>
                        </View>
                    </View>

                    {/* Panel editor */}
                    <View style={styles.mainPanel}>
                        {activeTab === 'profile' ? (
                            <DesignerSelfProfileSection />
                        ) : activeTab === 'landing' ? (
                            <LandingConfigEditorPanel
                                onNotify={(text, isError) => setBanner({ text, isError })}
                            />
                        ) : (
                            <AtelierSettingsEditor
                                settings={draft}
                                onChange={handleDraftChange}
                                onSave={handleSave}
                                isSaving={isSaving}
                                activeSection={activeTab}
                                fieldErrors={fieldErrors}
                                onClearFieldError={(field) =>
                                    setFieldErrors((prev) => ({ ...prev, [field]: '' }))
                                }
                                onLogoUploadedMessage={(msg, isErr) => {
                                    if (msg) setBanner({ text: msg, isError: Boolean(isErr) });
                                }}
                                persistedLogoPath={baseline.logo_storage_path || null}
                                pendingUploadedLogoPath={pendingUploadedLogoPath}
                                onPendingUploadedLogoChange={setPendingUploadedLogoPath}
                                hasUnsavedChanges={hasUnsavedChanges}
                                onDiscard={handleDiscard}
                            />
                        )}
                    </View>
                </View>
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.ivoryWarm,
    },
    content: {
        paddingHorizontal: 20,
        paddingTop: 32,
        paddingBottom: 60,
        maxWidth: 1120,
        width: '100%',
        alignSelf: 'center',
        gap: 18,
    },
    topNavRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    topNavRight: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
    },
    backButton: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 2,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
    },
    backButtonText: {
        color: colors.atelierBlack,
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '600',
        letterSpacing: 0.6,
    },
    commShortcutButton: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 2,
        backgroundColor: '#FCFAF7',
        borderWidth: 1,
        borderColor: colors.champagneGold,
    },
    commShortcutText: {
        color: colors.atelierBlack,
        fontFamily: typography.sans,
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    badgeContainer: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        backgroundColor: '#FCFAF7',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 2,
    },
    badgeText: {
        fontSize: 10,
        letterSpacing: 1.4,
        fontWeight: '700',
        color: colors.champagneGold,
        fontFamily: typography.sans,
    },
    header: {
        alignItems: 'center',
        marginBottom: 4,
    },
    brand: {
        color: colors.champagneGold,
        fontFamily: typography.sans,
        fontSize: 11,
        letterSpacing: 3,
        fontWeight: '600',
    },
    divider: {
        width: 32,
        height: 1,
        backgroundColor: colors.champagneGold,
        marginVertical: 10,
    },
    eyebrow: {
        color: colors.textSecondary,
        fontFamily: typography.sans,
        fontSize: 10,
        letterSpacing: 2,
        marginBottom: 4,
    },
    title: {
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontSize: 28,
        fontWeight: '400',
        letterSpacing: 0.4,
        textAlign: 'center',
        marginBottom: 6,
    },
    subtitle: {
        color: colors.textSecondary,
        fontFamily: typography.sans,
        fontSize: 13,
        lineHeight: 20,
        textAlign: 'center',
        maxWidth: 640,
    },
    infoBanner: {
        backgroundColor: '#F3EEE7',
        borderLeftWidth: 3,
        borderLeftColor: colors.champagneGold,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 2,
    },
    infoText: {
        color: colors.textPrimary,
        fontFamily: typography.sans,
        fontSize: 12,
        lineHeight: 18,
    },
    successBanner: {
        backgroundColor: '#F2F7F4',
        borderLeftWidth: 3,
        borderLeftColor: colors.success,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 2,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    successText: {
        color: colors.success,
        fontFamily: typography.sans,
        fontSize: 13,
        fontWeight: '600',
        flex: 1,
    },
    errorBanner: {
        backgroundColor: '#FDF3F2',
        borderLeftWidth: 3,
        borderLeftColor: colors.error,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 2,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    errorText: {
        color: colors.error,
        fontFamily: typography.sans,
        fontSize: 13,
        fontWeight: '600',
        flex: 1,
    },
    dismissButton: {
        padding: 4,
    },
    dismissTextSuccess: {
        color: colors.success,
        fontSize: 14,
        fontWeight: '700',
    },
    dismissTextError: {
        color: colors.error,
        fontSize: 14,
        fontWeight: '700',
    },
    loadingBox: {
        paddingVertical: 48,
        alignItems: 'center',
        gap: 12,
    },
    loadingText: {
        color: colors.textSecondary,
        fontFamily: typography.sans,
        fontSize: 13,
    },
    workspace: {
        gap: 18,
    },
    workspaceDesktop: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 24,
    },
    sidebar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    sidebarDesktop: {
        width: 265,
        flexDirection: 'column',
        flexWrap: 'nowrap',
        gap: 10,
    },
    navItem: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        paddingVertical: 12,
        paddingHorizontal: 14,
    },
    navItemCompact: {
        paddingVertical: 9,
        paddingHorizontal: 12,
    },
    navItemActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.atelierBlack,
    },
    navTitle: {
        color: colors.atelierBlack,
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.2,
    },
    navTitleActive: {
        color: colors.ivoryWarm,
    },
    navSubtitle: {
        color: colors.textSecondary,
        fontFamily: typography.sans,
        fontSize: 11,
        marginTop: 3,
    },
    navSubtitleActive: {
        color: '#D5C7B6',
    },
    securityNoticeCard: {
        backgroundColor: '#FCFAF7',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        padding: 14,
        gap: 6,
        marginTop: 4,
        width: '100%',
    },
    securityBadge: {
        alignSelf: 'flex-start',
        backgroundColor: '#F3ECE1',
        borderWidth: 1,
        borderColor: colors.sand,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 2,
    },
    securityBadgeText: {
        color: colors.champagneGold,
        fontFamily: typography.sans,
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.2,
    },
    securityTitle: {
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontSize: 15,
        fontWeight: '600',
    },
    securityText: {
        color: colors.textSecondary,
        fontFamily: typography.sans,
        fontSize: 11,
        lineHeight: 17,
    },
    mainPanel: {
        flex: 1,
        minWidth: 0,
    },
    topEditorialHeader: {
        backgroundColor: colors.surface,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.sand,
        paddingHorizontal: 20,
        paddingVertical: 16,
    },
    topEditorialInner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 14,
    },
    topEditorialInnerMobile: {
        flexDirection: 'column',
        alignItems: 'flex-start',
    },
    topBrandCluster: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        flex: 1,
        minWidth: 240,
    },
    topLogoMedallion: {
        width: 54,
        height: 54,
        borderRadius: 12,
        backgroundColor: colors.atelierBlack,
        borderWidth: 1.5,
        borderColor: colors.champagneGold,
        padding: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    topLogoImg: {
        width: '100%',
        height: '100%',
    },
    topBrandTextCol: {
        flex: 1,
        gap: 2,
    },
    topEyebrowText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.6,
        color: colors.champagneGold,
    },
    topTitle: {
        fontFamily: typography.serif,
        fontSize: 22,
        color: colors.atelierBlack,
    },
    topSubtitle: {
        fontSize: 12,
        color: colors.textSecondary,
    },
    topActionsCluster: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    topActionPill: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 999,
        paddingHorizontal: 13,
        paddingVertical: 8,
    },
    topActionPillText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    topSignOutPill: {
        backgroundColor: colors.atelierBlack,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    topSignOutPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.champagneGold,
    },
    darkContextBand: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#3D3327',
        padding: 14,
    },
    contextGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    contextBox: {
        flex: 1,
        minWidth: 140,
        backgroundColor: '#221E1A',
        borderWidth: 1,
        borderColor: '#3B3228',
        borderRadius: 8,
        padding: 12,
        gap: 2,
    },
    contextLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: '#B8ADA0',
    },
    contextValue: {
        fontSize: 13,
        fontWeight: '600',
        color: '#FAF8F4',
    },
    contextValueGold: {
        fontFamily: typography.serif,
        fontSize: 15,
        color: colors.champagneGold,
    },
});
