// ==============================================================================
// ATELIER DIGITAL — GESTOR CENTRALIZADO DE THE JOURNAL (EVENTOS, NOTICIAS, PRENSA)
// Archivo: src/components/journal/EditorialJournalManager.tsx
// ==============================================================================
// Compartido entre app/(admin)/journal.tsx y app/(designer)/journal.tsx.
// Reutiliza la autenticación, tema y convenciones de Atelier Digital sin CMS externo.
// Permite gestionar:
//   A. Eventos (crear/editar/eliminar, publicar, destacar, línea de tiempo manual,
//      imagen hero y galería ordenable).
//   B. Noticias y publicaciones (manuales o borrador desde URL, ES/EN, estado
//      borrador/publicado/archivado, portada y galería).
//   C. Fuentes oficiales RSS/Atom/WP-JSON con botón "ACTUALIZAR FUENTES"
//      (importa exclusivamente como BORRADOR para aprobación administrativa).
// ==============================================================================

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { FormButton } from '../FormButton';
import { FormInput } from '../FormInput';
import {
    EDITORIAL_CATEGORIES,
    EDITORIAL_CATEGORY_LABELS,
    EDITORIAL_EVENT_STATUSES,
    EDITORIAL_EVENT_STATUS_LABELS,
    EDITORIAL_GALLERY_MAX_ITEMS,
    EditorialEvent,
    EditorialGalleryImage,
    EditorialPost,
    EditorialPostLanguage,
    EditorialPublicationStatus,
    EditorialSource,
    EditorialSourceType,
} from '../../types/editorial';
import {
    deleteEditorialEvent,
    deleteEditorialPost,
    deleteEditorialSource,
    fetchAdminEditorialBundle,
    fetchUrlMetadataDraft,
    saveEditorialEvent,
    saveEditorialPost,
    saveEditorialSource,
    syncEditorialSourceToDrafts,
} from '../../services/editorialService';
import {
    removeEditorialImage,
    uploadEditorialImage,
    validateEditorialMediaFile,
} from '../../services/editorialMediaService';
import {
    removeGalleryImage,
    reorderGalleryImages,
    resolveEditorialImageSource,
    slugifyEditorialText,
} from '../../utils/editorialHelpers';
import { LOCAL_EDITORIAL_ASSET_META } from '../../data/editorialDefaults';

const BRAND_LOGO = require('../../../assets/logo_transparent.png');

type ManagerTab = 'events' | 'posts' | 'sources';

export interface EditorialJournalManagerProps {
    backRoute: '/(admin)' | '/(designer)';
    backLabel: string;
    roleLabel: string;
}

function createEmptyEvent(): EditorialEvent {
    return {
        id: '',
        slug: '',
        title_es: '',
        title_en: '',
        subtitle_es: '',
        subtitle_en: '',
        summary_es: '',
        summary_en: '',
        content_es: '',
        content_en: '',
        cta_label_es: 'CONOCE EL EVENTO',
        cta_label_en: 'DISCOVER THE EVENT',
        collection_name: '',
        organizer_name: '',
        event_date: new Date().toISOString().slice(0, 10),
        event_time_label: '',
        location_name: '',
        location_address: '',
        category: 'runway_events',
        event_status: 'upcoming',
        hero_image_path: '',
        hero_image_alt_es: '',
        hero_image_alt_en: '',
        gallery: [],
        external_url: null,
        is_published: false,
        is_featured: false,
        vip_portal_only: false,
        display_order: 10,
        seo_title_es: '',
        seo_title_en: '',
        seo_description_es: '',
        seo_description_en: '',
    };
}

function createEmptyPost(): EditorialPost {
    return {
        id: '',
        slug: '',
        title_es: '',
        title_en: '',
        summary_es: '',
        summary_en: '',
        content_es: '',
        content_en: '',
        category: 'press_interviews',
        primary_language: 'both',
        published_date: new Date().toISOString().slice(0, 10),
        cover_image_path: '',
        cover_image_alt_es: '',
        cover_image_alt_en: '',
        gallery: [],
        external_source_url: null,
        external_source_name: '',
        related_event_id: null,
        origin_type: 'manual',
        publication_status: 'draft',
        is_featured: false,
        vip_portal_only: false,
        display_order: 10,
        seo_title_es: '',
        seo_title_en: '',
        seo_description_es: '',
        seo_description_en: '',
    };
}

