// ==============================================================================
// ATELIER DIGITAL — COMPONENTE: MÓDULO DE CREACIONES (FASE 4 MODULARIZADO)
// Archivo: src/components/creations/CreationsModule.tsx
// ==============================================================================
// Gestiona el concepto nuclear de "Creación" de alta costura:
// Clienta → Creación → Medidas / Diseño → Patronaje CAD (Opcional) → Fitting → Aprobación
// ==============================================================================

import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GarmentType } from '../../types/pattern/pattern';
import { PatternModule } from '../pattern/PatternModule';
import { styles } from './creationsModuleStyles';
import { CreationDetailTab } from './creationsModel';
import { CreationsModals } from './CreationsModals';
import { CreationDetailView } from './CreationDetailView';
import { CreationsListView } from './CreationsListView';
import { useCreationsState } from './useCreationsState';

export {
    CreationDetailTab,
    GARMENT_TYPE_LABELS,
    CREATION_EDITORIAL_IMAGES,
    DEFAULT_CREATION_IMAGE,
    getCreationPhoto,
    CreationStage,
    getCreationStages,
    STATUS_LABELS,
    TYPE_LABELS,
} from './creationsModel';

export interface CreationsModuleProps {
    onBack: () => void;
    titleBack?: string;
    initialCreationId?: string | null;
    initialTab?: CreationDetailTab | null;
    returnOriginLabel?: string | null;
    onReturnToOrigin?: () => void;
    onOpenClient?: (clientId: string) => void;
}

