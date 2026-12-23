// ==============================================================================
// ATELIER DIGITAL — COMPONENTE: DIRECTORIO DE CLIENTAS DE ALTA COSTURA
// Archivo: src/components/clients/ClientsModule.tsx
// ==============================================================================
// Rediseño visual editorial integral alineado con la identidad
// "By Katherine Carroll · Atelier Digital" y los Flujos A-D de Alta Costura.
//
// CARACTERÍSTICAS PRINCIPALES:
// 1. Galería editorial de fichas de clientas (2-3 columnas en desktop, 2 en tablet, 1 en móvil).
// 2. Soporte para fotografía real en Supabase Storage (bucket 'client-photos') con URLs firmadas.
// 3. Colección de avatares editoriales realistas como fallback determinístico.
// 4. Integración completa de expo-image-picker para subida, cambio y eliminación de fotos.
// 5. Jerarquía visual: Fotografía → Identidad → Estilo → Expediente → Acciones.
// 6. Acceso directo al Expediente Integral de Alta Costura (ClientDossierView).
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Linking,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../context/AuthContext';
import { typography } from '../../theme/typography';
import { FormInput } from '../FormInput';
import { FormButton } from '../FormButton';
import { ClientDossierView } from './ClientDossierView';
import { PendingRegistrationsInbox } from './PendingRegistrationsInbox';
import { usePendingRegistrationsCount } from '../../hooks/usePendingRegistrationsCount';
import { router } from 'expo-router';
import {
    Client,
    ClientStatus,
    createClient,
    deleteClient,
    deleteClientPhoto,
    fetchClients,
    setClientStatus,
    updateClient,
    uploadClientPhoto,
    validateClientData,
} from '../../services/clientService';
import {
    CLIENTS_EMPTY_STATE_IMAGE,
    getEditorialAvatarSource,
} from '../../utils/clientAvatarHelper';
import {
    CLIENT_COUNTRY_CATALOG,
    COUTURE_STYLE_CHIPS,
    OTHER_CITY_SENTINEL,
    OTHER_COUNTRY_CODE,
    buildClientWhatsAppUrl,
    composeStoredLocation,
    composeStoredPhone,
    formatLocalPhoneDigits,
    getCountryByCode,
    isTestOrDemoClientRecord,
    parseStoredLocation,
    parseStoredPhone,
} from '../../data/clientDirectoryCatalog';

interface ClientsModuleProps {
    onBack: () => void;
    titleBack?: string;
    initialDossierClientId?: string | null;
    initialTab?: 'directory' | 'pending_registrations';
    returnOriginLabel?: string | null;
    onReturnToOrigin?: () => void;
    onNavigateToCreations?: (creationId?: string) => void;
    onNavigateToPattern?: (params: {
        clientId: string;
        sessionId?: string | null;
        creationId?: string | null;
        garmentType?: any;
    }) => void;
}