export function EditorialJournalManager({
    backRoute,
    backLabel,
    roleLabel,
}: EditorialJournalManagerProps) {
    const { signOut } = useAuth();
    const { width } = useWindowDimensions();
    const isDesktop = width >= 920;
    const isMobile = width < 680;
    const [activeTab, setActiveTab] = useState<ManagerTab>('events');
    const [loading, setLoading] = useState(true);
    const [schemaPending, setSchemaPending] = useState(false);
    const [events, setEvents] = useState<EditorialEvent[]>([]);
    const [posts, setPosts] = useState<EditorialPost[]>([]);
    const [sources, setSources] = useState<EditorialSource[]>([]);
    const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);

    // Editores activos
    const [editingEvent, setEditingEvent] = useState<EditorialEvent | null>(null);
    const [editingPost, setEditingPost] = useState<EditorialPost | null>(null);
    const [saving, setSaving] = useState(false);
    const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);

    // Importador desde URL
    const [importUrl, setImportUrl] = useState('');
    const [importingUrl, setImportingUrl] = useState(false);

    // Fuentes RSS/Atom/WP-JSON
    const [sourceName, setSourceName] = useState('');
    const [sourceUrl, setSourceUrl] = useState('');
    const [sourceType, setSourceType] = useState<EditorialSourceType>('rss');
    const [sourceKeyword, setSourceKeyword] = useState('Katherine Carroll');
    const [syncingSources, setSyncingSources] = useState(false);

    // Selector web oculto para carga inmediata
    const webFileInputRef = useRef<HTMLInputElement | null>(null);
    const pendingUploadCallbackRef = useRef<((path: string) => void) | null>(null);
    const pendingUploadFolderRef = useRef<'events' | 'posts'>('events');

    const loadAll = useCallback(async () => {
        setLoading(true);
        const res = await fetchAdminEditorialBundle();
        setEvents(res.events);
        setPosts(res.posts);
        setSources(res.sources);
        setSchemaPending(res.schemaPendingMigration);
        if (res.error) {
            setBanner({ text: res.error, isError: true });
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        let active = true;
        (async () => {
            const res = await fetchAdminEditorialBundle();
            if (!active) return;
            setEvents(res.events);
            setPosts(res.posts);
            setSources(res.sources);
            setSchemaPending(res.schemaPendingMigration);
            if (res.error) {
                setBanner({ text: res.error, isError: true });
            }
            setLoading(false);
        })();
        return () => {
            active = false;
        };
    }, []);

    const triggerImageUpload = async (
        targetKey: string,
        folder: 'events' | 'posts',
        onUploaded: (storagePath: string) => void,
    ) => {
        setBanner(null);
        if (Platform.OS === 'web') {
            pendingUploadCallbackRef.current = onUploaded;
            pendingUploadFolderRef.current = folder;
            setUploadingTarget(targetKey);
            webFileInputRef.current?.click();
            return;
        }

        try {
            const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!perm.granted) {
                setBanner({
                    text: 'Se requiere permiso de galería para subir fotografía editorial.',
                    isError: true,
                });
                return;
            }
            const picked = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                quality: 0.9,
            });
            if (picked.canceled || !picked.assets?.[0]) return;
            const asset = picked.assets[0];
            const fileName = asset.fileName || `editorial_${Date.now()}.jpg`;
            const mimeType = asset.mimeType || 'image/jpeg';

            setUploadingTarget(targetKey);
            const response = await fetch(asset.uri);
            const blob = await response.blob();
            const sizeBytes = asset.fileSize || blob.size;

            const upRes = await uploadEditorialImage(
                { fileName, mimeType, sizeBytes, body: blob },
                folder,
            );
            setUploadingTarget(null);

            if (!upRes.success || !upRes.storagePath) {
                setBanner({ text: upRes.error || 'No se pudo subir la imagen.', isError: true });
                return;
            }
            onUploaded(upRes.storagePath);
            setBanner({
                text: 'Fotografía cargada en editorial-media. Guarda el registro para publicar.',
                isError: false,
            });
        } catch (err: unknown) {
            setUploadingTarget(null);
            setBanner({
                text: err instanceof Error ? err.message : 'Error cargando imagen.',
                isError: true,
            });
        }
    };

    const handleWebFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        const cb = pendingUploadCallbackRef.current;
        const folder = pendingUploadFolderRef.current;
        if (!file || !cb) {
            setUploadingTarget(null);
            return;
        }

        const validation = validateEditorialMediaFile({
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
        });
        if (!validation.valid) {
            setUploadingTarget(null);
            setBanner({ text: validation.error || 'Archivo inválido.', isError: true });
            return;
        }

        const upRes = await uploadEditorialImage(
            { fileName: file.name, mimeType: file.type, sizeBytes: file.size, body: file },
            folder,
        );
        setUploadingTarget(null);

        if (!upRes.success || !upRes.storagePath) {
            setBanner({ text: upRes.error || 'No se pudo subir la imagen.', isError: true });
            return;
        }
        cb(upRes.storagePath);
        setBanner({
            text: 'Fotografía cargada en editorial-media. Pulsa "Guardar" para confirmar.',
            isError: false,
        });
    };

    // =========================================================================
    // ACCIONES DE EVENTOS
    // =========================================================================
    const handleSaveEvent = async () => {
        if (!editingEvent) return;
        setSaving(true);
        setBanner(null);
        const res = await saveEditorialEvent(editingEvent);
        setSaving(false);
        if (!res.success) {
            setBanner({ text: res.error || 'No se pudo guardar el evento.', isError: true });
            return;
        }
        setBanner({ text: 'Evento editorial guardado exitosamente.', isError: false });
        setEditingEvent(null);
        await loadAll();
    };

    const handleDeleteEvent = async (ev: EditorialEvent) => {
        setBanner(null);
        const res = await deleteEditorialEvent(ev.id);
        if (!res.success) {
            setBanner({ text: res.error || 'No se pudo eliminar el evento.', isError: true });
            return;
        }
        if (ev.hero_image_path && !ev.hero_image_path.startsWith('local:')) {
            removeEditorialImage(ev.hero_image_path).catch(() => {});
        }
        setBanner({ text: 'Evento eliminado.', isError: false });
        await loadAll();
    };

    const handleToggleEventPublish = async (ev: EditorialEvent) => {
        setBanner(null);
        const res = await saveEditorialEvent({ ...ev, is_published: !ev.is_published });
        if (!res.success) {
            setBanner({ text: res.error || 'No se pudo actualizar visibilidad.', isError: true });
            return;
        }
        setBanner({
            text: !ev.is_published
                ? 'Evento publicado en la landing y /journal.'
                : 'Evento ocultado del sitio público.',
            isError: false,
        });
        await loadAll();
    };

    // =========================================================================
    // ACCIONES DE NOTICIAS / PUBLICACIONES
    // =========================================================================
    const handleSavePost = async () => {
        if (!editingPost) return;
        setSaving(true);
        setBanner(null);
        const res = await saveEditorialPost(editingPost);
        setSaving(false);
        if (!res.success) {
            setBanner({ text: res.error || 'No se pudo guardar la publicación.', isError: true });
            return;
        }
        setBanner({
            text:
                res.data?.publication_status === 'published'
                    ? 'Publicación guardada y publicada en The Journal.'
                    : 'Borrador editorial guardado (no visible al público hasta publicar).',
            isError: false,
        });
        setEditingPost(null);
        await loadAll();
    };

    const handleDeletePost = async (post: EditorialPost) => {
        setBanner(null);
        const res = await deleteEditorialPost(post.id);
        if (!res.success) {
            setBanner({ text: res.error || 'No se pudo eliminar la publicación.', isError: true });
            return;
        }
        if (post.cover_image_path && !post.cover_image_path.startsWith('local:')) {
            removeEditorialImage(post.cover_image_path).catch(() => {});
        }
        setBanner({ text: 'Publicación eliminada.', isError: false });
        await loadAll();
    };

    const handleImportFromUrl = async () => {
        if (!importUrl.trim()) return;
        setImportingUrl(true);
        setBanner(null);
        const res = await fetchUrlMetadataDraft(importUrl.trim());
        setImportingUrl(false);

        const baseDraft = createEmptyPost();
        baseDraft.origin_type = 'url_import';
        baseDraft.publication_status = 'draft'; // SIEMPRE borrador
        baseDraft.external_source_url = importUrl.trim();

        if (res.data) {
            baseDraft.title_es = res.data.title;
            baseDraft.title_en = res.data.title;
            baseDraft.slug = slugifyEditorialText(res.data.title);
            baseDraft.summary_es = res.data.summary;
            baseDraft.summary_en = res.data.summary;
            baseDraft.content_es = res.data.summary;
            baseDraft.content_en = res.data.summary;
            baseDraft.external_source_name = res.data.sourceName;
            setBanner({
                text: 'Metadatos cargados en modo BORRADOR. Revisa, sube una portada verificada y guarda.',
                isError: false,
            });
        } else {
            setBanner({
                text:
                    res.error ||
                    'Se creó un borrador con la URL registrada para que completes los campos manualmente.',
                isError: true,
            });
        }

        setEditingPost(baseDraft);
        setImportUrl('');
    };

    // =========================================================================
    // ACCIONES DE FUENTES OFICIALES RSS / ATOM / WP-JSON
    // =========================================================================
    const handleAddSource = async () => {
        setSaving(true);
        setBanner(null);
        const res = await saveEditorialSource({
            name: sourceName,
            source_url: sourceUrl,
            source_type: sourceType,
            keyword_filter: sourceKeyword,
            is_active: true,
        });
        setSaving(false);
        if (!res.success) {
            setBanner({ text: res.error || 'No se pudo guardar la fuente.', isError: true });
            return;
        }
        setSourceName('');
        setSourceUrl('');
        setBanner({ text: 'Fuente oficial registrada.', isError: false });
        await loadAll();
    };

    const handleSyncAllSources = async () => {
        const activeSources = sources.filter((s) => s.is_active);
        if (activeSources.length === 0) {
            setBanner({ text: 'No hay fuentes activas configuradas.', isError: true });
            return;
        }
        setSyncingSources(true);
        setBanner(null);
        const existingUrls = posts
            .map((p) => p.external_source_url || '')
            .filter(Boolean);

        let totalImported = 0;
        let lastError: string | null = null;
        for (const src of activeSources) {
            const res = await syncEditorialSourceToDrafts(src, existingUrls);
            totalImported += res.importedCount;
            if (res.error) lastError = res.error;
        }
        setSyncingSources(false);

        if (lastError && totalImported === 0) {
            setBanner({ text: lastError, isError: true });
        } else {
            setBanner({
                text:
                    totalImported > 0
                        ? `Se importaron ${totalImported} novedad(es) como BORRADOR para tu revisión antes de publicar.`
                        : 'Fuentes consultadas: sin novedades pendientes de importar.',
                isError: false,
            });
        }
        await loadAll();
    };

    const handleRemoveGalleryItem = (
        list: EditorialGalleryImage[],
        item: EditorialGalleryImage,
        onUpdate: (next: EditorialGalleryImage[]) => void,
    ) => {
        onUpdate(removeGalleryImage(list, item.id));
        if (item.image_path && !item.image_path.startsWith('local:')) {
            removeEditorialImage(item.image_path).catch(() => {});
        }
    };

    return (
        <ScrollView style={styles.root} contentContainerStyle={styles.content}>
            {Platform.OS === 'web' ? (
                // Input nativo oculto para selección directa de archivos en web
                <input
                    ref={webFileInputRef as any}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    onChange={handleWebFileChange as any}
                />
            ) : null}

            {/* Cabecera Editorial de Lujo unificada con Panel de Administración */}
            <View style={styles.topEditorialHeader}>
                <View
                    style={[
                        styles.topEditorialInner,
                        isMobile && styles.topEditorialInnerMobile,
                    ]}
                >
                    <View style={styles.topBrandCluster}>
                        <View style={styles.topLogoMedallion}>
                            <Image
                                source={BRAND_LOGO}
                                style={styles.topLogoImg}
                                resizeMode="contain"
                            />
                        </View>
                        <View style={styles.topBrandTextCol}>
                            <Text style={styles.topEyebrowText}>
                                ✦ BY KATHERINE CARROLL · GESTIÓN EDITORIAL ({roleLabel})
                            </Text>
                            <Text style={styles.topTitle}>
                                The Journal — Eventos, Noticias y Prensa
                            </Text>
                            <Text style={styles.topSubtitle}>
                                Administra pasarelas NYFW, galerías completas, artículos bilingües y fuentes oficiales
                            </Text>
                        </View>
                    </View>

                    <View style={styles.topActionsCluster}>
                        <TouchableOpacity
                            style={styles.topActionPill}
                            onPress={() => router.push(backRoute as any)}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.topActionPillText}>← {backLabel}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.topActionPill}
                            onPress={() => router.push('/journal' as any)}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.topActionPillText}>✦ Ver público ↗</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.topSignOutPill}
                            onPress={() => void signOut()}
                            activeOpacity={0.82}
                        >
                            <Text style={styles.topSignOutPillText}>⎋ Cerrar Sesión</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>

            {/* Banda Editorial Oscura con 3 KPIs en Vivo */}
            <View style={styles.darkKpiBand}>
                <View
                    style={[
                        styles.kpiStripGrid,
                        Platform.OS === 'web' &&
                            ({
                                display: 'grid',
                                gridTemplateColumns: isDesktop
                                    ? 'repeat(3, minmax(0, 1fr))'
                                    : '1fr',
                                gap: 10,
                            } as any),
                    ]}
                >
                    <View style={styles.kpiStripBox}>
                        <Text style={styles.kpiStripLabel}>EVENTOS PUBLICADOS</Text>
                        <Text style={styles.kpiStripValueGold}>
                            {events.filter((e) => e.is_published).length} / {events.length}
                        </Text>
                    </View>
                    <View style={styles.kpiStripBox}>
                        <Text style={styles.kpiStripLabel}>ARTÍCULOS & BORRADORES</Text>
                        <Text style={styles.kpiStripValue}>
                            {posts.filter((p) => p.publication_status === 'published').length} pub ·{' '}
                            {posts.filter((p) => p.publication_status === 'draft').length} borrador
                        </Text>
                    </View>
                    <View style={styles.kpiStripBox}>
                        <Text style={styles.kpiStripLabel}>FUENTES DE PRENSA</Text>
                        <Text style={styles.kpiStripValue}>
                            {sources.filter((s) => s.is_active).length} activas ({sources.length} total)
                        </Text>
                    </View>
                </View>
            </View>

            {/* Aviso honesto si falta migración SQL */}
            {schemaPending ? (
                <View style={styles.infoBanner}>
                    <Text style={styles.infoBannerText}>
                        ℹ La migración SQL de The Journal (20261207000000_editorial_journal_events_press.sql) y el bucket editorial-media aún no están aplicados en Supabase Producción. Se muestra la vista previa del contenido inicial de Runway 7.
                    </Text>
                </View>
            ) : null}

            {banner ? (
                <View style={[styles.feedbackBanner, banner.isError ? styles.errorBanner : styles.successBanner]}>
                    <Text style={[styles.feedbackText, banner.isError ? styles.errorText : styles.successText]}>
                        {banner.isError ? '⚠ ' : '✦ '}
                        {banner.text}
                    </Text>
                    <TouchableOpacity onPress={() => setBanner(null)}>
                        <Text style={styles.dismissText}>✕</Text>
                    </TouchableOpacity>
                </View>
            ) : null}

            {/* Pestañas principales */}
            <View style={styles.tabsRow}>
                <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'events' && styles.tabBtnActive]}
                    onPress={() => {
                        setActiveTab('events');
                        setEditingPost(null);
                    }}
                >
                    <Text style={[styles.tabBtnText, activeTab === 'events' && styles.tabBtnTextActive]}>
                        ✦ Eventos ({events.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'posts' && styles.tabBtnActive]}
                    onPress={() => {
                        setActiveTab('posts');
                        setEditingEvent(null);
                    }}
                >
                    <Text style={[styles.tabBtnText, activeTab === 'posts' && styles.tabBtnTextActive]}>
                        📰 Noticias y Prensa ({posts.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'sources' && styles.tabBtnActive]}
                    onPress={() => {
                        setActiveTab('sources');
                        setEditingEvent(null);
                        setEditingPost(null);
                    }}
                >
                    <Text style={[styles.tabBtnText, activeTab === 'sources' && styles.tabBtnTextActive]}>
                        📡 Fuentes Oficiales ({sources.length})
                    </Text>
                </TouchableOpacity>
            </View>

            {loading ? (
                <View style={styles.loadingBox}>
                    <ActivityIndicator size="large" color={colors.champagneGold} />
                </View>
            ) : activeTab === 'events' ? (
                /* ========================================================== */
                /* PESTAÑA A: GESTIÓN DE EVENTOS                              */
                /* ========================================================== */
                editingEvent ? (
                    <View style={styles.editorCard}>
                        <View style={styles.editorDarkHeader}>
                            <View style={{ flex: 1, gap: 2 }}>
                                <Text style={styles.editorDarkEyebrow}>
                                    ✦ EDITOR EDITORIAL · EVENTO DE PASARELA
                                </Text>
                                <Text style={styles.editorDarkTitle}>
                                    {editingEvent.id ? 'Editar Evento Editorial' : 'Nuevo Evento Editorial'}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.editorCancelPill}
                                onPress={() => setEditingEvent(null)}
                                activeOpacity={0.82}
                            >
                                <Text style={styles.editorCancelPillText}>← Volver al listado</Text>
                            </TouchableOpacity>
                        </View>

                        <FormInput
                            label="Título en español *"
                            value={editingEvent.title_es}
                            onChangeText={(text) =>
                                setEditingEvent((prev) =>
                                    prev
                                        ? {
                                              ...prev,
                                              title_es: text,
                                              slug: prev.id ? prev.slug : slugifyEditorialText(text),
                                          }
                                        : prev,
                                )
                            }
                            placeholder="Ej: BARRANQUILLA LLEGA A NUEVA YORK"
                        />
                        <FormInput
                            label="Título en inglés *"
                            value={editingEvent.title_en}
                            onChangeText={(text) =>
                                setEditingEvent((prev) => (prev ? { ...prev, title_en: text } : prev))
                            }
                            placeholder="Ej: BARRANQUILLA ARRIVES IN NEW YORK"
                        />
                        <FormInput
                            label="Slug URL pública *"
                            value={editingEvent.slug}
                            onChangeText={(text) =>
                                setEditingEvent((prev) =>
                                    prev ? { ...prev, slug: slugifyEditorialText(text) } : prev,
                                )
                            }
                            placeholder="runway-7-nyfw-febrero-2027"
                        />
                        <FormInput
                            label="Subtítulo / Colección (ES)"
                            value={editingEvent.subtitle_es}
                            onChangeText={(text) =>
                                setEditingEvent((prev) =>
                                    prev ? { ...prev, subtitle_es: text, collection_name: text } : prev,
                                )
                            }
                            placeholder="Barranquilla: Alma del Caribe"
                        />
                        <FormInput
                            label="Subtítulo (EN)"
                            value={editingEvent.subtitle_en}
                            onChangeText={(text) =>
                                setEditingEvent((prev) => (prev ? { ...prev, subtitle_en: text } : prev))
                            }
                            placeholder="Barranquilla: Soul of the Caribbean"
                        />
                        <FormInput
                            label="Organizador / Plataforma"
                            value={editingEvent.organizer_name}
                            onChangeText={(text) =>
                                setEditingEvent((prev) => (prev ? { ...prev, organizer_name: text } : prev))
                            }
                            placeholder="Runway 7"
                        />
                        <FormInput
                            label="Fecha del evento (AAAA-MM-DD)"
                            value={editingEvent.event_date || ''}
                            onChangeText={(text) =>
                                setEditingEvent((prev) => (prev ? { ...prev, event_date: text } : prev))
                            }
                            placeholder="2027-02-10"
                        />
                        <FormInput
                            label="Hora anunciada"
                            value={editingEvent.event_time_label}
                            onChangeText={(text) =>
                                setEditingEvent((prev) => (prev ? { ...prev, event_time_label: text } : prev))
                            }
                            placeholder="7:00 PM · Hora de Nueva York (EST)"
                        />
                        <FormInput
                            label="Dirección / Sede"
                            value={editingEvent.location_address}
                            onChangeText={(text) =>
                                setEditingEvent((prev) => (prev ? { ...prev, location_address: text } : prev))
                            }
                            placeholder="235 W 46th St, New York, NY 10036, USA"
                        />
                        <FormInput
                            label="Enlace externo verificado (opcional, https://)"
                            value={editingEvent.external_url || ''}
                            onChangeText={(text) =>
                                setEditingEvent((prev) =>
                                    prev ? { ...prev, external_url: text.trim() || null } : prev,
                                )
                            }
                            placeholder="https://runway7fashion.com/katherine-carroll/"
                        />

                        {/* Línea de tiempo manual del evento */}
                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>
                                ESTADO MANUAL EN LÍNEA DE TIEMPO (NO CAMBIA SOLO POR FECHA)
                            </Text>
                            <View style={styles.chipsWrap}>
                                {EDITORIAL_EVENT_STATUSES.map((st) => {
                                    const active = editingEvent.event_status === st;
                                    return (
                                        <TouchableOpacity
                                            key={st}
                                            style={[styles.chip, active && styles.chipActive]}
                                            onPress={() =>
                                                setEditingEvent((prev) =>
                                                    prev ? { ...prev, event_status: st } : prev,
                                                )
                                            }
                                        >
                                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                                {EDITORIAL_EVENT_STATUS_LABELS[st].labelEs}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        {/* Categoría */}
                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>CATEGORÍA</Text>
                            <View style={styles.chipsWrap}>
                                {EDITORIAL_CATEGORIES.map((cat) => {
                                    const active = editingEvent.category === cat;
                                    return (
                                        <TouchableOpacity
                                            key={cat}
                                            style={[styles.chip, active && styles.chipActive]}
                                            onPress={() =>
                                                setEditingEvent((prev) =>
                                                    prev ? { ...prev, category: cat } : prev,
                                                )
                                            }
                                        >
                                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                                {EDITORIAL_CATEGORY_LABELS[cat].labelEs}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        {/* Resumen y contenido ES/EN */}
                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>RESUMEN EDITORIAL (ESPAÑOL)</Text>
                            <TextInput
                                style={styles.textarea}
                                multiline
                                value={editingEvent.summary_es}
                                onChangeText={(text) =>
                                    setEditingEvent((prev) => (prev ? { ...prev, summary_es: text } : prev))
                                }
                            />
                        </View>
                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>EDITORIAL SUMMARY (ENGLISH)</Text>
                            <TextInput
                                style={styles.textarea}
                                multiline
                                value={editingEvent.summary_en}
                                onChangeText={(text) =>
                                    setEditingEvent((prev) => (prev ? { ...prev, summary_en: text } : prev))
                                }
                            />
                        </View>
                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>CONTENIDO COMPLETO (ESPAÑOL)</Text>
                            <TextInput
                                style={[styles.textarea, { minHeight: 120 }]}
                                multiline
                                value={editingEvent.content_es}
                                onChangeText={(text) =>
                                    setEditingEvent((prev) => (prev ? { ...prev, content_es: text } : prev))
                                }
                            />
                        </View>
                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>FULL CONTENT (ENGLISH)</Text>
                            <TextInput
                                style={[styles.textarea, { minHeight: 120 }]}
                                multiline
                                value={editingEvent.content_en}
                                onChangeText={(text) =>
                                    setEditingEvent((prev) => (prev ? { ...prev, content_en: text } : prev))
                                }
                            />
                        </View>

                        {/* Imagen Hero */}
                        <View style={styles.mediaBox}>
                            <Text style={styles.fieldLabel}>IMAGEN PRINCIPAL (HERO · JPG/PNG/WEBP MÁX. 10 MB)</Text>
                            {resolveEditorialImageSource(editingEvent.hero_image_path) ? (
                                <View style={styles.previewFrame}>
                                    <Image
                                        source={resolveEditorialImageSource(editingEvent.hero_image_path)!}
                                        style={styles.previewImg}
                                        resizeMode="contain"
                                    />
                                </View>
                            ) : null}
                            <View style={styles.mediaBtnRow}>
                                <TouchableOpacity
                                    style={styles.darkBtn}
                                    onPress={() =>
                                        triggerImageUpload('event-hero', 'events', (path) =>
                                            setEditingEvent((prev) =>
                                                prev ? { ...prev, hero_image_path: path } : prev,
                                            ),
                                        )
                                    }
                                    disabled={uploadingTarget === 'event-hero'}
                                >
                                    <Text style={styles.darkBtnText}>
                                        {uploadingTarget === 'event-hero'
                                            ? 'Subiendo...'
                                            : '↑ Subir imagen principal'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                            <FormInput
                                label="Texto alternativo (accesibilidad ES)"
                                value={editingEvent.hero_image_alt_es}
                                onChangeText={(text) =>
                                    setEditingEvent((prev) =>
                                        prev ? { ...prev, hero_image_alt_es: text } : prev,
                                    )
                                }
                            />
                        </View>

                        {/* Galería del evento */}
                        <View style={styles.mediaBox}>
                            <View style={styles.editorHeaderRow}>
                                <Text style={styles.fieldLabel}>
                                    GALERÍA DEL EVENTO ({editingEvent.gallery.length} / {EDITORIAL_GALLERY_MAX_ITEMS})
                                </Text>
                                <TouchableOpacity
                                    style={styles.darkBtn}
                                    onPress={() =>
                                        triggerImageUpload('event-gallery', 'events', (path) =>
                                            setEditingEvent((prev) => {
                                                if (!prev) return prev;
                                                const nextItem: EditorialGalleryImage = {
                                                    id: `img-${Date.now()}`,
                                                    image_path: path,
                                                    alt_es: prev.title_es || 'Fotografía del evento',
                                                    alt_en: prev.title_en || 'Event photograph',
                                                    caption_es: '',
                                                    caption_en: '',
                                                    sort_order: prev.gallery.length + 1,
                                                };
                                                return { ...prev, gallery: [...prev.gallery, nextItem] };
                                            }),
                                        )
                                    }
                                    disabled={
                                        uploadingTarget === 'event-gallery' ||
                                        editingEvent.gallery.length >= EDITORIAL_GALLERY_MAX_ITEMS
                                    }
                                >
                                    <Text style={styles.darkBtnText}>
                                        {uploadingTarget === 'event-gallery'
                                            ? 'Subiendo...'
                                            : '+ Agregar foto a galería'}
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {editingEvent.gallery.map((gItem, idx) => {
                                const thumb = resolveEditorialImageSource(gItem.image_path);
                                return (
                                    <View key={gItem.id} style={styles.galleryRow}>
                                        {thumb ? (
                                            <View style={styles.galleryThumbFrame}>
                                                <Image
                                                    source={thumb}
                                                    style={styles.previewImg}
                                                    resizeMode="contain"
                                                />
                                            </View>
                                        ) : null}
                                        <View style={styles.galleryRowBody}>
                                            <TextInput
                                                style={styles.inlineInput}
                                                value={gItem.caption_es}
                                                placeholder="Pie de foto (ES)..."
                                                onChangeText={(txt) =>
                                                    setEditingEvent((prev) =>
                                                        prev
                                                            ? {
                                                                  ...prev,
                                                                  gallery: prev.gallery.map((x) =>
                                                                      x.id === gItem.id
                                                                          ? { ...x, caption_es: txt }
                                                                          : x,
                                                                  ),
                                                              }
                                                            : prev,
                                                    )
                                                }
                                            />
                                            <TextInput
                                                style={styles.inlineInput}
                                                value={gItem.alt_es}
                                                placeholder="Texto alternativo (accesibilidad)..."
                                                onChangeText={(txt) =>
                                                    setEditingEvent((prev) =>
                                                        prev
                                                            ? {
                                                                  ...prev,
                                                                  gallery: prev.gallery.map((x) =>
                                                                      x.id === gItem.id
                                                                          ? { ...x, alt_es: txt }
                                                                          : x,
                                                                  ),
                                                              }
                                                            : prev,
                                                    )
                                                }
                                            />
                                            <View style={styles.miniActionRow}>
                                                <TouchableOpacity
                                                    style={styles.miniBtn}
                                                    disabled={idx === 0}
                                                    onPress={() =>
                                                        setEditingEvent((prev) =>
                                                            prev
                                                                ? {
                                                                      ...prev,
                                                                      gallery: reorderGalleryImages(
                                                                          prev.gallery,
                                                                          gItem.id,
                                                                          'up',
                                                                      ),
                                                                  }
                                                                : prev,
                                                        )
                                                    }
                                                >
                                                    <Text style={styles.miniBtnText}>↑</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={styles.miniBtn}
                                                    disabled={idx === editingEvent.gallery.length - 1}
                                                    onPress={() =>
                                                        setEditingEvent((prev) =>
                                                            prev
                                                                ? {
                                                                      ...prev,
                                                                      gallery: reorderGalleryImages(
                                                                          prev.gallery,
                                                                          gItem.id,
                                                                          'down',
                                                                      ),
                                                                  }
                                                                : prev,
                                                        )
                                                    }
                                                >
                                                    <Text style={styles.miniBtnText}>↓</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={[styles.miniBtn, styles.miniDangerBtn]}
                                                    onPress={() =>
                                                        handleRemoveGalleryItem(
                                                            editingEvent.gallery,
                                                            gItem,
                                                            (next) =>
                                                                setEditingEvent((prev) =>
                                                                    prev ? { ...prev, gallery: next } : prev,
                                                                ),
                                                        )
                                                    }
                                                >
                                                    <Text style={styles.miniDangerText}>Eliminar</Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    </View>
                                );
                            })}
                        </View>

                        {/* Interruptores publicación / destacado */}
                        <View style={styles.toggleRow}>
                            <TouchableOpacity
                                style={[styles.chip, editingEvent.is_published && styles.chipActive]}
                                onPress={() =>
                                    setEditingEvent((prev) =>
                                        prev ? { ...prev, is_published: !prev.is_published } : prev,
                                    )
                                }
                            >
                                <Text
                                    style={[
                                        styles.chipText,
                                        editingEvent.is_published && styles.chipTextActive,
                                    ]}
                                >
                                    {editingEvent.is_published ? '● Publicado en web' : '○ Oculto (borrador)'}
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.chip, editingEvent.is_featured && styles.chipActive]}
                                onPress={() =>
                                    setEditingEvent((prev) =>
                                        prev ? { ...prev, is_featured: !prev.is_featured } : prev,
                                    )
                                }
                            >
                                <Text
                                    style={[
                                        styles.chipText,
                                        editingEvent.is_featured && styles.chipTextActive,
                                    ]}
                                >
                                    {editingEvent.is_featured ? '★ Evento Destacado' : '☆ Marcar como destacado'}
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.chip, editingEvent.vip_portal_only && styles.chipActive]}
                                onPress={() =>
                                    setEditingEvent((prev) =>
                                        prev
                                            ? { ...prev, vip_portal_only: !prev.vip_portal_only }
                                            : prev,
                                    )
                                }
                            >
                                <Text
                                    style={[
                                        styles.chipText,
                                        editingEvent.vip_portal_only && styles.chipTextActive,
                                    ]}
                                >
                                    {editingEvent.vip_portal_only
                                        ? '✦ Exclusivo Clientas Salón M09 (VIP)'
                                        : '🌐 Web Pública y Salón M09'}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <FormButton
                            title={saving ? 'Guardando evento...' : 'Guardar Evento'}
                            onPress={handleSaveEvent}
                            loading={saving}
                            disabled={saving}
                        />
                    </View>
                ) : (
                    <View style={styles.listSection}>
                        <View style={styles.listHeaderRow}>
                            <Text style={styles.sectionTitle}>Eventos de Pasarela y Agenda Editorial</Text>
                            <TouchableOpacity
                                style={styles.darkBtn}
                                onPress={() => setEditingEvent(createEmptyEvent())}
                            >
                                <Text style={styles.darkBtnText}>+ Nuevo Evento</Text>
                            </TouchableOpacity>
                        </View>

                        {events.map((ev) => {
                            const evPoster = resolveEditorialImageSource(ev.hero_image_path);
                            return (
                            <View key={ev.id} style={styles.itemCard}>
                                <View style={[styles.itemMediaLayout, isMobile && styles.itemMediaLayoutMobile]}>
                                    {evPoster ? (
                                        <View style={[styles.itemPosterStage, isMobile && styles.itemPosterStageMobile]}>
                                            <Image
                                                source={evPoster}
                                                style={styles.previewImg}
                                                resizeMode="contain"
                                            />
                                        </View>
                                    ) : null}
                                    <View style={styles.itemMediaBody}>
                                        <View style={styles.itemTopRow}>
                                            <View style={styles.badgesCluster}>
                                                <View
                                                    style={[
                                                        styles.statePill,
                                                        ev.is_published ? styles.pillPublished : styles.pillDraft,
                                                    ]}
                                                >
                                                    <Text style={styles.statePillText}>
                                                        {ev.is_published ? 'PUBLICADO' : 'OCULTO'}
                                                    </Text>
                                                </View>
                                                {ev.is_featured ? (
                                                    <View style={styles.pillFeatured}>
                                                        <Text style={styles.pillFeaturedText}>★ DESTACADO</Text>
                                                    </View>
                                                ) : null}
                                                {ev.vip_portal_only ? (
                                                    <View style={styles.pillVipOnly}>
                                                        <Text style={styles.pillVipOnlyText}>✦ SOLO SALÓN M09</Text>
                                                    </View>
                                                ) : null}
                                                <Text style={styles.metaChip}>
                                                    {EDITORIAL_EVENT_STATUS_LABELS[ev.event_status].labelEs}
                                                </Text>
                                            </View>
                                            <Text style={styles.dateMeta}>{ev.event_date || 'Sin fecha'}</Text>
                                        </View>

                                        <Text style={styles.itemTitle}>{ev.title_es}</Text>
                                        <Text style={styles.itemSub}>{ev.subtitle_es}</Text>
                                        <Text style={styles.itemHint}>
                                            {ev.organizer_name} · {ev.location_address} · {ev.gallery.length} foto(s) en galería
                                        </Text>

                                        <View style={styles.itemActionsRow}>
                                            <TouchableOpacity
                                                style={styles.editPrimaryMiniBtn}
                                                onPress={() => setEditingEvent({ ...ev, gallery: [...ev.gallery] })}
                                            >
                                                <Text style={styles.editPrimaryMiniBtnText}>✎ Editar Evento</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={styles.outlineBtn}
                                                onPress={() => handleToggleEventPublish(ev)}
                                            >
                                                <Text style={styles.outlineBtnText}>
                                                    {ev.is_published ? 'Despublicar' : 'Publicar'}
                                                </Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.outlineBtn, styles.dangerOutlineBtn]}
                                                onPress={() => handleDeleteEvent(ev)}
                                            >
                                                <Text style={styles.dangerOutlineText}>Eliminar</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                </View>
                            </View>
                            );
                        })}
                    </View>
                )
            ) : activeTab === 'posts' ? (
                /* ========================================================== */
                /* PESTAÑA B: NOTICIAS Y PUBLICACIONES                        */
                /* ========================================================== */
                editingPost ? (
                    <View style={styles.editorCard}>
                        <View style={styles.editorDarkHeader}>
                            <View style={{ flex: 1, gap: 2 }}>
                                <Text style={styles.editorDarkEyebrow}>
                                    ✦ EDITOR EDITORIAL · NOTICIA / PRENSA (ES & EN)
                                </Text>
                                <Text style={styles.editorDarkTitle}>
                                    {editingPost.id ? 'Editar Publicación' : 'Nueva Publicación Editorial'}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.editorCancelPill}
                                onPress={() => setEditingPost(null)}
                                activeOpacity={0.82}
                            >
                                <Text style={styles.editorCancelPillText}>← Volver al listado</Text>
                            </TouchableOpacity>
                        </View>

                        <FormInput
                            label="Título en español *"
                            value={editingPost.title_es}
                            onChangeText={(text) =>
                                setEditingPost((prev) =>
                                    prev
                                        ? {
                                              ...prev,
                                              title_es: text,
                                              slug: prev.id ? prev.slug : slugifyEditorialText(text),
                                          }
                                        : prev,
                                )
                            }
                        />
                        <FormInput
                            label="Título en inglés *"
                            value={editingPost.title_en}
                            onChangeText={(text) =>
                                setEditingPost((prev) => (prev ? { ...prev, title_en: text } : prev))
                            }
                        />
                        <FormInput
                            label="Slug URL pública *"
                            value={editingPost.slug}
                            onChangeText={(text) =>
                                setEditingPost((prev) =>
                                    prev ? { ...prev, slug: slugifyEditorialText(text) } : prev,
                                )
                            }
                        />
                        <FormInput
                            label="Fecha de publicación (AAAA-MM-DD)"
                            value={editingPost.published_date}
                            onChangeText={(text) =>
                                setEditingPost((prev) => (prev ? { ...prev, published_date: text } : prev))
                            }
                        />

                        {/* Categoría */}
                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>CATEGORÍA EDITORIAL</Text>
                            <View style={styles.chipsWrap}>
                                {EDITORIAL_CATEGORIES.map((cat) => {
                                    const active = editingPost.category === cat;
                                    return (
                                        <TouchableOpacity
                                            key={cat}
                                            style={[styles.chip, active && styles.chipActive]}
                                            onPress={() =>
                                                setEditingPost((prev) =>
                                                    prev ? { ...prev, category: cat } : prev,
                                                )
                                            }
                                        >
                                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                                {EDITORIAL_CATEGORY_LABELS[cat].labelEs}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        {/* Idioma y Estado de publicación */}
                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>ESTADO DE PUBLICACIÓN</Text>
                            <View style={styles.chipsWrap}>
                                {(['draft', 'published', 'archived'] as EditorialPublicationStatus[]).map(
                                    (st) => {
                                        const active = editingPost.publication_status === st;
                                        const label =
                                            st === 'draft'
                                                ? 'Borrador (privado)'
                                                : st === 'published'
                                                  ? 'Publicado en web'
                                                  : 'Archivado';
                                        return (
                                            <TouchableOpacity
                                                key={st}
                                                style={[styles.chip, active && styles.chipActive]}
                                                onPress={() =>
                                                    setEditingPost((prev) =>
                                                        prev ? { ...prev, publication_status: st } : prev,
                                                    )
                                                }
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipText,
                                                        active && styles.chipTextActive,
                                                    ]}
                                                >
                                                    {label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    },
                                )}
                            </View>
                        </View>

                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>IDIOMA</Text>
                            <View style={styles.chipsWrap}>
                                {(['both', 'es', 'en'] as EditorialPostLanguage[]).map((lg) => {
                                    const active = editingPost.primary_language === lg;
                                    const lbl =
                                        lg === 'both'
                                            ? 'Bilingüe (ES / EN)'
                                            : lg === 'es'
                                              ? 'Español'
                                              : 'English';
                                    return (
                                        <TouchableOpacity
                                            key={lg}
                                            style={[styles.chip, active && styles.chipActive]}
                                            onPress={() =>
                                                setEditingPost((prev) =>
                                                    prev ? { ...prev, primary_language: lg } : prev,
                                                )
                                            }
                                        >
                                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                                {lbl}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>RESUMEN (ESPAÑOL)</Text>
                            <TextInput
                                style={styles.textarea}
                                multiline
                                value={editingPost.summary_es}
                                onChangeText={(text) =>
                                    setEditingPost((prev) => (prev ? { ...prev, summary_es: text } : prev))
                                }
                            />
                        </View>
                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>SUMMARY (ENGLISH)</Text>
                            <TextInput
                                style={styles.textarea}
                                multiline
                                value={editingPost.summary_en}
                                onChangeText={(text) =>
                                    setEditingPost((prev) => (prev ? { ...prev, summary_en: text } : prev))
                                }
                            />
                        </View>
                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>CONTENIDO COMPLETO (ESPAÑOL)</Text>
                            <TextInput
                                style={[styles.textarea, { minHeight: 130 }]}
                                multiline
                                value={editingPost.content_es}
                                onChangeText={(text) =>
                                    setEditingPost((prev) => (prev ? { ...prev, content_es: text } : prev))
                                }
                            />
                        </View>
                        <View style={styles.fieldBlock}>
                            <Text style={styles.fieldLabel}>FULL CONTENT (ENGLISH)</Text>
                            <TextInput
                                style={[styles.textarea, { minHeight: 130 }]}
                                multiline
                                value={editingPost.content_en}
                                onChangeText={(text) =>
                                    setEditingPost((prev) => (prev ? { ...prev, content_en: text } : prev))
                                }
                            />
                        </View>

                        <FormInput
                            label="Enlace a fuente externa (opcional, https://)"
                            value={editingPost.external_source_url || ''}
                            onChangeText={(text) =>
                                setEditingPost((prev) =>
                                    prev ? { ...prev, external_source_url: text.trim() || null } : prev,
                                )
                            }
                            placeholder="https://runway7fashion.com/katherine-carroll/"
                        />
                        <FormInput
                            label="Nombre del medio / fuente"
                            value={editingPost.external_source_name}
                            onChangeText={(text) =>
                                setEditingPost((prev) =>
                                    prev ? { ...prev, external_source_name: text } : prev,
                                )
                            }
                            placeholder="Runway 7 Fashion"
                        />

                        {/* Portada de la noticia */}
                        <View style={styles.mediaBox}>
                            <Text style={styles.fieldLabel}>IMAGEN DE PORTADA (JPG/PNG/WEBP MÁX. 10 MB)</Text>
                            {resolveEditorialImageSource(editingPost.cover_image_path) ? (
                                <View style={styles.previewFrame}>
                                    <Image
                                        source={resolveEditorialImageSource(editingPost.cover_image_path)!}
                                        style={styles.previewImg}
                                        resizeMode="contain"
                                    />
                                </View>
                            ) : null}
                            <View style={styles.mediaBtnRow}>
                                <TouchableOpacity
                                    style={styles.darkBtn}
                                    onPress={() =>
                                        triggerImageUpload('post-cover', 'posts', (path) =>
                                            setEditingPost((prev) =>
                                                prev ? { ...prev, cover_image_path: path } : prev,
                                            ),
                                        )
                                    }
                                    disabled={uploadingTarget === 'post-cover'}
                                >
                                    <Text style={styles.darkBtnText}>
                                        {uploadingTarget === 'post-cover'
                                            ? 'Subiendo...'
                                            : '↑ Subir imagen de portada'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                            <Text style={styles.helperNote}>
                                O selecciona una pieza original de Runway 7 ya incluida:
                            </Text>
                            <View style={styles.chipsWrap}>
                                {Object.entries(LOCAL_EDITORIAL_ASSET_META).map(([key, meta]) => (
                                    <TouchableOpacity
                                        key={key}
                                        style={[
                                            styles.chip,
                                            editingPost.cover_image_path === key && styles.chipActive,
                                        ]}
                                        onPress={() =>
                                            setEditingPost((prev) =>
                                                prev ? { ...prev, cover_image_path: key } : prev,
                                            )
                                        }
                                    >
                                        <Text
                                            style={[
                                                styles.chipText,
                                                editingPost.cover_image_path === key &&
                                                    styles.chipTextActive,
                                            ]}
                                        >
                                            {meta.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>

                        <View style={styles.toggleRow}>
                            <TouchableOpacity
                                style={[styles.chip, editingPost.is_featured && styles.chipActive]}
                                onPress={() =>
                                    setEditingPost((prev) =>
                                        prev ? { ...prev, is_featured: !prev.is_featured } : prev,
                                    )
                                }
                            >
                                <Text
                                    style={[
                                        styles.chipText,
                                        editingPost.is_featured && styles.chipTextActive,
                                    ]}
                                >
                                    {editingPost.is_featured ? '★ Publicación Destacada' : '☆ Marcar como destacada'}
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.chip, editingPost.vip_portal_only && styles.chipActive]}
                                onPress={() =>
                                    setEditingPost((prev) =>
                                        prev
                                            ? { ...prev, vip_portal_only: !prev.vip_portal_only }
                                            : prev,
                                    )
                                }
                            >
                                <Text
                                    style={[
                                        styles.chipText,
                                        editingPost.vip_portal_only && styles.chipTextActive,
                                    ]}
                                >
                                    {editingPost.vip_portal_only
                                        ? '✦ Exclusivo Clientas Salón M09 (VIP)'
                                        : '🌐 Web Pública y Salón M09'}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <FormButton
                            title={saving ? 'Guardando publicación...' : 'Guardar Publicación'}
                            onPress={handleSavePost}
                            loading={saving}
                            disabled={saving}
                        />
                    </View>
                ) : (
                    <View style={styles.listSection}>
                        {/* Importación rápida de borrador desde URL */}
                        <View style={styles.importCard}>
                            <Text style={styles.importEyebrow}>ASISTENCIA EDITORIAL DESDE URL</Text>
                            <Text style={styles.importTitle}>
                                Crear borrador a partir de un enlace de prensa o artículo
                            </Text>
                            <Text style={styles.importDesc}>
                                Ingresa una URL oficial (https://). Si el medio expone metadatos públicos, se precargará un borrador editable — nunca se publica automáticamente.
                            </Text>
                            <View style={styles.importRow}>
                                <TextInput
                                    style={styles.importInput}
                                    value={importUrl}
                                    onChangeText={setImportUrl}
                                    placeholder="https://runway7fashion.com/katherine-carroll/"
                                    placeholderTextColor={colors.textMuted}
                                />
                                <TouchableOpacity
                                    style={styles.darkBtn}
                                    onPress={handleImportFromUrl}
                                    disabled={importingUrl || !importUrl.trim()}
                                >
                                    <Text style={styles.darkBtnText}>
                                        {importingUrl ? 'Consultando...' : 'Crear Borrador'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View style={styles.listHeaderRow}>
                            <Text style={styles.sectionTitle}>Noticias, Entrevistas y Artículos</Text>
                            <TouchableOpacity
                                style={styles.darkBtn}
                                onPress={() => setEditingPost(createEmptyPost())}
                            >
                                <Text style={styles.darkBtnText}>+ Nueva Noticia</Text>
                            </TouchableOpacity>
                        </View>

                        {posts.map((post) => {
                            const coverSrc = resolveEditorialImageSource(post.cover_image_path);
                            return (
                            <View key={post.id} style={styles.itemCard}>
                                <View style={[styles.itemMediaLayout, isMobile && styles.itemMediaLayoutMobile]}>
                                    {coverSrc ? (
                                        <View style={[styles.itemPostThumbStage, isMobile && styles.itemPosterStageMobile]}>
                                            <Image
                                                source={coverSrc}
                                                style={styles.previewImg}
                                                resizeMode="contain"
                                            />
                                        </View>
                                    ) : null}
                                    <View style={styles.itemMediaBody}>
                                        <View style={styles.itemTopRow}>
                                            <View style={styles.badgesCluster}>
                                                <View
                                                    style={[
                                                        styles.statePill,
                                                        post.publication_status === 'published'
                                                            ? styles.pillPublished
                                                            : styles.pillDraft,
                                                    ]}
                                                >
                                                    <Text style={styles.statePillText}>
                                                        {post.publication_status === 'published'
                                                            ? 'PUBLICADO'
                                                            : post.publication_status === 'archived'
                                                              ? 'ARCHIVADO'
                                                              : 'BORRADOR'}
                                                    </Text>
                                                </View>
                                                <Text style={styles.metaChip}>
                                                    {EDITORIAL_CATEGORY_LABELS[post.category].labelEs}
                                                </Text>
                                                {post.vip_portal_only ? (
                                                    <View style={styles.pillVipOnly}>
                                                        <Text style={styles.pillVipOnlyText}>✦ SOLO SALÓN M09</Text>
                                                    </View>
                                                ) : null}
                                            </View>
                                            <Text style={styles.dateMeta}>{post.published_date}</Text>
                                        </View>

                                        <Text style={styles.itemTitle}>{post.title_es}</Text>
                                        <Text style={styles.itemSub} numberOfLines={2}>
                                            {post.summary_es}
                                        </Text>

                                        <View style={styles.itemActionsRow}>
                                            <TouchableOpacity
                                                style={styles.editPrimaryMiniBtn}
                                                onPress={() => setEditingPost({ ...post, gallery: [...post.gallery] })}
                                            >
                                                <Text style={styles.editPrimaryMiniBtnText}>✎ Editar Artículo</Text>
                                            </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.outlineBtn}
                                        onPress={async () => {
                                            const nextStatus: EditorialPublicationStatus =
                                                post.publication_status === 'published'
                                                    ? 'draft'
                                                    : 'published';
                                            const r = await saveEditorialPost({
                                                ...post,
                                                publication_status: nextStatus,
                                            });
                                            if (!r.success) {
                                                setBanner({
                                                    text: r.error || 'Error cambiando estado.',
                                                    isError: true,
                                                });
                                            } else {
                                                setBanner({
                                                    text:
                                                        nextStatus === 'published'
                                                            ? 'Publicación activada en la landing.'
                                                            : 'Publicación movida a borrador.',
                                                    isError: false,
                                                });
                                                await loadAll();
                                            }
                                        }}
                                    >
                                        <Text style={styles.outlineBtnText}>
                                            {post.publication_status === 'published'
                                                ? 'Pasar a borrador'
                                                : 'Publicar'}
                                        </Text>
                                    </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.outlineBtn, styles.dangerOutlineBtn]}
                                                onPress={() => handleDeletePost(post)}
                                            >
                                                <Text style={styles.dangerOutlineText}>Eliminar</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                </View>
                            </View>
                            );
                        })}
                    </View>
                )
            ) : (
                /* ========================================================== */
                /* PESTAÑA C: FUENTES OFICIALES (RSS / ATOM / WP-JSON)        */
                /* ========================================================== */
                <View style={styles.listSection}>
                    <View style={styles.importCard}>
                        <View style={styles.listHeaderRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.importEyebrow}>
                                    FUENTES OFICIALES RSS / ATOM / WORDPRESS API
                                </Text>
                                <Text style={styles.importTitle}>
                                    Consulta segura bajo demanda (solo borradores)
                                </Text>
                                <Text style={styles.importDesc}>
                                    Runway 7 ofrece feed RSS oficial verificado (https://runway7fashion.com/feed/). Al pulsar ACTUALIZAR FUENTES, toda coincidencia entra como BORRADOR para tu aprobación manual.
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.goldCtaBtn}
                                onPress={handleSyncAllSources}
                                disabled={syncingSources}
                            >
                                <Text style={styles.goldCtaText}>
                                    {syncingSources ? 'CONSULTANDO...' : 'ACTUALIZAR FUENTES'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Fuentes configuradas */}
                    {sources.map((src) => (
                        <View key={src.id} style={styles.itemCard}>
                            <View style={styles.itemTopRow}>
                                <View style={styles.badgesCluster}>
                                    <View
                                        style={[
                                            styles.statePill,
                                            src.is_active ? styles.pillPublished : styles.pillDraft,
                                        ]}
                                    >
                                        <Text style={styles.statePillText}>
                                            {src.is_active ? 'ACTIVA' : 'PAUSADA'}
                                        </Text>
                                    </View>
                                    <Text style={styles.metaChip}>{src.source_type.toUpperCase()}</Text>
                                </View>
                                <TouchableOpacity
                                    style={[styles.outlineBtn, styles.dangerOutlineBtn]}
                                    onPress={async () => {
                                        const r = await deleteEditorialSource(src.id);
                                        if (!r.success) {
                                            setBanner({ text: r.error || 'Error eliminando fuente.', isError: true });
                                        } else {
                                            await loadAll();
                                        }
                                    }}
                                >
                                    <Text style={styles.dangerOutlineText}>Eliminar</Text>
                                </TouchableOpacity>
                            </View>
                            <Text style={styles.itemTitle}>{src.name}</Text>
                            <Text style={styles.itemHint}>{src.source_url}</Text>
                            {src.keyword_filter ? (
                                <Text style={styles.itemSub}>
                                    Filtro de coincidencia: &ldquo;{src.keyword_filter}&rdquo;
                                </Text>
                            ) : null}
                        </View>
                    ))}

                    {/* Agregar nueva fuente */}
                    <View style={styles.editorCard}>
                        <Text style={styles.editorTitle}>Agregar nueva fuente oficial</Text>
                        <FormInput
                            label="Nombre del medio o feed *"
                            value={sourceName}
                            onChangeText={setSourceName}
                            placeholder="Runway 7 News Feed"
                        />
                        <FormInput
                            label="URL del feed RSS / Atom / JSON (https://) *"
                            value={sourceUrl}
                            onChangeText={setSourceUrl}
                            placeholder="https://runway7fashion.com/news/feed/"
                        />
                        <FormInput
                            label="Palabra clave de filtrado (opcional)"
                            value={sourceKeyword}
                            onChangeText={setSourceKeyword}
                            placeholder="Katherine Carroll"
                        />
                        <View style={styles.chipsWrap}>
                            {(['rss', 'atom', 'wp_json'] as EditorialSourceType[]).map((tp) => (
                                <TouchableOpacity
                                    key={tp}
                                    style={[styles.chip, sourceType === tp && styles.chipActive]}
                                    onPress={() => setSourceType(tp)}
                                >
                                    <Text
                                        style={[
                                            styles.chipText,
                                            sourceType === tp && styles.chipTextActive,
                                        ]}
                                    >
                                        {tp.toUpperCase()}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <FormButton
                            title={saving ? 'Guardando fuente...' : 'Guardar Fuente'}
                            onPress={handleAddSource}
                            loading={saving}
                            disabled={saving || !sourceName.trim() || !sourceUrl.trim()}
                        />
                    </View>
                </View>
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: colors.ivoryWarm,
    },
    content: {
        maxWidth: 1120,
        width: '100%',
        alignSelf: 'center',
        padding: 20,
        paddingBottom: 60,
        gap: 20,
    },
    topBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    backBtn: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    backBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    topBarRight: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    previewBtn: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 4,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    previewBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.bronze,
    },
    roleBadge: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    roleBadgeText: {
        color: colors.champagneGold,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
    },
    header: {
        gap: 6,
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2.4,
        color: colors.bronze,
    },
    title: {
        fontSize: 28,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    subtitle: {
        fontSize: 14,
        lineHeight: 21,
        color: colors.textSecondary,
    },
    infoBanner: {
        backgroundColor: '#F6EFE5',
        borderWidth: 1,
        borderColor: '#D8C2A2',
        borderRadius: 5,
        padding: 14,
    },
    infoBannerText: {
        fontSize: 12,
        lineHeight: 18,
        color: colors.bronze,
    },
    feedbackBanner: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        borderRadius: 5,
        padding: 14,
        borderWidth: 1,
    },
    errorBanner: {
        backgroundColor: '#FDF3F2',
        borderColor: '#E5B4AE',
    },
    successBanner: {
        backgroundColor: '#EDF6EF',
        borderColor: '#9CC7A4',
    },
    feedbackText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
    },
    errorText: {
        color: colors.error,
    },
    successText: {
        color: '#2B6436',
    },
    dismissText: {
        fontSize: 14,
        color: colors.textSecondary,
        paddingHorizontal: 6,
    },
    tabsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    tabBtn: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        paddingHorizontal: 16,
        paddingVertical: 11,
    },
    tabBtnActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.atelierBlack,
    },
    tabBtnText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    tabBtnTextActive: {
        color: colors.ivoryWarm,
    },
    loadingBox: {
        paddingVertical: 60,
        alignItems: 'center',
    },
    listSection: {
        gap: 16,
    },
    listHeaderRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    sectionTitle: {
        fontSize: 20,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    itemCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 18,
        gap: 8,
    },
    itemTopRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    badgesCluster: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    statePill: {
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },
    pillPublished: {
        backgroundColor: '#E8F4EA',
    },
    pillDraft: {
        backgroundColor: '#F3ECE4',
    },
    statePillText: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1,
        color: colors.atelierBlack,
    },
    pillFeatured: {
        backgroundColor: '#F7EDD9',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },
    pillFeaturedText: {
        fontSize: 10,
        fontWeight: '700',
        color: colors.bronze,
    },
    pillVipOnly: {
        backgroundColor: colors.atelierBlack,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },
    pillVipOnlyText: {
        fontSize: 10,
        fontWeight: '700',
        color: colors.champagneGold,
    },
    metaChip: {
        fontSize: 11,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    dateMeta: {
        fontSize: 12,
        color: colors.textMuted,
    },
    itemTitle: {
        fontSize: 18,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    itemSub: {
        fontSize: 14,
        color: colors.textSecondary,
    },
    itemHint: {
        fontSize: 12,
        color: colors.textMuted,
    },
    itemActionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 6,
    },
    outlineBtn: {
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#FAF7F2',
        borderRadius: 4,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    outlineBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    dangerOutlineBtn: {
        borderColor: '#E5B4AE',
        backgroundColor: '#FDF4F3',
    },
    dangerOutlineText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.error,
    },
    darkBtn: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 4,
        paddingHorizontal: 16,
        paddingVertical: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    darkBtnText: {
        color: colors.ivoryWarm,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.6,
    },
    goldCtaBtn: {
        backgroundColor: colors.champagneGold,
        borderRadius: 4,
        paddingHorizontal: 18,
        paddingVertical: 12,
    },
    goldCtaText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1.4,
    },
    editorCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 6,
        padding: 22,
        gap: 14,
    },
    editorHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    editorTitle: {
        fontSize: 20,
        color: colors.atelierBlack,
        fontFamily: typography.serif,
        fontWeight: '600',
    },
    cancelLink: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.error,
    },
    fieldBlock: {
        gap: 6,
    },
    fieldLabel: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.2,
        color: colors.bronze,
    },
    textarea: {
        backgroundColor: '#FAF8F4',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        padding: 12,
        minHeight: 84,
        fontSize: 14,
        color: colors.atelierBlack,
        textAlignVertical: 'top',
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        borderWidth: 1,
        borderColor: colors.sand,
        backgroundColor: '#FAF7F2',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 7,
    },
    chipActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.atelierBlack,
    },
    chipText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    chipTextActive: {
        color: colors.ivoryWarm,
    },
    mediaBox: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 5,
        padding: 16,
        gap: 12,
    },
    previewFrame: {
        width: '100%',
        height: 220,
        backgroundColor: '#171411',
        borderRadius: 4,
        padding: 10,
    },
    previewImg: {
        width: '100%',
        height: '100%',
    },
    mediaBtnRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    helperNote: {
        fontSize: 12,
        color: colors.textSecondary,
    },
    galleryRow: {
        flexDirection: 'row',
        gap: 12,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        padding: 10,
    },
    galleryThumb: {
        width: 72,
        height: 96,
        backgroundColor: '#171411',
        borderRadius: 3,
    },
    galleryRowBody: {
        flex: 1,
        gap: 6,
    },
    inlineInput: {
        backgroundColor: '#FAF8F4',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
        fontSize: 12,
        color: colors.atelierBlack,
    },
    miniActionRow: {
        flexDirection: 'row',
        gap: 6,
        marginTop: 2,
    },
    miniBtn: {
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: '#FAF7F2',
    },
    miniBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    miniDangerBtn: {
        borderColor: '#E5B4AE',
        backgroundColor: '#FDF4F3',
    },
    miniDangerText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.error,
    },
    toggleRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    importCard: {
        backgroundColor: '#FAF5EC',
        borderWidth: 1,
        borderColor: '#D8C2A2',
        borderRadius: 6,
        padding: 18,
        gap: 8,
    },
    importEyebrow: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 2,
        color: colors.bronze,
    },
    importTitle: {
        fontSize: 17,
        fontFamily: typography.serif,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    importDesc: {
        fontSize: 13,
        lineHeight: 19,
        color: colors.textSecondary,
    },
    importRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 4,
    },
    importInput: {
        flex: 1,
        minWidth: 220,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 4,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 13,
        color: colors.atelierBlack,
    },
    // Estilos Editorial Luxury unificados con Panel de Administración
    topEditorialHeader: {
        backgroundColor: colors.surface,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.sand,
        paddingHorizontal: 20,
        paddingVertical: 16,
    },
    topEditorialInner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 14,
    },
    topEditorialInnerMobile: {
        flexDirection: 'column',
        alignItems: 'flex-start',
    },
    topBrandCluster: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        flex: 1,
        minWidth: 240,
    },
    topLogoMedallion: {
        width: 54,
        height: 54,
        borderRadius: 12,
        backgroundColor: colors.atelierBlack,
        borderWidth: 1.5,
        borderColor: colors.champagneGold,
        padding: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    topLogoImg: {
        width: '100%',
        height: '100%',
    },
    topBrandTextCol: {
        flex: 1,
        gap: 2,
    },
    topEyebrowText: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.6,
        color: colors.champagneGold,
    },
    topTitle: {
        fontFamily: typography.serif,
        fontSize: 22,
        color: colors.atelierBlack,
    },
    topSubtitle: {
        fontSize: 12,
        color: colors.textSecondary,
    },
    topActionsCluster: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    topActionPill: {
        backgroundColor: colors.ivoryWarm,
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 999,
        paddingHorizontal: 13,
        paddingVertical: 8,
    },
    topActionPillText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.atelierBlack,
    },
    topSignOutPill: {
        backgroundColor: colors.atelierBlack,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    topSignOutPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.champagneGold,
    },
    darkKpiBand: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#3D3327',
        padding: 14,
    },
    kpiStripGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    kpiStripBox: {
        flex: 1,
        minWidth: 150,
        backgroundColor: '#221E1A',
        borderWidth: 1,
        borderColor: '#3B3228',
        borderRadius: 8,
        padding: 12,
        gap: 2,
    },
    kpiStripLabel: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.1,
        color: '#B8ADA0',
    },
    kpiStripValue: {
        fontFamily: typography.serif,
        fontSize: 16,
        color: '#FAF8F4',
    },
    kpiStripValueGold: {
        fontFamily: typography.serif,
        fontSize: 20,
        color: colors.champagneGold,
    },
    editorDarkHeader: {
        backgroundColor: colors.atelierBlack,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#3D3327',
        padding: 16,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    editorDarkEyebrow: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.5,
        color: colors.champagneGold,
    },
    editorDarkTitle: {
        fontFamily: typography.serif,
        fontSize: 20,
        color: '#FAF8F4',
    },
    editorCancelPill: {
        borderWidth: 1,
        borderColor: '#5B4E3E',
        borderRadius: 999,
        paddingHorizontal: 13,
        paddingVertical: 7,
    },
    editorCancelPillText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#EAE2D6',
    },
    galleryThumbFrame: {
        width: 78,
        height: 104,
        backgroundColor: '#171411',
        borderRadius: 6,
        padding: 4,
        position: 'relative',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    itemMediaLayout: {
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: 16,
    },
    itemMediaLayoutMobile: {
        flexDirection: 'column',
    },
    itemPosterStage: {
        width: 112,
        height: 148,
        backgroundColor: '#171411',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#3B3228',
        padding: 6,
        position: 'relative',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    itemPostThumbStage: {
        width: 100,
        height: 124,
        backgroundColor: '#171411',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#3B3228',
        padding: 6,
        position: 'relative',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    itemPosterStageMobile: {
        width: '100%',
        height: 220,
    },
    itemMediaBody: {
        flex: 1,
        gap: 6,
        justifyContent: 'center',
    },
    editPrimaryMiniBtn: {
        backgroundColor: colors.atelierBlack,
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 4,
        paddingHorizontal: 13,
        paddingVertical: 8,
    },
    editPrimaryMiniBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.champagneGold,
    },
});
