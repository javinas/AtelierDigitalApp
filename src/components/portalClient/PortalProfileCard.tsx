// ==============================================================================
// ATELIER DIGITAL — HERO VIP DEL SALÓN PRIVADO DE CLIENTA (M09 2.0)
// Archivo: src/components/portalClient/PortalProfileCard.tsx
// ==============================================================================

import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { usePortalPrivacy } from '../../context/PortalPrivacyContext';
import { typography } from '../../theme/typography';
import { ClientPortalAccess, PortalResponsiveMetrics } from '../../types/portal';
import { PortalSectionKey } from '../../utils/portalCreationProgress';
import { PortalSalonIcon } from './PortalSalonIcons';

const SALON_HERO_IMAGE = require('../../../assets/editorial/portal_salon_hero.jpg');

export interface PortalSalonHighlights {
    creationsCount?: number | null;
    measurementsCount?: number | null;
    nextAppointmentLabel?: string | null;
    fittingsCount?: number | null;
    quotesCount?: number | null;
    financialSummary?: string | null;
}

export interface PortalProfileCardProps {
    access: ClientPortalAccess | null;
    displayName: string;
    displayEmail: string;
    displayCity: string | null;
    responsive: PortalResponsiveMetrics;
    salonHighlights?: PortalSalonHighlights | null;
    onPressHighlight?: (section: PortalSectionKey) => void;
    onOpenPermissions?: () => void;
}

function getBogotaGreetingPrefix(): string {
    try {
        const hourStr = new Intl.DateTimeFormat('en-US', {
            timeZone: 'America/Bogota',
            hour: 'numeric',
            hour12: false,
        }).format(new Date());
        const hour = Number(hourStr);
        if (Number.isFinite(hour)) {
            if (hour >= 5 && hour < 12) return 'Buenos días';
            if (hour >= 12 && hour < 19) return 'Buenas tardes';
            return 'Buenas noches';
        }
    } catch {
        // Fallback neutro
    }
    return 'Bienvenida';
}