export function ClientsModule({
    onBack,
    titleBack = '← Volver al Atelier Diseñadora',
    initialDossierClientId,
    initialTab = 'directory',
    returnOriginLabel,
    onReturnToOrigin,
    onNavigateToCreations,
    onNavigateToPattern,
}: ClientsModuleProps) {
    const { role } = useAuth();
    const isAdmin = role === 'admin';
    const { width: windowWidth } = useWindowDimensions();

    // Detección responsive de columnas
    const isDesktop = windowWidth >= 1180;
    const isTablet = windowWidth >= 768 && windowWidth < 1180;
    const isMobile = windowWidth < 768;

    // Estado del Expediente Integral y sección activa (Directorio vs Bandeja Pendientes)
    const [dossierClient, setDossierClient] = useState<Client | null>(null);
    const [activeSection, setActiveSection] = useState<'directory' | 'pending_registrations'>(
        initialTab
    );
    const {
        pendingCount,
        setPendingCount,
        refresh: refreshPendingCount,
    } = usePendingRegistrationsCount();

    // Estados de lista y filtros
    const [clients, setClients] = useState<Client[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<ClientStatus | 'all'>('all');
    const [hideTestClients, setHideTestClients] = useState<boolean>(true);
    const [viewMode, setViewMode] = useState<'cards' | 'compact'>('cards');
    const [sortBy, setSortBy] = useState<'recent' | 'alpha'>('recent');
    const [currentPage, setCurrentPage] = useState<number>(1);
    const [showAll, setShowAll] = useState<boolean>(false);

    // Estados de notificaciones
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    // Estados de modal (creación / edición)
    const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
    const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
    const [selectedClientId, setSelectedClientId] = useState<string | null>(null);

    // Campos del formulario
    const [fullName, setFullName] = useState<string>('');
    const [email, setEmail] = useState<string>('');
    const [phoneDialCode, setPhoneDialCode] = useState<string>('+57');
    const [phoneCountryCode, setPhoneCountryCode] = useState<string>('CO');
    const [phoneLocal, setPhoneLocal] = useState<string>('');
    const [customDialCode, setCustomDialCode] = useState<string>('+');
    const [countryCode, setCountryCode] = useState<string>('CO');
    const [customCountry, setCustomCountry] = useState<string>('');
    const [citySelection, setCitySelection] = useState<string>('Barranquilla');
    const [customCity, setCustomCity] = useState<string>('');
    const [activePicker, setActivePicker] = useState<'dial' | 'country' | 'city' | null>(null);
    const [pickerSearch, setPickerSearch] = useState<string>('');
    const [stylePreferences, setStylePreferences] = useState<string>('');
    const [internalNotes, setInternalNotes] = useState<string>('');
    const [photoUrl, setPhotoUrl] = useState<string | null>(null);
    const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);
    const [pendingImageBase64, setPendingImageBase64] = useState<string | null>(null);
    const [pendingImageMimeType, setPendingImageMimeType] = useState<string>('image/jpeg');
    const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);
    const [photoStatusMessage, setPhotoStatusMessage] = useState<string | null>(null);

    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState<boolean>(false);

    // Modal de confirmación para eliminar o archivar
    const [confirmModal, setConfirmModal] = useState<{
        visible: boolean;
        type: 'archive' | 'unarchive' | 'delete';
        client: Client | null;
    }>({ visible: false, type: 'archive', client: null });
    const [confirmActionLoading, setConfirmActionLoading] = useState<boolean>(false);

    const loadClients = useCallback(async () => {
        setLoading(true);
        setErrorMessage(null);
        const res = await fetchClients(statusFilter);
        if (res.error) {
            setErrorMessage(res.error);
        } else {
            setClients(res.data);
            if (initialDossierClientId) {
                const target = res.data.find((c) => c.id === initialDossierClientId);
                if (target) {
                    setDossierClient(target);
                }
            }
        }
        setLoading(false);
    }, [statusFilter, initialDossierClientId]);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) {
                void loadClients();
            }
        });
        return () => {
            cancelled = true;
        };
    }, [loadClients]);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled && initialTab) {
                setActiveSection(initialTab);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [initialTab]);

    const handleOpenDossierFromInbox = useCallback(async (clientId: string) => {
        const res = await fetchClients('all');
        if (!res.error) {
            setClients(res.data);
            const found = res.data.find((c) => c.id === clientId);
            if (found) {
                setDossierClient(found);
                return;
            }
        }
        const localFound = clients.find((c) => c.id === clientId);
        if (localFound) {
            setDossierClient(localFound);
        }
    }, [clients]);

    // Conteo de registros de prueba/demostración
    const testDemoCount = useMemo(
        () => clients.filter((c) => isTestOrDemoClientRecord(c)).length,
        [clients]
    );

    const visibleBaseClients = useMemo(
        () => (hideTestClients ? clients.filter((c) => !isTestOrDemoClientRecord(c)) : clients),
        [clients, hideTestClients]
    );

    // Filtrado reactivo por texto de búsqueda
    const filteredClients = useMemo(() => {
        if (!searchQuery.trim()) return visibleBaseClients;
        const term = searchQuery.toLowerCase().trim();
        return visibleBaseClients.filter((c) => {
            const nameMatch = c.full_name?.toLowerCase().includes(term);
            const emailMatch = c.email?.toLowerCase().includes(term);
            const phoneMatch = c.phone?.toLowerCase().includes(term);
            const cityMatch = c.city?.toLowerCase().includes(term);
            const styleMatch = c.style_preferences?.toLowerCase().includes(term);
            return nameMatch || emailMatch || phoneMatch || cityMatch || styleMatch;
        });
    }, [visibleBaseClients, searchQuery]);

    const sortedFilteredClients = useMemo(() => {
        const list = [...filteredClients];
        if (sortBy === 'alpha') {
            return list.sort((a, b) =>
                (a.full_name || '').localeCompare(b.full_name || '', 'es', { sensitivity: 'base' })
            );
        }
        return list.sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
    }, [filteredClients, sortBy]);

    const PAGE_SIZE = 18;
    const totalPages = Math.max(1, Math.ceil(sortedFilteredClients.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const pagedClients = useMemo(() => {
        if (showAll) return sortedFilteredClients;
        const start = (safePage - 1) * PAGE_SIZE;
        return sortedFilteredClients.slice(start, start + PAGE_SIZE);
    }, [sortedFilteredClients, showAll, safePage]);

    // Contadores para pestañas
    const counts = useMemo(() => {
        const total = visibleBaseClients.length;
        const active = visibleBaseClients.filter((c) => c.status === 'active').length;
        const archived = visibleBaseClients.filter((c) => c.status === 'archived').length;
        return { total, active, archived };
    }, [visibleBaseClients]);

    // País y teléfono activos en el formulario
    const selectedCountryObj = useMemo(() => getCountryByCode(countryCode), [countryCode]);
    const selectedPhoneCountryObj = useMemo(
        () => getCountryByCode(phoneCountryCode),
        [phoneCountryCode]
    );
    const effectiveDialCode =
        phoneCountryCode === OTHER_COUNTRY_CODE ? customDialCode : phoneDialCode;
    const composedPhonePreview = useMemo(
        () => composeStoredPhone(effectiveDialCode, phoneLocal),
        [effectiveDialCode, phoneLocal]
    );
    const phoneDigitsCount = useMemo(() => phoneLocal.replace(/\D/g, '').length, [phoneLocal]);
    const isPhoneLengthValid = useMemo(() => {
        if (phoneDigitsCount === 0) return true;
        if (selectedPhoneCountryObj) {
            return (
                phoneDigitsCount >= selectedPhoneCountryObj.minDigits &&
                phoneDigitsCount <= selectedPhoneCountryObj.maxDigits
            );
        }
        return phoneDigitsCount >= 7 && phoneDigitsCount <= 12;
    }, [phoneDigitsCount, selectedPhoneCountryObj]);

    // Validación en vivo de correo + detección de duplicado en directorio
    const trimmedEmail = email.trim().toLowerCase();
    const isEmailSyntaxValid =
        !trimmedEmail || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
    const duplicateEmailClient = useMemo(() => {
        if (!trimmedEmail || !isEmailSyntaxValid) return null;
        return (
            clients.find(
                (c) =>
                    c.id !== selectedClientId &&
                    (c.email || '').trim().toLowerCase() === trimmedEmail
            ) || null
        );
    }, [clients, selectedClientId, trimmedEmail, isEmailSyntaxValid]);

    // Listas filtradas para selectores desplegables
    const filteredCountryOptions = useMemo(() => {
        const q = pickerSearch.trim().toLowerCase();
        if (!q) return CLIENT_COUNTRY_CATALOG;
        return CLIENT_COUNTRY_CATALOG.filter(
            (c) =>
                c.name.toLowerCase().includes(q) ||
                c.dialCode.includes(q) ||
                c.code.toLowerCase().includes(q)
        );
    }, [pickerSearch]);

    const filteredCityOptions = useMemo(() => {
        const list = selectedCountryObj?.cities || [];
        const q = pickerSearch.trim().toLowerCase();
        if (!q) return list;
        return list.filter((cityName) => cityName.toLowerCase().includes(q));
    }, [selectedCountryObj, pickerSearch]);

    const handleToggleStyleChip = (chip: string) => {
        const currentTokens = stylePreferences
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        const existsIdx = currentTokens.findIndex(
            (t) => t.toLowerCase() === chip.toLowerCase()
        );
        if (existsIdx >= 0) {
            currentTokens.splice(existsIdx, 1);
            setStylePreferences(currentTokens.join(', '));
        } else {
            currentTokens.push(chip);
            setStylePreferences(currentTokens.join(', '));
        }
    };

    const handleSelectCountry = (nextCode: string) => {
        setCountryCode(nextCode);
        setActivePicker(null);
        setPickerSearch('');
        if (nextCode === OTHER_COUNTRY_CODE) {
            setCitySelection(OTHER_CITY_SENTINEL);
            return;
        }
        const country = getCountryByCode(nextCode);
        if (country) {
            setCitySelection(country.cities[0] || OTHER_CITY_SENTINEL);
            setCustomCity('');
            // Si el teléfono todavía está vacío, sincronizar automáticamente el indicativo
            if (!phoneLocal.trim()) {
                setPhoneCountryCode(country.code);
                setPhoneDialCode(country.dialCode);
            }
        }
    };

    const handleOpenWhatsApp = (client: Client) => {
        const url = buildClientWhatsAppUrl(client.phone, client.full_name);
        if (!url) return;
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.open(url, '_blank', 'noopener,noreferrer');
        } else {
            void Linking.openURL(url);
        }
    };

    // Apertura del formulario para crear cliente
    const handleOpenCreate = () => {
        setModalMode('create');
        setSelectedClientId(null);
        setFullName('');
        setEmail('');
        setPhoneCountryCode('CO');
        setPhoneDialCode('+57');
        setCustomDialCode('+');
        setPhoneLocal('');
        setCountryCode('CO');
        setCustomCountry('');
        setCitySelection('Barranquilla');
        setCustomCity('');
        setActivePicker(null);
        setPickerSearch('');
        setStylePreferences('');
        setInternalNotes('');
        setPhotoUrl(null);
        setPendingImageUri(null);
        setPendingImageBase64(null);
        setPhotoStatusMessage(null);
        setFieldErrors({});
        setIsModalOpen(true);
    };

    // Apertura del formulario para consultar/editar cliente
    const handleOpenEdit = (client: Client) => {
        setModalMode('edit');
        setSelectedClientId(client.id);
        setFullName(client.full_name || '');
        setEmail(client.email || '');

        const parsedPhone = parseStoredPhone(client.phone);
        setPhoneCountryCode(parsedPhone.countryCode);
        setPhoneDialCode(parsedPhone.dialCode);
        setCustomDialCode(
            parsedPhone.countryCode === OTHER_COUNTRY_CODE ? parsedPhone.dialCode : '+'
        );
        setPhoneLocal(parsedPhone.localNumber);

        const parsedLoc = parseStoredLocation(client.city);
        setCountryCode(parsedLoc.countryCode);
        setCitySelection(parsedLoc.citySelection);
        setCustomCountry(parsedLoc.customCountry);
        setCustomCity(parsedLoc.customCity);
        setActivePicker(null);
        setPickerSearch('');

        setStylePreferences(client.style_preferences || '');
        setInternalNotes(client.internal_notes || '');
        setPhotoUrl(client.photo_url || null);
        setPendingImageUri(null);
        setPendingImageBase64(null);
        setPhotoStatusMessage(null);
        setFieldErrors({});
        setIsModalOpen(true);
    };

    // Selector de fotografía desde la biblioteca del dispositivo
    const handlePickImage = async () => {
        try {
            setPhotoStatusMessage(null);
            const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!permissionResult.granted) {
                setErrorMessage('Se requiere permiso para acceder a las fotografías.');
                return;
            }

            const pickerResult = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [1, 1],
                quality: 0.85,
                base64: true,
            });

            if (pickerResult.canceled || !pickerResult.assets || pickerResult.assets.length === 0) {
                return;
            }

            const asset = pickerResult.assets[0];
            const uri = asset.uri;
            const mime = asset.mimeType || 'image/jpeg';
            const base64 = asset.base64 || null;
            const size = asset.fileSize;

            // Validación de formato
            const validMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
            if (!validMimes.some((m) => mime.toLowerCase().includes(m.replace('image/', '')))) {
                setErrorMessage('Formato no compatible. Por favor selecciona una imagen JPG, PNG o WebP.');
                return;
            }

            // Validación de tamaño (máx 5MB)
            if (size && size > 5 * 1024 * 1024) {
                setErrorMessage('La imagen no debe superar los 5 MB de tamaño.');
                return;
            }

            // Si estamos editando un cliente existente, subir inmediatamente a Supabase Storage
            if (modalMode === 'edit' && selectedClientId) {
                setIsUploadingPhoto(true);
                setPhotoStatusMessage('Subiendo fotografía…');

                const uploadRes = await uploadClientPhoto(selectedClientId, uri, {
                    mimeType: mime,
                    fileSize: size,
                    base64Data: base64 || undefined,
                });

                setIsUploadingPhoto(false);

                if (uploadRes.error) {
                    setErrorMessage(uploadRes.error);
                    setPhotoStatusMessage(null);
                } else {
                    setPhotoUrl(uploadRes.photoUrl);
                    setPendingImageUri(null);
                    setPendingImageBase64(null);
                    setPhotoStatusMessage('Fotografía actualizada');
                    loadClients();
                }
            } else {
                // Modo creación: almacenar temporalmente para subir al guardar la clienta
                setPendingImageUri(uri);
                setPendingImageBase64(base64);
                setPendingImageMimeType(mime);
                setPhotoStatusMessage('Fotografía lista para vincular al guardar');
            }
        } catch (err: any) {
            console.error('[ClientsModule] Error seleccionando imagen:', err);
            setErrorMessage('No fue posible cargar la fotografía. Intenta nuevamente.');
        }
    };

    // Eliminación de la fotografía de la clienta
    const handleDeletePhoto = async () => {
        try {
            if (modalMode === 'edit' && selectedClientId && photoUrl) {
                setIsUploadingPhoto(true);
                const res = await deleteClientPhoto(selectedClientId, photoUrl);
                setIsUploadingPhoto(false);
                if (res.error) {
                    setErrorMessage(res.error);
                } else {
                    setPhotoUrl(null);
                    setPhotoStatusMessage('Fotografía eliminada');
                    loadClients();
                }
            } else {
                setPendingImageUri(null);
                setPendingImageBase64(null);
                setPhotoUrl(null);
                setPhotoStatusMessage(null);
            }
        } catch {
            setErrorMessage('No fue posible eliminar la fotografía.');
        }
    };

    const handleSave = async () => {
        setErrorMessage(null);
        setSuccessMessage(null);

        if (phoneDigitsCount > 0 && !isPhoneLengthValid) {
            const msg = selectedPhoneCountryObj
                ? `El número para ${selectedPhoneCountryObj.name} (${selectedPhoneCountryObj.dialCode}) debe tener entre ${selectedPhoneCountryObj.minDigits} y ${selectedPhoneCountryObj.maxDigits} dígitos.`
                : 'Ingresa un número telefónico válido (entre 7 y 12 dígitos).';
            setFieldErrors((prev) => ({ ...prev, phone: msg }));
            setErrorMessage(msg);
            return;
        }

        const formattedPhone = composeStoredPhone(effectiveDialCode, phoneLocal);
        const formattedCity = composeStoredLocation({
            countryCode,
            citySelection,
            customCountry,
            customCity,
        });

        const clientData = {
            full_name: fullName,
            email: email.trim() ? email.trim() : null,
            phone: formattedPhone ? formattedPhone : null,
            city: formattedCity ? formattedCity : null,
            style_preferences: stylePreferences.trim() ? stylePreferences.trim() : null,
            internal_notes: internalNotes.trim() ? internalNotes.trim() : null,
            photo_url: photoUrl,
        };

        const validation = validateClientData(clientData);
        if (!validation.isValid) {
            setFieldErrors(validation.errors);
            const firstErr = Object.values(validation.errors)[0];
            setErrorMessage(firstErr);
            return;
        }

        setFieldErrors({});
        setSaving(true);

        if (modalMode === 'create') {
            const res = await createClient(clientData);
            if (res.error || !res.data) {
                setSaving(false);
                setErrorMessage(res.error || 'No se pudo registrar la clienta.');
                return;
            }

            const newClient = res.data;

            // Si hay una foto pendiente de subir para la nueva clienta, subirla ahora vinculada al nuevo id
            if (pendingImageUri) {
                setIsUploadingPhoto(true);
                const uploadRes = await uploadClientPhoto(newClient.id, pendingImageUri, {
                    mimeType: pendingImageMimeType,
                    base64Data: pendingImageBase64 || undefined,
                });
                setIsUploadingPhoto(false);
                if (uploadRes.error) {
                    console.warn('[ClientsModule] Cliente creado pero error en foto:', uploadRes.error);
                }
            }

            setSaving(false);
            setSuccessMessage(`Clienta «${fullName}» registrada exitosamente en el Atelier.`);
            setIsModalOpen(false);
            loadClients();
        } else if (modalMode === 'edit' && selectedClientId) {
            const res = await updateClient(selectedClientId, clientData);
            setSaving(false);
            if (res.error) {
                setErrorMessage(res.error);
            } else {
                setSuccessMessage(`Ficha de «${fullName}» actualizada exitosamente.`);
                setIsModalOpen(false);
                loadClients();
            }
        }
    };

    // Confirmación de archivo o reactivación
    const handleToggleArchiveConfirm = (client: Client) => {
        const isCurrentlyActive = client.status === 'active';
        setConfirmModal({
            visible: true,
            type: isCurrentlyActive ? 'archive' : 'unarchive',
            client,
        });
    };

    // Confirmación de eliminación
    const handleDeleteConfirm = (client: Client) => {
        setConfirmModal({
            visible: true,
            type: 'delete',
            client,
        });
    };

    // Ejecución de la acción confirmada
    const handleExecuteConfirmAction = async () => {
        if (!confirmModal.client) return;
        setConfirmActionLoading(true);
        setErrorMessage(null);
        setSuccessMessage(null);

        if (confirmModal.type === 'archive') {
            const res = await setClientStatus(confirmModal.client.id, 'archived');
            setConfirmActionLoading(false);
            setConfirmModal({ visible: false, type: 'archive', client: null });
            if (res.error) {
                setErrorMessage(`No se pudo archivar la clienta: ${res.error}`);
            } else {
                setSuccessMessage(`Clienta «${confirmModal.client.full_name}» archivada correctamente.`);
                if (isModalOpen) setIsModalOpen(false);
                loadClients();
            }
        } else if (confirmModal.type === 'unarchive') {
            const res = await setClientStatus(confirmModal.client.id, 'active');
            setConfirmActionLoading(false);
            setConfirmModal({ visible: false, type: 'unarchive', client: null });
            if (res.error) {
                setErrorMessage(`No se pudo reactivar la clienta: ${res.error}`);
            } else {
                setSuccessMessage(`Clienta «${confirmModal.client.full_name}» reactivada correctamente.`);
                if (isModalOpen) setIsModalOpen(false);
                loadClients();
            }
        } else if (confirmModal.type === 'delete') {
            const res = await deleteClient(confirmModal.client.id);
            setConfirmActionLoading(false);
            setConfirmModal({ visible: false, type: 'delete', client: null });
            if (res.error) {
                setErrorMessage(`No se pudo eliminar la clienta: ${res.error}`);
            } else {
                setSuccessMessage(`Clienta «${confirmModal.client.full_name}» eliminada del sistema.`);
                if (isModalOpen) setIsModalOpen(false);
                loadClients();
            }
        }
    };

    const handleOpenEmail = (client: Client) => {
        if (!client.email?.trim()) return;
        void Linking.openURL(`mailto:${client.email.trim()}`);
    };

    const handleExportCsv = () => {
        if (sortedFilteredClients.length === 0) {
            setErrorMessage('No hay clientas visibles para exportar en CSV.');
            return;
        }
        const escapeCell = (val: string | null | undefined) => {
            const raw = (val ?? '').replace(/\r?\n/g, ' ');
            return `"${raw.replace(/"/g, '""')}"`;
        };
        const headers = ['Nombre', 'Estado', 'Correo', 'Teléfono', 'Ciudad', 'Estilo', 'Registro'];
        const rows = sortedFilteredClients.map((c) =>
            [
                escapeCell(c.full_name),
                escapeCell(c.status === 'archived' ? 'Archivada' : 'Activa'),
                escapeCell(c.email),
                escapeCell(c.phone),
                escapeCell(c.city),
                escapeCell(c.style_preferences),
                escapeCell(c.created_at?.slice(0, 10)),
            ].join(',')
        );
        const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');

        if (Platform.OS === 'web' && typeof document !== 'undefined') {
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `clientas-atelier-${new Date().toISOString().slice(0, 10)}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            setSuccessMessage(`Directorio exportado (${sortedFilteredClients.length} clienta(s)) en CSV.`);
        } else {
            setSuccessMessage(`CSV preparado con ${sortedFilteredClients.length} clienta(s) (disponible en versión Web).`);
        }
    };

    const formatDate = (dateStr: string): string => {
        try {
            const d = new Date(dateStr);
            return d.toLocaleDateString('es-CO', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
            });
        } catch {
            return dateStr;
        }
    };

    // Vista de Expediente de Alta Costura
    if (dossierClient) {
        return (
            <ClientDossierView
                client={dossierClient}
                onBack={() => setDossierClient(null)}
                returnOriginLabel={returnOriginLabel}
                onReturnToOrigin={onReturnToOrigin}
                onEditClient={(c) => {
                    setDossierClient(null);
                    handleOpenEdit(c);
                }}
                onOpenCad={(params) => {
                    if (onNavigateToPattern) {
                        onNavigateToPattern(params);
                    } else {
                        const resolvedWorkflow = params.creationId
                            ? 'creation_pattern'
                            : 'direct_pattern';
                        router.push({
                            pathname: isAdmin ? '/(admin)/patterns' : '/(designer)/patterns',
                            params: {
                                workflow: resolvedWorkflow,
                                client_id: params.clientId,
                                session_id: params.sessionId || undefined,
                                creation_id: params.creationId || undefined,
                                garment_type: params.garmentType || undefined,
                                execution_id: params.executionId || undefined,
                                tab: 'cad',
                                returnTo: isAdmin ? '/(admin)/clients' : '/(designer)/clients',
                                returnLabel: '← Volver a Clientas M01',
                            },
                        });
                    }
                }}
                onOpenCreation={
                    onNavigateToCreations || !isAdmin
                        ? (creationId) => {
                              if (onNavigateToCreations) {
                                  onNavigateToCreations(creationId);
                              } else {
                                  router.push({
                                      pathname: '/(designer)/creations',
                                      params: {
                                          creation_id: creationId,
                                          returnTo: '/(designer)/clients',
                                          returnLabel: 'Volver a Clientas M01',
                                      },
                                  });
                              }
                          }
                        : undefined
                }
            />
        );
    }

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
        >
            <StatusBar style="light" />

            {/* Cabecera Editorial Obsidian & Champagne Gold */}
            <View style={styles.heroCard}>
                <View style={styles.heroTopBar}>
                    <TouchableOpacity
                        onPress={onReturnToOrigin || onBack}
                        style={styles.heroBackBtn}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.heroBackBtnText}>
                            {onReturnToOrigin && returnOriginLabel ? returnOriginLabel : titleBack}
                        </Text>
                    </TouchableOpacity>

                    <View style={styles.heroRightActions}>
                        <TouchableOpacity
                            onPress={handleExportCsv}
                            style={styles.heroSecondaryBtn}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.heroSecondaryBtnText}>
                                ⬇ Exportar CSV ({sortedFilteredClients.length})
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={handleOpenCreate}
                            style={styles.heroPrimaryBtn}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.heroPrimaryBtnText}>+ Nueva Clienta</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <Text style={styles.heroEyebrow}>ATELIER DIGITAL · MÓDULO 01 · BY KATHERINE CARROLL</Text>
                <Text style={styles.heroTitle}>Directorio de Clientas</Text>
                <Text style={styles.heroSubtitle}>
                    El universo de clientas del Atelier: identidad, estilo, medidas y trayectoria de cada creación.
                </Text>

                {/* KPIs clicables */}
                <View style={styles.heroKpiGrid}>
                    <TouchableOpacity
                        onPress={() => {
                            setActiveSection('directory');
                            setStatusFilter('all');
                            setCurrentPage(1);
                        }}
                        style={styles.heroKpiCard}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.heroKpiValue}>{counts.total}</Text>
                        <Text style={styles.heroKpiLabel}>CLIENTAS VISIBLES</Text>
                        <Text style={styles.heroKpiHint}>Ver todas →</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => {
                            setActiveSection('directory');
                            setStatusFilter('active');
                            setCurrentPage(1);
                        }}
                        style={styles.heroKpiCard}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.heroKpiValue}>{counts.active}</Text>
                        <Text style={styles.heroKpiLabel}>ACTIVAS EN ATELIER</Text>
                        <Text style={styles.heroKpiHint}>Filtrar activas →</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => setActiveSection('pending_registrations')}
                        style={[styles.heroKpiCard, pendingCount > 0 && styles.heroKpiCardHighlight]}
                        activeOpacity={0.85}
                    >
                        <Text style={[styles.heroKpiValue, pendingCount > 0 && styles.heroKpiValueGold]}>
                            {pendingCount}
                        </Text>
                        <Text style={styles.heroKpiLabel}>SOLICITUDES M09</Text>
                        <Text style={styles.heroKpiHint}>Revisar bandeja →</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        onPress={() => {
                            if (testDemoCount > 0) {
                                setHideTestClients((v) => !v);
                                setCurrentPage(1);
                            } else {
                                setActiveSection('directory');
                                setStatusFilter('archived');
                                setCurrentPage(1);
                            }
                        }}
                        style={styles.heroKpiCard}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.heroKpiValue}>
                            {counts.archived}
                            {testDemoCount > 0 ? ` · ${testDemoCount}` : ''}
                        </Text>
                        <Text style={styles.heroKpiLabel}>
                            {testDemoCount > 0 ? 'ARCHIVADAS · PRUEBAS' : 'ARCHIVADAS'}
                        </Text>
                        <Text style={styles.heroKpiHint}>
                            {testDemoCount > 0
                                ? hideTestClients
                                    ? 'Pruebas ocultas ✓ · Mostrar'
                                    : 'Pruebas visibles · Ocultar'
                                : 'Ver archivadas →'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Banners de notificación */}
            {successMessage && (
                <View style={styles.successBanner}>
                    <Text style={styles.successText}>✦ {successMessage}</Text>
                    <TouchableOpacity onPress={() => setSuccessMessage(null)}>
                        <Text style={styles.dismissText}>✕</Text>
                    </TouchableOpacity>
                </View>
            )}

            {errorMessage && (
                <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>⚠ {errorMessage}</Text>
                    <TouchableOpacity onPress={() => setErrorMessage(null)}>
                        <Text style={styles.dismissText}>✕</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* Selector de vista: Directorio vs Solicitudes Pendientes */}
            <View style={styles.sectionSwitcherRow}>
                <TouchableOpacity
                    onPress={() => setActiveSection('directory')}
                    style={[
                        styles.sectionSwitchBtn,
                        activeSection === 'directory' && styles.sectionSwitchBtnActive,
                    ]}
                    activeOpacity={0.85}
                >
                    <Text
                        style={[
                            styles.sectionSwitchText,
                            activeSection === 'directory' && styles.sectionSwitchTextActive,
                        ]}
                    >
                        Directorio de Clientas ({counts.total})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={() => setActiveSection('pending_registrations')}
                    style={[
                        styles.sectionSwitchBtn,
                        pendingCount > 0 && activeSection !== 'pending_registrations' && styles.sectionSwitchBtnAlert,
                        activeSection === 'pending_registrations' && styles.sectionSwitchBtnActive,
                    ]}
                    activeOpacity={0.85}
                >
                    <Text
                        style={[
                            styles.sectionSwitchText,
                            activeSection === 'pending_registrations' && styles.sectionSwitchTextActive,
                        ]}
                    >
                        🔔 Solicitudes Pendientes ({pendingCount})
                    </Text>
                </TouchableOpacity>
            </View>

            {activeSection === 'pending_registrations' ? (
                <PendingRegistrationsInbox
                    clients={clients}
                    onClientsChanged={() => {
                        void loadClients();
                        void refreshPendingCount();
                    }}
                    onOpenClientDossier={(clientId) => void handleOpenDossierFromInbox(clientId)}
                    onPendingCountChange={(count) => setPendingCount(count)}
                />
            ) : (
                <>
            {/* Barra Editorial de Búsqueda, Vista, Orden y Filtros de Estado */}
            <View style={styles.controlsCard}>
                <View style={styles.searchAndViewRow}>
                    <View style={[styles.searchBox, { flex: 1, minWidth: isMobile ? '100%' : 280 }]}>
                        <Text style={styles.searchIcon}>🔎</Text>
                        <TextInput
                            style={styles.searchInput}
                            placeholder="Buscar clienta por nombre, correo, teléfono o ciudad..."
                            placeholderTextColor="#8C827A"
                            value={searchQuery}
                            onChangeText={(txt) => {
                                setSearchQuery(txt);
                                setCurrentPage(1);
                            }}
                            autoCapitalize="none"
                        />
                        {searchQuery.length > 0 && (
                            <TouchableOpacity
                                onPress={() => {
                                    setSearchQuery('');
                                    setCurrentPage(1);
                                }}
                                style={styles.clearSearchBtn}
                            >
                                <Text style={styles.clearSearchText}>✕</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    <View style={styles.viewSortGroup}>
                        <TouchableOpacity
                            onPress={() => setViewMode('cards')}
                            style={[styles.modeBtn, viewMode === 'cards' && styles.modeBtnActive]}
                            activeOpacity={0.8}
                        >
                            <Text style={[styles.modeBtnText, viewMode === 'cards' && styles.modeBtnTextActive]}>
                                ◫ Tarjetas
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => setViewMode('compact')}
                            style={[styles.modeBtn, viewMode === 'compact' && styles.modeBtnActive]}
                            activeOpacity={0.8}
                        >
                            <Text style={[styles.modeBtnText, viewMode === 'compact' && styles.modeBtnTextActive]}>
                                ☰ Compacto
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => {
                                setSortBy((s) => (s === 'recent' ? 'alpha' : 'recent'));
                                setCurrentPage(1);
                            }}
                            style={styles.sortBtn}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.sortBtnText}>
                                {sortBy === 'recent' ? '↓ Recientes' : 'A–Z Alfabético'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <View style={styles.filterPillsRow}>
                    {(
                        [
                            { id: 'all', label: 'TODAS', count: counts.total },
                            { id: 'active', label: 'ACTIVAS', count: counts.active },
                            { id: 'archived', label: 'ARCHIVADAS', count: counts.archived },
                        ] as const
                    ).map((f) => {
                        const isSelected = statusFilter === f.id;
                        return (
                            <TouchableOpacity
                                key={f.id}
                                onPress={() => setStatusFilter(f.id)}
                                style={[styles.filterPill, isSelected && styles.filterPillActive]}
                                activeOpacity={0.8}
                            >
                                <Text
                                    style={[
                                        styles.filterPillText,
                                        isSelected && styles.filterPillTextActive,
                                    ]}
                                >
                                    {f.label} <Text style={styles.filterCountBadge}>({f.count})</Text>
                                </Text>
                            </TouchableOpacity>
                        );
                    })}

                    {testDemoCount > 0 && (
                        <TouchableOpacity
                            onPress={() => setHideTestClients((v) => !v)}
                            style={[
                                styles.filterPill,
                                hideTestClients && styles.filterPillGoldActive,
                            ]}
                            activeOpacity={0.8}
                        >
                            <Text
                                style={[
                                    styles.filterPillText,
                                    hideTestClients && styles.filterPillGoldActiveText,
                                ]}
                            >
                                {hideTestClients ? '✓ ' : ''}OCULTAR PRUEBAS/DEMO ({testDemoCount})
                            </Text>
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {/* GALERÍA EDITORIAL DE CLIENTAS */}
            {loading ? (
                <View style={styles.loadingBox}>
                    <ActivityIndicator size="large" color="#A78350" />
                    <Text style={styles.loadingText}>Accediendo al universo de clientas del Atelier...</Text>
                </View>
            ) : sortedFilteredClients.length === 0 ? (
                <View style={styles.emptyCard}>
                    <Image
                        source={CLIENTS_EMPTY_STATE_IMAGE}
                        style={styles.emptyStateImage}
                        resizeMode="cover"
                    />
                    <View style={styles.emptyOverlay}>
                        <Text style={styles.emptyEyebrow}>ATELIER DE ALTA COSTURA</Text>
                        <Text style={styles.emptyTitle}>
                            {searchQuery
                                ? 'No se encontraron clientas coincidentes'
                                : 'EL ATELIER COMIENZA CON UNA HISTORIA'}
                        </Text>
                        <Text style={styles.emptySubtitle}>
                            {searchQuery
                                ? 'Intenta con otro término de búsqueda o limpia los filtros activos.'
                                : hideTestClients && testDemoCount > 0
                                ? `Hay ${testDemoCount} ficha(s) de prueba/demo ocultas por higiene. Registra una clienta real o muéstralas con un clic.`
                                : 'Registra tu primera clienta para comenzar a construir su expediente de Alta Costura, registrar sus medidas anatómicas y modelar sus patrones.'}
                        </Text>
                        <View style={styles.emptyActionsRow}>
                            {!searchQuery && (
                                <TouchableOpacity
                                    onPress={handleOpenCreate}
                                    style={styles.emptyActionButton}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.emptyActionButtonText}>+ Nueva Clienta</Text>
                                </TouchableOpacity>
                            )}
                            {hideTestClients && testDemoCount > 0 && (
                                <TouchableOpacity
                                    onPress={() => setHideTestClients(false)}
                                    style={styles.emptySecondaryButton}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.emptySecondaryButtonText}>
                                        Mostrar pruebas/demo ({testDemoCount})
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </View>
                    </View>
                </View>
            ) : viewMode === 'compact' ? (
                <View style={styles.compactListContainer}>
                    {pagedClients.map((client) => {
                        const isArchived = client.status === 'archived';
                        const isTestRecord = isTestOrDemoClientRecord(client);
                        const imageSource = client.photo_url
                            ? { uri: client.photo_url }
                            : getEditorialAvatarSource(client.id || client.full_name);
                        return (
                            <View
                                key={client.id}
                                style={[
                                    styles.compactRow,
                                    isArchived && { opacity: 0.78, backgroundColor: '#FAF7F2' },
                                    isMobile && styles.compactRowMobile,
                                ]}
                            >
                                <TouchableOpacity
                                    onPress={() => setDossierClient(client)}
                                    style={styles.compactMainTouch}
                                    activeOpacity={0.85}
                                >
                                    <Image
                                        source={imageSource}
                                        style={styles.compactAvatar}
                                        resizeMode="cover"
                                    />
                                    <View style={styles.compactInfoCol}>
                                        <View style={styles.compactTitleRow}>
                                            <Text style={styles.compactName} numberOfLines={1}>
                                                {client.full_name}
                                            </Text>
                                            <View
                                                style={[
                                                    styles.statusBadge,
                                                    isArchived ? styles.badgeArchived : styles.badgeActive,
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.statusBadgeText,
                                                        isArchived ? styles.badgeArchivedText : styles.badgeActiveText,
                                                    ]}
                                                >
                                                    {isArchived ? 'ARCHIVADA' : 'ACTIVA'}
                                                </Text>
                                            </View>
                                            {isTestRecord && (
                                                <View style={styles.testRecordBadge}>
                                                    <Text style={styles.testRecordBadgeText}>PRUEBA</Text>
                                                </View>
                                            )}
                                        </View>
                                        <Text style={styles.compactMetaText} numberOfLines={1}>
                                            {[
                                                client.city ? `📍 ${client.city}` : null,
                                                client.phone ? `📞 ${client.phone}` : null,
                                                client.email ? `✉️ ${client.email}` : null,
                                            ]
                                                .filter(Boolean)
                                                .join('  ·  ') || `Registrada ${formatDate(client.created_at)}`}
                                        </Text>
                                    </View>
                                </TouchableOpacity>

                                <View style={styles.compactActionsRow}>
                                    <TouchableOpacity
                                        onPress={() => setDossierClient(client)}
                                        style={styles.compactPrimaryBtn}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.compactPrimaryBtnText}>Expediente →</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={() => handleOpenEdit(client)}
                                        style={styles.viewDetailButton}
                                        activeOpacity={0.8}
                                    >
                                        <Text style={styles.viewDetailButtonText}>Editar</Text>
                                    </TouchableOpacity>
                                    {buildClientWhatsAppUrl(client.phone, client.full_name) ? (
                                        <TouchableOpacity
                                            onPress={() => handleOpenWhatsApp(client)}
                                            style={styles.whatsAppQuickBtn}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={styles.whatsAppQuickBtnText}>💬</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                    {client.email ? (
                                        <TouchableOpacity
                                            onPress={() => handleOpenEmail(client)}
                                            style={styles.emailQuickBtn}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={styles.emailQuickBtnText}>✉</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </View>
                            </View>
                        );
                    })}
                </View>
            ) : (
                <View style={styles.galleryGrid}>
                    {pagedClients.map((client) => {
                        const isArchived = client.status === 'archived';
                        const imageSource = client.photo_url
                            ? { uri: client.photo_url }
                            : getEditorialAvatarSource(client.id || client.full_name);

                        return (
                            <View
                                key={client.id}
                                style={[
                                    styles.clientCard,
                                    isDesktop && styles.clientCardDesktop,
                                    isTablet && styles.clientCardTablet,
                                    isMobile && styles.clientCardMobile,
                                ]}
                            >
                                {/* 1. CABECERA: FOTOGRAFÍA / AVATAR + IDENTIDAD */}
                                <View style={styles.cardHeaderRow}>
                                    <View style={styles.photoContainer}>
                                        <Image
                                            source={imageSource}
                                            style={styles.photoImage}
                                            resizeMode="cover"
                                        />
                                        <View
                                            style={[
                                                styles.photoTypeBadge,
                                                client.photo_url ? styles.photoTypeReal : styles.photoTypeEditorial,
                                            ]}
                                        >
                                            <Text style={styles.photoTypeBadgeText}>
                                                {client.photo_url ? 'FOTO REAL' : 'ATELIER'}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.identityCol}>
                                        <View style={styles.statusBadgeRow}>
                                            <View
                                                style={[
                                                    styles.statusBadge,
                                                    isArchived ? styles.badgeArchived : styles.badgeActive,
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.statusBadgeText,
                                                        isArchived ? styles.badgeArchivedText : styles.badgeActiveText,
                                                    ]}
                                                >
                                                    {isArchived ? 'ARCHIVADA' : 'ACTIVA'}
                                                </Text>
                                            </View>
                                            <Text style={styles.registrationDateText}>
                                                {formatDate(client.created_at)}
                                            </Text>
                                        </View>

                                        <Text style={styles.clientFullName} numberOfLines={2}>
                                            {client.full_name}
                                        </Text>

                                        {/* Contacto esencial */}
                                        <View style={styles.contactItemsWrap}>
                                            {client.city ? (
                                                <Text style={styles.contactItemText} numberOfLines={1}>
                                                    📍 {client.city}
                                                </Text>
                                            ) : null}
                                            {client.phone ? (
                                                <Text style={styles.contactItemText} numberOfLines={1}>
                                                    📞 {client.phone}
                                                </Text>
                                            ) : null}
                                            {client.email ? (
                                                <Text style={styles.contactItemText} numberOfLines={1}>
                                                    ✉️ {client.email}
                                                </Text>
                                            ) : null}
                                        </View>
                                    </View>
                                </View>

                                {/* 2. ESTILO Y PREFERENCIAS */}
                                {client.style_preferences ? (
                                    <View style={styles.stylePreferencesBox}>
                                        <Text style={styles.sectionEyebrow}>ESTILO & SILUETA</Text>
                                        <Text style={styles.stylePreferencesText} numberOfLines={3}>
                                            «{client.style_preferences}»
                                        </Text>
                                    </View>
                                ) : null}

                                {/* 3. NOTAS PRIVADAS DEL ATELIER */}
                                {client.internal_notes ? (
                                    <View style={styles.internalNotesBox}>
                                        <Text style={styles.internalNotesEyebrow}>NOTAS PRIVADAS DEL ATELIER</Text>
                                        <Text style={styles.internalNotesText} numberOfLines={2}>
                                            {client.internal_notes}
                                        </Text>
                                    </View>
                                ) : null}

                                {/* 4. ACCIÓN PRINCIPAL HERO: EXPEDIENTE DE ALTA COSTURA */}
                                <TouchableOpacity
                                    onPress={() => setDossierClient(client)}
                                    style={styles.dossierHeroButton}
                                    activeOpacity={0.85}
                                >
                                    <Text style={styles.dossierHeroButtonText}>
                                        Expediente de Alta Costura →
                                    </Text>
                                </TouchableOpacity>

                                {/* 5. ACCIONES SECUNDARIAS */}
                                <View style={styles.secondaryActionsRow}>
                                    <View style={styles.leftSecondaryButtons}>
                                        <TouchableOpacity
                                            onPress={() => handleOpenEdit(client)}
                                            style={styles.viewDetailButton}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={styles.viewDetailButtonText}>Ver Ficha & Editar</Text>
                                        </TouchableOpacity>

                                        {buildClientWhatsAppUrl(client.phone, client.full_name) ? (
                                            <TouchableOpacity
                                                onPress={() => handleOpenWhatsApp(client)}
                                                style={styles.whatsAppQuickBtn}
                                                activeOpacity={0.8}
                                                accessibilityLabel={`Escribir por WhatsApp a ${client.full_name}`}
                                            >
                                                <Text style={styles.whatsAppQuickBtnText}>💬 WhatsApp</Text>
                                            </TouchableOpacity>
                                        ) : null}

                                        {client.email ? (
                                            <TouchableOpacity
                                                onPress={() => handleOpenEmail(client)}
                                                style={styles.emailQuickBtn}
                                                activeOpacity={0.8}
                                                accessibilityLabel={`Enviar correo a ${client.full_name}`}
                                            >
                                                <Text style={styles.emailQuickBtnText}>✉ Correo</Text>
                                            </TouchableOpacity>
                                        ) : null}
                                    </View>

                                    <View style={styles.rightSecondaryButtons}>
                                        <TouchableOpacity
                                            onPress={() => handleToggleArchiveConfirm(client)}
                                            style={styles.archiveSmallBtn}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={styles.archiveSmallBtnText}>
                                                {isArchived ? 'Reactivar' : 'Archivar'}
                                            </Text>
                                        </TouchableOpacity>

                                        {isAdmin && (
                                            <TouchableOpacity
                                                onPress={() => handleDeleteConfirm(client)}
                                                style={styles.deleteSmallBtn}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={styles.deleteSmallBtnText}>Eliminar</Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </View>
                            </View>
                        );
                    })}
                </View>
            )}

            {/* Barra de paginación */}
            {!loading && sortedFilteredClients.length > 0 && (
                <View style={styles.paginationBar}>
                    <Text style={styles.paginationInfo}>
                        {showAll
                            ? `Mostrando todas (${sortedFilteredClients.length}) las clientas`
                            : `Mostrando ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                                  safePage * PAGE_SIZE,
                                  sortedFilteredClients.length
                              )} de ${sortedFilteredClients.length} · Página ${safePage} / ${totalPages}`}
                    </Text>
                    <View style={styles.paginationButtons}>
                        {!showAll && totalPages > 1 && (
                            <>
                                <TouchableOpacity
                                    onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    disabled={safePage <= 1}
                                    style={[styles.pageBtn, safePage <= 1 && styles.pageBtnDisabled]}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.pageBtnText}>← Anterior</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                    disabled={safePage >= totalPages}
                                    style={[styles.pageBtn, safePage >= totalPages && styles.pageBtnDisabled]}
                                    activeOpacity={0.8}
                                >
                                    <Text style={styles.pageBtnText}>Siguiente →</Text>
                                </TouchableOpacity>
                            </>
                        )}
                        {sortedFilteredClients.length > PAGE_SIZE && (
                            <TouchableOpacity
                                onPress={() => {
                                    setShowAll((v) => !v);
                                    setCurrentPage(1);
                                }}
                                style={styles.pageBtnSecondary}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.pageBtnSecondaryText}>
                                    {showAll ? `Paginar (${PAGE_SIZE})` : `Ver todas (${sortedFilteredClients.length})`}
                                </Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            )}
                </>
            )}

            {/* MODAL: FORMULARIO CREAR / EDITAR CLIENTA CON FOTOGRAFÍA EDITORIAL */}
            <Modal
                visible={isModalOpen}
                animationType="fade"
                transparent={true}
                onRequestClose={() => setIsModalOpen(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        {/* CABECERA EDITORIAL OBSIDIAN & CHAMPAGNE GOLD */}
                        <View style={styles.modalHeaderObsidian}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.modalEyebrowObsidian}>
                                    ✦ {modalMode === 'create' ? 'NUEVO REGISTRO · MÓDULO 01' : 'EXPEDIENTE PERSONAL · MÓDULO 01'}
                                </Text>
                                <Text style={styles.modalTitleObsidian}>
                                    {modalMode === 'create' ? 'Registrar Nueva Clienta' : 'Editar Ficha de la Clienta'}
                                </Text>
                                <Text style={styles.modalSubtitleObsidian}>
                                    Identidad, contacto internacional (E.164), ubicación y perfil de alta costura.
                                </Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => setIsModalOpen(false)}
                                style={styles.closeModalButtonObsidian}
                                accessibilityLabel="Cerrar formulario"
                            >
                                <Text style={styles.closeModalTextObsidian}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView
                            style={styles.modalScroll}
                            contentContainerStyle={styles.modalScrollBody}
                            showsVerticalScrollIndicator={false}
                        >
                            {/* BLOQUE 1: FOTOGRAFÍA & IDENTIDAD */}
                            <View style={styles.photoUploadSection}>
                                <Text style={styles.photoSectionLabel}>1 · FOTOGRAFÍA & IDENTIDAD DE LA CLIENTA</Text>
                                <View style={styles.photoUploadRow}>
                                    <View style={styles.photoUploadPreviewWrapper}>
                                        <Image
                                            source={
                                                pendingImageUri
                                                    ? { uri: pendingImageUri }
                                                    : photoUrl
                                                    ? { uri: photoUrl }
                                                    : getEditorialAvatarSource(selectedClientId || fullName || 'new')
                                            }
                                            style={styles.photoUploadPreview}
                                            resizeMode="cover"
                                        />
                                        {(photoUrl || pendingImageUri) && (
                                            <View style={styles.photoPreviewBadge}>
                                                <Text style={styles.photoPreviewBadgeText}>✓</Text>
                                            </View>
                                        )}
                                    </View>

                                    <View style={styles.photoUploadControls}>
                                        <TouchableOpacity
                                            style={styles.uploadPhotoButton}
                                            onPress={handlePickImage}
                                            disabled={isUploadingPhoto || saving}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={styles.uploadPhotoButtonText}>
                                                {photoUrl || pendingImageUri ? '📷 Cambiar fotografía' : '📷 Subir fotografía'}
                                            </Text>
                                        </TouchableOpacity>

                                        {(photoUrl || pendingImageUri) && (
                                            <TouchableOpacity
                                                style={styles.deletePhotoButton}
                                                onPress={handleDeletePhoto}
                                                disabled={isUploadingPhoto || saving}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={styles.deletePhotoButtonText}>✕ Eliminar fotografía</Text>
                                            </TouchableOpacity>
                                        )}

                                        <Text style={styles.photoFormatHint}>
                                            JPG, PNG o WebP (máx. 5 MB). Si no subes foto, se asigna un avatar editorial By Katherine Carroll.
                                        </Text>

                                        {isUploadingPhoto && (
                                            <View style={styles.photoLoadingInline}>
                                                <ActivityIndicator size="small" color="#A78350" />
                                                <Text style={styles.photoLoadingText}>Subiendo fotografía a Supabase Storage…</Text>
                                            </View>
                                        )}

                                        {photoStatusMessage && !isUploadingPhoto && (
                                            <Text style={styles.photoStatusSuccessText}>
                                                ✦ {photoStatusMessage}
                                            </Text>
                                        )}
                                    </View>
                                </View>
                            </View>

                            <FormInput
                                label="Nombre completo de la clienta *"
                                placeholder="ej. Valentina Restrepo Henao"
                                value={fullName}
                                onChangeText={(t) => {
                                    setFullName(t);
                                    if (fieldErrors.full_name) setFieldErrors((p) => ({ ...p, full_name: '' }));
                                }}
                                error={fieldErrors.full_name}
                                editable={!saving}
                            />

                            {/* BLOQUE 2: CONTACTO INTERNACIONAL & UBICACIÓN (2 COLUMNAS EN DESKTOP) */}
                            <View style={styles.formSectionHeader}>
                                <Text style={styles.formSectionEyebrow}>2 · CONTACTO INTERNACIONAL & UBICACIÓN</Text>
                            </View>

                            <View style={[styles.twoColRow, isMobile && styles.twoColStack]}>
                                {/* COLUMNA A: CORREO ELECTRÓNICO + VALIDACIÓN DUPLICADOS M09 */}
                                <View style={styles.twoColItem}>
                                    <FormInput
                                        label="Correo electrónico (Portal M09)"
                                        placeholder="ej. clienta@correo.com"
                                        value={email}
                                        onChangeText={(t) => {
                                            setEmail(t);
                                            if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                                        }}
                                        error={
                                            fieldErrors.email ||
                                            (!isEmailSyntaxValid ? 'Formato de correo inválido.' : undefined)
                                        }
                                        keyboardType="email-address"
                                        autoCapitalize="none"
                                        editable={!saving}
                                    />
                                    {duplicateEmailClient ? (
                                        <View style={styles.inlineWarningBox}>
                                            <Text style={styles.inlineWarningText}>
                                                ⚠ Este correo ya pertenece a «{duplicateEmailClient.full_name}». Verifica para evitar duplicados en M09.
                                            </Text>
                                        </View>
                                    ) : (
                                        <Text style={styles.fieldMicroHint}>
                                            ✦ Habilita la invitación al Portal Privado de Clienta (M09).
                                        </Text>
                                    )}
                                </View>

                                {/* COLUMNA B: TELÉFONO CON INDICATIVO DE PAÍS (E.164) */}
                                <View style={styles.twoColItem}>
                                    <Text style={styles.customFieldLabel}>TELÉFONO DE CONTACTO (CON INDICATIVO)</Text>
                                    <View style={styles.phoneCompositeRow}>
                                        <TouchableOpacity
                                            style={styles.dialCodeTrigger}
                                            onPress={() => {
                                                setPickerSearch('');
                                                setActivePicker(activePicker === 'dial' ? null : 'dial');
                                            }}
                                            disabled={saving}
                                            activeOpacity={0.85}
                                        >
                                            <Text style={styles.dialCodeTriggerText}>
                                                {selectedPhoneCountryObj
                                                    ? `${selectedPhoneCountryObj.flag} ${selectedPhoneCountryObj.dialCode}`
                                                    : `🌍 ${customDialCode || '+'}`}{' '}
                                                ▾
                                            </Text>
                                        </TouchableOpacity>

                                        {phoneCountryCode === OTHER_COUNTRY_CODE && (
                                            <TextInput
                                                style={styles.customDialInput}
                                                value={customDialCode}
                                                onChangeText={(t) => {
                                                    const digits = t.replace(/\D/g, '').slice(0, 4);
                                                    setCustomDialCode(`+${digits}`);
                                                }}
                                                placeholder="+971"
                                                placeholderTextColor="#9A9086"
                                                keyboardType="phone-pad"
                                                editable={!saving}
                                            />
                                        )}

                                        <TextInput
                                            style={[
                                                styles.phoneNumberInput,
                                                !isPhoneLengthValid && styles.inputBorderError,
                                            ]}
                                            value={phoneLocal}
                                            onChangeText={(t) => {
                                                setPhoneLocal(formatLocalPhoneDigits(t, effectiveDialCode));
                                                if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: '' }));
                                            }}
                                            placeholder={
                                                selectedPhoneCountryObj?.phonePlaceholder || '310 987 6543'
                                            }
                                            placeholderTextColor="#9A9086"
                                            keyboardType="phone-pad"
                                            editable={!saving}
                                        />
                                    </View>

                                    {fieldErrors.phone ? (
                                        <Text style={styles.fieldErrorInline}>{fieldErrors.phone}</Text>
                                    ) : phoneDigitsCount > 0 && !isPhoneLengthValid ? (
                                        <Text style={styles.fieldErrorInline}>
                                            {selectedPhoneCountryObj
                                                ? `Se esperan ${selectedPhoneCountryObj.minDigits}${selectedPhoneCountryObj.maxDigits !== selectedPhoneCountryObj.minDigits ? `-${selectedPhoneCountryObj.maxDigits}` : ''} dígitos para ${selectedPhoneCountryObj.name}.`
                                                : 'Ingresa entre 7 y 12 dígitos.'}
                                        </Text>
                                    ) : composedPhonePreview ? (
                                        <Text style={styles.fieldSuccessHint}>
                                            ✓ WhatsApp listo: {composedPhonePreview}
                                        </Text>
                                    ) : (
                                        <Text style={styles.fieldMicroHint}>
                                            Se guarda en estándar internacional E.164.
                                        </Text>
                                    )}
                                </View>
                            </View>

                            {/* SELECTOR DESPLEGABLE DE INDICATIVO TELEFÓNICO */}
                            {activePicker === 'dial' && (
                                <View style={styles.inlineDropdownPanel}>
                                    <TextInput
                                        style={styles.dropdownSearchInput}
                                        placeholder="Buscar país o indicativo (ej. Colombia, +1, España)..."
                                        placeholderTextColor="#8C827A"
                                        value={pickerSearch}
                                        onChangeText={setPickerSearch}
                                        autoCapitalize="none"
                                    />
                                    <ScrollView style={styles.dropdownListScroll} nestedScrollEnabled>
                                        {filteredCountryOptions.map((c) => {
                                            const selected = phoneCountryCode === c.code;
                                            return (
                                                <TouchableOpacity
                                                    key={`dial-${c.code}`}
                                                    style={[
                                                        styles.dropdownItemRow,
                                                        selected && styles.dropdownItemRowActive,
                                                    ]}
                                                    onPress={() => {
                                                        setPhoneCountryCode(c.code);
                                                        setPhoneDialCode(c.dialCode);
                                                        setPhoneLocal((prev) =>
                                                            formatLocalPhoneDigits(prev, c.dialCode)
                                                        );
                                                        setActivePicker(null);
                                                        setPickerSearch('');
                                                    }}
                                                >
                                                    <Text style={styles.dropdownItemMain}>
                                                        {c.flag} {c.name}
                                                    </Text>
                                                    <Text style={styles.dropdownItemCode}>{c.dialCode}</Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                        <TouchableOpacity
                                            style={styles.dropdownItemRow}
                                            onPress={() => {
                                                setPhoneCountryCode(OTHER_COUNTRY_CODE);
                                                setActivePicker(null);
                                                setPickerSearch('');
                                            }}
                                        >
                                            <Text style={styles.dropdownItemMain}>🌍 Otro indicativo manual</Text>
                                            <Text style={styles.dropdownItemCode}>+...</Text>
                                        </TouchableOpacity>
                                    </ScrollView>
                                </View>
                            )}

                            {/* FILA 2: PAÍS + CIUDAD EN CASCADA */}
                            <View style={[styles.twoColRow, isMobile && styles.twoColStack]}>
                                {/* COLUMNA A: PAÍS PRINCIPAL */}
                                <View style={styles.twoColItem}>
                                    <Text style={styles.customFieldLabel}>PAÍS DE RESIDENCIA</Text>
                                    <TouchableOpacity
                                        style={styles.selectorTrigger}
                                        onPress={() => {
                                            setPickerSearch('');
                                            setActivePicker(activePicker === 'country' ? null : 'country');
                                        }}
                                        disabled={saving}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.selectorTriggerText} numberOfLines={1}>
                                            {selectedCountryObj
                                                ? `${selectedCountryObj.flag} ${selectedCountryObj.name}`
                                                : '🌍 Otro país'}
                                        </Text>
                                        <Text style={styles.selectorChevron}>▾</Text>
                                    </TouchableOpacity>

                                    {countryCode === OTHER_COUNTRY_CODE && (
                                        <TextInput
                                            style={styles.customInlineInput}
                                            placeholder="Escribe el país (ej. Suiza, Emiratos Árabes)"
                                            placeholderTextColor="#9A9086"
                                            value={customCountry}
                                            onChangeText={setCustomCountry}
                                            editable={!saving}
                                        />
                                    )}
                                </View>

                                {/* COLUMNA B: CIUDAD EN CASCADA SEGÚN PAÍS */}
                                <View style={styles.twoColItem}>
                                    <Text style={styles.customFieldLabel}>
                                        CIUDAD {selectedCountryObj ? `(${selectedCountryObj.name.toUpperCase()})` : ''}
                                    </Text>
                                    {countryCode === OTHER_COUNTRY_CODE ? (
                                        <TextInput
                                            style={styles.customInlineInputTop}
                                            placeholder="Escribe la ciudad de residencia"
                                            placeholderTextColor="#9A9086"
                                            value={customCity}
                                            onChangeText={setCustomCity}
                                            editable={!saving}
                                        />
                                    ) : (
                                        <>
                                            <TouchableOpacity
                                                style={styles.selectorTrigger}
                                                onPress={() => {
                                                    setPickerSearch('');
                                                    setActivePicker(activePicker === 'city' ? null : 'city');
                                                }}
                                                disabled={saving}
                                                activeOpacity={0.85}
                                            >
                                                <Text
                                                    style={[
                                                        styles.selectorTriggerText,
                                                        !citySelection && styles.selectorPlaceholderText,
                                                    ]}
                                                    numberOfLines={1}
                                                >
                                                    {citySelection === OTHER_CITY_SENTINEL
                                                        ? `✏️ Otra ciudad${customCity ? `: ${customCity}` : ''}`
                                                        : citySelection || 'Selecciona una ciudad...'}
                                                </Text>
                                                <Text style={styles.selectorChevron}>▾</Text>
                                            </TouchableOpacity>

                                            {citySelection === OTHER_CITY_SENTINEL && (
                                                <TextInput
                                                    style={styles.customInlineInput}
                                                    placeholder="Escribe el nombre de la ciudad..."
                                                    placeholderTextColor="#9A9086"
                                                    value={customCity}
                                                    onChangeText={setCustomCity}
                                                    editable={!saving}
                                                />
                                            )}
                                        </>
                                    )}
                                </View>
                            </View>

                            {/* SELECTOR DESPLEGABLE DE PAÍSES PRINCIPALES */}
                            {activePicker === 'country' && (
                                <View style={styles.inlineDropdownPanel}>
                                    <TextInput
                                        style={styles.dropdownSearchInput}
                                        placeholder="Buscar país principal..."
                                        placeholderTextColor="#8C827A"
                                        value={pickerSearch}
                                        onChangeText={setPickerSearch}
                                        autoCapitalize="none"
                                    />
                                    <ScrollView style={styles.dropdownListScroll} nestedScrollEnabled>
                                        {filteredCountryOptions.map((c) => {
                                            const selected = countryCode === c.code;
                                            return (
                                                <TouchableOpacity
                                                    key={`country-${c.code}`}
                                                    style={[
                                                        styles.dropdownItemRow,
                                                        selected && styles.dropdownItemRowActive,
                                                    ]}
                                                    onPress={() => handleSelectCountry(c.code)}
                                                >
                                                    <Text style={styles.dropdownItemMain}>
                                                        {c.flag} {c.name}
                                                    </Text>
                                                    <Text style={styles.dropdownItemCode}>
                                                        {c.cities.length} ciudades
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                        <TouchableOpacity
                                            style={styles.dropdownItemRow}
                                            onPress={() => handleSelectCountry(OTHER_COUNTRY_CODE)}
                                        >
                                            <Text style={styles.dropdownItemMain}>🌍 Otro país (escribir manual)</Text>
                                            <Text style={styles.dropdownItemCode}>Libre</Text>
                                        </TouchableOpacity>
                                    </ScrollView>
                                </View>
                            )}

                            {/* SELECTOR DESPLEGABLE DE CIUDADES EN CASCADA */}
                            {activePicker === 'city' && selectedCountryObj && (
                                <View style={styles.inlineDropdownPanel}>
                                    <TextInput
                                        style={styles.dropdownSearchInput}
                                        placeholder={`Buscar ciudad en ${selectedCountryObj.name}...`}
                                        placeholderTextColor="#8C827A"
                                        value={pickerSearch}
                                        onChangeText={setPickerSearch}
                                        autoCapitalize="none"
                                    />
                                    <ScrollView style={styles.dropdownListScroll} nestedScrollEnabled>
                                        {filteredCityOptions.map((cityName) => {
                                            const selected = citySelection === cityName;
                                            return (
                                                <TouchableOpacity
                                                    key={`city-${cityName}`}
                                                    style={[
                                                        styles.dropdownItemRow,
                                                        selected && styles.dropdownItemRowActive,
                                                    ]}
                                                    onPress={() => {
                                                        setCitySelection(cityName);
                                                        setCustomCity('');
                                                        setActivePicker(null);
                                                        setPickerSearch('');
                                                    }}
                                                >
                                                    <Text style={styles.dropdownItemMain}>📍 {cityName}</Text>
                                                    <Text style={styles.dropdownItemCode}>
                                                        {selectedCountryObj.name}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                        <TouchableOpacity
                                            style={styles.dropdownItemRow}
                                            onPress={() => {
                                                setCitySelection(OTHER_CITY_SENTINEL);
                                                setActivePicker(null);
                                                setPickerSearch('');
                                            }}
                                        >
                                            <Text style={styles.dropdownItemMain}>
                                                ✏️ Otra ciudad en {selectedCountryObj.name}...
                                            </Text>
                                            <Text style={styles.dropdownItemCode}>Manual</Text>
                                        </TouchableOpacity>
                                    </ScrollView>
                                </View>
                            )}

                            {/* BLOQUE 3: ESTILO, SILUETA & NOTAS PRIVADAS */}
                            <View style={styles.formSectionHeader}>
                                <Text style={styles.formSectionEyebrow}>3 · ESTILO DE ALTA COSTURA & NOTAS</Text>
                            </View>

                            <FormInput
                                label="Preferencias de estilo y silueta (opcional)"
                                placeholder="ej. Alta Costura, Silueta Estructurada, escotes limpios y entalle anatómico..."
                                value={stylePreferences}
                                onChangeText={setStylePreferences}
                                multiline
                                numberOfLines={2}
                                editable={!saving}
                            />

                            {/* CHIPS RÁPIDOS DE ESTILO Y SILUETA (1 CLIC) */}
                            <View style={styles.styleChipsSection}>
                                <Text style={styles.styleChipsHint}>ETIQUETAS RÁPIDAS (TOCA PARA AGREGAR O QUITAR):</Text>
                                <View style={styles.styleChipsWrap}>
                                    {COUTURE_STYLE_CHIPS.map((chip) => {
                                        const isActive = stylePreferences
                                            .split(',')
                                            .map((s) => s.trim().toLowerCase())
                                            .includes(chip.toLowerCase());
                                        return (
                                            <TouchableOpacity
                                                key={chip}
                                                onPress={() => handleToggleStyleChip(chip)}
                                                style={[
                                                    styles.styleChipBtn,
                                                    isActive && styles.styleChipBtnActive,
                                                ]}
                                                disabled={saving}
                                                activeOpacity={0.82}
                                            >
                                                <Text
                                                    style={[
                                                        styles.styleChipText,
                                                        isActive && styles.styleChipTextActive,
                                                    ]}
                                                >
                                                    {isActive ? '✓ ' : '+ '}{chip}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>

                            <FormInput
                                label="Notas privadas del Atelier (opcional)"
                                placeholder="Notas confidenciales de diseño, ocasiones especiales, detalles de confección..."
                                value={internalNotes}
                                onChangeText={setInternalNotes}
                                multiline
                                numberOfLines={2}
                                editable={!saving}
                            />

                            {/* Botones de acción del modal */}
                            <View style={styles.modalActionButtons}>
                                <FormButton
                                    title={
                                        modalMode === 'create'
                                            ? '✦ Guardar Clienta en el Atelier'
                                            : '✦ Guardar Cambios de Ficha'
                                    }
                                    onPress={handleSave}
                                    variant="primary"
                                    loading={saving || isUploadingPhoto}
                                />

                                <TouchableOpacity
                                    onPress={() => setIsModalOpen(false)}
                                    style={styles.cancelModalBtn}
                                    disabled={saving || isUploadingPhoto}
                                >
                                    <Text style={styles.cancelModalBtnText}>Cancelar</Text>
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL: CONFIRMACIÓN ARCHIVAR / ELIMINAR */}
            <Modal
                visible={confirmModal.visible}
                animationType="fade"
                transparent={true}
                onRequestClose={() => setConfirmModal({ visible: false, type: 'archive', client: null })}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.confirmBox}>
                        <Text style={styles.confirmTitle}>
                            {confirmModal.type === 'delete'
                                ? '¿Eliminar clienta definitivamente?'
                                : confirmModal.type === 'archive'
                                ? '¿Archivar clienta?'
                                : '¿Reactivar clienta?'}
                        </Text>
                        <Text style={styles.confirmDescription}>
                            {confirmModal.type === 'delete'
                                ? `Esta acción eliminará de forma irreversible la ficha de «${confirmModal.client?.full_name}». Si la clienta tiene proyectos o historial, se recomienda archivarla.`
                                : confirmModal.type === 'archive'
                                ? `«${confirmModal.client?.full_name}» pasará a la lista de archivadas. Podrás reactivarla en cualquier momento sin perder su historial.`
                                : `«${confirmModal.client?.full_name}» volverá a la lista de clientas activas.`}
                        </Text>

                        <View style={styles.confirmActionRow}>
                            <TouchableOpacity
                                onPress={() =>
                                    setConfirmModal({ visible: false, type: 'archive', client: null })
                                }
                                style={styles.confirmCancelBtn}
                                disabled={confirmActionLoading}
                            >
                                <Text style={styles.confirmCancelBtnText}>Cancelar</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                onPress={handleExecuteConfirmAction}
                                style={[
                                    styles.confirmSubmitBtn,
                                    confirmModal.type === 'delete' && styles.confirmDeleteBtn,
                                ]}
                                disabled={confirmActionLoading}
                            >
                                {confirmActionLoading ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.confirmSubmitBtnText}>
                                        {confirmModal.type === 'delete'
                                            ? 'Eliminar'
                                            : confirmModal.type === 'archive'
                                            ? 'Archivar'
                                            : 'Reactivar'}
                                    </Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F8F2E9', // Marfil cálido Atelier
    },
    content: {
        padding: 24,
        paddingBottom: 80,
        maxWidth: 1440,
        alignSelf: 'center',
        width: '100%',
    },
    topNavRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    backButton: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 20,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        ...Platform.select({
            web: { boxShadow: '0 2px 6px rgba(0,0,0,0.03)' },
            default: { elevation: 1 },
        }),
    },
    backButtonText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#171411',
        letterSpacing: 0.3,
    },
    newClientButton: {
        backgroundColor: '#A78350', // Oro Champagne
        paddingVertical: 10,
        paddingHorizontal: 22,
        borderRadius: 22,
        ...Platform.select({
            web: { boxShadow: '0 4px 12px rgba(167, 131, 80, 0.25)' },
            default: { elevation: 2 },
        }),
    },
    newClientButtonText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 0.4,
    },
    header: {
        marginBottom: 26,
    },
    brandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 6,
    },
    brand: {
        fontSize: 11,
        fontWeight: '800',
        color: '#A78350',
        letterSpacing: 2,
    },
    brandDot: {
        fontSize: 12,
        color: '#A78350',
    },
    brandAuthor: {
        fontSize: 11,
        fontWeight: '600',
        color: '#766B62',
        letterSpacing: 1.5,
    },
    title: {
        fontSize: 32,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.serif,
        letterSpacing: 0.5,
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 15,
        color: '#766B62',
        lineHeight: 22,
        maxWidth: 780,
    },
    successBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F3F8F2',
        borderLeftWidth: 4,
        borderLeftColor: '#2E7D32',
        borderRadius: 8,
        paddingVertical: 12,
        paddingHorizontal: 16,
        marginBottom: 20,
    },
    successText: {
        fontSize: 13,
        color: '#1B5E20',
        fontWeight: '600',
        flex: 1,
    },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#FDF2F2',
        borderLeftWidth: 4,
        borderLeftColor: '#C62828',
        borderRadius: 8,
        paddingVertical: 12,
        paddingHorizontal: 16,
        marginBottom: 20,
    },
    errorText: {
        fontSize: 13,
        color: '#B71C1C',
        fontWeight: '600',
        flex: 1,
    },
    dismissText: {
        fontSize: 15,
        color: '#766B62',
        paddingLeft: 12,
        fontWeight: '700',
    },
    controlsCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        marginBottom: 26,
        gap: 14,
        ...Platform.select({
            web: { boxShadow: '0 4px 14px rgba(23, 20, 17, 0.04)' },
            default: { elevation: 2 },
        }),
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FAF7F2',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    searchIcon: {
        fontSize: 16,
        marginRight: 10,
    },
    searchInput: {
        flex: 1,
        fontSize: 14,
        color: '#171411',
        padding: 0,
    },
    clearSearchBtn: {
        padding: 4,
    },
    clearSearchText: {
        fontSize: 14,
        color: '#766B62',
    },
    filterPillsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    filterPill: {
        paddingVertical: 7,
        paddingHorizontal: 16,
        borderRadius: 18,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
    },
    filterPillActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    filterPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#766B62',
        letterSpacing: 0.8,
    },
    filterPillTextActive: {
        color: '#FAF7F2',
    },
    filterCountBadge: {
        fontSize: 11,
        fontWeight: '600',
    },
    loadingBox: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 80,
        gap: 14,
    },
    loadingText: {
        fontSize: 14,
        color: '#766B62',
        fontStyle: 'italic',
    },
    emptyCard: {
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        backgroundColor: '#FFFFFF',
        marginBottom: 20,
        ...Platform.select({
            web: { boxShadow: '0 6px 20px rgba(23, 20, 17, 0.05)' },
            default: { elevation: 2 },
        }),
    },
    emptyStateImage: {
        width: '100%',
        height: 280,
    },
    emptyOverlay: {
        padding: 30,
        alignItems: 'center',
        textAlign: 'center',
        backgroundColor: '#FFFFFF',
    },
    emptyEyebrow: {
        fontSize: 11,
        fontWeight: '800',
        color: '#A78350',
        letterSpacing: 2,
        marginBottom: 6,
    },
    emptyTitle: {
        fontSize: 22,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.serif,
        marginBottom: 8,
        textAlign: 'center',
    },
    emptySubtitle: {
        fontSize: 14,
        color: '#766B62',
        textAlign: 'center',
        maxWidth: 580,
        lineHeight: 21,
        marginBottom: 20,
    },
    emptyActionButton: {
        backgroundColor: '#A78350',
        paddingVertical: 12,
        paddingHorizontal: 26,
        borderRadius: 22,
    },
    emptyActionButtonText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 0.4,
    },
    galleryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 20,
        justifyContent: 'flex-start',
    },
    clientCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 20,
        gap: 14,
        ...Platform.select({
            web: {
                boxShadow: '0 4px 16px rgba(23, 20, 17, 0.04)',
                transition: 'all 0.2s ease',
            },
            default: { elevation: 2 },
        }),
    },
    clientCardDesktop: {
        width: '32%',
        minWidth: 320,
    },
    clientCardTablet: {
        width: '48.4%',
        minWidth: 320,
    },
    clientCardMobile: {
        width: '100%',
    },
    cardHeaderRow: {
        flexDirection: 'row',
        gap: 14,
        alignItems: 'flex-start',
    },
    photoContainer: {
        position: 'relative',
        width: 90,
        height: 100,
        borderRadius: 10,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        backgroundColor: '#F8F2E9',
    },
    photoImage: {
        width: '100%',
        height: '100%',
    },
    photoTypeBadge: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        paddingVertical: 2,
        alignItems: 'center',
        justifyContent: 'center',
    },
    photoTypeReal: {
        backgroundColor: 'rgba(23, 20, 17, 0.82)',
    },
    photoTypeEditorial: {
        backgroundColor: 'rgba(167, 131, 80, 0.88)',
    },
    photoTypeBadgeText: {
        color: '#FFFFFF',
        fontSize: 8.5,
        fontWeight: '800',
        letterSpacing: 0.8,
    },
    identityCol: {
        flex: 1,
        justifyContent: 'flex-start',
        gap: 4,
    },
    statusBadgeRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 2,
    },
    statusBadge: {
        paddingVertical: 2,
        paddingHorizontal: 8,
        borderRadius: 4,
        borderWidth: 1,
    },
    badgeActive: {
        backgroundColor: '#FBF8F3',
        borderColor: '#A78350',
    },
    badgeArchived: {
        backgroundColor: '#F5F5F5',
        borderColor: '#CCCCCC',
    },
    statusBadgeText: {
        fontSize: 9.5,
        fontWeight: '800',
        letterSpacing: 0.6,
    },
    badgeActiveText: {
        color: '#A78350',
    },
    badgeArchivedText: {
        color: '#766B62',
    },
    registrationDateText: {
        fontSize: 11,
        color: '#8C827A',
    },
    clientFullName: {
        fontSize: 18,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.serif,
        lineHeight: 22,
        marginBottom: 2,
    },
    contactItemsWrap: {
        gap: 2,
        marginTop: 2,
    },
    contactItemText: {
        fontSize: 12,
        color: '#766B62',
    },
    stylePreferencesBox: {
        backgroundColor: '#FAF7F2',
        borderRadius: 8,
        borderLeftWidth: 3,
        borderLeftColor: '#A78350',
        paddingVertical: 8,
        paddingHorizontal: 12,
        gap: 3,
    },
    stylePreferencesPlaceholder: {
        backgroundColor: '#FAF7F2',
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 12,
    },
    placeholderText: {
        fontSize: 11.5,
        color: '#A59D94',
        fontStyle: 'italic',
    },
    sectionEyebrow: {
        fontSize: 9.5,
        fontWeight: '800',
        color: '#A78350',
        letterSpacing: 1,
    },
    stylePreferencesText: {
        fontSize: 12.5,
        color: '#171411',
        fontStyle: 'italic',
        lineHeight: 18,
    },
    internalNotesBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        paddingVertical: 8,
        paddingHorizontal: 12,
        gap: 3,
    },
    internalNotesEyebrow: {
        fontSize: 9,
        fontWeight: '800',
        color: '#766B62',
        letterSpacing: 0.8,
    },
    internalNotesText: {
        fontSize: 12,
        color: '#766B62',
        lineHeight: 17,
    },
    dossierHeroButton: {
        backgroundColor: '#171411', // Negro Atelier
        borderRadius: 10,
        paddingVertical: 12,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#A78350',
        marginTop: 4,
        ...Platform.select({
            web: { boxShadow: '0 3px 10px rgba(23, 20, 17, 0.15)' },
            default: { elevation: 2 },
        }),
    },
    dossierHeroButtonText: {
        color: '#F8F2E9',
        fontSize: 13,
        fontWeight: '700',
        letterSpacing: 0.6,
    },
    secondaryActionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: '#F0E8DC',
        paddingTop: 10,
        marginTop: 2,
    },
    viewDetailButton: {
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 6,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
    },
    viewDetailButtonText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#171411',
    },
    rightSecondaryButtons: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    archiveSmallBtn: {
        paddingVertical: 4,
        paddingHorizontal: 6,
    },
    archiveSmallBtnText: {
        fontSize: 11.5,
        color: '#766B62',
        fontWeight: '600',
    },
    deleteSmallBtn: {
        paddingVertical: 4,
        paddingHorizontal: 6,
    },
    deleteSmallBtnText: {
        fontSize: 11.5,
        color: '#C62828',
        fontWeight: '600',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.6)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    modalCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        width: '100%',
        maxWidth: 740,
        maxHeight: '92%',
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#D9C8AE',
        ...Platform.select({
            web: { boxShadow: '0 18px 46px rgba(23,20,17,0.28)' },
            default: { elevation: 8 },
        }),
    },
    modalHeaderObsidian: {
        backgroundColor: '#171411',
        paddingHorizontal: 24,
        paddingVertical: 20,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 14,
        borderBottomWidth: 2,
        borderBottomColor: '#C9A46C',
    },
    modalEyebrowObsidian: {
        fontSize: 10,
        fontWeight: '800',
        color: '#DFBD83',
        letterSpacing: 1.6,
        marginBottom: 4,
    },
    modalTitleObsidian: {
        fontSize: 22,
        fontWeight: '700',
        color: '#FAF7F2',
        fontFamily: typography.serif,
    },
    modalSubtitleObsidian: {
        fontSize: 12,
        color: '#B8ADA0',
        marginTop: 4,
    },
    closeModalButtonObsidian: {
        width: 34,
        height: 34,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.1)',
        borderWidth: 1,
        borderColor: 'rgba(223,189,131,0.35)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeModalTextObsidian: {
        fontSize: 16,
        color: '#FAF7F2',
        fontWeight: '700',
    },
    modalScrollBody: {
        padding: 24,
        paddingBottom: 14,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 16,
    },
    modalEyebrow: {
        fontSize: 10,
        fontWeight: '800',
        color: '#A78350',
        letterSpacing: 1.5,
        marginBottom: 4,
    },
    modalTitle: {
        fontSize: 22,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.serif,
    },
    closeModalButton: {
        padding: 6,
    },
    closeModalText: {
        fontSize: 20,
        color: '#766B62',
        fontWeight: '600',
    },
    modalScroll: {
        flex: 1,
    },
    photoUploadSection: {
        marginBottom: 16,
        padding: 16,
        backgroundColor: '#FAF7F2',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E6D9C8',
    },
    photoSectionLabel: {
        fontSize: 11,
        fontWeight: '800',
        color: '#171411',
        letterSpacing: 1,
        marginBottom: 12,
    },
    photoUploadRow: {
        flexDirection: 'row',
        gap: 16,
        alignItems: 'center',
    },
    photoUploadPreviewWrapper: {
        position: 'relative',
        width: 100,
        height: 110,
        borderRadius: 10,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#A78350',
        backgroundColor: '#FFFFFF',
    },
    photoUploadPreview: {
        width: '100%',
        height: '100%',
    },
    photoPreviewBadge: {
        position: 'absolute',
        top: 6,
        right: 6,
        backgroundColor: '#2E7D32',
        width: 20,
        height: 20,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    photoPreviewBadgeText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '800',
    },
    photoUploadControls: {
        flex: 1,
        gap: 8,
    },
    uploadPhotoButton: {
        backgroundColor: '#171411',
        paddingVertical: 9,
        paddingHorizontal: 16,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#A78350',
        alignItems: 'center',
    },
    uploadPhotoButtonText: {
        color: '#F8F2E9',
        fontSize: 12.5,
        fontWeight: '700',
    },
    deletePhotoButton: {
        backgroundColor: '#FAF0F0',
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#FFCDD2',
        alignItems: 'center',
    },
    deletePhotoButtonText: {
        color: '#C62828',
        fontSize: 11.5,
        fontWeight: '600',
    },
    photoFormatHint: {
        fontSize: 11,
        color: '#766B62',
        lineHeight: 15,
    },
    photoLoadingInline: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 4,
    },
    photoLoadingText: {
        fontSize: 11.5,
        color: '#A78350',
        fontStyle: 'italic',
    },
    photoStatusSuccessText: {
        fontSize: 12,
        color: '#2E7D32',
        fontWeight: '600',
        marginTop: 2,
    },
    modalDivider: {
        height: 1,
        backgroundColor: '#E6D9C8',
        marginVertical: 14,
    },
    modalActionButtons: {
        gap: 12,
        marginTop: 20,
        paddingBottom: 16,
    },
    cancelModalBtn: {
        paddingVertical: 12,
        alignItems: 'center',
    },
    cancelModalBtnText: {
        color: '#766B62',
        fontSize: 14,
        fontWeight: '600',
    },
    confirmBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        padding: 24,
        maxWidth: 420,
        width: '100%',
        gap: 14,
    },
    confirmTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.serif,
    },
    confirmDescription: {
        fontSize: 14,
        color: '#766B62',
        lineHeight: 20,
    },
    confirmActionRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 12,
        marginTop: 8,
    },
    confirmCancelBtn: {
        paddingVertical: 9,
        paddingHorizontal: 16,
        borderRadius: 8,
        backgroundColor: '#FAF7F2',
    },
    confirmCancelBtnText: {
        fontSize: 13,
        color: '#766B62',
        fontWeight: '600',
    },
    confirmSubmitBtn: {
        paddingVertical: 9,
        paddingHorizontal: 20,
        borderRadius: 8,
        backgroundColor: '#171411',
    },
    confirmDeleteBtn: {
        backgroundColor: '#C62828',
    },
    confirmSubmitBtnText: {
        fontSize: 13,
        color: '#FFFFFF',
        fontWeight: '700',
    },

    // Nuevos estilos M01: Higiene Directorio, WhatsApp, Campos Internacionales & Chips
    filterPillGoldActive: {
        backgroundColor: '#FAF3E6',
        borderColor: '#C9A46C',
    },
    filterPillGoldActiveText: {
        color: '#7A5828',
        fontWeight: '800',
    },
    emptyActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 10,
        marginTop: 4,
    },
    emptySecondaryButton: {
        paddingVertical: 11,
        paddingHorizontal: 18,
        borderRadius: 10,
        backgroundColor: 'rgba(255,255,255,0.92)',
        borderWidth: 1,
        borderColor: '#C9A46C',
    },
    emptySecondaryButtonText: {
        color: '#171411',
        fontSize: 13,
        fontWeight: '700',
    },
    leftSecondaryButtons: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    whatsAppQuickBtn: {
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 6,
        backgroundColor: '#EDF7F0',
        borderWidth: 1,
        borderColor: '#B8DEC4',
    },
    whatsAppQuickBtnText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#1E6B3C',
    },
    formSectionHeader: {
        marginTop: 8,
        marginBottom: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#EFE7DB',
    },
    formSectionEyebrow: {
        fontSize: 10.5,
        fontWeight: '800',
        letterSpacing: 1.2,
        color: '#8A6A4A',
    },
    twoColRow: {
        flexDirection: 'row',
        gap: 14,
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    twoColStack: {
        flexDirection: 'column',
    },
    twoColItem: {
        flex: 1,
        width: '100%',
    },
    customFieldLabel: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.9,
        color: '#2B241D',
        marginBottom: 7,
    },
    phoneCompositeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    dialCodeTrigger: {
        height: 46,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C9A46C',
        justifyContent: 'center',
        alignItems: 'center',
    },
    dialCodeTriggerText: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#FCF6BA',
    },
    customDialInput: {
        height: 46,
        width: 64,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#DDD2C0',
        backgroundColor: '#FAF7F2',
        paddingHorizontal: 8,
        fontSize: 13,
        fontWeight: '700',
        color: '#171411',
    },
    phoneNumberInput: {
        flex: 1,
        height: 46,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#DDD2C0',
        backgroundColor: '#FAF7F2',
        paddingHorizontal: 12,
        fontSize: 14,
        color: '#171411',
    },
    inputBorderError: {
        borderColor: '#C62828',
        backgroundColor: '#FFF5F5',
    },
    fieldMicroHint: {
        fontSize: 11,
        color: '#7E746A',
        marginTop: 4,
    },
    fieldSuccessHint: {
        fontSize: 11,
        color: '#2E6B46',
        fontWeight: '700',
        marginTop: 5,
    },
    fieldErrorInline: {
        fontSize: 11,
        color: '#C62828',
        fontWeight: '600',
        marginTop: 5,
    },
    inlineWarningBox: {
        marginTop: 4,
        backgroundColor: '#FFF7E8',
        borderLeftWidth: 3,
        borderLeftColor: '#C98A2E',
        paddingVertical: 6,
        paddingHorizontal: 9,
        borderRadius: 6,
    },
    inlineWarningText: {
        fontSize: 11,
        color: '#7D5314',
        fontWeight: '600',
        lineHeight: 16,
    },
    selectorTrigger: {
        height: 46,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#DDD2C0',
        backgroundColor: '#FAF7F2',
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    selectorTriggerText: {
        flex: 1,
        fontSize: 14,
        fontWeight: '600',
        color: '#171411',
    },
    selectorPlaceholderText: {
        color: '#8C827A',
        fontWeight: '400',
    },
    selectorChevron: {
        fontSize: 13,
        color: '#8A6A4A',
        fontWeight: '700',
    },
    customInlineInput: {
        marginTop: 8,
        height: 42,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#C9A46C',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 12,
        fontSize: 13.5,
        color: '#171411',
    },
    customInlineInputTop: {
        height: 46,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#DDD2C0',
        backgroundColor: '#FAF7F2',
        paddingHorizontal: 12,
        fontSize: 14,
        color: '#171411',
    },
    inlineDropdownPanel: {
        marginBottom: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#C9A46C',
        backgroundColor: '#FFFFFF',
        padding: 10,
        ...Platform.select({
            web: { boxShadow: '0 8px 20px rgba(23,20,17,0.12)' },
            default: { elevation: 4 },
        }),
    },
    dropdownSearchInput: {
        height: 38,
        borderRadius: 8,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        paddingHorizontal: 10,
        fontSize: 13,
        color: '#171411',
        marginBottom: 8,
    },
    dropdownListScroll: {
        maxHeight: 190,
    },
    dropdownItemRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 9,
        paddingHorizontal: 10,
        borderRadius: 8,
    },
    dropdownItemRowActive: {
        backgroundColor: '#FAF3E6',
    },
    dropdownItemMain: {
        fontSize: 13.5,
        fontWeight: '600',
        color: '#171411',
    },
    dropdownItemCode: {
        fontSize: 12,
        fontWeight: '700',
        color: '#8A6A4A',
    },
    styleChipsSection: {
        marginTop: -4,
        marginBottom: 14,
        gap: 8,
    },
    styleChipsHint: {
        fontSize: 9.5,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#8A6A4A',
    },
    styleChipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 7,
    },
    styleChipBtn: {
        paddingVertical: 6,
        paddingHorizontal: 11,
        borderRadius: 999,
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E2D6C3',
    },
    styleChipBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#C9A46C',
    },
    styleChipText: {
        fontSize: 11.5,
        fontWeight: '600',
        color: '#4F453B',
    },
    styleChipTextActive: {
        color: '#FCF6BA',
        fontWeight: '700',
    },
    sectionSwitcherRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 16,
    },
    sectionSwitchBtn: {
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2D6C3',
        backgroundColor: '#FAF7F2',
    },
    sectionSwitchBtnAlert: {
        borderColor: '#A78350',
        backgroundColor: '#FBF3E4',
    },
    sectionSwitchBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    sectionSwitchText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.sans,
    },
    sectionSwitchTextActive: {
        color: '#F8F2E9',
    },
    heroCard: {
        backgroundColor: '#171411',
        borderRadius: 20,
        padding: 22,
        marginBottom: 18,
        borderWidth: 1,
        borderColor: '#362D24',
        ...Platform.select({
            web: { boxShadow: '0 10px 30px rgba(23, 20, 17, 0.14)' },
            default: { elevation: 4 },
        }),
    },
    heroTopBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        marginBottom: 18,
    },
    heroBackBtn: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.32)',
    },
    heroBackBtnText: {
        color: '#F6F0E4',
        fontSize: 12.5,
        fontWeight: '700',
    },
    heroRightActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
    },
    heroSecondaryBtn: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
        backgroundColor: 'rgba(200, 168, 112, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.45)',
    },
    heroSecondaryBtnText: {
        color: '#EFE1C6',
        fontSize: 12.5,
        fontWeight: '700',
    },
    heroPrimaryBtn: {
        paddingVertical: 9,
        paddingHorizontal: 18,
        borderRadius: 999,
        backgroundColor: '#C8A870',
    },
    heroPrimaryBtnText: {
        color: '#171411',
        fontSize: 13,
        fontWeight: '800',
    },
    heroEyebrow: {
        fontSize: 10.5,
        fontWeight: '800',
        letterSpacing: 1.8,
        color: '#C8A870',
        marginBottom: 6,
    },
    heroTitle: {
        fontSize: 30,
        fontWeight: '700',
        color: '#FAF6EE',
        fontFamily: typography.serif,
        marginBottom: 6,
    },
    heroSubtitle: {
        fontSize: 13.5,
        color: '#D7CBB8',
        lineHeight: 20,
        marginBottom: 18,
        maxWidth: 780,
    },
    heroKpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    heroKpiCard: {
        flex: 1,
        minWidth: 180,
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.24)',
        paddingVertical: 12,
        paddingHorizontal: 14,
    },
    heroKpiCardHighlight: {
        borderColor: '#C8A870',
        backgroundColor: 'rgba(200, 168, 112, 0.11)',
    },
    heroKpiValue: {
        fontSize: 24,
        fontWeight: '800',
        color: '#FAF6EE',
        fontFamily: typography.serif,
    },
    heroKpiValueGold: {
        color: '#F3D299',
    },
    heroKpiLabel: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1,
        color: '#C8A870',
        marginTop: 2,
    },
    heroKpiHint: {
        fontSize: 11,
        color: '#BEB19E',
        marginTop: 4,
    },
    searchAndViewRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
    },
    viewSortGroup: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 6,
    },
    modeBtn: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        backgroundColor: '#FAF7F2',
    },
    modeBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    modeBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#5B5147',
    },
    modeBtnTextActive: {
        color: '#FAF6EE',
    },
    sortBtn: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#D6C2A3',
        backgroundColor: '#FBF6EC',
    },
    sortBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#7A5B32',
    },
    emailQuickBtn: {
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: '#FAF5EB',
        borderWidth: 1,
        borderColor: '#DECBA8',
    },
    emailQuickBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#7A5B32',
    },
    compactListContainer: {
        gap: 10,
    },
    compactRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        paddingVertical: 12,
        paddingHorizontal: 14,
    },
    compactRowMobile: {
        flexDirection: 'column',
        alignItems: 'stretch',
    },
    compactMainTouch: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    compactAvatar: {
        width: 46,
        height: 46,
        borderRadius: 10,
        backgroundColor: '#F8F2E9',
        borderWidth: 1,
        borderColor: '#E6D9C8',
    },
    compactInfoCol: {
        flex: 1,
        gap: 3,
    },
    compactTitleRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    compactName: {
        fontSize: 15.5,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.serif,
    },
    compactMetaText: {
        fontSize: 12.5,
        color: '#6A5F55',
    },
    testRecordBadge: {
        paddingVertical: 2,
        paddingHorizontal: 7,
        borderRadius: 6,
        backgroundColor: '#F3ECE0',
        borderWidth: 1,
        borderColor: '#D6C2A3',
    },
    testRecordBadgeText: {
        fontSize: 9.5,
        fontWeight: '800',
        color: '#8A6A4A',
        letterSpacing: 0.6,
    },
    compactActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    compactPrimaryBtn: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 9,
        backgroundColor: '#171411',
    },
    compactPrimaryBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#FAF6EE',
    },
    paginationBar: {
        marginTop: 22,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 14,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    paginationInfo: {
        fontSize: 12.5,
        fontWeight: '600',
        color: '#6A5F55',
    },
    paginationButtons: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    pageBtn: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 9,
        backgroundColor: '#171411',
    },
    pageBtnDisabled: {
        opacity: 0.4,
    },
    pageBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#FAF6EE',
    },
    pageBtnSecondary: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 9,
        backgroundColor: '#FAF5EB',
        borderWidth: 1,
        borderColor: '#DECBA8',
    },
    pageBtnSecondaryText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#7A5B32',
    },
});
