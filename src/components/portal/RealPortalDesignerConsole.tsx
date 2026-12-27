// ==============================================================================
// ATELIER DIGITAL — CONSOLA REAL UNIFICADA DE PORTALES PRIVADOS (M09 2.0)
// Archivo: src/components/portal/RealPortalDesignerConsole.tsx
// ==============================================================================
// Reemplaza los antiguos prototipos en memoria RAM con datos 100% reales en
// Supabase para Diseñadora y Administrador:
// 1. Portales de Clientas (directorio real + estado + Suspender/Reactivar + acceso
//    directo a permisos e invitación en M01).
// 2. Solicitudes desde la Landing (bandeja PendingRegistrationsInbox integrada).
// 3. Bandeja P4 Unificada (todas las aprobaciones y observaciones de clientas).
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { Client, fetchClients } from '../../services/clientService';
import {
    acknowledgePortalInteraction,
    DesignerPortalInteractionRecord,
    fetchAllPortalInteractionsForDesigner,
    formatPortalInteractionTopicLabel,
    formatPortalInteractionTypeLabel,
} from '../../services/portalInteractionsService';
import { updatePortalAccessStatus } from '../../services/portalService';
import { fetchRegistrationReviews } from '../../services/registrationReviewService';
import { supabase } from '../../supabase';
import { typography } from '../../theme/typography';
import { ClientPortalAccess, PortalAccessStatus } from '../../types/portal';
import { getEditorialAvatarSource } from '../../utils/clientAvatarHelper';
import { PendingRegistrationsInbox } from '../clients/PendingRegistrationsInbox';
import { PortalSalonIcon, PortalSalonIconName } from '../portalClient/PortalSalonIcons';
import { generateP4ReplyDraftWithAi } from '../../services/atelierAiCopilotService';

const SALON_HERO_IMAGE = require('../../../assets/editorial/portal_salon_hero.jpg');

export type M09ConsoleTab = 'portals' | 'registrations' | 'interactions';

type PortalFilterStatus = 'all' | PortalAccessStatus | 'unprovisioned';
type ViewportPresetMode = 'auto' | 'mobile' | 'tablet' | 'laptop' | 'desktop';

export interface RealPortalDesignerConsoleProps {
    onBack: () => void;
    initialTab?: M09ConsoleTab;
    initialClientId?: string;
}

const VIEWPORT_PRESETS: {
    mode: ViewportPresetMode;
    label: string;
    width: number | null;
}[] = [
    { mode: 'auto', label: 'Auto', width: null },
    { mode: 'mobile', label: 'Celular', width: 390 },
    { mode: 'tablet', label: 'Tableta', width: 768 },
    { mode: 'laptop', label: 'Portátil', width: 1080 },
    { mode: 'desktop', label: 'PC', width: 1320 },
];

const STATUS_BADGE_META: Record<
    PortalAccessStatus | 'unprovisioned',
    { label: string; bg: string; text: string; dot: string; strip: string }
> = {
    active: {
        label: 'Portal Activo',
        bg: 'rgba(91, 117, 98, 0.16)',
        text: '#3F6349',
        dot: '#5B7562',
        strip: '#5B7562',
    },
    invited: {
        label: 'Invitada',
        bg: 'rgba(167, 131, 80, 0.16)',
        text: '#7B5C33',
        dot: '#A78350',
        strip: '#A78350',
    },
    suspended: {
        label: 'Suspendida',
        bg: 'rgba(164, 101, 106, 0.16)',
        text: '#7D3C41',
        dot: '#A4656A',
        strip: '#A4656A',
    },
    revoked: {
        label: 'Revocada',
        bg: 'rgba(120, 80, 84, 0.18)',
        text: '#5E2E32',
        dot: '#7D5A68',
        strip: '#7D5A68',
    },
    unprovisioned: {
        label: 'Sin portal',
        bg: '#EFE6D9',
        text: '#766B62',
        dot: '#9E9286',
        strip: '#E6D9C8',
    },
};

function formatDateShort(iso?: string | null): string {
    if (!iso) return '—';
    try {
        return new Date(iso).toLocaleString('es-CO', {
            timeZone: 'America/Bogota',
            dateStyle: 'medium',
            timeStyle: 'short',
        });
    } catch {
        return iso.slice(0, 16).replace('T', ' ');
    }
}

