// ==============================================================================
// ATELIER DIGITAL — COMPONENTE: BARRA SUPERIOR DEL SALÓN PRIVADO (M09 2.0)
// Archivo: src/components/portalClient/PortalTopBar.tsx
// ==============================================================================

import React, { useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAtelierSettings } from '../../context/AtelierSettingsContext';
import { usePortalPrivacy } from '../../context/PortalPrivacyContext';
import { typography } from '../../theme/typography';
import { PortalResponsiveMetrics } from '../../types/portal';
import { openExternalSafely, PortalConciergeModal } from './PortalConciergeModal';
import { PortalSalonIcon } from './PortalSalonIcons';

export interface PortalTopBarProps {
    responsive: PortalResponsiveMetrics;
    onExploreAtelier: () => void;
    onSignOut: () => void;
    backLabel?: string;
    onBack?: () => void;
    onOpenNotes?: () => void;
}

export const PortalTopBar: React.FC<PortalTopBarProps> = ({
    responsive,
    onExploreAtelier,
    onSignOut,
    backLabel,
    onBack,
    onOpenNotes,
}) => {
    const { publicSettings } = useAtelierSettings();
    const { privacyMode, togglePrivacyMode } = usePortalPrivacy();
    const [conciergeOpen, setConciergeOpen] = useState(false);

    const hasConcierge = Boolean(
        (publicSettings.whatsapp_number || '').trim() ||
            (publicSettings.contact_phone || '').trim() ||
            (publicSettings.contact_email || '').trim() ||
            (publicSettings.instagram_handle || '').trim(),
    );

    const handleExplorePress = () => {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
            openExternalSafely('/diseno');
            return;
        }
        onExploreAtelier();
    };

    return (
        <View
            style={[
                styles.topBar,
                {
                    paddingHorizontal: responsive.horizontalPadding,
                },
            ]}
        >
            <View
                style={[
                    styles.topBarInner,
                    {
                        maxWidth: responsive.contentMaxWidth,
                    },
                    responsive.isMobile && styles.topBarInnerMobile,
                ]}
            >
                <View style={styles.brandBlock}>
                    {onBack && (
                        <TouchableOpacity
                            style={styles.backButton}
                            onPress={onBack}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.backButtonText}>
                                ← {backLabel || 'Volver a mi Salón Privado'}
                            </Text>
                        </TouchableOpacity>
                    )}
                    <Text style={styles.brandEyebrow}>
                        {(publicSettings.commercial_name || 'BY KATHERINE CARROLL').toUpperCase()} · SALÓN PRIVADO
                    </Text>
                    <Text style={styles.brandTitle}>ATELIER DIGITAL</Text>
                </View>

                <View
                    style={[
                        styles.topBarActions,
                        responsive.isMobile && styles.topBarActionsMobile,
                    ]}
                >
                    <TouchableOpacity
                        style={[
                            styles.privacyButton,
                            privacyMode && styles.privacyButtonActive,
                        ]}
                        onPress={togglePrivacyMode}
                        activeOpacity={0.82}
                        accessibilityLabel="Alternar modo privacidad para ocultar cifras"
                    >
                        <PortalSalonIcon
                            name={privacyMode ? 'eyeOff' : 'eye'}
                            size={14}
                            color={privacyMode ? '#171411' : '#DFBD83'}
                            fillAccent="transparent"
                        />
                        <Text
                            style={[
                                styles.privacyButtonText,
                                privacyMode && styles.privacyButtonTextActive,
                            ]}
                        >
                            {privacyMode ? 'Cifras ocultas' : 'Privacidad'}
                        </Text>
                    </TouchableOpacity>

                    {hasConcierge ? (
                        <TouchableOpacity
                            style={[styles.conciergeButton, responsive.isMobile && styles.compactActionBtn]}
                            onPress={() => setConciergeOpen(true)}
                            activeOpacity={0.82}
                        >
                            <PortalSalonIcon
                                name="concierge"
                                size={14}
                                color="#DFBD83"
                                fillAccent="transparent"
                            />
                            <Text style={styles.conciergeButtonText}>Concierge</Text>
                        </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                        style={[styles.publicHomeButton, responsive.isMobile && styles.compactActionBtn]}
                        onPress={handleExplorePress}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.publicHomeButtonText}>Explorar Atelier ↗</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.signOutButton, responsive.isMobile && styles.compactActionBtn]}
                        onPress={onSignOut}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.signOutButtonText}>Salir</Text>
                    </TouchableOpacity>
                </View>
            </View>

            <PortalConciergeModal
                visible={conciergeOpen}
                onClose={() => setConciergeOpen(false)}
                onOpenNotes={onOpenNotes}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    topBar: {
        paddingTop: Platform.select({ ios: 52, android: 44, default: 20 }),
        paddingBottom: 16,
        backgroundColor: '#171411',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(223, 189, 131, 0.28)',
    },
    topBarInner: {
        width: '100%',
        alignSelf: 'center',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    topBarInnerMobile: {
        alignItems: 'flex-start',
    },
    brandBlock: {
        flexShrink: 1,
        gap: 2,
    },
    backButton: {
        alignSelf: 'flex-start',
        marginBottom: 4,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: 'rgba(223, 189, 131, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.35)',
    },
    backButtonText: {
        color: '#DFBD83',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    brandEyebrow: {
        color: '#A78350',
        fontSize: 10,
        letterSpacing: 1.4,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    brandTitle: {
        color: '#F8F2E9',
        fontSize: 18,
        letterSpacing: 2.8,
        fontFamily: typography.serif,
    },
    topBarActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    topBarActionsMobile: {
        width: '100%',
        justifyContent: 'flex-start',
    },
    privacyButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.35)',
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 7,
        backgroundColor: 'rgba(248, 242, 233, 0.05)',
    },
    privacyButtonActive: {
        backgroundColor: '#DFBD83',
        borderColor: '#DFBD83',
    },
    privacyButtonText: {
        color: '#E6D9C8',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    privacyButtonTextActive: {
        color: '#171411',
    },
    conciergeButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.35)',
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 7,
        backgroundColor: 'rgba(223, 189, 131, 0.12)',
    },
    conciergeButtonText: {
        color: '#DFBD83',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    publicHomeButton: {
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.28)',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 7,
    },
    publicHomeButtonText: {
        color: '#F8F2E9',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    signOutButton: {
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.16)',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 7,
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
    },
    compactActionBtn: {
        paddingHorizontal: 9,
        paddingVertical: 6,
    },
    signOutButtonText: {
        color: '#C9BFB3',
        fontSize: 11,
        fontWeight: '500',
        fontFamily: typography.sans,
    },
});