export function CreationsModule({
    onBack,
    titleBack = '← Volver al Atelier',
    initialCreationId,
    initialTab,
    returnOriginLabel,
    onReturnToOrigin,
    onOpenClient,
}: CreationsModuleProps) {
    const state = useCreationsState({ initialCreationId, initialTab });
    const {
        isCadOpen,
        setIsCadOpen,
        selectedCreation,
        setSelectedCreation,
        loadingDetail,
        openCreationDetail,
        statusMessage,
        setStatusMessage,
        handleOpenCreateModal,
        handleOpenEditModal,
        handleChangeStatus,
        detailActiveTab,
        setDetailActiveTab,
        setIsLinkSessionModalOpen,
        handleSelectSessionToLink,
        searchQuery,
        setSearchQuery,
        handleSearch,
        statusFilter,
        setStatusFilter,
        creations,
        loading,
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
        loadingSessions,
        clientSessions,
    } = state;

    // Si el usuario abrió el Taller CAD para esta creación:
    if (isCadOpen && selectedCreation) {
        return (
            <PatternModule
                onBack={() => {
                    setIsCadOpen(false);
                    openCreationDetail(selectedCreation.id);
                }}
                titleBack={`← Volver a ${selectedCreation.name}`}
                initialClientId={selectedCreation.client_id}
                initialSessionId={selectedCreation.session_id || null}
                initialCreationId={selectedCreation.id}
                initialGarmentType={(selectedCreation.garment_type as GarmentType) || null}
                initialWorkflow="creation_pattern"
            />
        );
    }

    return (
        <View style={styles.container}>
            <StatusBar style="light" />

            {/* Barra superior del Atelier (Obsidian & Champagne Gold) */}
            <View style={styles.topHeader}>
                <TouchableOpacity
                    onPress={onReturnToOrigin || onBack}
                    style={styles.backButton}
                    activeOpacity={0.8}
                >
                    <Text style={styles.backButtonText}>
                        {onReturnToOrigin && returnOriginLabel ? returnOriginLabel : titleBack}
                    </Text>
                </TouchableOpacity>

                <View style={styles.headerTitles}>
                    <Text style={styles.superHeader}>ALTA COSTURA · MÓDULO 03 · GESTIÓN DE ENCARGOS</Text>
                    <Text style={styles.mainHeader}>Creaciones del Atelier</Text>
                </View>

                <TouchableOpacity
                    style={styles.newCreationBtn}
                    onPress={handleOpenCreateModal}
                    activeOpacity={0.85}
                >
                    <Text style={styles.newCreationBtnText}>+ Nueva Creación</Text>
                </TouchableOpacity>
            </View>

            {/* Notificación flotante */}
            {statusMessage && (
                <View
                    style={[
                        styles.toast,
                        statusMessage.type === 'success' && styles.toastSuccess,
                        statusMessage.type === 'error' && styles.toastError,
                        statusMessage.type === 'info' && styles.toastInfo,
                    ]}
                >
                    <Text style={styles.toastText}>{statusMessage.text}</Text>
                    <TouchableOpacity onPress={() => setStatusMessage(null)}>
                        <Text style={styles.toastClose}>✕</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* CUERPO PRINCIPAL: VISTA DE DETALLE, CARGA DIRECTA O LISTA */}
            {selectedCreation ? (
                <CreationDetailView
                    selectedCreation={selectedCreation}
                    setSelectedCreation={setSelectedCreation}
                    returnOriginLabel={returnOriginLabel}
                    onReturnToOrigin={onReturnToOrigin}
                    handleOpenEditModal={handleOpenEditModal}
                    handleChangeStatus={handleChangeStatus}
                    onOpenClient={onOpenClient}
                    detailActiveTab={detailActiveTab}
                    setDetailActiveTab={setDetailActiveTab}
                    setIsLinkSessionModalOpen={setIsLinkSessionModalOpen}
                    handleSelectSessionToLink={handleSelectSessionToLink}
                    setIsCadOpen={setIsCadOpen}
                />
            ) : loadingDetail ? (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 }}>
                    <ActivityIndicator size="large" color="#C5A880" />
                    <Text style={{ marginTop: 12, fontSize: 13, color: '#6E6359', fontWeight: '600' }}>
                        Cargando creación del atelier...
                    </Text>
                </View>
            ) : (
                <CreationsListView
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    handleSearch={handleSearch}
                    statusFilter={statusFilter}
                    setStatusFilter={setStatusFilter}
                    creations={creations}
                    loading={loading}
                    handleOpenCreateModal={handleOpenCreateModal}
                    openCreationDetail={openCreationDetail}
                />
            )}

            {/* MODALES DE CREACIONES (MODULARIZADO Paso 4.2) */}
            <CreationsModals
                isCreateModalOpen={isCreateModalOpen}
                setIsCreateModalOpen={setIsCreateModalOpen}
                clients={clients}
                formClientId={formClientId}
                setFormClientId={setFormClientId}
                loadingPersons={loadingPersons}
                personsError={personsError}
                clientPersons={clientPersons}
                formPersonId={formPersonId}
                setFormPersonId={setFormPersonId}
                formName={formName}
                setFormName={setFormName}
                formCreationType={formCreationType}
                setFormCreationType={setFormCreationType}
                formOccasion={formOccasion}
                setFormOccasion={setFormOccasion}
                formTargetDate={formTargetDate}
                setFormTargetDate={setFormTargetDate}
                formGarmentType={formGarmentType}
                setFormGarmentType={setFormGarmentType}
                formDescription={formDescription}
                setFormDescription={setFormDescription}
                formNotes={formNotes}
                setFormNotes={setFormNotes}
                formPhotoPreviewUrl={formPhotoPreviewUrl}
                uploadingPhoto={uploadingPhoto}
                photoError={photoError}
                handlePickCreationPhoto={handlePickCreationPhoto}
                handleRemoveCreationPhoto={handleRemoveCreationPhoto}
                createModalError={createModalError}
                formSubmitting={formSubmitting}
                handleCreateCreation={handleCreateCreation}
                isEditModalOpen={isEditModalOpen}
                setIsEditModalOpen={setIsEditModalOpen}
                handleSaveEdit={handleSaveEdit}
                isLinkSessionModalOpen={isLinkSessionModalOpen}
                setIsLinkSessionModalOpen={setIsLinkSessionModalOpen}
                selectedCreation={selectedCreation}
                loadingSessions={loadingSessions}
                clientSessions={clientSessions}
                handleSelectSessionToLink={handleSelectSessionToLink}
            />
        </View>
    );
}
