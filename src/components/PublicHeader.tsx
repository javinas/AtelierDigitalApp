import React, { useState } from 'react';
import {
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { useAtelierSettings } from '../context/AtelierSettingsContext';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';

interface PublicHeaderProps {
    currentRoute?: 'inicio' | 'diseno' | 'creacion' | 'exclusividad' | 'servicios' | 'journal' | 'legado' | 'contacto';
    returnTo?: string;
    returnLabel?: string;
}

export default function PublicHeader({
    currentRoute = 'inicio',
    returnTo,
    returnLabel,
}: PublicHeaderProps) {
    const { width } = useWindowDimensions();
    const isDesktop = width >= 1100;
    const isCompactDesktop = width >= 1100 && width < 1280;
    const { session, role, signOut } = useAuth();
    const { logoUrl } = useAtelierSettings();
    const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const effectiveLogoUrl = logoUrl && logoUrl !== failedLogoUrl ? logoUrl : null;
    const isStaffSession = Boolean(session && (role === 'admin' || role === 'designer'));
    const homeRoute = session ? '/inicio' : '/';

    const navItems = [
        { key: 'inicio', label: 'Inicio', route: homeRoute },
        { key: 'diseno', label: 'Diseño', route: '/diseno' },
        { key: 'creacion', label: 'Creación', route: '/creacion' },
        { key: 'exclusividad', label: 'Exclusividad', route: '/exclusividad' },
        { key: 'servicios', label: 'Servicios', route: '/servicios' },
        { key: 'journal', label: 'Journal', route: '/journal' },
        { key: 'legado', label: 'Legado', route: '/legado' },
        { key: 'contacto', label: 'Contacto', route: '/contacto' },
    ];

    const handleNavigate = (route: string) => {
        setMobileMenuOpen(false);
        router.push(route as any);
    };

    const handleAuthAction = () => {
        setMobileMenuOpen(false);
        if (session) {
            if (role === 'admin') {
                router.push('/(admin)');
            } else if (role === 'designer') {
                router.push('/(designer)');
            } else {
                router.push('/(client)');
            }
        } else {
            router.push('/(auth)/login');
        }
    };

    const handleSettingsAction = () => {
        setMobileMenuOpen(false);
        if (role === 'admin') {
            router.push('/(admin)/settings');
        } else if (role === 'designer') {
            router.push('/(designer)/settings');
        }
    };

    const canOpenSettings = Boolean(session && (role === 'admin' || role === 'designer'));

    return (
        <View style={styles.headerWrapper}>
            {(isStaffSession || returnTo) ? (
                <View style={styles.staffPreviewBar}>
                    <View style={styles.staffPreviewInner}>
                        <Text style={styles.staffPreviewLabel}>
                            ✦{' '}
                            {isStaffSession
                                ? role === 'admin'
                                    ? 'VISTA PÚBLICA (ADMIN)'
                                    : 'VISTA PÚBLICA (DISEÑADORA)'
                                : 'NAVEGACIÓN EDITORIAL'}
                        </Text>
                        <View style={styles.staffPreviewActions}>
                            {returnTo ? (
                                <TouchableOpacity
                                    style={styles.staffPreviewPrimaryBtn}
                                    onPress={() => handleNavigate(returnTo)}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.staffPreviewPrimaryBtnText}>
                                        {returnLabel || '← Volver'}
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                            {isStaffSession ? (
                                <>
                                    <TouchableOpacity
                                        style={
                                            returnTo
                                                ? styles.staffPreviewGhostBtn
                                                : styles.staffPreviewPrimaryBtn
                                        }
                                        onPress={handleAuthAction}
                                        activeOpacity={0.85}
                                    >
                                        <Text
                                            style={
                                                returnTo
                                                    ? styles.staffPreviewGhostBtnText
                                                    : styles.staffPreviewPrimaryBtnText
                                            }
                                        >
                                            ← {role === 'admin' ? 'Panel Admin' : 'Volver al Atelier'}
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.staffPreviewGhostBtn}
                                        onPress={handleSettingsAction}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.staffPreviewGhostBtnText}>
                                            ⚙ Configurar Portada
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.staffPreviewGhostBtn}
                                        onPress={() => handleNavigate('/inicio')}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.staffPreviewGhostBtnText}>
                                            🌐 Portada /inicio
                                        </Text>
                                    </TouchableOpacity>
                                </>
                            ) : null}
                        </View>
                    </View>
                </View>
            ) : null}

            <View style={[styles.container, isCompactDesktop && styles.containerCompact]}>
                {/* Brand / Logo */}
                <TouchableOpacity
                    style={styles.brandContainer}
                    onPress={() => handleNavigate(homeRoute)}
                    activeOpacity={0.85}
                >
                    <Image
                        source={
                            effectiveLogoUrl
                                ? { uri: effectiveLogoUrl }
                                : require('../../assets/logo_transparent.png')
                        }
                        onError={() => {
                            if (logoUrl) setFailedLogoUrl(logoUrl);
                        }}
                        style={[styles.logoImage, isCompactDesktop && styles.logoImageCompact]}
                        resizeMode="contain"
                    />
                    <Text style={styles.brandSubtitle}>ATELIER DE AUTOR</Text>
                </TouchableOpacity>

                {/* Desktop Navigation Links */}
                {isDesktop ? (
                    <View style={[styles.desktopNav, isCompactDesktop && styles.desktopNavCompact]}>
                        <View style={[styles.linksRow, isCompactDesktop && styles.linksRowCompact]}>
                            {navItems.map((item) => {
                                const isActive = currentRoute === item.key;
                                return (
                                    <TouchableOpacity
                                        key={item.key}
                                        style={[styles.navLink, isActive && styles.navLinkActive]}
                                        onPress={() => handleNavigate(item.route)}
                                        activeOpacity={0.7}
                                    >
                                        <Text
                                            numberOfLines={1}
                                            style={[
                                                styles.navLinkText,
                                                isCompactDesktop && styles.navLinkTextCompact,
                                                isActive && styles.navLinkTextActive,
                                            ]}
                                        >
                                            {item.label}
                                        </Text>
                                        {isActive && <View style={styles.activeUnderline} />}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Auth actions in Header */}
                        <View style={[styles.desktopAuthActions, isCompactDesktop && styles.desktopAuthActionsCompact]}>
                            {session ? (
                                <>
                                    <TouchableOpacity
                                        style={[styles.atelierButton, isCompactDesktop && styles.atelierButtonCompact]}
                                        onPress={handleAuthAction}
                                        activeOpacity={0.85}
                                    >
                                        <Text
                                            numberOfLines={1}
                                            style={[styles.atelierButtonText, isCompactDesktop && styles.atelierButtonTextCompact]}
                                        >
                                            {role === 'admin'
                                                ? 'PANEL ADMIN'
                                                : role === 'designer'
                                                    ? 'ATELIER DISEÑO'
                                                    : 'MI ESPACIO'}
                                        </Text>
                                    </TouchableOpacity>
                                    {canOpenSettings && (
                                        <TouchableOpacity
                                            style={styles.settingsShortcutBtn}
                                            onPress={handleSettingsAction}
                                            activeOpacity={0.85}
                                            accessibilityLabel="Abrir configuración del atelier"
                                        >
                                            <Text numberOfLines={1} style={styles.settingsShortcutBtnText}>⚙ Config</Text>
                                        </TouchableOpacity>
                                    )}
                                    <TouchableOpacity
                                        style={styles.logoutButton}
                                        onPress={() => signOut()}
                                        activeOpacity={0.7}
                                    >
                                        <Text numberOfLines={1} style={styles.logoutButtonText}>Salir</Text>
                                    </TouchableOpacity>
                                </>
                            ) : (
                                <>
                                    <TouchableOpacity
                                        style={[styles.registerTextBtn, isCompactDesktop && styles.registerTextBtnCompact]}
                                        onPress={() => handleNavigate('/(auth)/register')}
                                        activeOpacity={0.8}
                                    >
                                        <Text
                                            numberOfLines={1}
                                            style={[styles.registerTextBtnLabel, isCompactDesktop && styles.registerTextBtnLabelCompact]}
                                        >
                                            CREAR CUENTA
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[styles.atelierButton, isCompactDesktop && styles.atelierButtonCompact]}
                                        onPress={() => handleNavigate('/(auth)/login')}
                                        activeOpacity={0.85}
                                    >
                                        <Text
                                            numberOfLines={1}
                                            style={[styles.atelierButtonText, isCompactDesktop && styles.atelierButtonTextCompact]}
                                        >
                                            ACCESO AL ATELIER
                                        </Text>
                                    </TouchableOpacity>
                                </>
                            )}
                        </View>
                    </View>
                ) : (
                    /* Mobile Toggle Button */
                    <TouchableOpacity
                        style={styles.mobileMenuToggle}
                        onPress={() => setMobileMenuOpen(!mobileMenuOpen)}
                        activeOpacity={0.7}
                        accessibilityLabel="Abrir menú de navegación"
                    >
                        <Text style={styles.mobileMenuToggleIcon}>
                            {mobileMenuOpen ? '✕' : '☰'}
                        </Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Mobile Dropdown Modal */}
            {!isDesktop && mobileMenuOpen && (
                <View style={styles.mobileMenuDropdown}>
                    <View style={styles.mobileLinksList}>
                        {navItems.map((item) => {
                            const isActive = currentRoute === item.key;
                            return (
                                <TouchableOpacity
                                    key={item.key}
                                    style={[
                                        styles.mobileNavLink,
                                        isActive && styles.mobileNavLinkActive,
                                    ]}
                                    onPress={() => handleNavigate(item.route)}
                                    activeOpacity={0.7}
                                >
                                    <Text
                                        style={[
                                            styles.mobileNavLinkText,
                                            isActive && styles.mobileNavLinkTextActive,
                                        ]}
                                    >
                                        {item.label}
                                    </Text>
                                    {isActive && <Text style={styles.mobileActiveDot}>◆</Text>}
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    <View style={styles.mobileDivider} />

                    <View style={styles.mobileAuthBox}>
                        {session ? (
                            <>
                                <TouchableOpacity
                                    style={styles.mobilePrimaryBtn}
                                    onPress={handleAuthAction}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.mobilePrimaryBtnText}>
                                        {role === 'admin'
                                            ? 'IR AL PANEL ADMINISTRADOR'
                                            : role === 'designer'
                                                ? 'IR AL ATELIER DISEÑADORA'
                                                : 'IR A MI ESPACIO DE CLIENTA'}
                                    </Text>
                                </TouchableOpacity>
                                {canOpenSettings && (
                                    <TouchableOpacity
                                        style={styles.mobileSecondaryBtn}
                                        onPress={handleSettingsAction}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.mobileSecondaryBtnText}>
                                            ⚙ CONFIGURACIÓN DEL ATELIER
                                        </Text>
                                    </TouchableOpacity>
                                )}
                                <TouchableOpacity
                                    style={styles.mobileSecondaryBtn}
                                    onPress={() => {
                                        setMobileMenuOpen(false);
                                        signOut();
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <Text style={styles.mobileSecondaryBtnText}>CERRAR SESIÓN</Text>
                                </TouchableOpacity>
                            </>
                        ) : (
                            <>
                                <TouchableOpacity
                                    style={styles.mobilePrimaryBtn}
                                    onPress={() => handleNavigate('/(auth)/login')}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.mobilePrimaryBtnText}>ACCESO AL ATELIER</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.mobileSecondaryBtn}
                                    onPress={() => handleNavigate('/(auth)/register')}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.mobileSecondaryBtnText}>CREAR CUENTA CLIENTA</Text>
                                </TouchableOpacity>
                            </>
                        )}
                    </View>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    headerWrapper: {
        backgroundColor: '#171411',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(167, 131, 80, 0.25)',
        zIndex: 50,
        position: 'relative',
    },
    container: {
        maxWidth: 1360,
        marginHorizontal: 'auto',
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        paddingVertical: 14,
        gap: 16,
    },
    containerCompact: {
        paddingHorizontal: 16,
        gap: 10,
    },
    brandContainer: {
        alignItems: 'flex-start',
        flexShrink: 0,
    },
    logoImage: {
        width: 150,
        height: 36,
    },
    logoImageCompact: {
        width: 130,
        height: 32,
    },
    brandSubtitle: {
        color: colors.champagneGold,
        fontSize: 8.5,
        letterSpacing: 3,
        fontWeight: '700',
        marginTop: 3,
        marginLeft: 2,
        fontFamily: typography.sans,
    },
    desktopNav: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 20,
        flexShrink: 1,
    },
    desktopNavCompact: {
        gap: 12,
    },
    linksRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 18,
    },
    linksRowCompact: {
        gap: 11,
    },
    navLink: {
        paddingVertical: 8,
        paddingHorizontal: 4,
        position: 'relative',
    },
    navLinkActive: {},
    navLinkText: {
        color: '#D4C8B8',
        fontSize: 13,
        letterSpacing: 0.6,
        fontWeight: '500',
        fontFamily: typography.sans,
    },
    navLinkTextCompact: {
        fontSize: 12.2,
        letterSpacing: 0.3,
    },
    navLinkTextActive: {
        color: '#FFFFFF',
        fontWeight: '600',
    },
    activeUnderline: {
        position: 'absolute',
        bottom: 0,
        left: 4,
        right: 4,
        height: 2,
        backgroundColor: colors.champagneGold,
        borderRadius: 1,
    },
    desktopAuthActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginLeft: 6,
        borderLeftWidth: 1,
        borderLeftColor: 'rgba(167, 131, 80, 0.3)',
        paddingLeft: 16,
        flexShrink: 0,
    },
    desktopAuthActionsCompact: {
        gap: 8,
        marginLeft: 2,
        paddingLeft: 12,
    },
    registerTextBtn: {
        paddingVertical: 8,
        paddingHorizontal: 10,
    },
    registerTextBtnCompact: {
        paddingHorizontal: 6,
    },
    registerTextBtnLabel: {
        color: '#D4C8B8',
        fontSize: 11,
        letterSpacing: 1.3,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    registerTextBtnLabelCompact: {
        fontSize: 10.5,
        letterSpacing: 0.8,
    },
    atelierButton: {
        backgroundColor: colors.champagneGold,
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 4,
    },
    atelierButtonCompact: {
        paddingHorizontal: 11,
    },
    atelierButtonText: {
        color: '#171411',
        fontSize: 11,
        letterSpacing: 1.3,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    atelierButtonTextCompact: {
        fontSize: 10.5,
        letterSpacing: 0.9,
    },
    settingsShortcutBtn: {
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.7)',
        paddingVertical: 8,
        paddingHorizontal: 11,
        borderRadius: 4,
    },
    settingsShortcutBtnText: {
        color: colors.champagneGold,
        fontSize: 11,
        letterSpacing: 0.8,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    logoutButton: {
        paddingVertical: 6,
        paddingHorizontal: 10,
    },
    logoutButtonText: {
        color: '#968A7E',
        fontSize: 11.5,
        fontFamily: typography.sans,
    },
    mobileMenuToggle: {
        padding: 8,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.4)',
        borderRadius: 6,
    },
    mobileMenuToggleIcon: {
        color: colors.champagneGold,
        fontSize: 18,
        fontWeight: '600',
    },
    mobileMenuDropdown: {
        backgroundColor: '#1E1A16',
        borderTopWidth: 1,
        borderTopColor: 'rgba(167, 131, 80, 0.25)',
        paddingHorizontal: 24,
        paddingVertical: 18,
    },
    mobileLinksList: {
        gap: 6,
    },
    mobileNavLink: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255, 255, 255, 0.05)',
    },
    mobileNavLinkActive: {
        borderBottomColor: 'rgba(167, 131, 80, 0.4)',
    },
    mobileNavLinkText: {
        color: '#D4C8B8',
        fontSize: 15,
        fontFamily: typography.sans,
        letterSpacing: 0.5,
    },
    mobileNavLinkTextActive: {
        color: '#FFFFFF',
        fontWeight: '700',
    },
    mobileActiveDot: {
        color: colors.champagneGold,
        fontSize: 10,
    },
    mobileDivider: {
        height: 1,
        backgroundColor: 'rgba(167, 131, 80, 0.25)',
        marginVertical: 16,
    },
    mobileAuthBox: {
        gap: 10,
    },
    mobilePrimaryBtn: {
        backgroundColor: colors.champagneGold,
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 4,
    },
    mobilePrimaryBtnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1.5,
        fontFamily: typography.sans,
    },
    mobileSecondaryBtn: {
        backgroundColor: 'transparent',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 4,
    },
    mobileSecondaryBtnText: {
        color: colors.champagneGold,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1.5,
        fontFamily: typography.sans,
    },
    staffPreviewBar: {
        backgroundColor: '#120F0D',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(200, 168, 112, 0.35)',
        paddingHorizontal: 16,
        paddingVertical: 7,
    },
    staffPreviewInner: {
        maxWidth: 1360,
        width: '100%',
        marginHorizontal: 'auto',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    staffPreviewLabel: {
        fontSize: 10.5,
        fontWeight: '800',
        letterSpacing: 1.3,
        color: colors.champagneGold,
        fontFamily: typography.sans,
    },
    staffPreviewActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 6,
    },
    staffPreviewPrimaryBtn: {
        backgroundColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 4,
    },
    staffPreviewPrimaryBtnText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#171411',
        fontFamily: typography.sans,
    },
    staffPreviewGhostBtn: {
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.45)',
        backgroundColor: '#231D18',
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    staffPreviewGhostBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#FBF8F3',
        fontFamily: typography.sans,
    },
});
