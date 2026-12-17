// ==============================================================================
// ATELIER DIGITAL — RADAR DE ALERTAS ACCIONABLES: M11
// Archivo: src/components/executive/ActionableAlertsRadar.tsx
// ==============================================================================

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { typography } from '../../theme/typography';
import { ExecutiveAlertItem, ExecutiveRoleMode } from '../../types/executiveDashboard';
import { ExecutiveIcon, ExecutiveIconName } from './ExecutiveAtelierIcons';

interface ActionableAlertsRadarProps {
    alerts: ExecutiveAlertItem[];
    roleMode: ExecutiveRoleMode;
    onNavigate: (route: string) => void;
}

function resolveAlertIcon(alertId: string): ExecutiveIconName {
    if (alertId.includes('appointments')) return 'calendar';
    if (alertId.includes('landing')) return 'landing';
    if (alertId.includes('materials')) return 'materials';
    if (alertId.includes('deliveries')) return 'delivery';
    return 'portal';
}

function getSeverityAccent(severity: ExecutiveAlertItem['severity']): {
    dot: string;
    badgeBg: string;
    badgeText: string;
    label: string;
} {
    if (severity === 'high') {
        return {
            dot: '#7D5A68',
            badgeBg: 'rgba(125, 90, 104, 0.14)',
            badgeText: '#6A4756',
            label: 'Prioritaria',
        };
    }
    if (severity === 'medium') {
        return {
            dot: '#A78350',
            badgeBg: 'rgba(167, 131, 80, 0.15)',
            badgeText: '#7B5C33',
            label: 'Atención',
        };
    }
    return {
        dot: '#8A6A4A',
        badgeBg: 'rgba(138, 106, 74, 0.14)',
        badgeText: '#6E5544',
        label: 'Seguimiento',
    };
}

export function ActionableAlertsRadar({
    alerts,
    roleMode,
    onNavigate,
}: ActionableAlertsRadarProps) {
    return (
        <View style={styles.card}>
            <View style={styles.headerRow}>
                <View>
                    <Text style={styles.title}>Radar de Alertas Accionables</Text>
                    <Text style={styles.subtitle}>
                        Prioridades reales del Atelier listas para actuar en un clic
                    </Text>
                </View>
                <View style={styles.countPill}>
                    <Text style={styles.countPillText}>
                        {alerts.length > 0 ? `${alerts.length} activas` : 'Al día'}
                    </Text>
                </View>
            </View>

            {alerts.length === 0 ? (
                <View style={styles.emptyBox}>
                    <ExecutiveIcon
                        name="check"
                        size={26}
                        color="#5B7562"
                        fillAccent="rgba(91, 117, 98, 0.16)"
                    />
                    <Text style={styles.emptyTitle}>Todo el Atelier al día</Text>
                    <Text style={styles.emptyText}>
                        No hay registros landing pendientes, stock crítico ni entregas bloqueadas en este momento.
                    </Text>
                </View>
            ) : (
                <View style={styles.list}>
                    {alerts.map((alert) => {
                        const sev = getSeverityAccent(alert.severity);
                        const targetRoute =
                            roleMode === 'admin' ? alert.adminRoute : alert.designerRoute;

                        return (
                            <View key={alert.id} style={styles.alertRow}>
                                <View style={styles.iconCircle}>
                                    <ExecutiveIcon
                                        name={resolveAlertIcon(alert.id)}
                                        size={17}
                                        color="#8A6A4A"
                                        fillAccent="rgba(167, 131, 80, 0.16)"
                                    />
                                </View>

                                <View style={styles.alertBody}>
                                    <View style={styles.alertTopMeta}>
                                        <View style={[styles.sevBadge, { backgroundColor: sev.badgeBg }]}>
                                            <View style={[styles.sevDot, { backgroundColor: sev.dot }]} />
                                            <Text style={[styles.sevText, { color: sev.badgeText }]}>
                                                {alert.moduleCode} · {sev.label}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={styles.alertTitle}>{alert.title}</Text>
                                    <Text style={styles.alertDesc}>{alert.description}</Text>
                                </View>

                                {targetRoute ? (
                                    <TouchableOpacity
                                        style={styles.goBtn}
                                        onPress={() => onNavigate(targetRoute)}
                                        activeOpacity={0.85}
                                        accessibilityLabel={`Ir a ${alert.moduleCode}`}
                                    >
                                        <Text style={styles.goBtnText}>{alert.ctaLabel}</Text>
                                    </TouchableOpacity>
                                ) : (
                                    <View style={styles.designerTag}>
                                        <Text style={styles.designerTagText}>Taller</Text>
                                    </View>
                                )}
                            </View>
                        );
                    })}
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#F5EDE2',
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E6D9C8',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 10,
        marginBottom: 14,
    },
    title: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 18,
        color: '#171411',
    },
    subtitle: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#766B62',
        marginTop: 2,
    },
    countPill: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: '#EAE0D2',
        borderWidth: 1,
        borderColor: '#D6C3A9',
    },
    countPillText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 11,
        color: '#6E5544',
    },
    list: {
        gap: 10,
    },
    alertRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
        backgroundColor: '#FAF5EE',
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E6D9C8',
    },
    iconCircle: {
        width: 36,
        height: 36,
        borderRadius: 11,
        backgroundColor: '#F1E6D6',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#DFCBB2',
    },
    alertBody: {
        flex: 1,
        gap: 2,
    },
    alertTopMeta: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    sevBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
    },
    sevDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    sevText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 10,
        letterSpacing: 0.3,
    },
    alertTitle: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 13,
        color: '#171411',
        marginTop: 2,
    },
    alertDesc: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#766B62',
        lineHeight: 16,
    },
    goBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#DFBD83',
        borderWidth: 1,
        borderColor: '#A78350',
    },
    goBtnText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 12,
        color: '#171411',
    },
    designerTag: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#EFE6D9',
        borderWidth: 1,
        borderColor: '#DDD0BF',
    },
    designerTagText: {
        fontFamily: typography.sans,
        fontWeight: '500',
        fontSize: 11,
        color: '#766B62',
    },
    emptyBox: {
        alignItems: 'center',
        paddingVertical: 22,
        paddingHorizontal: 14,
        backgroundColor: '#FAF5EE',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        gap: 6,
    },
    emptyTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 16,
        color: '#171411',
    },
    emptyText: {
        fontFamily: typography.sans,
        fontSize: 12,
        color: '#766B62',
        textAlign: 'center',
        lineHeight: 17,
    },
});
