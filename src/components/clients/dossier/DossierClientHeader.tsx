// ==============================================================================
// COMPONENTE: CABECERA EDITORIAL OBSIDIAN & GOLD Y SELECTOR DE 6 PESTAÑAS
// Archivo: src/components/clients/dossier/DossierClientHeader.tsx
// Atelier Digital · By Katherine Carroll
// ==============================================================================

import React, { useMemo } from 'react';
import {
    Image,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import { Client } from '../../../types/client';
import { typography } from '../../../theme/typography';
import { getEditorialAvatarSource } from '../../../utils/clientAvatarHelper';

export type DossierTab = 'overview' | 'sessions' | 'creations' | 'patterns' | 'persons_groups' | 'portal';

interface DossierClientHeaderProps {
    client: Client;
    isInstitutional: boolean;
    personsCount: number;
    campaignsCount: number;
    sessionMetrics: { total: number; completed: number; draft: number };
    creationsCount: number;
    patternStats: { patternsCount: number; totalExecutionsCount: number; activePatternsCount: number };
    patternGroupsCount: number;
    sessionsCount: number;
    activeTab: DossierTab;
    onTabChange: (tab: DossierTab) => void;
    formatDate?: (dateStr?: string | null) => string;
}

export const DossierClientHeader: React.FC<DossierClientHeaderProps> = ({
    client,
    isInstitutional,
    personsCount,
    campaignsCount,
    sessionMetrics,
    creationsCount,
    patternStats,
    patternGroupsCount,
    sessionsCount,
    activeTab,
    onTabChange,
    formatDate = (d) => {
        if (!d) return '—';
        try {
            return new Date(d).toLocaleDateString('es-ES', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
            });
        } catch {
            return String(d);
        }
    },
}) => {
    const { width: windowWidth } = useWindowDimensions();
    const isDesktopOrLandscapeTablet = windowWidth >= 880;
    const isMobile = windowWidth < 640;

    // Convertir preferencias separadas por coma en chips editoriales limpios
    const styleChips = useMemo(() => {
        if (!client.style_preferences) return [];
        return client.style_preferences
            .split(/[,;•\n]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 8);
    }, [client.style_preferences]);

    const tabs: { id: DossierTab; label: string }[] = [
        { id: 'overview', label: 'Resumen General' },
        { id: 'sessions', label: `Sesiones de Medidas (${sessionsCount})` },
        { id: 'creations', label: `Creaciones (${creationsCount})` },
        { id: 'patterns', label: `Patrones (${patternGroupsCount})` },
        { id: 'persons_groups', label: isInstitutional ? `Personas y Grupos (${personsCount})` : 'Personas y Grupos' },
        { id: 'portal', label: 'Portal de Clienta' },
    ];

    return (
        <>
            {/* 1. HERO CARD OBSIDIAN & CHAMPAGNE GOLD */}
            <View style={[heroStyles.heroCard, isMobile && heroStyles.heroCardMobile]}>
                {/* Fila superior: insignia editorial + estado */}
                <View style={heroStyles.topEyebrowRow}>
                    <Text style={heroStyles.eyebrowText}>
                        ✦ {isInstitutional ? 'EXPEDIENTE INSTITUCIONAL · ATELIER DE AUTOR' : 'EXPEDIENTE INTEGRAL · ALTA COSTURA'}
                    </Text>
                    <View
                        style={[
                            heroStyles.statusPill,
                            client.status === 'archived' ? heroStyles.statusPillArchived : heroStyles.statusPillActive,
                        ]}
                    >
                        <Text
                            style={[
                                heroStyles.statusPillText,
                                client.status === 'archived' ? heroStyles.statusTextArchived : heroStyles.statusTextActive,
                            ]}
                        >
                            {client.status === 'archived' ? 'ARCHIVADA' : 'CLIENTA ACTIVA'}
                        </Text>
                    </View>
                </View>

                {/* Bloque de Identidad: Retrato circular enmarcado en oro + datos + chips de estilo */}
                <View style={[heroStyles.identityRow, isMobile && heroStyles.identityRowMobile]}>
                    <View style={heroStyles.portraitRing}>
                        <Image
                            source={
                                client.photo_url
                                    ? { uri: client.photo_url }
                                    : getEditorialAvatarSource(client.id || client.full_name)
                            }
                            style={heroStyles.portraitImage}
                            resizeMode="cover"
                        />
                    </View>

                    <View style={heroStyles.identityInfoCol}>
                        <Text style={heroStyles.clientName}>{client.full_name}</Text>

                        <View style={heroStyles.metaRow}>
                            {client.city ? <Text style={heroStyles.metaText}>{client.city}</Text> : null}
                            {client.city && (client.phone || client.email) ? (
                                <Text style={heroStyles.metaDot}>·</Text>
                            ) : null}
                            {client.phone ? <Text style={heroStyles.metaText}>{client.phone}</Text> : null}
                            {client.phone && client.email ? <Text style={heroStyles.metaDot}>·</Text> : null}
                            {client.email ? <Text style={heroStyles.metaText}>{client.email}</Text> : null}
                            <Text style={heroStyles.metaDot}>·</Text>
                            <Text style={heroStyles.metaText}>Registrada: {formatDate(client.created_at)}</Text>
                        </View>

                        {styleChips.length > 0 && (
                            <View style={heroStyles.styleChipsRow}>
                                {styleChips.map((chip) => (
                                    <View key={chip} style={heroStyles.styleChip}>
                                        <Text style={heroStyles.styleChipText}>{chip}</Text>
                                    </View>
                                ))}
                            </View>
                        )}

                        {client.internal_notes ? (
                            <Text style={heroStyles.privateNoteInline} numberOfLines={2}>
                                🔒 Nota privada: {client.internal_notes}
                            </Text>
                        ) : null}
                    </View>
                </View>

                {/* Franja de 4 KPIs de vidrio oscuro Obsidian */}
                <View
                    style={[
                        heroStyles.kpiGrid,
                        Platform.OS === 'web' &&
                            ({
                                display: 'grid',
                                gridTemplateColumns: isDesktopOrLandscapeTablet
                                    ? 'repeat(4, minmax(0, 1fr))'
                                    : 'repeat(2, minmax(0, 1fr))',
                                gap: 12,
                            } as any),
                    ]}
                >
                    <TouchableOpacity
                        style={heroStyles.kpiGlassBox}
                        onPress={() => onTabChange('sessions')}
                        activeOpacity={0.85}
                    >
                        <Text style={heroStyles.kpiLabel}>SESIONES DE MEDIDAS</Text>
                        <Text style={heroStyles.kpiValue}>{sessionMetrics.total}</Text>
                        <Text style={heroStyles.kpiSub}>
                            {sessionMetrics.completed > 0
                                ? `${sessionMetrics.completed} finalizada${sessionMetrics.completed === 1 ? '' : 's'}`
                                : `${sessionMetrics.draft} borrador${sessionMetrics.draft === 1 ? '' : 'es'}`}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={heroStyles.kpiGlassBox}
                        onPress={() => onTabChange('creations')}
                        activeOpacity={0.85}
                    >
                        <Text style={heroStyles.kpiLabel}>CREACIONES</Text>
                        <Text style={heroStyles.kpiValue}>{creationsCount}</Text>
                        <Text style={heroStyles.kpiSub}>
                            {creationsCount === 0 ? 'En atelier' : `${creationsCount} prenda${creationsCount === 1 ? '' : 's'} activa${creationsCount === 1 ? '' : 's'}`}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={heroStyles.kpiGlassBox}
                        onPress={() => onTabChange('patterns')}
                        activeOpacity={0.85}
                    >
                        <Text style={heroStyles.kpiLabel}>PATRONES VIGENTES</Text>
                        <Text style={heroStyles.kpiValueGold}>{patternStats.activePatternsCount}</Text>
                        <Text style={heroStyles.kpiSub}>
                            {patternStats.patternsCount} CAD · {patternStats.totalExecutionsCount} ejecuciones
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={heroStyles.kpiGlassBox}
                        onPress={() => onTabChange(isInstitutional ? 'persons_groups' : 'portal')}
                        activeOpacity={0.85}
                    >
                        <Text style={heroStyles.kpiLabel}>
                            {isInstitutional ? 'SUJETOS MEDIDOS' : 'PORTAL M09'}
                        </Text>
                        <Text style={heroStyles.kpiValue}>
                            {isInstitutional ? personsCount : client.email ? 'Listo' : 'Sin correo'}
                        </Text>
                        <Text style={heroStyles.kpiSub}>
                            {isInstitutional
                                ? `${campaignsCount} jornada${campaignsCount === 1 ? '' : 's'} grupal${campaignsCount === 1 ? '' : 'es'}`
                                : client.email
                                ? 'Gestionar invitación →'
                                : 'Agrega correo en Ficha'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* 2. BARRA MODERNA DE 6 PESTAÑAS (SCROLL HORIZONTAL EN TABLETA/MÓVIL) */}
            <View style={heroStyles.tabsBarShell}>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={heroStyles.tabsBarInner}
                >
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.id;
                        return (
                            <TouchableOpacity
                                key={tab.id}
                                style={[heroStyles.tabPill, isActive && heroStyles.tabPillActive]}
                                onPress={() => onTabChange(tab.id)}
                                activeOpacity={0.82}
                            >
                                <Text
                                    style={[
                                        heroStyles.tabPillText,
                                        isActive && heroStyles.tabPillTextActive,
                                    ]}
                                >
                                    {tab.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>
        </>
    );
};

const heroStyles = StyleSheet.create({
    heroCard: {
        backgroundColor: '#171411',
        borderRadius: 18,
        padding: 22,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.42)',
        gap: 18,
        ...Platform.select({
            web: { boxShadow: '0 14px 36px rgba(23, 20, 17, 0.16)' },
            default: { elevation: 5 },
        }),
    },
    heroCardMobile: {
        padding: 16,
    },
    topEyebrowRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    eyebrowText: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.6,
        color: '#DFBD83',
    },
    statusPill: {
        paddingVertical: 4,
        paddingHorizontal: 11,
        borderRadius: 999,
        borderWidth: 1,
    },
    statusPillActive: {
        backgroundColor: 'rgba(52, 211, 153, 0.14)',
        borderColor: 'rgba(52, 211, 153, 0.45)',
    },
    statusPillArchived: {
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderColor: 'rgba(255, 255, 255, 0.2)',
    },
    statusPillText: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.9,
    },
    statusTextActive: {
        color: '#6EE7B7',
    },
    statusTextArchived: {
        color: '#C2B7AA',
    },
    identityRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 18,
    },
    identityRowMobile: {
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 12,
    },
    portraitRing: {
        width: 78,
        height: 78,
        borderRadius: 999,
        padding: 3,
        borderWidth: 1.5,
        borderColor: '#DFBD83',
        backgroundColor: '#241F1A',
        overflow: 'hidden',
    },
    portraitImage: {
        width: '100%',
        height: '100%',
        borderRadius: 999,
    },
    identityInfoCol: {
        flex: 1,
        gap: 7,
    },
    clientName: {
        fontFamily: typography.serif,
        fontSize: 28,
        fontWeight: '700',
        color: '#FAF7F2',
        lineHeight: 33,
    },
    metaRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 7,
    },
    metaText: {
        fontSize: 12.5,
        color: '#C2B7AA',
    },
    metaDot: {
        fontSize: 12.5,
        color: '#7A6D5E',
    },
    styleChipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 7,
        marginTop: 2,
    },
    styleChip: {
        backgroundColor: 'rgba(201, 164, 108, 0.13)',
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.34)',
        borderRadius: 999,
        paddingVertical: 4,
        paddingHorizontal: 10,
    },
    styleChipText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#E8D5B5',
    },
    privateNoteInline: {
        fontSize: 11.5,
        color: '#A59889',
        fontStyle: 'italic',
        marginTop: 2,
    },
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    kpiGlassBox: {
        flex: 1,
        minWidth: 145,
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
        borderWidth: 1,
        borderColor: 'rgba(201, 164, 108, 0.2)',
        borderRadius: 12,
        paddingVertical: 13,
        paddingHorizontal: 15,
        gap: 3,
    },
    kpiLabel: {
        fontSize: 9.5,
        fontWeight: '800',
        letterSpacing: 1.1,
        color: '#A59889',
    },
    kpiValue: {
        fontSize: 22,
        fontWeight: '800',
        color: '#FAF7F2',
        marginTop: 2,
    },
    kpiValueGold: {
        fontSize: 22,
        fontWeight: '800',
        color: '#DFBD83',
        marginTop: 2,
    },
    kpiSub: {
        fontSize: 11,
        color: '#9A8E80',
    },
    tabsBarShell: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E5DAC8',
        marginBottom: 18,
        ...Platform.select({
            web: { boxShadow: '0 4px 12px rgba(23, 20, 17, 0.04)' },
            default: { elevation: 1 },
        }),
    },
    tabsBarInner: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 6,
        gap: 6,
    },
    tabPill: {
        paddingVertical: 9,
        paddingHorizontal: 15,
        borderRadius: 9,
    },
    tabPillActive: {
        backgroundColor: '#171411',
    },
    tabPillText: {
        fontSize: 12.5,
        fontWeight: '600',
        color: '#5C5248',
    },
    tabPillTextActive: {
        color: '#FCF6BA',
        fontWeight: '700',
    },
});