export const RealPortalDesignerConsole: React.FC<RealPortalDesignerConsoleProps> = ({
    onBack,
    initialTab = 'portals',
    initialClientId,
}) => {
    const { user, role, loading: authLoading } = useAuth();
    const { width: rawWidth } = useWindowDimensions();

    const [activeTab, setActiveTab] = useState<M09ConsoleTab>(initialTab);
    const [viewportMode, setViewportMode] = useState<ViewportPresetMode>('auto');
    const [loading, setLoading] = useState<boolean>(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

    const [clients, setClients] = useState<Client[]>([]);
    const [accessByClientId, setAccessByClientId] = useState<Record<string, ClientPortalAccess>>({});
    const [interactions, setInteractions] = useState<DesignerPortalInteractionRecord[]>([]);
    const [creationsNameMap, setCreationsNameMap] = useState<Record<string, string>>({});
    const [creationsCountByClientId, setCreationsCountByClientId] = useState<Record<string, number>>({});
    const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});
    const [pendingRegCount, setPendingRegCount] = useState<number>(0);

    const [searchQuery, setSearchQuery] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<PortalFilterStatus>('all');
    const [updatingClientId, setUpdatingClientId] = useState<string | null>(null);

    const [interactionFilter, setInteractionFilter] = useState<'pending' | 'all'>('pending');
    const [replyNotes, setReplyNotes] = useState<Record<string, string>>({});
    const [ackLoadingId, setAckLoadingId] = useState<string | null>(null);
    const [aiReplyLoadingId, setAiReplyLoadingId] = useState<string | null>(null);

    const isAuthorized = role === 'designer' || role === 'admin';

    const fetchConsoleData = useCallback(async () => {
        const [clientsRes, accessRes, interactionsRes, creationsRes, regRes] =
            await Promise.all([
                fetchClients(),
                supabase
                    .from('client_portal_access')
                    .select('*')
                    .order('updated_at', { ascending: false }),
                fetchAllPortalInteractionsForDesigner(),
                supabase.from('creations').select('id, name, client_id'),
                fetchRegistrationReviews(),
            ]);

        const nextAccessMap: Record<string, ClientPortalAccess> = {};
        if (!accessRes.error && Array.isArray(accessRes.data)) {
            for (const row of accessRes.data as ClientPortalAccess[]) {
                if (row?.client_id) {
                    nextAccessMap[row.client_id] = row;
                }
            }
        }

        const nextCreationsMap: Record<string, string> = {};
        const nextCreationsCountMap: Record<string, number> = {};
        if (!creationsRes.error && Array.isArray(creationsRes.data)) {
            for (const cr of creationsRes.data as {
                id: string;
                name: string;
                client_id?: string | null;
            }[]) {
                nextCreationsMap[cr.id] = cr.name;
                if (cr.client_id) {
                    nextCreationsCountMap[cr.client_id] =
                        (nextCreationsCountMap[cr.client_id] || 0) + 1;
                }
            }
        }

        const resolvedClients = Array.isArray(clientsRes?.data) ? clientsRes.data : [];

        return {
            clients: resolvedClients,
            accessMap: nextAccessMap,
            interactions: interactionsRes.data || [],
            creationsMap: nextCreationsMap,
            creationsCountMap: nextCreationsCountMap,
            pendingRegs: regRes.success ? regRes.counts.pending : 0,
            error:
                clientsRes?.error ||
                interactionsRes.error ||
                (accessRes.error ? accessRes.error.message : null),
        };
    }, []);

    useEffect(() => {
        if (!isAuthorized) return;
        let active = true;
        const hydrate = async () => {
            try {
                const payload = await fetchConsoleData();
                if (!active) return;
                setClients(payload.clients);
                setAccessByClientId(payload.accessMap);
                setInteractions(payload.interactions);
                setCreationsNameMap(payload.creationsMap);
                setCreationsCountByClientId(payload.creationsCountMap);
                setPendingRegCount(payload.pendingRegs);
                setErrorMessage(payload.error);
            } catch (err: unknown) {
                if (!active) return;
                setErrorMessage(
                    err instanceof Error ? err.message : 'No se pudo cargar la consola M09.',
                );
            } finally {
                if (active) setLoading(false);
            }
        };
        void hydrate();
        return () => {
            active = false;
        };
    }, [fetchConsoleData, isAuthorized]);

    const handleRefreshAll = useCallback(async () => {
        setLoading(true);
        setErrorMessage(null);
        try {
            const payload = await fetchConsoleData();
            setClients(payload.clients);
            setAccessByClientId(payload.accessMap);
            setInteractions(payload.interactions);
            setCreationsNameMap(payload.creationsMap);
            setCreationsCountByClientId(payload.creationsCountMap);
            setPendingRegCount(payload.pendingRegs);
            setErrorMessage(payload.error);
        } catch (err: unknown) {
            setErrorMessage(
                err instanceof Error ? err.message : 'Error actualizando la consola M09.',
            );
        } finally {
            setLoading(false);
        }
    }, [fetchConsoleData]);

    const effectiveWidth = useMemo(() => {
        const preset = VIEWPORT_PRESETS.find((p) => p.mode === viewportMode);
        return preset?.width ?? (rawWidth > 0 ? rawWidth : 390);
    }, [viewportMode, rawWidth]);

    const isMobile = effectiveWidth < 680;
    const isTripleCol = effectiveWidth >= 1140;
    const isDoubleCol = effectiveWidth >= 680 && !isTripleCol;

    const simulatedContainerStyle = useMemo(() => {
        const preset = VIEWPORT_PRESETS.find((p) => p.mode === viewportMode);
        if (!preset?.width) {
            return {
                width: '100%' as const,
                maxWidth: 1360,
                alignSelf: 'center' as const,
            };
        }
        return {
            width: '100%' as const,
            maxWidth: preset.width,
            alignSelf: 'center' as const,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: '#D8C7B1',
            backgroundColor: '#F8F2E9',
            paddingHorizontal: preset.width <= 420 ? 12 : 18,
            paddingVertical: 14,
        };
    }, [viewportMode]);

    const kpiStats = useMemo(() => {
        let activeCount = 0;
        let invitedCount = 0;
        for (const c of clients) {
            const st = accessByClientId[c.id]?.status;
            if (st === 'active') activeCount += 1;
            if (st === 'invited') invitedCount += 1;
        }
        const pendingInteractions = interactions.filter(
            (i) => i.status === 'pending_review',
        ).length;
        return {
            activeCount,
            invitedCount,
            pendingRegCount,
            pendingInteractions,
        };
    }, [accessByClientId, clients, interactions, pendingRegCount]);

    const adoptionStats = useMemo(() => {
        const total = clients.length;
        const active = kpiStats.activeCount;
        const pct = total > 0 ? Math.round((active / total) * 100) : 0;
        return { total, active, pct };
    }, [clients.length, kpiStats.activeCount]);

    const pendingP4ByClientId = useMemo(() => {
        const map: Record<string, number> = {};
        for (const item of interactions) {
            if (item.status === 'pending_review' && item.client_id) {
                map[item.client_id] = (map[item.client_id] || 0) + 1;
            }
        }
        return map;
    }, [interactions]);

    const filteredClients = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const sorted = [...clients].sort((a, b) => {
            if (initialClientId && a.id === initialClientId) return -1;
            if (initialClientId && b.id === initialClientId) return 1;
            const stA = accessByClientId[a.id]?.status || 'unprovisioned';
            const stB = accessByClientId[b.id]?.status || 'unprovisioned';
            const order: Record<string, number> = {
                active: 0,
                invited: 1,
                suspended: 2,
                unprovisioned: 3,
                revoked: 4,
            };
            const diff = (order[stA] ?? 9) - (order[stB] ?? 9);
            if (diff !== 0) return diff;
            const isTestA = (a.full_name || '').trim().toUpperCase().startsWith('[TEST-');
            const isTestB = (b.full_name || '').trim().toUpperCase().startsWith('[TEST-');
            if (isTestA !== isTestB) return isTestA ? 1 : -1;
            return (a.full_name || '').localeCompare(b.full_name || '');
        });

        return sorted.filter((c) => {
            const status = accessByClientId[c.id]?.status || 'unprovisioned';
            if (statusFilter !== 'all' && status !== statusFilter) return false;
            if (!q) return true;
            const haystack = `${c.full_name || ''} ${c.email || ''} ${c.city || ''}`.toLowerCase();
            return haystack.includes(q);
        });
    }, [accessByClientId, clients, initialClientId, searchQuery, statusFilter]);

    const { provisionedClients, unprovisionedClients } = useMemo(() => {
        const provisioned: Client[] = [];
        const unprovisioned: Client[] = [];
        for (const c of filteredClients) {
            if (accessByClientId[c.id]) {
                provisioned.push(c);
            } else {
                unprovisioned.push(c);
            }
        }
        return { provisionedClients: provisioned, unprovisionedClients: unprovisioned };
    }, [accessByClientId, filteredClients]);

    const filteredInteractions = useMemo(() => {
        return interactions.filter((item) =>
            interactionFilter === 'pending' ? item.status === 'pending_review' : true,
        );
    }, [interactionFilter, interactions]);

    const clientById = useMemo(() => {
        const map: Record<string, Client> = {};
        for (const c of clients) {
            map[c.id] = c;
        }
        return map;
    }, [clients]);

    const clientNameMap = useMemo(() => {
        const map: Record<string, string> = {};
        for (const c of clients) {
            map[c.id] = c.full_name || c.email || 'Clienta';
        }
        return map;
    }, [clients]);

    const handleOpenClientDossier = useCallback(
        (clientId: string) => {
            const isAdmin = role === 'admin';
            const baseRoute = isAdmin ? '/(admin)/clients' : '/(designer)/clients';
            const returnTo = isAdmin ? '/(admin)/client-portal' : '/(designer)/client-portal';
            router.push({
                pathname: baseRoute as any,
                params: {
                    client_id: clientId,
                    returnTo,
                    returnLabel: 'Volver a Consola M09',
                },
            });
        },
        [role],
    );

    const actorUserId = user?.id ?? null;

    const handleToggleSuspend = useCallback(
        async (client: Client, access: ClientPortalAccess) => {
            if (!actorUserId) return;
            const nextStatus: PortalAccessStatus =
                access.status === 'suspended' ? 'active' : 'suspended';
            setUpdatingClientId(client.id);
            setErrorMessage(null);
            setNoticeMessage(null);
            try {
                const updated = await updatePortalAccessStatus(client.id, access.id, {
                    status: nextStatus,
                    updatedBy: actorUserId,
                });
                setAccessByClientId((prev) => ({
                    ...prev,
                    [client.id]: updated,
                }));
                setNoticeMessage(
                    nextStatus === 'suspended'
                        ? `Acceso pausado temporalmente para ${client.full_name}.`
                        : `Portal reactivado para ${client.full_name}.`,
                );
            } catch (err: unknown) {
                setErrorMessage(
                    err instanceof Error
                        ? err.message
                        : 'No se pudo actualizar el estado del portal.',
                );
            } finally {
                setUpdatingClientId(null);
            }
        },
        [actorUserId],
    );

    const handleAcknowledgeInteraction = useCallback(
        async (item: DesignerPortalInteractionRecord) => {
            setAckLoadingId(item.id);
            setErrorMessage(null);
            const note = replyNotes[item.id] || '';
            const res = await acknowledgePortalInteraction({
                interactionId: item.id,
                designerNote: note,
            });
            setAckLoadingId(null);
            if (!res.ok) {
                setErrorMessage(res.error || 'No se pudo marcar como revisada.');
                return;
            }
            setNoticeMessage('Aprobación/observación marcada como revisada.');
            setInteractions((prev) =>
                prev.map((row) =>
                    row.id === item.id
                        ? {
                              ...row,
                              status: 'acknowledged',
                              designer_note: note.trim() || row.designer_note,
                              reviewed_at: new Date().toISOString(),
                          }
                        : row,
                ),
            );
        },
        [replyNotes],
    );

    if (authLoading) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <View style={styles.centerBox}>
                    <ActivityIndicator size="large" color="#A78350" />
                    <Text style={styles.loadingTitle}>Validando acceso autorizado...</Text>
                </View>
            </SafeAreaView>
        );
    }

    if (!isAuthorized) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <View style={styles.centerBox}>
                    <Text style={styles.loadingTitle}>Acceso exclusivo del Atelier</Text>
                    <TouchableOpacity style={styles.backBtn} onPress={onBack}>
                        <Text style={styles.backBtnText}>← Volver</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    const tabs: {
        key: M09ConsoleTab;
        label: string;
        icon: PortalSalonIconName;
        count?: number;
    }[] = [
        {
            key: 'portals',
            label: 'Portales Reales',
            icon: 'crown',
            count: clients.length,
        },
        {
            key: 'registrations',
            label: 'Solicitudes Landing',
            icon: 'mail',
            count: kpiStats.pendingRegCount,
        },
        {
            key: 'interactions',
            label: 'Bandeja P4',
            icon: 'message',
            count: kpiStats.pendingInteractions,
        },
    ];

    const renderClientPortalCard = (client: Client) => {
        const access = accessByClientId[client.id] || null;
        const stKey = access?.status || 'unprovisioned';
        const meta = STATUS_BADGE_META[stKey];
        const isBusy = updatingClientId === client.id;
        const hasRealPhoto = Boolean(client.photo_url) && !failedPhotoIds[client.id];
        const photoSource = hasRealPhoto
            ? { uri: client.photo_url as string }
            : getEditorialAvatarSource(client.id || client.full_name);
        const creationsCount = creationsCountByClientId[client.id] || 0;
        const pendingP4Count = pendingP4ByClientId[client.id] || 0;
        const cardColStyle = isTripleCol
            ? styles.clientCardTriple
            : isDoubleCol
            ? styles.clientCardDouble
            : styles.clientCardFull;

        return (
            <View
                key={client.id}
                style={[
                    styles.clientCard,
                    cardColStyle,
                    stKey === 'active' && styles.clientCardActive,
                ]}
            >
                <View style={[styles.cardTopAccent, { backgroundColor: meta.strip }]} />

                <View style={styles.clientCardBody}>
                    <View style={styles.clientVisualRow}>
                        <View
                            style={[
                                styles.portraitFrame,
                                stKey === 'active' && styles.portraitFrameActive,
                            ]}
                        >
                            <Image
                                source={photoSource}
                                style={styles.portraitImage}
                                resizeMode="cover"
                                onError={() => {
                                    if (hasRealPhoto) {
                                        setFailedPhotoIds((prev) => ({
                                            ...prev,
                                            [client.id]: true,
                                        }));
                                    }
                                }}
                            />
                            <View
                                style={[
                                    styles.portraitTag,
                                    hasRealPhoto ? styles.portraitTagReal : styles.portraitTagEditorial,
                                ]}
                            >
                                <Text style={styles.portraitTagText}>
                                    {hasRealPhoto ? 'FOTO REAL' : 'ATELIER'}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.clientInfoCol}>
                            <View style={styles.clientMetaHeader}>
                                <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                                    <View style={[styles.statusDot, { backgroundColor: meta.dot }]} />
                                    <Text style={[styles.statusText, { color: meta.text }]}>
                                        {meta.label}
                                    </Text>
                                </View>
                            </View>

                            <Text style={styles.clientName} numberOfLines={2}>
                                {client.full_name}
                            </Text>

                            <Text style={styles.clientSub} numberOfLines={1}>
                                {client.email || 'Sin correo registrado'}
                            </Text>

                            {client.city || client.phone ? (
                                <Text style={styles.clientLocationLine} numberOfLines={1}>
                                    {client.city || client.phone}
                                </Text>
                            ) : null}

                            <View style={styles.clientChipsRow}>
                                <View style={styles.ivoryChip}>
                                    <Text style={styles.ivoryChipText}>
                                        {creationsCount} {creationsCount === 1 ? 'creación' : 'creaciones'}
                                    </Text>
                                </View>
                                {pendingP4Count > 0 ? (
                                    <View style={styles.goldAlertChip}>
                                        <Text style={styles.goldAlertChipText}>
                                            {pendingP4Count} P4 {pendingP4Count === 1 ? 'pendiente' : 'pendientes'}
                                        </Text>
                                    </View>
                                ) : null}
                            </View>
                        </View>
                    </View>

                    <View style={styles.cardFooterDivider} />

                    <View style={styles.clientFooterRow}>
                        <Text style={styles.clientTimestamp} numberOfLines={1}>
                            {access?.status === 'active'
                                ? `Activo: ${formatDateShort(access.updated_at || access.created_at)}`
                                : access?.status === 'invited'
                                ? `Invitada: ${formatDateShort(access.updated_at || access.created_at)}`
                                : access
                                ? `Actualizado: ${formatDateShort(access.updated_at || access.created_at)}`
                                : 'Pendiente de aprovisionar'}
                        </Text>

                        <View style={styles.clientActions}>
                            <TouchableOpacity
                                style={[
                                    styles.manageBtn,
                                    !access && styles.manageBtnOutline,
                                ]}
                                onPress={() => handleOpenClientDossier(client.id)}
                                activeOpacity={0.85}
                            >
                                <Text
                                    style={[
                                        styles.manageBtnText,
                                        !access && styles.manageBtnOutlineText,
                                    ]}
                                >
                                    {access ? 'Gestionar Portal →' : 'Activar Portal →'}
                                </Text>
                            </TouchableOpacity>

                            {access &&
                            (access.status === 'active' || access.status === 'suspended') ? (
                                <TouchableOpacity
                                    style={styles.toggleAccessBtn}
                                    disabled={isBusy}
                                    onPress={() => void handleToggleSuspend(client, access)}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.toggleAccessBtnText}>
                                        {isBusy
                                            ? '...'
                                            : access.status === 'suspended'
                                            ? 'Reactivar'
                                            : 'Pausar'}
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>
                </View>
            </View>
        );
    };

    const showSplitSections =
        statusFilter === 'all' &&
        searchQuery.trim().length === 0 &&
        provisionedClients.length > 0 &&
        unprovisionedClients.length > 0;

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <View style={simulatedContainerStyle}>
                    {/* Cabecera Editorial + Simulador */}
                    <View style={[styles.topBar, isMobile && styles.topBarMobile]}>
                        <View style={styles.topLeft}>
                            <TouchableOpacity
                                style={styles.backBtn}
                                onPress={onBack}
                                activeOpacity={0.82}
                            >
                                <Text style={styles.backBtnText}>← Volver</Text>
                            </TouchableOpacity>
                            <View>
                                <Text style={styles.eyebrow}>
                                    M09 · SALÓN PRIVADO DE CLIENTAS (DATOS REALES)
                                </Text>
                                <Text style={[styles.pageTitle, isMobile && styles.pageTitleMobile]}>
                                    Consola Unificada de Portales
                                </Text>
                            </View>
                        </View>

                        <View style={styles.topRight}>
                            <View style={styles.deviceBar}>
                                {VIEWPORT_PRESETS.map((p) => {
                                    const active = viewportMode === p.mode;
                                    return (
                                        <TouchableOpacity
                                            key={p.mode}
                                            style={[styles.devicePill, active && styles.devicePillActive]}
                                            onPress={() => setViewportMode(p.mode)}
                                        >
                                            <Text
                                                style={[
                                                    styles.deviceText,
                                                    active && styles.deviceTextActive,
                                                ]}
                                            >
                                                {p.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            <TouchableOpacity
                                style={styles.refreshBtn}
                                onPress={() => void handleRefreshAll()}
                                activeOpacity={0.82}
                            >
                                <Text style={styles.refreshBtnText}>Actualizar</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Hero Editorial con Fotografía del Salón + Obsidian & Oro Champagne */}
                    <View style={styles.heroCard}>
                        <Image
                            source={SALON_HERO_IMAGE}
                            style={styles.heroBgImage}
                            resizeMode="cover"
                        />
                        <View style={styles.heroPhotoVeil} />

                        <View style={styles.heroContentWrap}>
                            <View style={styles.heroTopRow}>
                                <View style={styles.heroTitleBlock}>
                                    <View style={styles.heroTitleRow}>
                                        <PortalSalonIcon name="crown" size={19} color="#DFBD83" />
                                        <Text style={styles.heroTitle}>Gobierno del Salón Privado M09</Text>
                                    </View>
                                    <Text style={styles.heroSubtitle}>
                                        Control Zero Trust, retratos de clientas, aprobaciones de bocetos y seguimiento editorial en vivo.
                                    </Text>
                                </View>
                                <View style={styles.zeroTrustPill}>
                                    <PortalSalonIcon
                                        name="shield"
                                        size={13}
                                        color="#DFBD83"
                                        fillAccent="transparent"
                                    />
                                    <Text style={styles.zeroTrustText}>Zero Trust · 100% Real</Text>
                                </View>
                            </View>

                            <View style={[styles.kpiGrid, isMobile && styles.kpiGridMobile]}>
                                {[
                                    {
                                        key: 'active',
                                        icon: 'crown' as PortalSalonIconName,
                                        label: 'Portales Activos',
                                        value: kpiStats.activeCount,
                                        sub: 'Clientas con ingreso vigente',
                                    },
                                    {
                                        key: 'invited',
                                        icon: 'mail' as PortalSalonIconName,
                                        label: 'Invitaciones Enviadas',
                                        value: kpiStats.invitedCount,
                                        sub: 'Activación pendiente',
                                    },
                                    {
                                        key: 'registrations',
                                        icon: 'sparkles' as PortalSalonIconName,
                                        label: 'Solicitudes Landing',
                                        value: kpiStats.pendingRegCount,
                                        sub: 'Esperando aprobación',
                                    },
                                    {
                                        key: 'p4',
                                        icon: 'message' as PortalSalonIconName,
                                        label: 'Aprobaciones P4',
                                        value: kpiStats.pendingInteractions,
                                        sub: 'Por revisar por taller',
                                    },
                                ].map((kpi) => (
                                    <View
                                        key={kpi.key}
                                        style={[styles.kpiCard, isMobile && styles.kpiCardMobile]}
                                    >
                                        <View style={styles.kpiTopRow}>
                                            <Text style={styles.kpiLabel}>{kpi.label}</Text>
                                            <View style={styles.kpiIconMedallion}>
                                                <PortalSalonIcon
                                                    name={kpi.icon}
                                                    size={13}
                                                    color="#DFBD83"
                                                    fillAccent="transparent"
                                                />
                                            </View>
                                        </View>
                                        <Text style={styles.kpiValue}>{kpi.value}</Text>
                                        <Text style={styles.kpiSub}>{kpi.sub}</Text>
                                    </View>
                                ))}
                            </View>

                            <View style={styles.adoptionPanel}>
                                <View style={styles.adoptionHeader}>
                                    <Text style={styles.adoptionLabel}>
                                        Adopción del Salón Privado
                                    </Text>
                                    <Text style={styles.adoptionMeta}>
                                        {adoptionStats.active} de {adoptionStats.total} clientas activas · {adoptionStats.pct}%
                                    </Text>
                                </View>
                                <View style={styles.adoptionTrack}>
                                    <View
                                        style={[
                                            styles.adoptionFill,
                                            {
                                                width: `${Math.max(
                                                    adoptionStats.pct,
                                                    adoptionStats.active > 0 ? 4 : 0,
                                                )}%`,
                                            },
                                        ]}
                                    />
                                </View>
                            </View>
                        </View>
                    </View>

                    {/* Navegación por Pestañas */}
                    <View style={styles.tabsRow}>
                        {tabs.map((tab) => {
                            const active = activeTab === tab.key;
                            return (
                                <TouchableOpacity
                                    key={tab.key}
                                    style={[styles.tabBtn, active && styles.tabBtnActive]}
                                    onPress={() => setActiveTab(tab.key)}
                                    activeOpacity={0.84}
                                >
                                    <PortalSalonIcon
                                        name={tab.icon}
                                        size={14}
                                        color={active ? '#DFBD83' : '#6E5544'}
                                        fillAccent="transparent"
                                    />
                                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                                        {tab.label}
                                    </Text>
                                    {typeof tab.count === 'number' ? (
                                        <View style={[styles.tabCount, active && styles.tabCountActive]}>
                                            <Text
                                                style={[
                                                    styles.tabCountText,
                                                    active && styles.tabCountTextActive,
                                                ]}
                                            >
                                                {tab.count}
                                            </Text>
                                        </View>
                                    ) : null}
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {noticeMessage ? (
                        <View style={styles.noticeBanner}>
                            <Text style={styles.noticeText}>{noticeMessage}</Text>
                            <TouchableOpacity onPress={() => setNoticeMessage(null)}>
                                <Text style={styles.dismissText}>Cerrar</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {errorMessage ? (
                        <View style={styles.errorBanner}>
                            <Text style={styles.errorText}>{errorMessage}</Text>
                            <TouchableOpacity onPress={() => setErrorMessage(null)}>
                                <Text style={styles.dismissText}>Cerrar</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {loading ? (
                        <View style={styles.loadingCard}>
                            <ActivityIndicator size="large" color="#A78350" />
                            <Text style={styles.loadingTitle}>Cargando directorio y portales reales...</Text>
                        </View>
                    ) : null}

                    {/* TAB 1: PORTALES REALES DE CLIENTAS */}
                    {!loading && activeTab === 'portals' ? (
                        <View style={styles.sectionStack}>
                            <View style={styles.filterBox}>
                                <TextInput
                                    style={styles.searchInput}
                                    placeholder="Buscar clienta por nombre, correo o ciudad..."
                                    placeholderTextColor="#8E8377"
                                    value={searchQuery}
                                    onChangeText={setSearchQuery}
                                />
                                <View style={styles.filterPillsRow}>
                                    {(
                                        [
                                            { key: 'all', label: 'Todas' },
                                            { key: 'active', label: 'Activas' },
                                            { key: 'invited', label: 'Invitadas' },
                                            { key: 'suspended', label: 'Suspendidas' },
                                            { key: 'unprovisioned', label: 'Sin portal' },
                                        ] as { key: PortalFilterStatus; label: string }[]
                                    ).map((opt) => {
                                        const selected = statusFilter === opt.key;
                                        return (
                                            <TouchableOpacity
                                                key={opt.key}
                                                style={[styles.filterPill, selected && styles.filterPillActive]}
                                                onPress={() => setStatusFilter(opt.key)}
                                            >
                                                <Text
                                                    style={[
                                                        styles.filterPillText,
                                                        selected && styles.filterPillTextActive,
                                                    ]}
                                                >
                                                    {opt.label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>

                            {filteredClients.length === 0 ? (
                                <View style={styles.emptyCard}>
                                    <Text style={styles.emptyTitle}>Sin clientas con ese criterio</Text>
                                    <Text style={styles.emptySub}>
                                        Ajusta la búsqueda o revisa la pestaña Solicitudes Landing para aprobar nuevos registros.
                                    </Text>
                                </View>
                            ) : showSplitSections ? (
                                <View style={styles.splitGroupsStack}>
                                    <View style={styles.groupBlock}>
                                        <View style={styles.groupHeaderRow}>
                                            <Text style={styles.groupHeading}>
                                                Salones Activos e Invitados
                                            </Text>
                                            <Text style={styles.groupCount}>
                                                {provisionedClients.length}
                                            </Text>
                                        </View>
                                        <View style={[styles.cardsGrid, isMobile && styles.cardsGridSingle]}>
                                            {provisionedClients.map(renderClientPortalCard)}
                                        </View>
                                    </View>

                                    <View style={styles.groupBlock}>
                                        <View style={styles.groupHeaderRow}>
                                            <Text style={styles.groupHeading}>
                                                Directorio Pendiente de Aprovisionar
                                            </Text>
                                            <Text style={styles.groupCount}>
                                                {unprovisionedClients.length}
                                            </Text>
                                        </View>
                                        <View style={[styles.cardsGrid, isMobile && styles.cardsGridSingle]}>
                                            {unprovisionedClients.map(renderClientPortalCard)}
                                        </View>
                                    </View>
                                </View>
                            ) : (
                                <View style={[styles.cardsGrid, isMobile && styles.cardsGridSingle]}>
                                    {filteredClients.map(renderClientPortalCard)}
                                </View>
                            )}
                        </View>
                    ) : null}

                    {/* TAB 2: SOLICITUDES DESDE LA LANDING */}
                    {!loading && activeTab === 'registrations' ? (
                        <PendingRegistrationsInbox
                            clients={clients}
                            onClientsChanged={() => void handleRefreshAll()}
                            onOpenClientDossier={handleOpenClientDossier}
                            onPendingCountChange={setPendingRegCount}
                        />
                    ) : null}

                    {/* TAB 3: BANDEJA P4 UNIFICADA */}
                    {!loading && activeTab === 'interactions' ? (
                        <View style={styles.sectionStack}>
                            <View style={styles.p4FilterRow}>
                                <TouchableOpacity
                                    style={[
                                        styles.filterPill,
                                        interactionFilter === 'pending' && styles.filterPillActive,
                                    ]}
                                    onPress={() => setInteractionFilter('pending')}
                                >
                                    <Text
                                        style={[
                                            styles.filterPillText,
                                            interactionFilter === 'pending' && styles.filterPillTextActive,
                                        ]}
                                    >
                                        Pendientes ({kpiStats.pendingInteractions})
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[
                                        styles.filterPill,
                                        interactionFilter === 'all' && styles.filterPillActive,
                                    ]}
                                    onPress={() => setInteractionFilter('all')}
                                >
                                    <Text
                                        style={[
                                            styles.filterPillText,
                                            interactionFilter === 'all' && styles.filterPillTextActive,
                                        ]}
                                    >
                                        Historial ({interactions.length})
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {filteredInteractions.length === 0 ? (
                                <View style={styles.emptyCard}>
                                    <Text style={styles.emptyTitle}>
                                        {interactionFilter === 'pending'
                                            ? 'Sin aprobaciones u observaciones pendientes'
                                            : 'Aún no hay interacciones registradas en P4'}
                                    </Text>
                                    <Text style={styles.emptySub}>
                                        Cuando una clienta apruebe un boceto o envíe un comentario desde su Salón Privado aparecerá aquí al instante.
                                    </Text>
                                </View>
                            ) : (
                                filteredInteractions.map((item) => {
                                    const isPending = item.status === 'pending_review';
                                    const isBusy = ackLoadingId === item.id;
                                    const clientObj = clientById[item.client_id];
                                    const cName = clientNameMap[item.client_id] || 'Clienta';
                                    const crName =
                                        (item.creation_id && creationsNameMap[item.creation_id]) ||
                                        'Creación vinculada';
                                    const hasRealP4Photo =
                                        Boolean(clientObj?.photo_url) && !failedPhotoIds[item.client_id];
                                    const p4AvatarSource = hasRealP4Photo
                                        ? { uri: clientObj.photo_url as string }
                                        : getEditorialAvatarSource(item.client_id || cName);

                                    return (
                                        <View key={item.id} style={styles.p4Card}>
                                            <View style={styles.p4Top}>
                                                <View style={styles.p4IdentityRow}>
                                                    <Image
                                                        source={p4AvatarSource}
                                                        style={styles.p4Avatar}
                                                        resizeMode="cover"
                                                        onError={() => {
                                                            if (hasRealP4Photo) {
                                                                setFailedPhotoIds((prev) => ({
                                                                    ...prev,
                                                                    [item.client_id]: true,
                                                                }));
                                                            }
                                                        }}
                                                    />
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={styles.p4Eyebrow}>
                                                            {formatPortalInteractionTypeLabel(item.interaction_type)} ·{' '}
                                                            {formatPortalInteractionTopicLabel(item.topic)}
                                                        </Text>
                                                        <Text style={styles.p4Title}>
                                                            {cName} — {crName}
                                                        </Text>
                                                    </View>
                                                </View>
                                                <View
                                                    style={[
                                                        styles.p4StatusBadge,
                                                        isPending ? styles.p4PendingBadge : styles.p4DoneBadge,
                                                    ]}
                                                >
                                                    <Text style={styles.p4StatusText}>
                                                        {isPending ? 'Pendiente' : 'Revisada'}
                                                    </Text>
                                                </View>
                                            </View>

                                            <Text style={styles.p4Message}>{item.message}</Text>
                                            <Text style={styles.p4Date}>
                                                Recibido: {formatDateShort(item.created_at)}
                                            </Text>

                                            {item.designer_note ? (
                                                <View style={styles.p4NoteBox}>
                                                    <Text style={styles.p4NoteLabel}>Respuesta del Atelier:</Text>
                                                    <Text style={styles.p4NoteText}>{item.designer_note}</Text>
                                                </View>
                                            ) : null}

                                            {isPending ? (
                                                <View style={{ gap: 8 }}>
                                                    <TouchableOpacity
                                                        style={{
                                                            alignSelf: 'flex-start',
                                                            backgroundColor: '#171411',
                                                            borderWidth: 1,
                                                            borderColor: '#C8A870',
                                                            borderRadius: 999,
                                                            paddingHorizontal: 10,
                                                            paddingVertical: 5,
                                                            opacity: aiReplyLoadingId === item.id ? 0.6 : 1,
                                                        }}
                                                        disabled={aiReplyLoadingId !== null}
                                                        onPress={async () => {
                                                            setAiReplyLoadingId(item.id);
                                                            const res = await generateP4ReplyDraftWithAi({
                                                                topic: formatPortalInteractionTopicLabel(item.topic),
                                                                interactionType: formatPortalInteractionTypeLabel(item.interaction_type),
                                                                clientMessage: item.message || '',
                                                            });
                                                            setAiReplyLoadingId(null);
                                                            if (res.ok && res.data?.reply) {
                                                                setReplyNotes((prev) => ({
                                                                    ...prev,
                                                                    [item.id]: res.data!.reply,
                                                                }));
                                                            }
                                                        }}
                                                    >
                                                        <Text style={{ color: '#F3DFB6', fontSize: 11, fontWeight: '700' }}>
                                                            {aiReplyLoadingId === item.id
                                                                ? 'Redactando...'
                                                                : '✨ Sugerir respuesta cordial (IA)'}
                                                        </Text>
                                                    </TouchableOpacity>

                                                    <View style={styles.p4ReplyRow}>
                                                        <TextInput
                                                            style={styles.p4ReplyInput}
                                                            placeholder="Nota breve para la clienta (opcional)..."
                                                            placeholderTextColor="#8E8377"
                                                            value={replyNotes[item.id] || ''}
                                                            onChangeText={(txt) =>
                                                                setReplyNotes((prev) => ({
                                                                    ...prev,
                                                                    [item.id]: txt,
                                                                }))
                                                            }
                                                        />
                                                        <TouchableOpacity
                                                            style={styles.p4AckBtn}
                                                            disabled={isBusy}
                                                            onPress={() => void handleAcknowledgeInteraction(item)}
                                                        >
                                                            <Text style={styles.p4AckBtnText}>
                                                                {isBusy ? 'Guardando...' : 'Marcar Revisada ✓'}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                </View>
                                            ) : null}
                                        </View>
                                    );
                                })
                            )}
                        </View>
                    ) : null}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#F8F2E9',
    },
    scroll: {
        flex: 1,
    },
    scrollContent: {
        padding: 18,
        paddingBottom: 42,
    },
    centerBox: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
        padding: 24,
    },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 16,
    },
    topBarMobile: {
        flexDirection: 'column',
        alignItems: 'flex-start',
    },
    topLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
    },
    topRight: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    backBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#EFE4D3',
        borderWidth: 1,
        borderColor: '#D6C3A9',
    },
    backBtnText: {
        fontFamily: typography.sans,
        fontWeight: '600',
        fontSize: 12,
        color: '#171411',
    },
    eyebrow: {
        fontFamily: typography.sans,
        fontWeight: '700',
        fontSize: 10,
        letterSpacing: 1,
        color: '#8A6A4A',
    },
    pageTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 22,
        color: '#171411',
    },
    pageTitleMobile: {
        fontSize: 18,
    },
    deviceBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: '#EFE6D9',
        borderRadius: 999,
        padding: 3,
        borderWidth: 1,
        borderColor: '#DDD0BF',
        gap: 2,
    },
    devicePill: {
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 999,
    },
    devicePillActive: {
        backgroundColor: '#DFBD83',
    },
    deviceText: {
        fontFamily: typography.sans,
        fontSize: 11,
        color: '#6E5544',
        fontWeight: '500',
    },
    deviceTextActive: {
        color: '#171411',
        fontWeight: '700',
    },
    refreshBtn: {
        backgroundColor: '#171411',
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: 999,
    },
    refreshBtnText: {
        color: '#DFBD83',
        fontFamily: typography.sans,
        fontSize: 12,
        fontWeight: '600',
    },
    heroCard: {
        backgroundColor: '#171411',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.35)',
        marginBottom: 18,
        overflow: 'hidden',
        position: 'relative',
    },
    heroBgImage: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        width: '100%',
        height: '100%',
    },
    heroPhotoVeil: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(23, 20, 17, 0.84)',
    },
    heroContentWrap: {
        padding: 20,
        gap: 14,
    },
    heroTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 10,
    },
    heroTitleBlock: {
        flex: 1,
        minWidth: 220,
        gap: 4,
    },
    heroTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    heroTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 21,
        color: '#F8F2E9',
    },
    heroSubtitle: {
        fontFamily: typography.sans,
        fontSize: 12.5,
        color: '#C9BFB3',
        lineHeight: 18,
    },
    zeroTrustPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(223, 189, 131, 0.16)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.38)',
    },
    zeroTrustText: {
        color: '#DFBD83',
        fontSize: 11,
        fontWeight: '600',
    },
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    kpiGridMobile: {
        flexDirection: 'column',
    },
    kpiCard: {
        flex: 1,
        minWidth: 170,
        backgroundColor: 'rgba(23, 20, 17, 0.74)',
        borderRadius: 14,
        padding: 13,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.26)',
        gap: 4,
    },
    kpiCardMobile: {
        minWidth: '100%',
    },
    kpiTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    kpiIconMedallion: {
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: 'rgba(223, 189, 131, 0.16)',
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.35)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    kpiLabel: {
        color: '#C9BFB3',
        fontSize: 11,
        fontWeight: '600',
        flex: 1,
    },
    kpiValue: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 25,
        color: '#F8F2E9',
    },
    kpiSub: {
        color: '#A78350',
        fontSize: 11,
    },
    adoptionPanel: {
        backgroundColor: 'rgba(23, 20, 17, 0.68)',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: 'rgba(223, 189, 131, 0.2)',
        gap: 6,
    },
    adoptionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
    },
    adoptionLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#E6D9C8',
        letterSpacing: 0.4,
    },
    adoptionMeta: {
        fontSize: 11,
        fontWeight: '600',
        color: '#DFBD83',
    },
    adoptionTrack: {
        height: 6,
        borderRadius: 999,
        backgroundColor: '#2E2721',
        overflow: 'hidden',
    },
    adoptionFill: {
        height: '100%',
        borderRadius: 999,
        backgroundColor: '#DFBD83',
    },
    tabsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 16,
    },
    tabBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 999,
        backgroundColor: '#F5EDE2',
        borderWidth: 1,
        borderColor: '#E0D2BE',
    },
    tabBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#A78350',
    },
    tabText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#6E5544',
    },
    tabTextActive: {
        color: '#F8F2E9',
    },
    tabCount: {
        backgroundColor: '#EAE0D2',
        borderRadius: 999,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    tabCountActive: {
        backgroundColor: '#DFBD83',
    },
    tabCountText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#6E5544',
    },
    tabCountTextActive: {
        color: '#171411',
    },
    noticeBanner: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#EFE6D9',
        borderWidth: 1,
        borderColor: '#A78350',
        borderRadius: 12,
        padding: 12,
        marginBottom: 12,
    },
    noticeText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '500',
        flex: 1,
    },
    errorBanner: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F4E5E5',
        borderWidth: 1,
        borderColor: '#C59A9D',
        borderRadius: 12,
        padding: 12,
        marginBottom: 12,
    },
    errorText: {
        color: '#5C2C30',
        fontSize: 12,
        fontWeight: '500',
        flex: 1,
    },
    dismissText: {
        color: '#8A6A4A',
        fontSize: 12,
        fontWeight: '700',
        marginLeft: 10,
    },
    loadingCard: {
        backgroundColor: '#F5EDE2',
        borderRadius: 16,
        padding: 32,
        alignItems: 'center',
        gap: 10,
        borderWidth: 1,
        borderColor: '#E6D9C8',
    },
    loadingTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 16,
        color: '#171411',
    },
    sectionStack: {
        gap: 14,
    },
    filterBox: {
        backgroundColor: '#F5EDE2',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        gap: 10,
    },
    searchInput: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DDD0BF',
        borderRadius: 10,
        paddingHorizontal: 13,
        paddingVertical: 10,
        fontSize: 13,
        color: '#171411',
    },
    filterPillsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: '#FAF5EE',
        borderWidth: 1,
        borderColor: '#DDD0BF',
    },
    filterPillActive: {
        backgroundColor: '#171411',
        borderColor: '#A78350',
    },
    filterPillText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#6E5544',
    },
    filterPillTextActive: {
        color: '#DFBD83',
    },
    splitGroupsStack: {
        gap: 20,
    },
    groupBlock: {
        gap: 10,
    },
    groupHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 4,
    },
    groupHeading: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 16,
        color: '#171411',
    },
    groupCount: {
        fontSize: 11,
        fontWeight: '700',
        color: '#8A6A4A',
        backgroundColor: '#EFE4D3',
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 999,
    },
    cardsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 14,
    },
    cardsGridSingle: {
        flexDirection: 'column',
    },
    clientCard: {
        backgroundColor: '#FBF7F1',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        overflow: 'hidden',
        justifyContent: 'space-between',
    },
    clientCardTriple: {
        width: '32%',
    },
    clientCardDouble: {
        width: '48.6%',
    },
    clientCardFull: {
        width: '100%',
    },
    clientCardActive: {
        borderColor: '#D2B483',
        backgroundColor: '#FDFBF7',
    },
    cardTopAccent: {
        height: 3,
        width: '100%',
    },
    clientCardBody: {
        padding: 15,
        gap: 12,
        flex: 1,
        justifyContent: 'space-between',
    },
    clientVisualRow: {
        flexDirection: 'row',
        gap: 14,
        alignItems: 'flex-start',
    },
    portraitFrame: {
        width: 76,
        height: 94,
        borderRadius: 14,
        overflow: 'hidden',
        borderWidth: 1.5,
        borderColor: '#DDD0BF',
        backgroundColor: '#EFE6D9',
        position: 'relative',
    },
    portraitFrameActive: {
        borderColor: '#C8A870',
    },
    portraitImage: {
        width: '100%',
        height: '100%',
    },
    portraitTag: {
        position: 'absolute',
        bottom: 4,
        left: 4,
        right: 4,
        borderRadius: 6,
        paddingVertical: 2,
        alignItems: 'center',
    },
    portraitTagReal: {
        backgroundColor: 'rgba(23, 20, 17, 0.78)',
    },
    portraitTagEditorial: {
        backgroundColor: 'rgba(138, 106, 74, 0.85)',
    },
    portraitTagText: {
        color: '#F8F2E9',
        fontSize: 8.5,
        fontWeight: '700',
        letterSpacing: 0.6,
    },
    clientInfoCol: {
        flex: 1,
        gap: 4,
        minWidth: 0,
    },
    clientMetaHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 2,
    },
    clientName: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 18,
        color: '#171411',
        lineHeight: 22,
    },
    clientSub: {
        fontSize: 12,
        color: '#766B62',
    },
    clientLocationLine: {
        fontSize: 11.5,
        color: '#8A6A4A',
        fontWeight: '500',
    },
    clientChipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 4,
    },
    ivoryChip: {
        backgroundColor: '#EFE6D9',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 3,
    },
    ivoryChipText: {
        fontSize: 10.5,
        fontWeight: '600',
        color: '#6E5544',
    },
    goldAlertChip: {
        backgroundColor: 'rgba(223, 189, 131, 0.25)',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderWidth: 1,
        borderColor: '#C8A870',
    },
    goldAlertChipText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#6E4F24',
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 999,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    statusText: {
        fontSize: 10.5,
        fontWeight: '700',
    },
    cardFooterDivider: {
        height: 1,
        backgroundColor: '#ECE1D3',
    },
    clientFooterRow: {
        gap: 8,
    },
    clientTimestamp: {
        fontSize: 11,
        color: '#766B62',
    },
    clientActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
    },
    manageBtn: {
        height: 38,
        backgroundColor: '#171411',
        borderRadius: 10,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    manageBtnOutline: {
        backgroundColor: '#FAF5EE',
        borderWidth: 1,
        borderColor: '#C8A870',
    },
    manageBtnText: {
        color: '#DFBD83',
        fontSize: 12,
        fontWeight: '700',
    },
    manageBtnOutlineText: {
        color: '#171411',
    },
    toggleAccessBtn: {
        height: 38,
        backgroundColor: '#EFE4D3',
        borderWidth: 1,
        borderColor: '#D6C3A9',
        borderRadius: 10,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    toggleAccessBtnText: {
        color: '#6E5544',
        fontSize: 12,
        fontWeight: '600',
    },
    emptyCard: {
        backgroundColor: '#F5EDE2',
        borderRadius: 16,
        padding: 26,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        alignItems: 'center',
        gap: 6,
    },
    emptyTitle: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 17,
        color: '#171411',
    },
    emptySub: {
        fontSize: 12.5,
        color: '#766B62',
        textAlign: 'center',
    },
    p4FilterRow: {
        flexDirection: 'row',
        gap: 8,
    },
    p4Card: {
        backgroundColor: '#F5EDE2',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        gap: 8,
    },
    p4Top: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 10,
    },
    p4IdentityRow: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minWidth: 0,
    },
    p4Avatar: {
        width: 42,
        height: 42,
        borderRadius: 21,
        borderWidth: 1.5,
        borderColor: '#D2B483',
        backgroundColor: '#EFE6D9',
    },
    p4Eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        color: '#8A6A4A',
        letterSpacing: 0.7,
        textTransform: 'uppercase',
    },
    p4Title: {
        fontFamily: typography.serif,
        fontWeight: '700',
        fontSize: 16,
        color: '#171411',
        marginTop: 2,
    },
    p4StatusBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    p4PendingBadge: {
        backgroundColor: '#DFBD83',
    },
    p4DoneBadge: {
        backgroundColor: '#DCE6DE',
    },
    p4StatusText: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#171411',
    },
    p4Message: {
        fontSize: 13,
        color: '#2B241E',
        lineHeight: 19,
    },
    p4Date: {
        fontSize: 11,
        color: '#766B62',
    },
    p4NoteBox: {
        backgroundColor: '#FAF5EE',
        borderRadius: 10,
        padding: 10,
        borderLeftWidth: 3,
        borderLeftColor: '#A78350',
    },
    p4NoteLabel: {
        fontSize: 10.5,
        fontWeight: '700',
        color: '#8A6A4A',
    },
    p4NoteText: {
        fontSize: 12,
        color: '#2B241E',
        marginTop: 2,
    },
    p4ReplyRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 4,
    },
    p4ReplyInput: {
        flex: 1,
        minWidth: 200,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DDD0BF',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontSize: 12.5,
        color: '#171411',
    },
    p4AckBtn: {
        backgroundColor: '#171411',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        justifyContent: 'center',
    },
    p4AckBtnText: {
        color: '#DFBD83',
        fontSize: 12,
        fontWeight: '700',
    },
});
