// ==============================================================================
// ATELIER DIGITAL — COMPONENTE: BANDEJA DE SOLICITUDES PENDIENTES (M01 + M09)
// Archivo: src/components/clients/PendingRegistrationsInbox.tsx
// ==============================================================================
// Permite a Diseñadora y Administrador revisar cuentas auto-registradas en la
// landing (/register), verificar sus datos y consentimientos Ley 1581, crear su
// ficha en M01 o vincularlas a una clienta existente para activar M09, o
// archivarlas manteniendo el bloqueo Zero Trust.
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import type { Client } from '../../services/clientService';
import {
    approveRegistrationCreateClient,
    approveRegistrationLinkExisting,
    fetchRegistrationReviews,
    RegistrationReviewCounts,
    RegistrationReviewItem,
    RegistrationReviewStatus,
    rejectRegistrationRequest,
    restoreRegistrationRequest,
} from '../../services/registrationReviewService';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';

export interface PendingRegistrationsInboxProps {
    clients: Client[];
    onClientsChanged: () => void;
    onOpenClientDossier: (clientId: string) => void;
    onPendingCountChange?: (count: number) => void;
}

function getInitials(name?: string | null): string {
    const clean = (name || '').trim();
    if (!clean) return 'CL';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatDateEs(iso?: string | null): string {
    if (!iso) return '—';
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    try {
        return dt.toLocaleString('es-CO', {
            timeZone: 'America/Bogota',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        });
    } catch {
        return iso.slice(0, 16);
    }
}

export const PendingRegistrationsInbox: React.FC<PendingRegistrationsInboxProps> = ({
    clients,
    onClientsChanged,
    onOpenClientDossier,
    onPendingCountChange,
}) => {
    const { width } = useWindowDimensions();
    const isNarrow = width < 720;

    const [items, setItems] = useState<RegistrationReviewItem[]>([]);
    const [counts, setCounts] = useState<RegistrationReviewCounts>({
        pending: 0,
        approved: 0,
        rejected: 0,
    });
    const [loading, setLoading] = useState<boolean>(true);
    const [submitting, setSubmitting] = useState<boolean>(false);
    const [statusFilter, setStatusFilter] = useState<RegistrationReviewStatus>('pending');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [sendWelcomeEmail, setSendWelcomeEmail] = useState<boolean>(true);
    const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Modales de acción
    const [createTarget, setCreateTarget] = useState<RegistrationReviewItem | null>(null);
    const [createFullName, setCreateFullName] = useState<string>('');
    const [createPhone, setCreatePhone] = useState<string>('');
    const [createCity, setCreateCity] = useState<string>('');
    const [createNotes, setCreateNotes] = useState<string>('');

    const [linkTarget, setLinkTarget] = useState<RegistrationReviewItem | null>(null);
    const [linkSearch, setLinkSearch] = useState<string>('');
    const [selectedClientId, setSelectedClientId] = useState<string>('');
    const [linkNotes, setLinkNotes] = useState<string>('');

    const [rejectTarget, setRejectTarget] = useState<RegistrationReviewItem | null>(null);
    const [rejectReason, setRejectReason] = useState<string>('');

    const reloadList = useCallback(async () => {
        setLoading(true);
        const res = await fetchRegistrationReviews();
        if (!res.success) {
            setBanner({
                type: 'error',
                text: res.error || 'No fue posible cargar las solicitudes.',
            });
            setLoading(false);
            return;
        }
        setItems(res.items);
        setCounts(res.counts);
        onPendingCountChange?.(res.counts.pending);
        setLoading(false);
    }, [onPendingCountChange]);

    useEffect(() => {
        let active = true;
        fetchRegistrationReviews().then((res) => {
            if (!active) return;
            if (!res.success) {
                setBanner({
                    type: 'error',
                    text: res.error || 'No fue posible cargar las solicitudes.',
                });
                setLoading(false);
                return;
            }
            setItems(res.items);
            setCounts(res.counts);
            onPendingCountChange?.(res.counts.pending);
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [onPendingCountChange]);

    const filteredItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return items.filter((item) => {
            if (item.status !== statusFilter) return false;
            if (!q) return true;
            return (
                item.full_name.toLowerCase().includes(q) ||
                item.email.toLowerCase().includes(q) ||
                (item.phone_contact || '').toLowerCase().includes(q)
            );
        });
    }, [items, searchQuery, statusFilter]);

    const filteredClientsForPicker = useMemo(() => {
        const q = linkSearch.trim().toLowerCase();
        const matchingId = linkTarget?.matching_client?.id;
        const base = clients.filter((c) => {
            if (!q) return true;
            return (
                c.full_name.toLowerCase().includes(q) ||
                (c.email || '').toLowerCase().includes(q) ||
                (c.phone || '').toLowerCase().includes(q) ||
                (c.city || '').toLowerCase().includes(q)
            );
        });
        if (!matchingId) return base;
        return [...base].sort((a, b) => {
            if (a.id === matchingId) return -1;
            if (b.id === matchingId) return 1;
            return 0;
        });
    }, [clients, linkSearch, linkTarget?.matching_client?.id]);

    const openCreateModal = (item: RegistrationReviewItem) => {
        setCreateTarget(item);
        setCreateFullName(item.full_name || '');
        setCreatePhone(item.phone_contact || '');
        setCreateCity('');
        setCreateNotes('');
    };

    const openLinkModal = (item: RegistrationReviewItem) => {
        setLinkTarget(item);
        setLinkSearch('');
        setSelectedClientId(item.matching_client?.id || '');
        setLinkNotes('');
    };

    const openRejectModal = (item: RegistrationReviewItem) => {
        setRejectTarget(item);
        setRejectReason('');
    };

    const handleConfirmCreateAndApprove = async () => {
        if (!createTarget) return;
        if (!createFullName.trim()) {
            setBanner({ type: 'error', text: 'El nombre completo de la clienta es obligatorio.' });
            return;
        }
        setSubmitting(true);
        const res = await approveRegistrationCreateClient({
            authUserId: createTarget.auth_user_id,
            fullName: createFullName,
            phone: createPhone,
            city: createCity,
            sendWelcomeEmail,
            reviewNotes: createNotes,
        });
        setSubmitting(false);

        if (!res.success) {
            setBanner({
                type: 'error',
                text: res.error || 'No fue posible crear la ficha y habilitar el acceso.',
            });
            return;
        }

        const welcomeWarning =
            sendWelcomeEmail && res.welcome_email_sent === false && res.welcome_email_error
                ? ` (Aviso correo: ${res.welcome_email_error})`
                : '';

        setBanner({
            type: 'success',
            text: `${res.message || 'Ficha creada y acceso al Portal M09 activado.'}${welcomeWarning}`,
        });
        setCreateTarget(null);
        onClientsChanged();
        await reloadList();
    };

    const handleConfirmLinkExisting = async () => {
        if (!linkTarget || !selectedClientId) {
            setBanner({ type: 'error', text: 'Selecciona una ficha de clienta para vincular.' });
            return;
        }
        setSubmitting(true);
        const res = await approveRegistrationLinkExisting({
            authUserId: linkTarget.auth_user_id,
            clientId: selectedClientId,
            sendWelcomeEmail,
            reviewNotes: linkNotes,
        });
        setSubmitting(false);

        if (!res.success) {
            setBanner({
                type: 'error',
                text: res.error || 'No fue posible vincular y habilitar el acceso.',
            });
            return;
        }

        const welcomeWarning =
            sendWelcomeEmail && res.welcome_email_sent === false && res.welcome_email_error
                ? ` (Aviso correo: ${res.welcome_email_error})`
                : '';

        setBanner({
            type: 'success',
            text: `${res.message || 'Cuenta vinculada y acceso M09 activado.'}${welcomeWarning}`,
        });
        setLinkTarget(null);
        onClientsChanged();
        await reloadList();
    };

    const handleConfirmReject = async () => {
        if (!rejectTarget) return;
        setSubmitting(true);
        const res = await rejectRegistrationRequest({
            authUserId: rejectTarget.auth_user_id,
            reviewNotes: rejectReason || 'Solicitud archivada desde bandeja de revisión.',
        });
        setSubmitting(false);

        if (!res.success) {
            setBanner({
                type: 'error',
                text: res.error || 'No se pudo archivar la solicitud.',
            });
            return;
        }

        setBanner({
            type: 'success',
            text: res.message || 'Solicitud archivada. El acceso sigue bloqueado.',
        });
        setRejectTarget(null);
        await reloadList();
    };

    const handleRestore = async (item: RegistrationReviewItem) => {
        setSubmitting(true);
        const res = await restoreRegistrationRequest({ authUserId: item.auth_user_id });
        setSubmitting(false);

        if (!res.success) {
            setBanner({
                type: 'error',
                text: res.error || 'No se pudo restaurar la solicitud.',
            });
            return;
        }

        setBanner({
            type: 'success',
            text: res.message || 'Solicitud restaurada a pendientes.',
        });
        await reloadList();
    };

    return (
        <View style={inboxStyles.wrapper}>
            {/* Encabezado informativo Zero Trust */}
            <View style={inboxStyles.infoCard}>
                <View style={inboxStyles.infoHeaderRow}>
                    <View style={{ flex: 1, minWidth: 200 }}>
                        <Text style={inboxStyles.eyebrow}>
                            SEGURIDAD M09 ZERO TRUST · APROBACIÓN PREVIA
                        </Text>
                        <Text style={inboxStyles.title}>
                            Solicitudes de Ingreso desde la Landing
                        </Text>
                        <Text style={inboxStyles.subtitle}>
                            Toda persona que se registra en la web queda bloqueada hasta que
                            Katherine Carroll o Administración la vincule a M01 y habilite su
                            Portal M09.
                        </Text>
                    </View>

                    <TouchableOpacity
                        onPress={() => void reloadList()}
                        style={inboxStyles.refreshBtn}
                        activeOpacity={0.85}
                        disabled={loading || submitting}
                    >
                        <Text style={inboxStyles.refreshBtnText}>↻ Actualizar</Text>
                    </TouchableOpacity>
                </View>

                {/* Switcher de bienvenida por correo */}
                <TouchableOpacity
                    onPress={() => setSendWelcomeEmail((prev) => !prev)}
                    activeOpacity={0.85}
                    style={inboxStyles.welcomeToggleRow}
                >
                    <View
                        style={[
                            inboxStyles.checkbox,
                            sendWelcomeEmail && inboxStyles.checkboxChecked,
                        ]}
                    >
                        {sendWelcomeEmail ? (
                            <Text style={inboxStyles.checkboxTick}>✓</Text>
                        ) : null}
                    </View>
                    <Text style={inboxStyles.welcomeToggleText}>
                        Enviar correo automático de bienvenida (SMTP Zimbra) a la clienta al aprobar
                        su ingreso
                    </Text>
                </TouchableOpacity>
            </View>

            {/* Banners */}
            {banner ? (
                <View
                    style={
                        banner.type === 'error'
                            ? inboxStyles.bannerError
                            : inboxStyles.bannerSuccess
                    }
                >
                    <Text
                        style={
                            banner.type === 'error'
                                ? inboxStyles.bannerErrorText
                                : inboxStyles.bannerSuccessText
                        }
                    >
                        {banner.text}
                    </Text>
                    <TouchableOpacity onPress={() => setBanner(null)}>
                        <Text style={inboxStyles.dismissText}>✕</Text>
                    </TouchableOpacity>
                </View>
            ) : null}

            {/* Filtros de estado y buscador */}
            <View style={inboxStyles.controlsCard}>
                <View style={inboxStyles.tabsRow}>
                    {(
                        [
                            { id: 'pending', label: 'Pendientes', count: counts.pending },
                            { id: 'approved', label: 'Aprobadas', count: counts.approved },
                            { id: 'rejected', label: 'Archivadas', count: counts.rejected },
                        ] as const
                    ).map((tab) => {
                        const active = statusFilter === tab.id;
                        return (
                            <TouchableOpacity
                                key={tab.id}
                                onPress={() => setStatusFilter(tab.id)}
                                style={[inboxStyles.tabChip, active && inboxStyles.tabChipActive]}
                                activeOpacity={0.85}
                            >
                                <Text
                                    style={[
                                        inboxStyles.tabChipText,
                                        active && inboxStyles.tabChipTextActive,
                                    ]}
                                >
                                    {tab.label} ({tab.count})
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Buscar por nombre, correo o teléfono..."
                    placeholderTextColor="#8C827A"
                    autoCapitalize="none"
                    style={inboxStyles.searchInput}
                />
            </View>

            {/* Listado */}
            {loading ? (
                <View style={inboxStyles.centerBox}>
                    <ActivityIndicator size="large" color={colors.champagneGold} />
                    <Text style={inboxStyles.centerText}>
                        Consultando registros de ingreso...
                    </Text>
                </View>
            ) : filteredItems.length === 0 ? (
                <View style={inboxStyles.emptyCard}>
                    <Text style={inboxStyles.emptyTitle}>
                        {statusFilter === 'pending'
                            ? 'Sin solicitudes pendientes de aprobación'
                            : statusFilter === 'approved'
                              ? 'Aún no hay solicitudes aprobadas desde esta bandeja'
                              : 'No hay solicitudes archivadas'}
                    </Text>
                    <Text style={inboxStyles.emptySubtitle}>
                        {statusFilter === 'pending'
                            ? 'Cuando una nueva persona cree cuenta en la landing pública aparecerá aquí y recibirás un aviso por correo.'
                            : 'Puedes cambiar de pestaña arriba para consultar el historial.'}
                    </Text>
                </View>
            ) : (
                <View style={inboxStyles.cardsList}>
                    {filteredItems.map((item) => (
                        <View key={item.auth_user_id} style={inboxStyles.card}>
                            <View
                                style={[
                                    inboxStyles.cardTopRow,
                                    isNarrow && { flexDirection: 'column', alignItems: 'flex-start' },
                                ]}
                            >
                                <View style={inboxStyles.identityRow}>
                                    <View style={inboxStyles.avatarCircle}>
                                        <Text style={inboxStyles.avatarText}>
                                            {getInitials(item.full_name)}
                                        </Text>
                                    </View>
                                    <View style={{ flex: 1, minWidth: 0 }}>
                                        <Text style={inboxStyles.personName}>
                                            {item.full_name}
                                        </Text>
                                        <Text style={inboxStyles.personMeta}>
                                            ✉ {item.email}
                                        </Text>
                                        <Text style={inboxStyles.personMeta}>
                                            📱 {item.phone_contact || 'Sin teléfono'} · Registro:{' '}
                                            {formatDateEs(item.created_at)}
                                        </Text>
                                    </View>
                                </View>

                                <View style={inboxStyles.badgesWrap}>
                                    <View
                                        style={[
                                            inboxStyles.badge,
                                            item.email_confirmed_at
                                                ? inboxStyles.badgeGreen
                                                : inboxStyles.badgeAmber,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                inboxStyles.badgeText,
                                                item.email_confirmed_at
                                                    ? inboxStyles.badgeTextGreen
                                                    : inboxStyles.badgeTextAmber,
                                            ]}
                                        >
                                            {item.email_confirmed_at
                                                ? '✓ Correo confirmado'
                                                : '⏳ Falta confirmar correo'}
                                        </Text>
                                    </View>
                                    {item.has_required_consents ? (
                                        <View style={[inboxStyles.badge, inboxStyles.badgeNeutral]}>
                                            <Text style={inboxStyles.badgeTextNeutral}>
                                                ✓ Ley 1581 +18
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                            </View>

                            {/* Coincidencia automática con M01 */}
                            {item.status === 'pending' && item.matching_client ? (
                                <View style={inboxStyles.matchBanner}>
                                    <Text style={inboxStyles.matchBannerText}>
                                        ✦ Coincidencia detectada en M01: ya existe ficha para{' '}
                                        <Text style={{ fontWeight: '700' }}>
                                            {item.matching_client.full_name}
                                        </Text>{' '}
                                        ({item.matching_client.email}). Recomendado: vincular a esa
                                        ficha.
                                    </Text>
                                </View>
                            ) : null}

                            {item.review_notes ? (
                                <Text style={inboxStyles.notesLine}>
                                    Nota de revisión: {item.review_notes}
                                </Text>
                            ) : null}

                            {/* Acciones según estado */}
                            <View style={inboxStyles.actionsRow}>
                                {item.status === 'pending' ? (
                                    <>
                                        {item.matching_client ? (
                                            <TouchableOpacity
                                                onPress={() => openLinkModal(item)}
                                                style={inboxStyles.goldBtn}
                                                activeOpacity={0.85}
                                                disabled={submitting}
                                            >
                                                <Text style={inboxStyles.goldBtnText}>
                                                    🔗 Vincular a {item.matching_client.full_name}
                                                </Text>
                                            </TouchableOpacity>
                                        ) : null}

                                        <TouchableOpacity
                                            onPress={() => openCreateModal(item)}
                                            style={inboxStyles.darkBtn}
                                            activeOpacity={0.85}
                                            disabled={submitting}
                                        >
                                            <Text style={inboxStyles.darkBtnText}>
                                                ✓ Crear Ficha M01 y Aprobar
                                            </Text>
                                        </TouchableOpacity>

                                        {!item.matching_client ? (
                                            <TouchableOpacity
                                                onPress={() => openLinkModal(item)}
                                                style={inboxStyles.secondaryBtn}
                                                activeOpacity={0.85}
                                                disabled={submitting}
                                            >
                                                <Text style={inboxStyles.secondaryBtnText}>
                                                    🔗 Vincular a Clienta Existente
                                                </Text>
                                            </TouchableOpacity>
                                        ) : null}

                                        <TouchableOpacity
                                            onPress={() => openRejectModal(item)}
                                            style={inboxStyles.dangerOutlineBtn}
                                            activeOpacity={0.85}
                                            disabled={submitting}
                                        >
                                            <Text style={inboxStyles.dangerOutlineBtnText}>
                                                ✕ Archivar / Rechazar
                                            </Text>
                                        </TouchableOpacity>
                                    </>
                                ) : null}

                                {item.status === 'approved' && item.linked_client_id ? (
                                    <TouchableOpacity
                                        onPress={() => onOpenClientDossier(item.linked_client_id!)}
                                        style={inboxStyles.darkBtn}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={inboxStyles.darkBtnText}>
                                            Abrir Expediente & Portal M09 (
                                            {item.linked_client_name || 'Ver Ficha'}) →
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}

                                {item.status === 'rejected' ? (
                                    <TouchableOpacity
                                        onPress={() => void handleRestore(item)}
                                        style={inboxStyles.secondaryBtn}
                                        activeOpacity={0.85}
                                        disabled={submitting}
                                    >
                                        <Text style={inboxStyles.secondaryBtnText}>
                                            ↺ Restaurar a Pendientes
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        </View>
                    ))}
                </View>
            )}

            {/* Modal: Crear Ficha M01 y Aprobar */}
            <Modal
                visible={Boolean(createTarget)}
                transparent
                animationType="fade"
                onRequestClose={() => setCreateTarget(null)}
            >
                <View style={inboxStyles.modalOverlay}>
                    <View style={inboxStyles.modalCard}>
                        <View style={inboxStyles.modalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={inboxStyles.eyebrow}>
                                    ALTA EN M01 + ACTIVACIÓN PORTAL M09
                                </Text>
                                <Text style={inboxStyles.modalTitle}>
                                    Crear Ficha y Aprobar Ingreso
                                </Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setCreateTarget(null)}
                                style={inboxStyles.refreshBtn}
                            >
                                <Text style={inboxStyles.refreshBtnText}>✕ Cerrar</Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView contentContainerStyle={inboxStyles.modalBody}>
                            <Text style={inboxStyles.personMeta}>
                                Cuenta vinculada: {createTarget?.email}
                            </Text>

                            <View>
                                <Text style={inboxStyles.fieldLabel}>Nombre completo en M01</Text>
                                <TextInput
                                    value={createFullName}
                                    onChangeText={setCreateFullName}
                                    style={inboxStyles.input}
                                />
                            </View>

                            <View>
                                <Text style={inboxStyles.fieldLabel}>Teléfono / WhatsApp</Text>
                                <TextInput
                                    value={createPhone}
                                    onChangeText={setCreatePhone}
                                    placeholder="+57 300 000 0000"
                                    style={inboxStyles.input}
                                />
                            </View>

                            <View>
                                <Text style={inboxStyles.fieldLabel}>Ciudad (opcional)</Text>
                                <TextInput
                                    value={createCity}
                                    onChangeText={setCreateCity}
                                    placeholder="Bogotá / Medellín / Cartagena..."
                                    style={inboxStyles.input}
                                />
                            </View>

                            <View>
                                <Text style={inboxStyles.fieldLabel}>Nota interna (opcional)</Text>
                                <TextInput
                                    value={createNotes}
                                    onChangeText={setCreateNotes}
                                    placeholder="Ej. Vestido de gala diciembre"
                                    style={inboxStyles.input}
                                />
                            </View>
                        </ScrollView>

                        <View style={inboxStyles.modalFooter}>
                            <TouchableOpacity
                                onPress={() => setCreateTarget(null)}
                                style={inboxStyles.secondaryBtn}
                                disabled={submitting}
                            >
                                <Text style={inboxStyles.secondaryBtnText}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => void handleConfirmCreateAndApprove()}
                                style={inboxStyles.darkBtn}
                                disabled={submitting}
                            >
                                <Text style={inboxStyles.darkBtnText}>
                                    {submitting ? 'Procesando...' : '✓ Crear Ficha y Activar Portal'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Modal: Vincular a Clienta Existente */}
            <Modal
                visible={Boolean(linkTarget)}
                transparent
                animationType="fade"
                onRequestClose={() => setLinkTarget(null)}
            >
                <View style={inboxStyles.modalOverlay}>
                    <View style={inboxStyles.modalCard}>
                        <View style={inboxStyles.modalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={inboxStyles.eyebrow}>
                                    VINCULACIÓN M01 + ACTIVACIÓN M09
                                </Text>
                                <Text style={inboxStyles.modalTitle}>
                                    Vincular a Clienta Existente
                                </Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setLinkTarget(null)}
                                style={inboxStyles.refreshBtn}
                            >
                                <Text style={inboxStyles.refreshBtnText}>✕ Cerrar</Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView contentContainerStyle={inboxStyles.modalBody}>
                            <Text style={inboxStyles.personMeta}>
                                Cuenta solicitante: {linkTarget?.full_name} ({linkTarget?.email})
                            </Text>

                            <TextInput
                                value={linkSearch}
                                onChangeText={setLinkSearch}
                                placeholder="Buscar ficha en directorio M01..."
                                autoCapitalize="none"
                                style={inboxStyles.input}
                            />

                            <View style={{ maxHeight: 240, borderWidth: 1, borderColor: colors.sand, borderRadius: 10 }}>
                                <ScrollView nestedScrollEnabled>
                                    {filteredClientsForPicker.map((c) => {
                                        const selected = selectedClientId === c.id;
                                        const isAutoMatch = linkTarget?.matching_client?.id === c.id;
                                        return (
                                            <TouchableOpacity
                                                key={c.id}
                                                onPress={() => setSelectedClientId(c.id)}
                                                style={[
                                                    inboxStyles.pickerRow,
                                                    selected && inboxStyles.pickerRowSelected,
                                                ]}
                                            >
                                                <View style={{ flex: 1 }}>
                                                    <Text
                                                        style={[
                                                            inboxStyles.pickerName,
                                                            selected && { color: '#F8F2E9' },
                                                        ]}
                                                    >
                                                        {c.full_name}
                                                        {isAutoMatch ? '  ✦ Coincidencia correo' : ''}
                                                    </Text>
                                                    <Text
                                                        style={[
                                                            inboxStyles.pickerSub,
                                                            selected && { color: '#E6D9C8' },
                                                        ]}
                                                    >
                                                        {c.email || 'Sin correo'} · {c.phone || 'Sin teléfono'}
                                                    </Text>
                                                </View>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            </View>

                            <View>
                                <Text style={inboxStyles.fieldLabel}>Nota interna (opcional)</Text>
                                <TextInput
                                    value={linkNotes}
                                    onChangeText={setLinkNotes}
                                    placeholder="Ej. Validado por Katherine Carroll"
                                    style={inboxStyles.input}
                                />
                            </View>
                        </ScrollView>

                        <View style={inboxStyles.modalFooter}>
                            <TouchableOpacity
                                onPress={() => setLinkTarget(null)}
                                style={inboxStyles.secondaryBtn}
                                disabled={submitting}
                            >
                                <Text style={inboxStyles.secondaryBtnText}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => void handleConfirmLinkExisting()}
                                style={[
                                    inboxStyles.darkBtn,
                                    (!selectedClientId || submitting) && { opacity: 0.55 },
                                ]}
                                disabled={!selectedClientId || submitting}
                            >
                                <Text style={inboxStyles.darkBtnText}>
                                    {submitting ? 'Vinculando...' : '🔗 Vincular y Activar Portal'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Modal: Archivar / Rechazar */}
            <Modal
                visible={Boolean(rejectTarget)}
                transparent
                animationType="fade"
                onRequestClose={() => setRejectTarget(null)}
            >
                <View style={inboxStyles.modalOverlay}>
                    <View style={inboxStyles.modalCard}>
                        <View style={inboxStyles.modalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={inboxStyles.eyebrow}>BLOQUEO M09 ZERO TRUST</Text>
                                <Text style={inboxStyles.modalTitle}>Archivar Solicitud</Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setRejectTarget(null)}
                                style={inboxStyles.refreshBtn}
                            >
                                <Text style={inboxStyles.refreshBtnText}>✕ Cerrar</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={inboxStyles.modalBody}>
                            <Text style={inboxStyles.personMeta}>
                                Cuenta: {rejectTarget?.full_name} ({rejectTarget?.email}). Permanecerá
                                sin acceso al portal y podrás restaurarla más adelante si es necesario.
                            </Text>
                            <View>
                                <Text style={inboxStyles.fieldLabel}>Motivo (opcional)</Text>
                                <TextInput
                                    value={rejectReason}
                                    onChangeText={setRejectReason}
                                    placeholder="Ej. Persona externa sin encargo activo"
                                    style={inboxStyles.input}
                                />
                            </View>
                        </View>

                        <View style={inboxStyles.modalFooter}>
                            <TouchableOpacity
                                onPress={() => setRejectTarget(null)}
                                style={inboxStyles.secondaryBtn}
                                disabled={submitting}
                            >
                                <Text style={inboxStyles.secondaryBtnText}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => void handleConfirmReject()}
                                style={inboxStyles.dangerBtn}
                                disabled={submitting}
                            >
                                <Text style={inboxStyles.darkBtnText}>
                                    {submitting ? 'Archivando...' : '✕ Confirmar Archivo'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
};

const inboxStyles = StyleSheet.create({
    wrapper: {
        gap: 14,
    },
    infoCard: {
        backgroundColor: '#171411',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.4)',
        padding: 18,
        gap: 12,
    },
    infoHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 12,
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        color: '#A78350',
        fontFamily: typography.sans,
        marginBottom: 4,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.serif,
    },
    subtitle: {
        fontSize: 13,
        color: '#D7C7B2',
        marginTop: 4,
        lineHeight: 19,
        fontFamily: typography.sans,
    },
    refreshBtn: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(230, 217, 200, 0.35)',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    refreshBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.sans,
    },
    welcomeToggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 10,
        borderRadius: 10,
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.3)',
    },
    checkbox: {
        width: 20,
        height: 20,
        borderRadius: 5,
        borderWidth: 1.5,
        borderColor: '#A78350',
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxChecked: {
        backgroundColor: '#A78350',
    },
    checkboxTick: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
    },
    welcomeToggleText: {
        flex: 1,
        fontSize: 12,
        color: '#F8F2E9',
        fontFamily: typography.sans,
    },
    bannerSuccess: {
        backgroundColor: '#EAF5EC',
        borderWidth: 1,
        borderColor: '#A7D3B0',
        borderRadius: 10,
        padding: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    bannerSuccessText: {
        flex: 1,
        fontSize: 13,
        color: '#255B34',
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    bannerError: {
        backgroundColor: '#FDF1F1',
        borderWidth: 1,
        borderColor: '#E5B2B2',
        borderRadius: 10,
        padding: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    bannerErrorText: {
        flex: 1,
        fontSize: 13,
        color: '#8E2A2A',
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    dismissText: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textSecondary,
        paddingHorizontal: 4,
    },
    controlsCard: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 14,
        gap: 12,
    },
    tabsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    tabChip: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: colors.ivoryWarm,
    },
    tabChipActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.atelierBlack,
    },
    tabChipText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    tabChipTextActive: {
        color: '#F8F2E9',
    },
    searchInput: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    centerBox: {
        padding: 36,
        alignItems: 'center',
        gap: 10,
    },
    centerText: {
        fontSize: 13,
        color: colors.textSecondary,
        fontFamily: typography.sans,
    },
    emptyCard: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 28,
        alignItems: 'center',
        gap: 6,
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.atelierBlack,
        textAlign: 'center',
        fontFamily: typography.serif,
    },
    emptySubtitle: {
        fontSize: 13,
        color: colors.textSecondary,
        textAlign: 'center',
        maxWidth: 480,
        lineHeight: 19,
        fontFamily: typography.sans,
    },
    cardsList: {
        gap: 12,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 16,
        gap: 12,
    },
    cardTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
    },
    identityRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
        minWidth: 0,
    },
    avatarCircle: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#A78350',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.sans,
    },
    personName: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.atelierBlack,
        fontFamily: typography.serif,
    },
    personMeta: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 2,
        fontFamily: typography.sans,
    },
    badgesWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    badge: {
        paddingVertical: 4,
        paddingHorizontal: 10,
        borderRadius: 999,
        borderWidth: 1,
    },
    badgeGreen: {
        backgroundColor: '#EEF7F0',
        borderColor: '#BCE0C5',
    },
    badgeTextGreen: {
        color: '#2A633A',
    },
    badgeAmber: {
        backgroundColor: '#FFF7E6',
        borderColor: '#F0D395',
    },
    badgeTextAmber: {
        color: '#9C680D',
    },
    badgeNeutral: {
        backgroundColor: colors.ivoryWarm,
        borderColor: colors.sand,
    },
    badgeText: {
        fontSize: 11,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    badgeTextNeutral: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.bronze,
        fontFamily: typography.sans,
    },
    matchBanner: {
        backgroundColor: '#FBF7EF',
        borderWidth: 1,
        borderColor: '#A78350',
        borderRadius: 8,
        padding: 10,
    },
    matchBannerText: {
        fontSize: 12,
        color: '#5C4426',
        fontFamily: typography.sans,
    },
    notesLine: {
        fontSize: 12,
        color: colors.textSecondary,
        fontStyle: 'italic',
        fontFamily: typography.sans,
    },
    actionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    goldBtn: {
        backgroundColor: '#A78350',
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: 8,
    },
    goldBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.sans,
    },
    darkBtn: {
        backgroundColor: '#171411',
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: 8,
    },
    darkBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.sans,
    },
    secondaryBtn: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: 8,
    },
    secondaryBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    dangerOutlineBtn: {
        backgroundColor: '#FDF4F4',
        borderWidth: 1,
        borderColor: '#E8C5C5',
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: 8,
    },
    dangerOutlineBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#9E3B3B',
        fontFamily: typography.sans,
    },
    dangerBtn: {
        backgroundColor: '#9E3B3B',
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: 8,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.6)',
        justifyContent: 'center',
        padding: 16,
    },
    modalCard: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.sand,
        maxWidth: 620,
        width: '100%',
        maxHeight: '90%',
        alignSelf: 'center',
        overflow: 'hidden',
    },
    modalHeader: {
        backgroundColor: '#171411',
        paddingHorizontal: 18,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(167, 131, 80, 0.35)',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#F8F2E9',
        fontFamily: typography.serif,
    },
    modalBody: {
        padding: 18,
        gap: 12,
    },
    fieldLabel: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.7,
        color: colors.textSecondary,
        textTransform: 'uppercase',
        marginBottom: 4,
        fontFamily: typography.sans,
    },
    input: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    pickerRow: {
        padding: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.sand,
        backgroundColor: colors.surface,
    },
    pickerRowSelected: {
        backgroundColor: '#171411',
    },
    pickerName: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.atelierBlack,
        fontFamily: typography.sans,
    },
    pickerSub: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 2,
        fontFamily: typography.sans,
    },
    modalFooter: {
        paddingHorizontal: 18,
        paddingVertical: 14,
        borderTopWidth: 1,
        borderTopColor: colors.sand,
        flexDirection: 'row',
        justifyContent: 'flex-end',
        flexWrap: 'wrap',
        gap: 10,
        backgroundColor: colors.surface,
    },
});