export const PortalProfileCard: React.FC<PortalProfileCardProps> = ({
    access,
    displayName,
    displayEmail,
    displayCity,
    responsive,
    salonHighlights,
    onPressHighlight,
    onOpenPermissions,
}) => {
    const greeting = getBogotaGreetingPrefix();
    const { privacyMode } = usePortalPrivacy();

    const highlightTiles: {
        key: string;
        label: string;
        value: string;
        section?: PortalSectionKey;
    }[] = [];

    if (typeof salonHighlights?.creationsCount === 'number') {
        highlightTiles.push({
            key: 'creations',
            label: 'Piezas de Autor',
            value: String(salonHighlights.creationsCount),
            section: 'creations',
        });
    }
    if (typeof salonHighlights?.measurementsCount === 'number') {
        highlightTiles.push({
            key: 'measurements',
            label: 'Medidas',
            value: `${salonHighlights.measurementsCount} ${
                salonHighlights.measurementsCount === 1 ? 'sesión' : 'sesiones'
            }`,
            section: 'measurements',
        });
    }
    if (salonHighlights?.financialSummary) {
        const rawSummary = salonHighlights.financialSummary;
        const containsDigits = /\d/.test(rawSummary);
        highlightTiles.push({
            key: 'financial',
            label: 'Estado de Cuenta',
            value: privacyMode && containsDigits ? '••••••' : rawSummary,
            section: 'quotations',
        });
    } else if (typeof salonHighlights?.quotesCount === 'number') {
        highlightTiles.push({
            key: 'quotes',
            label: 'Cotizaciones',
            value: String(salonHighlights.quotesCount),
            section: 'quotations',
        });
    }
    if (typeof salonHighlights?.fittingsCount === 'number') {
        highlightTiles.push({
            key: 'fittings',
            label: 'Pruebas Atelier',
            value: String(salonHighlights.fittingsCount),
            section: 'fittings',
        });
    } else if (salonHighlights?.nextAppointmentLabel) {
        highlightTiles.push({
            key: 'appointment',
            label: 'Próxima Cita',
            value: salonHighlights.nextAppointmentLabel,
            section: 'appointments',
        });
    }

    return (
        <View style={styles.heroCard}>
            <Image
                source={SALON_HERO_IMAGE}
                style={styles.heroBgImage}
                resizeMode="cover"
            />
            <View style={styles.heroScrim} />

            <View style={[styles.heroInner, { padding: responsive.isMobile ? 18 : 26 }]}>
                <View style={styles.welcomeHeaderRow}>
                    <View style={styles.curatedBadge}>
                        <PortalSalonIcon
                            name="crown"
                            size={13}
                            color="#DFBD83"
                            fillAccent="rgba(223, 189, 131, 0.2)"
                        />
                        <Text style={styles.curatedBadgeText}>
                            CURADO PARA TI POR KATHERINE CARROLL
                        </Text>
                    </View>

                    {access && (
                        <View
                            style={[
                                styles.statusPill,
                                access.status === 'active' && styles.statusPillActive,
                                access.status === 'invited' && styles.statusPillInvited,
                                access.status === 'suspended' && styles.statusPillSuspended,
                                access.status === 'revoked' && styles.statusPillRevoked,
                            ]}
                        >
                            <View
                                style={[
                                    styles.statusDot,
                                    access.status === 'active' && styles.statusDotActive,
                                    access.status === 'invited' && styles.statusDotInvited,
                                    (access.status === 'suspended' || access.status === 'revoked') &&
                                        styles.statusDotRestricted,
                                ]}
                            />
                            <Text style={styles.statusPillText}>
                                {access.status === 'active' && 'SALÓN ACTIVO'}
                                {access.status === 'invited' && 'INVITACIÓN PENDIENTE'}
                                {access.status === 'suspended' && 'ACCESO PAUSADO'}
                                {access.status === 'revoked' && 'ACCESO REVOCADO'}
                            </Text>
                        </View>
                    )}
                </View>

                <Text
                    style={[
                        styles.greetingTitle,
                        responsive.isMobile && styles.greetingTitleMobile,
                    ]}
                >
                    {greeting}, {displayName}
                </Text>

                {(displayEmail || displayCity) && (
                    <Text style={styles.greetingSubtitle}>
                        {displayEmail}
                        {displayEmail && displayCity ? ' · ' : ''}
                        {displayCity || ''}
                    </Text>
                )}

                {highlightTiles.length > 0 ? (
                    <View
                        style={[
                            styles.highlightsGrid,
                            responsive.isMobile && styles.highlightsGridMobile,
                        ]}
                    >
                        {highlightTiles.slice(0, 4).map((tile) => {
                            const canNavigate = Boolean(onPressHighlight && tile.section);
                            return (
                                <TouchableOpacity
                                    key={tile.key}
                                    style={[
                                        styles.highlightTile,
                                        responsive.isMobile && styles.highlightTileMobile,
                                    ]}
                                    disabled={!canNavigate}
                                    onPress={() => {
                                        if (tile.section && onPressHighlight) {
                                            onPressHighlight(tile.section);
                                        }
                                    }}
                                    activeOpacity={canNavigate ? 0.8 : 1}
                                >
                                    <View style={styles.highlightHeaderRow}>
                                        <Text style={styles.highlightLabel}>{tile.label}</Text>
                                        {canNavigate ? (
                                            <Text style={styles.highlightArrow}>→</Text>
                                        ) : null}
                                    </View>
                                    <Text style={styles.highlightValue} numberOfLines={1}>
                                        {tile.value}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                ) : null}

                <View style={styles.discretionRow}>
                    <View style={styles.discretionTextWrap}>
                        <PortalSalonIcon
                            name="shield"
                            size={14}
                            color="#A78350"
                            fillAccent="transparent"
                        />
                        <Text style={styles.sessionInfoText}>
                            Salón Privado protegido bajo confidencialidad exclusiva y Ley 1581 de 2012.
                        </Text>
                    </View>
                    {onOpenPermissions ? (
                        <TouchableOpacity
                            style={styles.permissionsTriggerBtn}
                            onPress={onOpenPermissions}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.permissionsTriggerText}>
                                Permisos & Privacidad →
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    heroCard: {
        backgroundColor: '#171411',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.36)',
        marginBottom: 20,
        overflow: 'hidden',
        position: 'relative',
    },
    heroBgImage: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        opacity: 0.34,
    },
    heroScrim: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(23, 20, 17, 0.72)',
    },
    heroInner: {
        position: 'relative',
        zIndex: 1,
        gap: 10,
    },
    welcomeHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    curatedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(223, 189, 131, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.42)',
        paddingHorizontal: 11,
        paddingVertical: 5,
        borderRadius: 999,
    },
    curatedBadgeText: {
        color: '#DFBD83',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        fontFamily: typography.sans,
    },
    statusPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
    },
    statusPillActive: {
        backgroundColor: 'rgba(91, 117, 98, 0.24)',
        borderColor: 'rgba(126, 165, 136, 0.5)',
    },
    statusPillInvited: {
        backgroundColor: 'rgba(223, 189, 131, 0.16)',
        borderColor: 'rgba(223, 189, 131, 0.45)',
    },
    statusPillSuspended: {
        backgroundColor: 'rgba(164, 101, 106, 0.22)',
        borderColor: 'rgba(226, 180, 183, 0.42)',
    },
    statusPillRevoked: {
        backgroundColor: 'rgba(164, 101, 106, 0.28)',
        borderColor: 'rgba(226, 180, 183, 0.5)',
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#DFBD83',
    },
    statusDotActive: {
        backgroundColor: '#86B392',
    },
    statusDotInvited: {
        backgroundColor: '#DFBD83',
    },
    statusDotRestricted: {
        backgroundColor: '#D6999E',
    },
    statusPillText: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: '#F8F2E9',
        fontFamily: typography.sans,
    },
    greetingTitle: {
        fontFamily: typography.serif,
        fontSize: 28,
        color: '#F8F2E9',
        letterSpacing: 0.3,
        marginTop: 2,
    },
    greetingTitleMobile: {
        fontSize: 22,
    },
    greetingSubtitle: {
        fontSize: 13,
        color: '#C9BFB3',
        fontFamily: typography.sans,
    },
    highlightsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 4,
    },
    highlightsGridMobile: {
        gap: 8,
    },
    highlightTile: {
        flex: 1,
        minWidth: 140,
        backgroundColor: 'rgba(248, 242, 233, 0.06)',
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.16)',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 2,
    },
    highlightTileMobile: {
        minWidth: '47%',
    },
    highlightHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
    },
    highlightLabel: {
        fontSize: 10,
        fontWeight: '600',
        letterSpacing: 0.6,
        color: '#A78350',
        fontFamily: typography.sans,
        textTransform: 'uppercase',
    },
    highlightArrow: {
        fontSize: 11,
        color: '#DFBD83',
        fontWeight: '700',
    },
    highlightValue: {
        fontSize: 17,
        fontFamily: typography.serif,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    discretionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 4,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: 'rgba(230, 217, 200, 0.12)',
    },
    discretionTextWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
        minWidth: 210,
    },
    sessionInfoText: {
        flex: 1,
        fontSize: 11,
        color: '#B5A898',
        lineHeight: 16,
        fontFamily: typography.sans,
    },
    permissionsTriggerBtn: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.36)',
        backgroundColor: 'rgba(223, 189, 131, 0.1)',
    },
    permissionsTriggerText: {
        color: '#DFBD83',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
});
