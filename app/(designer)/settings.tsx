// ==============================================================================
// ATELIER DIGITAL — CENTRO DE CONFIGURACIÓN DEL ATELIER (DISEÑADORA · ETAPA 1B)
// Archivo: app/(designer)/settings.tsx
// ==============================================================================
// Permite a Katherine Carroll administrar autónomamente:
//   1. Identidad del Atelier (marca, logotipo, ciudad/país, contacto, NIT interno)
//   2. Preferencias Generales (zona horaria, moneda base, fechas y separadores)
//   3. Parámetros Comerciales predeterminados (solo para nuevas operaciones)
//   4. Mi Perfil (nombre y teléfono propios; sin cambio de contraseña per D5)
// ==============================================================================

import React, { useState } from 'react';
import {
    ActivityIndicator,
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

type DesignerCenterTab = SettingsSectionTab | 'profile' | 'landing';

const NAV_TABS: readonly {
    key: DesignerCenterTab;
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
        subtitle: 'Datos personales de cuenta',
    },
    {
        key: 'landing',
        label: '5. Portada Web (A–F)',
        subtitle: 'Secciones, fotos y textos ES/EN',
    },
];

export default function DesignerSettingsScreen() {
    const { role } = useAuth();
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

    const [activeTab, setActiveTab] = useState<DesignerCenterTab>('identity');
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

    // Guardia síncrona de rol (complementa NavigationGate y RLS en backend)
    if (role !== 'designer' && role !== 'admin') {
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
                text: firstMsg || 'Por favor revisa los campos indicados.',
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
                text: result.error || 'No se pudo guardar la configuración del atelier.',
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
            text: 'Configuración del atelier guardada correctamente.',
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

            {/* Barra superior */}
            <View style={styles.topNavRow}>
                <TouchableOpacity
                    onPress={() => router.replace('/(designer)')}
                    style={styles.backButton}
                    activeOpacity={0.85}
                >
                    <Text style={styles.backButtonText}>← Volver al Atelier</Text>
                </TouchableOpacity>

                <View style={styles.rolePill}>
                    <Text style={styles.rolePillText}>CENTRO DE CONFIGURACIÓN</Text>
                </View>
            </View>

            {/* Cabecera editorial */}
            <View style={styles.header}>
                <Text style={styles.brand}>BY KATHERINE CARROLL</Text>
                <View style={styles.divider} />
                <Text style={styles.title}>Centro de Configuración del Atelier</Text>
                <Text style={styles.subtitle}>
                    Administra la identidad de tu casa de alta costura, tus preferencias de formato y los parámetros comerciales base sin alterar documentos históricos.
                </Text>
            </View>

            {/* Avisos informativos honestos */}
            {!isLoading && contextError && !banner ? (
                <View style={[styles.feedbackBanner, styles.errorBanner]}>
                    <Text style={[styles.feedbackText, styles.errorText]}>
                        ⚠ {contextError}
                    </Text>
                    <TouchableOpacity
                        onPress={() => refreshSettings()}
                        style={styles.dismissBtn}
                    >
                        <Text style={styles.errorText}>Reintentar</Text>
                    </TouchableOpacity>
                </View>
            ) : null}

            {(isDefault || schemaPendingMigration) && !isLoading ? (
                <View style={styles.infoBanner}>
                    <Text style={styles.infoText}>
                        ℹ{' '}
                        {schemaPendingMigration
                            ? 'Algunos campos ampliados aún no están disponibles en la base de datos activa; se muestran sus valores por defecto.'
                            : 'Mostrando valores base del atelier. Al guardar se sincronizarán con el registro oficial.'}
                    </Text>
                </View>
            ) : null}

            {banner ? (
                <View
                    style={[
                        styles.feedbackBanner,
                        banner.isError ? styles.errorBanner : styles.successBanner,
                    ]}
                >
                    <Text
                        style={[
                            styles.feedbackText,
                            banner.isError ? styles.errorText : styles.successText,
                        ]}
                    >
                        {banner.isError ? '⚠ ' : '✦ '}
                        {banner.text}
                    </Text>
                    <TouchableOpacity
                        onPress={() => setBanner(null)}
                        style={styles.dismissBtn}
                    >
                        <Text style={styles.dismissText}>✕</Text>
                    </TouchableOpacity>
                </View>
            ) : null}

            {isLoading && !contextSettings ? (
                <View style={styles.loadingBox}>
                    <ActivityIndicator size="large" color={colors.champagneGold} />
                    <Text style={styles.loadingText}>Cargando configuración del atelier...</Text>
                </View>
            ) : (
                <View style={[styles.workspaceLayout, isDesktop && styles.workspaceLayoutDesktop]}>
                    {/* Navegación lateral (escritorio) / chips horizontales (móvil) */}
                    <View style={[styles.sidebar, isDesktop && styles.sidebarDesktop]}>
                        {NAV_TABS.map((tab) => {
                            const active = activeTab === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    style={[
                                        styles.navItem,
                                        !isDesktop && styles.navItemMobile,
                                        active && styles.navItemActive,
                                    ]}
                                    onPress={() => setActiveTab(tab.key)}
                                    activeOpacity={0.85}
                                >
                                    <Text
                                        style={[
                                            styles.navItemTitle,
                                            active && styles.navItemTitleActive,
                                        ]}
                                    >
                                        {tab.label}
                                    </Text>
                                    {isDesktop ? (
                                        <Text
                                            style={[
                                                styles.navItemSub,
                                                active && styles.navItemSubActive,
                                            ]}
                                        >
                                            {tab.subtitle}
                                        </Text>
                                    ) : null}
                                </TouchableOpacity>
                            );
                        })}

                        {isDesktop ? (
                            <View style={styles.governanceCard}>
                                <Text style={styles.governanceEyebrow}>GOBERNANZA Y SEGURIDAD</Text>
                                <Text style={styles.governanceText}>
                                    La gestión de usuarios, roles y credenciales SMTP/Vault sigue reservada exclusivamente a la cuenta administradora.
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    {/* Panel de contenido */}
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
        width: '100%',
        maxWidth: 1120,
        alignSelf: 'center',
        paddingHorizontal: 20,
        paddingTop: 28,
        paddingBottom: 60,
        gap: 18,
    },
    topNavRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    backButton: {
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.surface,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 4,
    },
    backButtonText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    rolePill: {
        backgroundColor: colors.atelierBlack,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
    },
    rolePillText: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: colors.ivoryWarm,
    },
    header: {
        alignItems: 'flex-start',
        gap: 6,
        paddingBottom: 6,
    },
    brand: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 2.2,
        color: colors.champagneGold,
    },
    divider: {
        width: 48,
        height: 1.5,
        backgroundColor: colors.champagneGold,
        marginVertical: 2,
    },
    title: {
        fontFamily: typography.serif,
        fontSize: 30,
        color: colors.atelierBlack,
    },
    subtitle: {
        fontSize: 14,
        lineHeight: 21,
        color: colors.textSecondary,
        maxWidth: 740,
    },
    infoBanner: {
        backgroundColor: '#FBF6EC',
        borderWidth: 1,
        borderColor: '#E2CFAC',
        borderRadius: 6,
        padding: 14,
    },
    infoText: {
        fontSize: 12,
        lineHeight: 18,
        color: '#6E5631',
    },
    feedbackBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        borderRadius: 6,
        borderWidth: 1,
        padding: 14,
    },
    successBanner: {
        backgroundColor: colors.successBg,
        borderColor: colors.successBorder,
    },
    errorBanner: {
        backgroundColor: colors.errorBg,
        borderColor: colors.errorBorder,
    },
    feedbackText: {
        flex: 1,
        fontSize: 13,
        lineHeight: 19,
    },
    successText: {
        color: colors.success,
    },
    errorText: {
        color: colors.error,
    },
    dismissBtn: {
        padding: 4,
    },
    dismissText: {
        fontSize: 14,
        color: colors.textSecondary,
    },
    loadingBox: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 48,
        alignItems: 'center',
        gap: 12,
    },
    loadingText: {
        fontSize: 13,
        color: colors.textSecondary,
    },
    workspaceLayout: {
        flexDirection: 'column',
        gap: 18,
    },
    workspaceLayoutDesktop: {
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
        width: 268,
        flexDirection: 'column',
        gap: 10,
    },
    navItem: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    navItemMobile: {
        paddingVertical: 9,
        paddingHorizontal: 12,
    },
    navItemActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.champagneGold,
    },
    navItemTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    navItemTitleActive: {
        color: colors.ivoryWarm,
    },
    navItemSub: {
        fontSize: 11,
        color: colors.textSecondary,
        marginTop: 2,
    },
    navItemSubActive: {
        color: '#D8C7AB',
    },
    governanceCard: {
        marginTop: 8,
        backgroundColor: '#F5EFE6',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 14,
        gap: 4,
    },
    governanceEyebrow: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: colors.bronze,
    },
    governanceText: {
        fontSize: 11,
        lineHeight: 16,
        color: colors.textSecondary,
    },
    mainPanel: {
        flex: 1,
        minWidth: 0,
    },
});
