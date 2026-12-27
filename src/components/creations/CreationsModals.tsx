// ==============================================================================
// ATELIER DIGITAL — SUBCOMPONENTE: MODALES DE CREACIONES
// Archivo: src/components/creations/CreationsModals.tsx
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    ImageBackground,
    Modal,
    Platform,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { GARMENT_PACKAGES } from '../../engine/pattern/catalog/garmentPackages';
import { colors } from '../../theme/colors';
import { Client } from '../../types/client';
import { Creation, CreationType } from '../../types/creation';
import { MeasurementSession } from '../../types/pattern/measurement';
import { GarmentType } from '../../types/pattern/pattern';
import { DEMOGRAPHIC_LABELS, MeasuredPerson } from '../../types/personGroup';
import { styles } from './creationsModuleStyles';
import { CREATION_EDITORIAL_IMAGES, DEFAULT_CREATION_IMAGE, TYPE_LABELS } from './creationsModel';
import { AtelierAiCopilotBar } from '../ai/AtelierAiCopilotBar';
import { generateCreationBrief } from '../../services/atelierAiCopilotService';
import {
    addDaysToLocalIso,
    CreationBriefAiProposal,
} from '../../utils/atelierAiCopilotHelpers';
export { TYPE_LABELS };

function addDaysIso(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function getInitials(name?: string | null): string {
    const clean = (name || '').trim();
    if (!clean) return 'AT';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return clean.slice(0, 2).toUpperCase();
}

export interface CreationsModalsProps {
    // Modal 1: Crear
    isCreateModalOpen: boolean;
    setIsCreateModalOpen: (open: boolean) => void;
    clients: Client[];
    formClientId: string;
    setFormClientId: (id: string) => void;
    loadingPersons: boolean;
    personsError: string | null;
    clientPersons: MeasuredPerson[];
    formPersonId: string | null;
    setFormPersonId: (id: string | null) => void;
    formName: string;
    setFormName: (val: string) => void;
    formCreationType: CreationType;
    setFormCreationType: (val: CreationType) => void;
    formOccasion: string;
    setFormOccasion: (val: string) => void;
    formTargetDate: string;
    setFormTargetDate: (val: string) => void;
    formGarmentType: GarmentType | '';
    setFormGarmentType: (val: GarmentType | '') => void;
    formDescription: string;
    setFormDescription: (val: string) => void;
    formNotes: string;
    setFormNotes: (val: string) => void;
    formPhotoPreviewUrl: string | null;
    uploadingPhoto: boolean;
    photoError: string | null;
    handlePickCreationPhoto: () => void;
    handleRemoveCreationPhoto: () => void;
    createModalError: string | null;
    formSubmitting: boolean;
    handleCreateCreation: () => void;

    // Modal 2: Editar
    isEditModalOpen: boolean;
    setIsEditModalOpen: (open: boolean) => void;
    handleSaveEdit: () => void;

    // Modal 3: Vincular Sesión
    isLinkSessionModalOpen: boolean;
    setIsLinkSessionModalOpen: (open: boolean) => void;
    selectedCreation: Creation | null;
    loadingSessions: boolean;
    clientSessions: MeasurementSession[];
    handleSelectSessionToLink: (sessionId: string) => void;
}

export const CreationsModals: React.FC<CreationsModalsProps> = ({
    isCreateModalOpen,
    setIsCreateModalOpen,
    clients,
    formClientId,
    setFormClientId,
    loadingPersons,
    personsError,
    clientPersons,
    formPersonId,
    setFormPersonId,
    formName,
    setFormName,
    formCreationType,
    setFormCreationType,
    formOccasion,
    setFormOccasion,
    formTargetDate,
    setFormTargetDate,
    formGarmentType,
    setFormGarmentType,
    formDescription,
    setFormDescription,
    formNotes,
    setFormNotes,
    formPhotoPreviewUrl,
    uploadingPhoto,
    photoError,
    handlePickCreationPhoto,
    handleRemoveCreationPhoto,
    createModalError,
    formSubmitting,
    handleCreateCreation,
    isEditModalOpen,
    setIsEditModalOpen,
    handleSaveEdit,
    isLinkSessionModalOpen,
    setIsLinkSessionModalOpen,
    selectedCreation,
    loadingSessions,
    clientSessions,
    handleSelectSessionToLink,
}) => {
    const { width: viewportWidth } = useWindowDimensions();
    const isWideModal = viewportWidth >= 760;

    const [clientSearch, setClientSearch] = useState('');
    const [showTestClientsInModal, setShowTestClientsInModal] = useState(false);
    const [clientPage, setClientPage] = useState(1);
    const [personSearch, setPersonSearch] = useState('');
    const [personPage, setPersonPage] = useState(1);
    const [aiBriefBusy, setAiBriefBusy] = useState(false);
    const [aiBriefError, setAiBriefError] = useState<string | null>(null);
    const [aiBriefProposal, setAiBriefProposal] = useState<CreationBriefAiProposal | null>(null);
    const [copiedWhatsapp, setCopiedWhatsapp] = useState(false);

    const CLIENT_MODAL_PAGE_SIZE = 8;
    const PERSON_MODAL_PAGE_SIZE = 8;

    const selectedClientObj = useMemo(
        () => clients.find((c) => c.id === formClientId) || null,
        [clients, formClientId]
    );
    const selectedPersonObj = useMemo(
        () => (formPersonId ? clientPersons.find((p) => p.id === formPersonId) || null : null),
        [clientPersons, formPersonId]
    );

    const livePreviewImageSource = useMemo(() => {
        if (formPhotoPreviewUrl) return { uri: formPhotoPreviewUrl };
        const garmentKey = (formGarmentType || 'bodice').toLowerCase();
        return CREATION_EDITORIAL_IMAGES[garmentKey] || CREATION_EDITORIAL_IMAGES.bodice || DEFAULT_CREATION_IMAGE;
    }, [formPhotoPreviewUrl, formGarmentType]);

    const selectedGarmentName = useMemo(() => {
        if (!formGarmentType) return 'Prenda base por definir';
        const pkg = (GARMENT_PACKAGES as Record<string, { name: string }>)[formGarmentType];
        return pkg?.name || formGarmentType;
    }, [formGarmentType]);

    const testClientRegex = /^\s*\[(E2E|PILOTO|TEST)/i;
    const testClientsCount = useMemo(
        () => clients.filter((c) => testClientRegex.test(c.full_name || '')).length,
        [clients]
    );
    const filteredClients = useMemo(() => {
        const q = clientSearch.trim().toLowerCase();
        return clients.filter((c) => {
            if (!showTestClientsInModal && testClientRegex.test(c.full_name || '') && c.id !== formClientId) {
                return false;
            }
            if (q && !(c.full_name || '').toLowerCase().includes(q)) return false;
            return true;
        });
    }, [clients, clientSearch, showTestClientsInModal, formClientId]);

    const totalClientPages = Math.max(1, Math.ceil(filteredClients.length / CLIENT_MODAL_PAGE_SIZE));
    const safeClientPage = Math.min(clientPage, totalClientPages);
    const pagedClients = useMemo(
        () =>
            filteredClients.slice(
                (safeClientPage - 1) * CLIENT_MODAL_PAGE_SIZE,
                safeClientPage * CLIENT_MODAL_PAGE_SIZE
            ),
        [filteredClients, safeClientPage]
    );

    const filteredPersons = useMemo(() => {
        const q = personSearch.trim().toLowerCase();
        if (!q) return clientPersons;
        return clientPersons.filter((p) => (p.full_name || '').toLowerCase().includes(q));
    }, [clientPersons, personSearch]);

    const totalPersonPages = Math.max(1, Math.ceil(filteredPersons.length / PERSON_MODAL_PAGE_SIZE));
    const safePersonPage = Math.min(personPage, totalPersonPages);
    const pagedPersons = useMemo(
        () =>
            filteredPersons.slice(
                (safePersonPage - 1) * PERSON_MODAL_PAGE_SIZE,
                safePersonPage * PERSON_MODAL_PAGE_SIZE
            ),
        [filteredPersons, safePersonPage]
    );

    const creationPersonId = selectedCreation?.person_id || null;
    const relevantSessions = useMemo(() => {
        if (creationPersonId) {
            const byPerson = clientSessions.filter((s) => s.person_id === creationPersonId);
            if (byPerson.length > 0) return byPerson;
        }
        return clientSessions;
    }, [clientSessions, creationPersonId]);

    return (
        <>
            {/* MODAL 1: CREAR NUEVA CREACIÓN */}
            <Modal
                visible={isCreateModalOpen}
                animationType="fade"
                transparent={true}
                onRequestClose={() => setIsCreateModalOpen(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.modalEyebrow}>✦ MÓDULO 03 · NUEVO ENCARGO</Text>
                                <Text style={styles.modalTitle}>Nueva Creación de Alta Costura</Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setIsCreateModalOpen(false)}
                                style={styles.modalCloseCircle}
                            >
                                <Text style={styles.modalCloseText}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView contentContainerStyle={styles.modalFormContent}>
                            {/* ZONA SUPERIOR 2 COLUMNAS: Selectores de Clienta/Destinatario (izq) + Tarjeta Visual del Encargo en vivo (der) */}
                            <View style={[styles.modalTopSplit, isWideModal && styles.modalTopSplitWide]}>
                                <View style={isWideModal ? styles.modalTopLeftCol : undefined}>
                                    {/* Selector de Clienta con buscador, filtro de pruebas, grilla adaptable y paginación */}
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 2, marginBottom: 8 }}>
                                        <Text style={[styles.formLabel, { marginTop: 0, marginBottom: 0 }]}>
                                            Clienta * (Obligatoria · {filteredClients.length})
                                        </Text>
                                        {testClientsCount > 0 && (
                                            <TouchableOpacity
                                                onPress={() => {
                                                    setShowTestClientsInModal((v) => !v);
                                                    setClientPage(1);
                                                }}
                                            >
                                                <Text style={{ fontSize: 11, color: '#8A6A4A', fontWeight: '700' }}>
                                                    {showTestClientsInModal ? 'Ocultar pruebas' : `Mostrar pruebas (${testClientsCount})`}
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                    {clients.length > 5 && (
                                        <TextInput
                                            style={[styles.formInput, { marginBottom: 10 }]}
                                            placeholder="Buscar clienta por nombre..."
                                            placeholderTextColor={colors.textMuted}
                                            value={clientSearch}
                                            onChangeText={(txt) => {
                                                setClientSearch(txt);
                                                setClientPage(1);
                                            }}
                                        />
                                    )}
                                    {pagedClients.length === 0 ? (
                                        <Text style={styles.personEmptyHint}>
                                            No se encontraron clientas que coincidan con &ldquo;{clientSearch.trim()}&rdquo;.
                                        </Text>
                                    ) : (
                                        <View style={styles.modalChipGrid}>
                                            {pagedClients.map((cli) => (
                                                <TouchableOpacity
                                                    key={cli.id}
                                                    style={[
                                                        styles.clientSelectChip,
                                                        formClientId === cli.id && styles.clientSelectChipActive,
                                                    ]}
                                                    onPress={() => {
                                                        setFormClientId(cli.id);
                                                        setPersonSearch('');
                                                        setPersonPage(1);
                                                    }}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.clientSelectChipText,
                                                            formClientId === cli.id && styles.clientSelectChipTextActive,
                                                        ]}
                                                    >
                                                        {cli.full_name}
                                                    </Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    )}
                                    {totalClientPages > 1 && (
                                        <View style={styles.modalPagerRow}>
                                            <TouchableOpacity
                                                style={[
                                                    styles.modalPagerBtn,
                                                    safeClientPage <= 1 && styles.modalPagerBtnDisabled,
                                                ]}
                                                disabled={safeClientPage <= 1}
                                                onPress={() => setClientPage((p) => Math.max(1, p - 1))}
                                            >
                                                <Text style={styles.modalPagerBtnText}>← Ant.</Text>
                                            </TouchableOpacity>
                                            <Text style={styles.modalPagerLabel}>
                                                Pág. {safeClientPage} de {totalClientPages} · {filteredClients.length} clientas
                                            </Text>
                                            <TouchableOpacity
                                                style={[
                                                    styles.modalPagerBtn,
                                                    safeClientPage >= totalClientPages && styles.modalPagerBtnDisabled,
                                                ]}
                                                disabled={safeClientPage >= totalClientPages}
                                                onPress={() => setClientPage((p) => Math.min(totalClientPages, p + 1))}
                                            >
                                                <Text style={styles.modalPagerBtnText}>Sig. →</Text>
                                            </TouchableOpacity>
                                        </View>
                                    )}

                                    {/* Selector opcional: ¿Para quién es la prenda? (Personas asociadas a la clienta) */}
                                    <View style={styles.personSelectorSection}>
                                        <Text style={[styles.formLabel, { marginTop: 0 }]}>
                                            ¿Para quién es la prenda? (Opcional{clientPersons.length > 0 ? ` · ${clientPersons.length} registrados` : ''})
                                        </Text>
                                        {clientPersons.length > 4 && (
                                            <TextInput
                                                style={[styles.formInput, { marginBottom: 10 }]}
                                                placeholder="Buscar alumno o integrante..."
                                                placeholderTextColor={colors.textMuted}
                                                value={personSearch}
                                                onChangeText={(txt) => {
                                                    setPersonSearch(txt);
                                                    setPersonPage(1);
                                                }}
                                            />
                                        )}
                                        {loadingPersons ? (
                                            <View style={styles.personLoadingRow}>
                                                <ActivityIndicator size="small" color={colors.champagneGold} />
                                                <Text style={styles.personLoadingText}>Cargando personas asociadas...</Text>
                                            </View>
                                        ) : personsError ? (
                                            <Text style={styles.personErrorText}>{personsError}</Text>
                                        ) : (
                                            <>
                                                <View style={styles.modalChipGrid}>
                                                    {/* Opción 1: Clienta Titular / Sin persona específica */}
                                                    <TouchableOpacity
                                                        style={[
                                                            styles.personSelectChip,
                                                            formPersonId === null && styles.personSelectChipActive,
                                                        ]}
                                                        onPress={() => setFormPersonId(null)}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.personSelectChipText,
                                                                formPersonId === null && styles.personSelectChipTextActive,
                                                            ]}
                                                        >
                                                            👤 Para la Clienta Titular
                                                        </Text>
                                                    </TouchableOpacity>

                                                    {/* Opción 2..N: Personas físicas registradas bajo esta clienta (paginadas) */}
                                                    {pagedPersons.map((p) => {
                                                        const isSelected = formPersonId === p.id;
                                                        const demoLabel = DEMOGRAPHIC_LABELS[p.demographic_category] || p.demographic_category;
                                                        return (
                                                            <TouchableOpacity
                                                                key={p.id}
                                                                style={[
                                                                    styles.personSelectChip,
                                                                    isSelected && styles.personSelectChipActive,
                                                                ]}
                                                                onPress={() => setFormPersonId(p.id)}
                                                            >
                                                                <Text
                                                                    style={[
                                                                        styles.personSelectChipText,
                                                                        isSelected && styles.personSelectChipTextActive,
                                                                    ]}
                                                                >
                                                                    {p.full_name} ({demoLabel})
                                                                </Text>
                                                            </TouchableOpacity>
                                                        );
                                                    })}
                                                </View>
                                                {totalPersonPages > 1 && (
                                                    <View style={styles.modalPagerRow}>
                                                        <TouchableOpacity
                                                            style={[
                                                                styles.modalPagerBtn,
                                                                safePersonPage <= 1 && styles.modalPagerBtnDisabled,
                                                            ]}
                                                            disabled={safePersonPage <= 1}
                                                            onPress={() => setPersonPage((p) => Math.max(1, p - 1))}
                                                        >
                                                            <Text style={styles.modalPagerBtnText}>← Ant.</Text>
                                                        </TouchableOpacity>
                                                        <Text style={styles.modalPagerLabel}>
                                                            Pág. {safePersonPage} de {totalPersonPages} · {filteredPersons.length} registrados
                                                        </Text>
                                                        <TouchableOpacity
                                                            style={[
                                                                styles.modalPagerBtn,
                                                                safePersonPage >= totalPersonPages && styles.modalPagerBtnDisabled,
                                                            ]}
                                                            disabled={safePersonPage >= totalPersonPages}
                                                            onPress={() => setPersonPage((p) => Math.min(totalPersonPages, p + 1))}
                                                        >
                                                            <Text style={styles.modalPagerBtnText}>Sig. →</Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                )}
                                            </>
                                        )}
                                        {!loadingPersons && clientPersons.length === 0 && !personsError && (
                                            <Text style={styles.personEmptyHint}>
                                                Sin personas adicionales registradas para esta clienta. Se asignará directamente a su perfil titular.
                                            </Text>
                                        )}
                                    </View>
                                </View>

                                {/* COLUMNA DERECHA: TARJETA VISUAL EN VIVO + CARGA DE FOTO / BOCETO */}
                                <View style={isWideModal ? styles.modalTopRightCol : undefined}>
                                    <View style={styles.previewCard}>
                                        <ImageBackground
                                            source={livePreviewImageSource}
                                            style={styles.previewHeroPhoto}
                                            imageStyle={styles.previewHeroPhotoImage}
                                            resizeMode="cover"
                                        >
                                            <View style={styles.previewHeroScrim}>
                                                <View style={styles.previewTopBadgesRow}>
                                                    <View
                                                        style={[
                                                            styles.previewSourceBadge,
                                                            Boolean(formPhotoPreviewUrl) && styles.previewSourceBadgeReal,
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.previewSourceBadgeText,
                                                                Boolean(formPhotoPreviewUrl) && styles.previewSourceBadgeTextReal,
                                                            ]}
                                                        >
                                                            {formPhotoPreviewUrl ? '📷 FOTO / BOCETO REAL' : '✦ REFERENCIA EDITORIAL'}
                                                        </Text>
                                                    </View>
                                                    <View style={styles.previewTypeBadge}>
                                                        <Text style={styles.previewTypeBadgeText}>
                                                            {TYPE_LABELS[formCreationType]}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <View style={styles.previewBottomTitleBox}>
                                                    <Text style={styles.previewCreationTitle} numberOfLines={2}>
                                                        {formName.trim() || 'Vista previa del encargo'}
                                                    </Text>
                                                    <Text style={styles.previewCreationGarment} numberOfLines={1}>
                                                        ✦ {selectedGarmentName}
                                                    </Text>
                                                </View>
                                            </View>
                                        </ImageBackground>

                                        {/* Barra Obsidian para subir / quitar fotografía o boceto */}
                                        <View style={styles.previewActionsBar}>
                                            <TouchableOpacity
                                                style={styles.previewUploadBtn}
                                                onPress={handlePickCreationPhoto}
                                                disabled={uploadingPhoto}
                                                activeOpacity={0.85}
                                            >
                                                {uploadingPhoto ? (
                                                    <ActivityIndicator size="small" color="#171411" />
                                                ) : (
                                                    <Text style={styles.previewUploadBtnText}>
                                                        {formPhotoPreviewUrl ? '📷 Cambiar foto / boceto' : '📷 Subir foto o boceto'}
                                                    </Text>
                                                )}
                                            </TouchableOpacity>
                                            {formPhotoPreviewUrl && (
                                                <TouchableOpacity
                                                    style={styles.previewRemoveBtn}
                                                    onPress={handleRemoveCreationPhoto}
                                                    disabled={uploadingPhoto}
                                                >
                                                    <Text style={styles.previewRemoveBtnText}>✕ Quitar</Text>
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                        {photoError && (
                                            <Text style={styles.previewErrorText}>⚠️ {photoError}</Text>
                                        )}

                                        {/* Mini-ficha de la Clienta y Destinatario en vivo */}
                                        <View style={styles.previewMetaBody}>
                                            <View style={styles.previewClientRow}>
                                                <View style={styles.previewAvatar}>
                                                    <Text style={styles.previewAvatarText}>
                                                        {getInitials(selectedClientObj?.full_name)}
                                                    </Text>
                                                </View>
                                                <View style={{ flex: 1, minWidth: 0 }}>
                                                    <Text style={styles.previewClientLabel}>CLIENTA SELECCIONADA</Text>
                                                    <Text style={styles.previewClientName} numberOfLines={1}>
                                                        {selectedClientObj?.full_name || 'Sin seleccionar'}
                                                    </Text>
                                                    {(selectedClientObj?.city || selectedClientObj?.phone) && (
                                                        <Text style={styles.previewClientSub} numberOfLines={1}>
                                                            {[selectedClientObj?.city, selectedClientObj?.phone].filter(Boolean).join(' · ')}
                                                        </Text>
                                                    )}
                                                </View>
                                            </View>

                                            <View style={styles.previewMetaPills}>
                                                <View style={styles.previewMetaPill}>
                                                    <Text style={styles.previewMetaPillText}>
                                                        {selectedPersonObj
                                                            ? `🎓 Para: ${selectedPersonObj.full_name} (${DEMOGRAPHIC_LABELS[selectedPersonObj.demographic_category] || selectedPersonObj.demographic_category})`
                                                            : '👤 Para: Clienta Titular'}
                                                    </Text>
                                                </View>
                                                <View style={styles.previewMetaPill}>
                                                    <Text style={styles.previewMetaPillText}>
                                                        📅 {formTargetDate.trim() || 'Sin fecha objetivo'}
                                                    </Text>
                                                </View>
                                                {formOccasion.trim().length > 0 && (
                                                    <View style={styles.previewMetaPill}>
                                                        <Text style={styles.previewMetaPillText}>
                                                            ✨ {formOccasion.trim()}
                                                        </Text>
                                                    </View>
                                                )}
                                            </View>
                                        </View>
                                    </View>
                                </View>
                            </View>

                            {/* COPILOTO IA M03 (Brief rápido -> Ficha Alta Costura + WhatsApp) */}
                            <AtelierAiCopilotBar
                                eyebrow="M03 · BRIEF DE ALTA COSTURA"
                                title="Dicta o resume la idea del encargo"
                                placeholder='Ej: "Vestido largo en seda esmeralda con drapeado asimétrico para gala en 6 semanas..."'
                                actionLabel="Generar ficha"
                                busy={aiBriefBusy}
                                errorText={aiBriefError}
                                onSubmit={async ({ text }) => {
                                    setAiBriefBusy(true);
                                    setAiBriefError(null);
                                    const res = await generateCreationBrief({ briefText: text });
                                    setAiBriefBusy(false);
                                    if (!res.ok || !res.data) {
                                        setAiBriefError(res.error || 'No se pudo generar la propuesta.');
                                        return;
                                    }
                                    setAiBriefProposal(res.data);
                                    setCopiedWhatsapp(false);
                                }}
                            >
                                {aiBriefProposal ? (
                                    <View
                                        style={{
                                            backgroundColor: '#241F1A',
                                            borderWidth: 1,
                                            borderColor: 'rgba(223, 189, 131, 0.45)',
                                            borderRadius: 8,
                                            padding: 10,
                                            gap: 6,
                                        }}
                                    >
                                        <Text style={{ color: '#DFBD83', fontSize: 11, fontWeight: '800' }}>
                                            PROPUESTA · {TYPE_LABELS[aiBriefProposal.creation_type] || aiBriefProposal.creation_type}
                                            {aiBriefProposal.garment_type ? ` · ${aiBriefProposal.garment_type}` : ''}
                                        </Text>
                                        <Text style={{ color: '#FAF6EE', fontSize: 13, fontWeight: '700' }}>
                                            {aiBriefProposal.name}
                                        </Text>
                                        {aiBriefProposal.description ? (
                                            <Text style={{ color: '#D8C9B0', fontSize: 11.5 }}>
                                                {aiBriefProposal.description}
                                            </Text>
                                        ) : null}
                                        {aiBriefProposal.whatsapp_draft ? (
                                            <Text style={{ color: '#E8DEC8', fontSize: 11.5, fontStyle: 'italic' }}>
                                                WhatsApp: “{aiBriefProposal.whatsapp_draft}”
                                            </Text>
                                        ) : null}
                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                                            <TouchableOpacity
                                                style={{
                                                    backgroundColor: '#DFBD83',
                                                    borderRadius: 6,
                                                    paddingHorizontal: 10,
                                                    paddingVertical: 6,
                                                }}
                                                onPress={() => {
                                                    if (aiBriefProposal.name) setFormName(aiBriefProposal.name);
                                                    setFormCreationType(aiBriefProposal.creation_type);
                                                    if (aiBriefProposal.occasion) setFormOccasion(aiBriefProposal.occasion);
                                                    if (aiBriefProposal.garment_type) {
                                                        setFormGarmentType(aiBriefProposal.garment_type as GarmentType);
                                                    }
                                                    if (aiBriefProposal.description) {
                                                        setFormDescription(aiBriefProposal.description);
                                                    }
                                                    if (aiBriefProposal.notes) setFormNotes(aiBriefProposal.notes);
                                                    if (aiBriefProposal.suggested_days && !formTargetDate.trim()) {
                                                        setFormTargetDate(addDaysToLocalIso(aiBriefProposal.suggested_days));
                                                    }
                                                    setAiBriefProposal(null);
                                                }}
                                            >
                                                <Text style={{ color: '#171411', fontSize: 11.5, fontWeight: '800' }}>
                                                    ✓ Aplicar a la ficha
                                                </Text>
                                            </TouchableOpacity>
                                            {aiBriefProposal.whatsapp_draft && typeof navigator !== 'undefined' && navigator.clipboard ? (
                                                <TouchableOpacity
                                                    style={{
                                                        borderWidth: 1,
                                                        borderColor: '#C8A870',
                                                        borderRadius: 6,
                                                        paddingHorizontal: 10,
                                                        paddingVertical: 6,
                                                    }}
                                                    onPress={() => {
                                                        void navigator.clipboard.writeText(aiBriefProposal.whatsapp_draft);
                                                        setCopiedWhatsapp(true);
                                                    }}
                                                >
                                                    <Text style={{ color: '#F3DFB6', fontSize: 11.5, fontWeight: '700' }}>
                                                        {copiedWhatsapp ? '✓ WhatsApp copiado' : 'Copiar mensaje WhatsApp'}
                                                    </Text>
                                                </TouchableOpacity>
                                            ) : null}
                                            <TouchableOpacity
                                                style={{ paddingHorizontal: 8, paddingVertical: 6 }}
                                                onPress={() => setAiBriefProposal(null)}
                                            >
                                                <Text style={{ color: '#D8B4B4', fontSize: 11.5, fontWeight: '700' }}>
                                                    Descartar
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                ) : null}
                            </AtelierAiCopilotBar>

                            {/* Nombre / Título de la creación */}
                            <Text style={styles.formLabel}>Nombre del Encargo / Creación *</Text>
                            <TextInput
                                style={styles.formInput}
                                placeholder="Ej: Vestido de Gala en Terciopelo y Seda"
                                placeholderTextColor={colors.textMuted}
                                value={formName}
                                onChangeText={setFormName}
                            />

                            {/* Tipo de Creación */}
                            <Text style={styles.formLabel}>Tipo de Creación</Text>
                            <View style={styles.formChipsRow}>
                                {(Object.keys(TYPE_LABELS) as CreationType[]).map((t) => (
                                    <TouchableOpacity
                                        key={t}
                                        style={[
                                            styles.typeChip,
                                            formCreationType === t && styles.typeChipActive,
                                        ]}
                                        onPress={() => setFormCreationType(t)}
                                    >
                                        <Text
                                            style={[
                                                styles.typeChipText,
                                                formCreationType === t && styles.typeChipTextActive,
                                            ]}
                                        >
                                            {TYPE_LABELS[t]}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* Ocasión y Fecha Objetivo */}
                            <View style={styles.formTwoCols}>
                                <View style={{ flex: 1, marginRight: 8 }}>
                                    <Text style={styles.formLabel}>Ocasión / Evento</Text>
                                    <TextInput
                                        style={styles.formInput}
                                        placeholder="Ej: Boda en Cartagena"
                                        placeholderTextColor={colors.textMuted}
                                        value={formOccasion}
                                        onChangeText={setFormOccasion}
                                    />
                                </View>
                                <View style={{ flex: 1, marginLeft: 8 }}>
                                    <Text style={styles.formLabel}>Fecha Objetivo</Text>
                                    {Platform.OS === 'web' ? (
                                        <input
                                            type="date"
                                            value={formTargetDate}
                                            onChange={(e: any) => setFormTargetDate(e.target.value)}
                                            style={{
                                                width: '100%',
                                                boxSizing: 'border-box',
                                                backgroundColor: '#FFFFFF',
                                                border: '1px solid #E5D9C5',
                                                borderRadius: 4,
                                                padding: '8px 12px',
                                                fontSize: 13,
                                                color: '#171411',
                                                fontFamily: 'inherit',
                                            }}
                                        />
                                    ) : (
                                        <TextInput
                                            style={styles.formInput}
                                            placeholder="AAAA-MM-DD"
                                            placeholderTextColor={colors.textMuted}
                                            value={formTargetDate}
                                            onChangeText={setFormTargetDate}
                                        />
                                    )}
                                    <View style={styles.dateShortcutsRow}>
                                        {[15, 30, 60].map((d) => (
                                            <TouchableOpacity
                                                key={d}
                                                style={styles.dateShortcutChip}
                                                onPress={() => setFormTargetDate(addDaysIso(d))}
                                            >
                                                <Text style={styles.dateShortcutText}>+{d}d</Text>
                                            </TouchableOpacity>
                                        ))}
                                        {formTargetDate.trim().length > 0 && (
                                            <TouchableOpacity
                                                style={styles.dateShortcutChip}
                                                onPress={() => setFormTargetDate('')}
                                            >
                                                <Text style={styles.dateShortcutText}>✕ Limpiar</Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </View>
                            </View>

                            {/* Prenda base sugerida */}
                            <Text style={styles.formLabel}>Prenda Base Sugerida (Opcional)</Text>
                            <View style={styles.formChipsRow}>
                                {Object.entries(GARMENT_PACKAGES).map(([k, pkg]) => (
                                    <TouchableOpacity
                                        key={k}
                                        style={[
                                            styles.typeChip,
                                            formGarmentType === k && styles.typeChipActive,
                                        ]}
                                        onPress={() => setFormGarmentType(k as GarmentType)}
                                    >
                                        <Text
                                            style={[
                                                styles.typeChipText,
                                                formGarmentType === k && styles.typeChipTextActive,
                                            ]}
                                        >
                                            {pkg.name}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* Descripción y concepto */}
                            <Text style={styles.formLabel}>Descripción y Concepto Artístico</Text>
                            <TextInput
                                style={[styles.formInput, styles.formTextArea]}
                                placeholder="Silueta deseada, detalles del diseño, caídas, estilo..."
                                placeholderTextColor={colors.textMuted}
                                multiline
                                numberOfLines={3}
                                value={formDescription}
                                onChangeText={setFormDescription}
                            />

                            {/* Notas de diseño */}
                            <Text style={styles.formLabel}>Notas Técnicas & Observaciones</Text>
                            <TextInput
                                style={[styles.formInput, styles.formTextArea]}
                                placeholder="Anotaciones de atelier, especificaciones y orientaciones..."
                                placeholderTextColor={colors.textMuted}
                                multiline
                                numberOfLines={3}
                                value={formNotes}
                                onChangeText={setFormNotes}
                            />

                            {/* Alerta de error en el modal */}
                            {createModalError && (
                                <View style={styles.modalErrorBanner}>
                                    <Text style={styles.modalErrorText}>⚠️ {createModalError}</Text>
                                </View>
                            )}

                            {/* Botones de acción */}
                            <View style={styles.modalActionsRow}>
                                <TouchableOpacity
                                    style={styles.cancelBtn}
                                    onPress={() => setIsCreateModalOpen(false)}
                                >
                                    <Text style={styles.cancelBtnText}>Cancelar</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.submitBtn}
                                    onPress={handleCreateCreation}
                                    disabled={formSubmitting}
                                >
                                    {formSubmitting ? (
                                        <ActivityIndicator color="#FFFFFF" size="small" />
                                    ) : (
                                        <Text style={styles.submitBtnText}>Guardar Creación</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL 2: EDITAR CREACIÓN */}
            <Modal
                visible={isEditModalOpen}
                animationType="fade"
                transparent={true}
                onRequestClose={() => setIsEditModalOpen(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.modalEyebrow}>✦ MÓDULO 03 · EDICIÓN</Text>
                                <Text style={styles.modalTitle}>Editar Creación</Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setIsEditModalOpen(false)}
                                style={styles.modalCloseCircle}
                            >
                                <Text style={styles.modalCloseText}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView contentContainerStyle={styles.modalFormContent}>
                            {/* Fotografía o Boceto de Referencia (Editar) */}
                            <View style={styles.editPhotoBar}>
                                <Image
                                    source={livePreviewImageSource}
                                    style={styles.editPhotoThumb}
                                    resizeMode="cover"
                                />
                                <View style={{ flex: 1, gap: 6 }}>
                                    <Text style={[styles.formLabel, { marginTop: 0, marginBottom: 0 }]}>
                                        {formPhotoPreviewUrl ? '📷 Fotografía / Boceto de la Creación' : '✦ Referencia Editorial (sin foto propia)'}
                                    </Text>
                                    <Text style={{ fontSize: 11, color: colors.textMuted }}>
                                        JPG, PNG o WebP (máx. 10 MB). Reemplaza la imagen editorial en M03 y M02.
                                    </Text>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                        <TouchableOpacity
                                            style={[styles.previewUploadBtn, { flex: 0, paddingHorizontal: 12 }]}
                                            onPress={handlePickCreationPhoto}
                                            disabled={uploadingPhoto}
                                        >
                                            {uploadingPhoto ? (
                                                <ActivityIndicator size="small" color="#171411" />
                                            ) : (
                                                <Text style={styles.previewUploadBtnText}>
                                                    {formPhotoPreviewUrl ? '📷 Cambiar imagen' : '📷 Subir foto / boceto'}
                                                </Text>
                                            )}
                                        </TouchableOpacity>
                                        {formPhotoPreviewUrl && (
                                            <TouchableOpacity
                                                style={[styles.cancelBtn, { paddingVertical: 7, paddingHorizontal: 10 }]}
                                                onPress={handleRemoveCreationPhoto}
                                                disabled={uploadingPhoto}
                                            >
                                                <Text style={[styles.cancelBtnText, { fontSize: 11 }]}>✕ Quitar foto</Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                    {photoError && (
                                        <Text style={[styles.previewErrorText, { paddingHorizontal: 0, paddingTop: 2 }]}>
                                            ⚠️ {photoError}
                                        </Text>
                                    )}
                                </View>
                            </View>

                            <Text style={styles.formLabel}>Nombre de la Creación *</Text>
                            <TextInput
                                style={styles.formInput}
                                value={formName}
                                onChangeText={setFormName}
                            />

                            <Text style={styles.formLabel}>Tipo de Creación</Text>
                            <View style={styles.formChipsRow}>
                                {(Object.keys(TYPE_LABELS) as CreationType[]).map((t) => (
                                    <TouchableOpacity
                                        key={t}
                                        style={[
                                            styles.typeChip,
                                            formCreationType === t && styles.typeChipActive,
                                        ]}
                                        onPress={() => setFormCreationType(t)}
                                    >
                                        <Text
                                            style={[
                                                styles.typeChipText,
                                                formCreationType === t && styles.typeChipTextActive,
                                            ]}
                                        >
                                            {TYPE_LABELS[t]}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <View style={styles.formTwoCols}>
                                <View style={{ flex: 1, marginRight: 8 }}>
                                    <Text style={styles.formLabel}>Ocasión</Text>
                                    <TextInput
                                        style={styles.formInput}
                                        value={formOccasion}
                                        onChangeText={setFormOccasion}
                                    />
                                </View>
                                <View style={{ flex: 1, marginLeft: 8 }}>
                                    <Text style={styles.formLabel}>Fecha Objetivo</Text>
                                    {Platform.OS === 'web' ? (
                                        <input
                                            type="date"
                                            value={formTargetDate}
                                            onChange={(e: any) => setFormTargetDate(e.target.value)}
                                            style={{
                                                width: '100%',
                                                boxSizing: 'border-box',
                                                backgroundColor: '#FFFFFF',
                                                border: '1px solid #E5D9C5',
                                                borderRadius: 4,
                                                padding: '8px 12px',
                                                fontSize: 13,
                                                color: '#171411',
                                                fontFamily: 'inherit',
                                            }}
                                        />
                                    ) : (
                                        <TextInput
                                            style={styles.formInput}
                                            value={formTargetDate}
                                            onChangeText={setFormTargetDate}
                                        />
                                    )}
                                    <View style={styles.dateShortcutsRow}>
                                        {[15, 30, 60].map((d) => (
                                            <TouchableOpacity
                                                key={d}
                                                style={styles.dateShortcutChip}
                                                onPress={() => setFormTargetDate(addDaysIso(d))}
                                            >
                                                <Text style={styles.dateShortcutText}>+{d}d</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>
                            </View>

                            <Text style={styles.formLabel}>Descripción y Concepto</Text>
                            <TextInput
                                style={[styles.formInput, styles.formTextArea]}
                                multiline
                                numberOfLines={3}
                                value={formDescription}
                                onChangeText={setFormDescription}
                            />

                            <Text style={styles.formLabel}>Notas de Diseño & Taller</Text>
                            <TextInput
                                style={[styles.formInput, styles.formTextArea]}
                                multiline
                                numberOfLines={3}
                                value={formNotes}
                                onChangeText={setFormNotes}
                            />

                            <View style={styles.modalActionsRow}>
                                <TouchableOpacity
                                    style={styles.cancelBtn}
                                    onPress={() => setIsEditModalOpen(false)}
                                >
                                    <Text style={styles.cancelBtnText}>Cancelar</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.submitBtn}
                                    onPress={handleSaveEdit}
                                    disabled={formSubmitting}
                                >
                                    {formSubmitting ? (
                                        <ActivityIndicator color="#FFFFFF" size="small" />
                                    ) : (
                                        <Text style={styles.submitBtnText}>Actualizar</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL 3: VINCULAR SESIÓN DE MEDIDAS */}
            <Modal
                visible={isLinkSessionModalOpen}
                animationType="fade"
                transparent={true}
                onRequestClose={() => setIsLinkSessionModalOpen(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.modalEyebrow}>✦ MÓDULO 03 · ANATOMÍA</Text>
                                <Text style={styles.modalTitle}>Vincular Sesión de Medidas</Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setIsLinkSessionModalOpen(false)}
                                style={styles.modalCloseCircle}
                            >
                                <Text style={styles.modalCloseText}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={{ padding: 20 }}>
                            <Text style={styles.modalSubtitle}>
                                Seleccione la sesión de medidas de{' '}
                                {selectedCreation?.person
                                    ? `${selectedCreation.person.full_name} (${selectedCreation.client?.full_name || ''})`
                                    : selectedCreation?.client?.full_name}{' '}
                                que servirá como base anatómica para este encargo.
                            </Text>

                            {loadingSessions ? (
                                <ActivityIndicator size="small" color={colors.champagneGold} />
                            ) : relevantSessions.length === 0 ? (
                                <View style={styles.emptySessionInModal}>
                                    <Text style={styles.emptySessionInModalText}>
                                        No hay sesiones de medidas guardadas en el historial para este sujeto.
                                    </Text>
                                </View>
                            ) : (
                                <ScrollView style={{ maxHeight: 320, marginTop: 12 }}>
                                    {relevantSessions.map((s) => (
                                        <TouchableOpacity
                                            key={s.id}
                                            style={[
                                                styles.sessionChoiceCard,
                                                selectedCreation?.session_id === s.id && styles.sessionChoiceCardActive,
                                            ]}
                                            onPress={() => handleSelectSessionToLink(s.id)}
                                        >
                                            <View>
                                                <Text style={styles.sessionChoiceTitle}>
                                                    Sesión v{s.version_number} (
                                                    {s.status === 'completed'
                                                        ? 'FINALIZADA'
                                                        : s.status === 'verified'
                                                            ? 'VERIFICADA'
                                                            : s.status === 'archived'
                                                                ? 'ARCHIVADA'
                                                                : 'BORRADOR'}
                                                    )
                                                </Text>
                                                <Text style={styles.sessionChoiceDate}>
                                                    Fecha: {new Date(s.session_date).toLocaleDateString()} · {s.unit_system === 'in' ? 'Imperial (pulgadas)' : 'Métrico (cm)'}
                                                </Text>
                                            </View>
                                            {selectedCreation?.session_id === s.id && (
                                                <Text style={styles.sessionChoiceSelectedBadge}>✓ Activa</Text>
                                            )}
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            )}

                            <View style={styles.modalActionsRow}>
                                <TouchableOpacity
                                    style={styles.cancelBtn}
                                    onPress={() => setIsLinkSessionModalOpen(false)}
                                >
                                    <Text style={styles.cancelBtnText}>Cerrar</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </View>
            </Modal>
        </>
    );
};
