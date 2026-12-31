// ==============================================================================
// ATELIER DIGITAL — MODAL EDITORIAL DE 2 COLUMNAS: EVENTO (4 PESTAÑAS + IA)
// Archivo: src/components/journal/JournalEventEditorModal.tsx
// ==============================================================================

import React, { useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { FormInput } from '../FormInput';
import {
    EDITORIAL_CATEGORIES,
    EDITORIAL_CATEGORY_LABELS,
    EDITORIAL_EVENT_STATUSES,
    EDITORIAL_EVENT_STATUS_LABELS,
    EDITORIAL_GALLERY_MAX_ITEMS,
    EditorialEvent,
    EditorialGalleryImage,
} from '../../types/editorial';
import { LOCAL_EDITORIAL_ASSET_META } from '../../data/editorialDefaults';
import {
    reorderGalleryImages,
    resolveEditorialImageSource,
    slugifyEditorialText,
} from '../../utils/editorialHelpers';
import { JournalAiCopilotBar } from './JournalAiCopilotBar';

type EditorTabKey = 'es' | 'en' | 'media' | 'seo';

export interface JournalEventEditorModalProps {
    event: EditorialEvent | null;
    saving: boolean;
    uploadingTarget: string | null;
    aiBusy: boolean;
    aiTranslating: boolean;
    aiNotice: string | null;
    onClose: () => void;
    onChange: (updater: (prev: EditorialEvent) => EditorialEvent) => void;
    onSave: () => Promise<void>;
    onGenerateAi: (promptText: string) => Promise<void>;
    onTranslateEmpty: () => Promise<void>;
    onRetranslateAll?: () => Promise<void>;
    onPickUpload: (
        folder: 'events',
        targetKey: string,
        cb: (storagePath: string) => void,
    ) => void;
    onRemoveGalleryItem: (
        list: EditorialGalleryImage[],
        item: EditorialGalleryImage,
        onUpdate: (next: EditorialGalleryImage[]) => void,
    ) => void;
}

export const JournalEventEditorModal: React.FC<JournalEventEditorModalProps> = ({
    event,
    saving,
    uploadingTarget,
    aiBusy,
    aiTranslating,
    aiNotice,
    onClose,
    onChange,
    onSave,
    onGenerateAi,
    onTranslateEmpty,
    onRetranslateAll,
    onPickUpload,
    onRemoveGalleryItem,
}) => {
    const { width } = useWindowDimensions();
    const isWide = width >= 900;
    const [tab, setTab] = useState<EditorTabKey>('es');

    if (!event) return null;

    const heroSource = resolveEditorialImageSource(event.hero_image_path);

    return (
        <Modal visible transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.overlay}>
                <View style={[styles.container, { maxWidth: isWide ? 1160 : 720 }]}>
                    {/* Cabecera Obsidian */}
                    <View style={styles.header}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                            <Text style={styles.eyebrow}>
                                ✦ EDITOR EDITORIAL · EVENTO DE PASARELA (ES & EN)
                            </Text>
                            <Text style={styles.title} numberOfLines={1}>
                                {event.id ? 'Editar Evento Editorial' : 'Nuevo Evento Editorial'}
                            </Text>
                        </View>
                        <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                            <Text style={styles.closeText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Cuerpo 2 columnas (PC/Portátil) o apilado (Móvil/Tableta) */}
                    <View style={[styles.splitWrap, isWide && styles.splitWrapWide]}>
                        {/* Columna izquierda: Portada + Copiloto IA */}
                        <ScrollView
                            style={[styles.sidePane, isWide && styles.sidePaneWide]}
                            contentContainerStyle={styles.paneContent}
                        >
                            <View style={styles.previewBox}>
                                {heroSource ? (
                                    <Image
                                        source={heroSource}
                                        style={styles.previewHero}
                                        resizeMode="cover"
                                    />
                                ) : (
                                    <View style={styles.previewPlaceholder}>
                                        <Text style={{ fontSize: 28, color: colors.champagneGold }}>
                                            ✦
                                        </Text>
                                        <Text style={styles.previewPlaceholderText}>
                                            Sin imagen principal
                                        </Text>
                                    </View>
                                )}
                                <View style={styles.previewMeta}>
                                    <Text style={styles.previewTitle} numberOfLines={2}>
                                        {event.title_es || 'Título del evento...'}
                                    </Text>
                                    <Text style={styles.previewSub} numberOfLines={1}>
                                        {event.event_date || 'Fecha por confirmar'} ·{' '}
                                        {event.is_published ? 'PUBLICADO' : 'BORRADOR'}
                                        {event.vip_portal_only ? ' · SOLO M09' : ''}
                                    </Text>
                                </View>
                            </View>

                            <JournalAiCopilotBar
                                mode="event"
                                loading={aiBusy}
                                translating={aiTranslating}
                                statusMessage={aiNotice}
                                onGenerate={onGenerateAi}
                                onTranslateEmpty={onTranslateEmpty}
                                onRetranslateAll={onRetranslateAll}
                            />
                        </ScrollView>

                        {/* Columna derecha: 4 pestañas compactas */}
                        <View style={[styles.mainPane, isWide && styles.mainPaneWide]}>
                            <View style={styles.tabRow}>
                                {(
                                    [
                                        ['es', '1. Contenido ES'],
                                        ['en', '2. Traducción EN'],
                                        ['media', `3. Imagen (${event.gallery.length})`],
                                        ['seo', '4. SEO & Visibilidad'],
                                    ] as [EditorTabKey, string][]
                                ).map(([k, lbl]) => (
                                    <TouchableOpacity
                                        key={k}
                                        style={[styles.tabBtn, tab === k && styles.tabBtnActive]}
                                        onPress={() => setTab(k)}
                                    >
                                        <Text
                                            style={[
                                                styles.tabBtnText,
                                                tab === k && styles.tabBtnTextActive,
                                            ]}
                                        >
                                            {lbl}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <ScrollView
                                style={{ flex: 1 }}
                                contentContainerStyle={styles.paneContent}
                            >
                                {tab === 'es' ? (
                                    <>
                                        <FormInput
                                            label="Título en español *"
                                            value={event.title_es}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({
                                                    ...prev,
                                                    title_es: text,
                                                    slug: prev.id
                                                        ? prev.slug
                                                        : slugifyEditorialText(text),
                                                }))
                                            }
                                            placeholder="Ej: BARRANQUILLA LLEGA A NUEVA YORK"
                                        />
                                        <FormInput
                                            label="Subtítulo / Colección (ES)"
                                            value={event.subtitle_es}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({
                                                    ...prev,
                                                    subtitle_es: text,
                                                }))
                                            }
                                        />
                                        <Text style={styles.fieldLabel}>Resumen editorial (ES)</Text>
                                        <TextInput
                                            style={[styles.textArea, { minHeight: 72 }]}
                                            multiline
                                            value={event.summary_es}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({ ...prev, summary_es: text }))
                                            }
                                            placeholder="Síntesis breve visible en tarjetas y portada..."
                                            placeholderTextColor="#8B7E6F"
                                        />
                                        <Text style={styles.fieldLabel}>Contenido completo (ES)</Text>
                                        <TextInput
                                            style={[styles.textArea, { minHeight: 110 }]}
                                            multiline
                                            value={event.content_es}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({ ...prev, content_es: text }))
                                            }
                                            placeholder="Desarrollo editorial del evento..."
                                            placeholderTextColor="#8B7E6F"
                                        />
                                        <View style={styles.twoCol}>
                                            <View style={styles.col}>
                                                <FormInput
                                                    label="Organizador / Plataforma"
                                                    value={event.organizer_name}
                                                    onChangeText={(text) =>
                                                        onChange((prev) => ({
                                                            ...prev,
                                                            organizer_name: text,
                                                        }))
                                                    }
                                                />
                                            </View>
                                            <View style={styles.col}>
                                                <FormInput
                                                    label="Fecha del evento (AAAA-MM-DD)"
                                                    value={event.event_date || ''}
                                                    onChangeText={(text) =>
                                                        onChange((prev) => ({
                                                            ...prev,
                                                            event_date: text.trim() || null,
                                                        }))
                                                    }
                                                    placeholder="2027-02-10"
                                                />
                                            </View>
                                        </View>
                                        <View style={styles.twoCol}>
                                            <View style={styles.col}>
                                                <FormInput
                                                    label="Hora anunciada"
                                                    value={event.event_time_label}
                                                    onChangeText={(text) =>
                                                        onChange((prev) => ({
                                                            ...prev,
                                                            event_time_label: text,
                                                        }))
                                                    }
                                                    placeholder="7:00 PM ET"
                                                />
                                            </View>
                                            <View style={styles.col}>
                                                <FormInput
                                                    label="Dirección / Sede"
                                                    value={event.location_address}
                                                    onChangeText={(text) =>
                                                        onChange((prev) => ({
                                                            ...prev,
                                                            location_address: text,
                                                        }))
                                                    }
                                                />
                                            </View>
                                        </View>
                                        <FormInput
                                            label="Enlace externo verificado (opcional, https://)"
                                            value={event.external_url || ''}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({
                                                    ...prev,
                                                    external_url: text.trim() || null,
                                                }))
                                            }
                                            placeholder="https://runway7fashion.com/..."
                                        />
                                        <FormInput
                                            label="Etiqueta del botón CTA (ES)"
                                            value={event.cta_label_es}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({
                                                    ...prev,
                                                    cta_label_es: text,
                                                }))
                                            }
                                        />
                                    </>
                                ) : tab === 'en' ? (
                                    <>
                                        <View style={styles.infoNote}>
                                            <Text style={styles.infoNoteText}>
                                                💡 Al pulsar{' '}
                                                <Text style={{ fontWeight: '800' }}>Guardar</Text>,
                                                se traducen automáticamente los campos vacíos y los
                                                campos en español que modificaste (salvo que edites
                                                su inglés a mano). Para sobrescribir todo el inglés
                                                desde el español actual, pulsa el botón de abajo.
                                            </Text>
                                            {onRetranslateAll ? (
                                                <TouchableOpacity
                                                    style={{
                                                        marginTop: 10,
                                                        alignSelf: 'flex-start',
                                                        backgroundColor: '#171411',
                                                        borderWidth: 1,
                                                        borderColor: '#C5A880',
                                                        borderRadius: 8,
                                                        paddingHorizontal: 14,
                                                        paddingVertical: 8,
                                                    }}
                                                    onPress={() => void onRetranslateAll()}
                                                    disabled={aiTranslating || saving}
                                                >
                                                    <Text
                                                        style={{
                                                            color: '#F5E7CE',
                                                            fontSize: 12,
                                                            fontWeight: '700',
                                                        }}
                                                    >
                                                        {aiTranslating
                                                            ? 'Traduciendo...'
                                                            : '↻ Re-traducir todo desde ES → EN'}
                                                    </Text>
                                                </TouchableOpacity>
                                            ) : null}
                                        </View>
                                        <FormInput
                                            label="Title (EN)"
                                            value={event.title_en}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({ ...prev, title_en: text }))
                                            }
                                        />
                                        <FormInput
                                            label="Subtitle (EN)"
                                            value={event.subtitle_en}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({
                                                    ...prev,
                                                    subtitle_en: text,
                                                }))
                                            }
                                        />
                                        <Text style={styles.fieldLabel}>Editorial summary (EN)</Text>
                                        <TextInput
                                            style={[styles.textArea, { minHeight: 72 }]}
                                            multiline
                                            value={event.summary_en}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({ ...prev, summary_en: text }))
                                            }
                                            placeholder="Auto-translated on save if left empty..."
                                            placeholderTextColor="#8B7E6F"
                                        />
                                        <Text style={styles.fieldLabel}>Full content (EN)</Text>
                                        <TextInput
                                            style={[styles.textArea, { minHeight: 120 }]}
                                            multiline
                                            value={event.content_en}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({ ...prev, content_en: text }))
                                            }
                                            placeholder="Auto-translated on save if left empty..."
                                            placeholderTextColor="#8B7E6F"
                                        />
                                        <FormInput
                                            label="CTA button label (EN)"
                                            value={event.cta_label_en}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({
                                                    ...prev,
                                                    cta_label_en: text,
                                                }))
                                            }
                                        />
                                    </>
                                ) : tab === 'media' ? (
                                    <>
                                        <View style={styles.rowBetween}>
                                            <Text style={styles.fieldLabel}>
                                                IMAGEN PRINCIPAL (HERO)
                                            </Text>
                                            <TouchableOpacity
                                                style={styles.darkBtn}
                                                disabled={uploadingTarget === 'event-hero'}
                                                onPress={() =>
                                                    onPickUpload('events', 'event-hero', (path) =>
                                                        onChange((prev) => ({
                                                            ...prev,
                                                            hero_image_path: path,
                                                        })),
                                                    )
                                                }
                                            >
                                                <Text style={styles.darkBtnText}>
                                                    {uploadingTarget === 'event-hero'
                                                        ? 'Subiendo...'
                                                        : '↑ Subir fotografía'}
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                        <FormInput
                                            label="Texto alternativo (accesibilidad ES)"
                                            value={event.hero_image_alt_es}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({
                                                    ...prev,
                                                    hero_image_alt_es: text,
                                                }))
                                            }
                                        />
                                        <Text style={styles.fieldLabel}>
                                            Activos locales rápidos
                                        </Text>
                                        <View style={styles.chipsWrap}>
                                            {Object.entries(LOCAL_EDITORIAL_ASSET_META).map(
                                                ([key, meta]) => (
                                                    <TouchableOpacity
                                                        key={key}
                                                        style={[
                                                            styles.chip,
                                                            event.hero_image_path === key &&
                                                                styles.chipActive,
                                                        ]}
                                                        onPress={() =>
                                                            onChange((prev) => ({
                                                                ...prev,
                                                                hero_image_path: key,
                                                            }))
                                                        }
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.chipText,
                                                                event.hero_image_path === key &&
                                                                    styles.chipTextActive,
                                                            ]}
                                                        >
                                                            {meta.label}
                                                        </Text>
                                                    </TouchableOpacity>
                                                ),
                                            )}
                                        </View>

                                        <View style={[styles.rowBetween, { marginTop: 10 }]}>
                                            <Text style={styles.fieldLabel}>
                                                GALERÍA ({event.gallery.length} /{' '}
                                                {EDITORIAL_GALLERY_MAX_ITEMS})
                                            </Text>
                                            <TouchableOpacity
                                                style={styles.darkBtn}
                                                disabled={
                                                    uploadingTarget === 'event-gallery' ||
                                                    event.gallery.length >=
                                                        EDITORIAL_GALLERY_MAX_ITEMS
                                                }
                                                onPress={() =>
                                                    onPickUpload(
                                                        'events',
                                                        'event-gallery',
                                                        (path) =>
                                                            onChange((prev) => ({
                                                                ...prev,
                                                                gallery: [
                                                                    ...prev.gallery,
                                                                    {
                                                                        id: `gal-${Date.now()}`,
                                                                        image_path: path,
                                                                        alt_es: prev.title_es,
                                                                        alt_en:
                                                                            prev.title_en ||
                                                                            'Event photograph',
                                                                        caption_es: '',
                                                                        caption_en: '',
                                                                        sort_order:
                                                                            prev.gallery.length,
                                                                    },
                                                                ],
                                                            })),
                                                    )
                                                }
                                            >
                                                <Text style={styles.darkBtnText}>
                                                    {uploadingTarget === 'event-gallery'
                                                        ? 'Subiendo...'
                                                        : '+ Agregar foto'}
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                        {event.gallery.map((gItem, idx) => {
                                            const thumb = resolveEditorialImageSource(
                                                gItem.image_path,
                                            );
                                            return (
                                                <View key={gItem.id} style={styles.galleryRow}>
                                                    {thumb ? (
                                                        <Image
                                                            source={thumb}
                                                            style={styles.galleryThumb}
                                                            resizeMode="cover"
                                                        />
                                                    ) : null}
                                                    <View style={{ flex: 1, gap: 6 }}>
                                                        <TextInput
                                                            style={styles.inlineInput}
                                                            value={gItem.caption_es}
                                                            placeholder="Pie de foto (ES)..."
                                                            onChangeText={(txt) =>
                                                                onChange((prev) => ({
                                                                    ...prev,
                                                                    gallery: prev.gallery.map(
                                                                        (x) =>
                                                                            x.id === gItem.id
                                                                                ? {
                                                                                      ...x,
                                                                                      caption_es:
                                                                                          txt,
                                                                                  }
                                                                                : x,
                                                                    ),
                                                                }))
                                                            }
                                                        />
                                                        <View style={styles.miniActionRow}>
                                                            <TouchableOpacity
                                                                style={styles.miniBtn}
                                                                disabled={idx === 0}
                                                                onPress={() =>
                                                                    onChange((prev) => ({
                                                                        ...prev,
                                                                        gallery:
                                                                            reorderGalleryImages(
                                                                                prev.gallery,
                                                                                gItem.id,
                                                                                'up',
                                                                            ),
                                                                    }))
                                                                }
                                                            >
                                                                <Text style={styles.miniBtnText}>
                                                                    ↑
                                                                </Text>
                                                            </TouchableOpacity>
                                                            <TouchableOpacity
                                                                style={styles.miniBtn}
                                                                disabled={
                                                                    idx ===
                                                                    event.gallery.length - 1
                                                                }
                                                                onPress={() =>
                                                                    onChange((prev) => ({
                                                                        ...prev,
                                                                        gallery:
                                                                            reorderGalleryImages(
                                                                                prev.gallery,
                                                                                gItem.id,
                                                                                'down',
                                                                            ),
                                                                    }))
                                                                }
                                                            >
                                                                <Text style={styles.miniBtnText}>
                                                                    ↓
                                                                </Text>
                                                            </TouchableOpacity>
                                                            <TouchableOpacity
                                                                style={[
                                                                    styles.miniBtn,
                                                                    styles.miniDangerBtn,
                                                                ]}
                                                                onPress={() =>
                                                                    onRemoveGalleryItem(
                                                                        event.gallery,
                                                                        gItem,
                                                                        (next) =>
                                                                            onChange((prev) => ({
                                                                                ...prev,
                                                                                gallery: next,
                                                                            })),
                                                                    )
                                                                }
                                                            >
                                                                <Text
                                                                    style={styles.miniDangerText}
                                                                >
                                                                    Quitar
                                                                </Text>
                                                            </TouchableOpacity>
                                                        </View>
                                                    </View>
                                                </View>
                                            );
                                        })}
                                    </>
                                ) : (
                                    <>
                                        <FormInput
                                            label="Slug URL pública *"
                                            value={event.slug}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({
                                                    ...prev,
                                                    slug: slugifyEditorialText(text),
                                                }))
                                            }
                                        />
                                        <Text style={styles.fieldLabel}>CATEGORÍA</Text>
                                        <View style={styles.chipsWrap}>
                                            {EDITORIAL_CATEGORIES.map((cat) => (
                                                <TouchableOpacity
                                                    key={cat}
                                                    style={[
                                                        styles.chip,
                                                        event.category === cat &&
                                                            styles.chipActive,
                                                    ]}
                                                    onPress={() =>
                                                        onChange((prev) => ({
                                                            ...prev,
                                                            category: cat,
                                                        }))
                                                    }
                                                >
                                                    <Text
                                                        style={[
                                                            styles.chipText,
                                                            event.category === cat &&
                                                                styles.chipTextActive,
                                                        ]}
                                                    >
                                                        {EDITORIAL_CATEGORY_LABELS[cat].labelEs}
                                                    </Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>

                                        <Text style={styles.fieldLabel}>
                                            ESTADO EN LÍNEA DE TIEMPO
                                        </Text>
                                        <View style={styles.chipsWrap}>
                                            {EDITORIAL_EVENT_STATUSES.map((st) => (
                                                <TouchableOpacity
                                                    key={st}
                                                    style={[
                                                        styles.chip,
                                                        event.event_status === st &&
                                                            styles.chipActive,
                                                    ]}
                                                    onPress={() =>
                                                        onChange((prev) => ({
                                                            ...prev,
                                                            event_status: st,
                                                        }))
                                                    }
                                                >
                                                    <Text
                                                        style={[
                                                            styles.chipText,
                                                            event.event_status === st &&
                                                                styles.chipTextActive,
                                                        ]}
                                                    >
                                                        {EDITORIAL_EVENT_STATUS_LABELS[st].labelEs}
                                                    </Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>

                                        <Text style={styles.fieldLabel}>VISIBILIDAD</Text>
                                        <View style={styles.chipsWrap}>
                                            <TouchableOpacity
                                                style={[
                                                    styles.chip,
                                                    event.is_published && styles.chipActiveGold,
                                                ]}
                                                onPress={() =>
                                                    onChange((prev) => ({
                                                        ...prev,
                                                        is_published: !prev.is_published,
                                                    }))
                                                }
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipText,
                                                        event.is_published &&
                                                            styles.chipTextActive,
                                                    ]}
                                                >
                                                    {event.is_published
                                                        ? '✓ Publicado'
                                                        : 'Borrador (oculto)'}
                                                </Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[
                                                    styles.chip,
                                                    event.is_featured && styles.chipActive,
                                                ]}
                                                onPress={() =>
                                                    onChange((prev) => ({
                                                        ...prev,
                                                        is_featured: !prev.is_featured,
                                                    }))
                                                }
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipText,
                                                        event.is_featured && styles.chipTextActive,
                                                    ]}
                                                >
                                                    {event.is_featured
                                                        ? '★ Destacado'
                                                        : 'Destacar'}
                                                </Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[
                                                    styles.chip,
                                                    event.vip_portal_only && styles.chipActive,
                                                ]}
                                                onPress={() =>
                                                    onChange((prev) => ({
                                                        ...prev,
                                                        vip_portal_only: !prev.vip_portal_only,
                                                    }))
                                                }
                                            >
                                                <Text
                                                    style={[
                                                        styles.chipText,
                                                        event.vip_portal_only &&
                                                            styles.chipTextActive,
                                                    ]}
                                                >
                                                    {event.vip_portal_only
                                                        ? '✦ Solo Salón Privado M09'
                                                        : 'Público + Salón M09'}
                                                </Text>
                                            </TouchableOpacity>
                                        </View>

                                        <FormInput
                                            label="SEO Título (ES)"
                                            value={event.seo_title_es}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({
                                                    ...prev,
                                                    seo_title_es: text,
                                                }))
                                            }
                                        />
                                        <FormInput
                                            label="SEO Descripción (ES)"
                                            value={event.seo_description_es}
                                            onChangeText={(text) =>
                                                onChange((prev) => ({
                                                    ...prev,
                                                    seo_description_es: text,
                                                }))
                                            }
                                        />
                                    </>
                                )}
                            </ScrollView>
                        </View>
                    </View>

                    {/* Footer */}
                    <View style={styles.footer}>
                        <TouchableOpacity
                            style={styles.cancelBtn}
                            onPress={onClose}
                            disabled={saving}
                        >
                            <Text style={styles.cancelBtnText}>Cancelar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.saveBtn}
                            onPress={() => void onSave()}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator size="small" color="#171411" />
                            ) : (
                                <Text style={styles.saveBtnText}>
                                    💾 Guardar Evento (Auto-traduce EN)
                                </Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(14, 11, 8, 0.8)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 12,
    },
    container: {
        width: '100%',
        maxHeight: '94%',
        backgroundColor: '#FAF5EC',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.5)',
        overflow: 'hidden',
    },
    header: {
        backgroundColor: '#171411',
        paddingHorizontal: 18,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    eyebrow: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1.3,
        color: colors.champagneGold,
        fontFamily: typography.sans,
    },
    title: {
        fontFamily: typography.serif,
        fontSize: 20,
        fontWeight: '700',
        color: '#FBF8F3',
        marginTop: 2,
    },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 8,
        backgroundColor: '#2E261E',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeText: {
        color: '#FBF8F3',
        fontSize: 15,
        fontWeight: '800',
    },
    splitWrap: {
        flex: 1,
        minHeight: 0,
    },
    splitWrapWide: {
        flexDirection: 'row',
        alignItems: 'stretch',
    },
    sidePane: {
        maxHeight: 280,
        borderBottomWidth: 1,
        borderBottomColor: '#E2D4BC',
    },
    sidePaneWide: {
        flex: 0.85,
        maxHeight: '100%',
        borderBottomWidth: 0,
        borderRightWidth: 1,
        borderRightColor: '#E2D4BC',
    },
    mainPane: {
        flex: 1,
        minHeight: 0,
    },
    mainPaneWide: {
        flex: 1.25,
    },
    paneContent: {
        padding: 14,
        gap: 10,
    },
    previewBox: {
        borderRadius: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#DECBA8',
        backgroundColor: '#171411',
    },
    previewHero: {
        width: '100%',
        height: 180,
    },
    previewPlaceholder: {
        height: 140,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
    },
    previewPlaceholderText: {
        color: '#D5C7B2',
        fontSize: 11,
    },
    previewMeta: {
        padding: 10,
        gap: 2,
    },
    previewTitle: {
        fontFamily: typography.serif,
        color: '#FBF8F3',
        fontSize: 15,
        fontWeight: '700',
    },
    previewSub: {
        color: colors.champagneGold,
        fontSize: 10.5,
        fontWeight: '700',
    },
    tabRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        paddingHorizontal: 14,
        paddingTop: 12,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#E5DAC6',
        backgroundColor: '#F3ECE0',
    },
    tabBtn: {
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#D6C4A7',
        backgroundColor: '#FFFDF9',
    },
    tabBtnActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    tabBtnText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#4B4035',
    },
    tabBtnTextActive: {
        color: '#FBF8F3',
    },
    fieldLabel: {
        fontSize: 10.5,
        fontWeight: '800',
        letterSpacing: 0.7,
        color: '#5B4E41',
        marginTop: 4,
    },
    textArea: {
        backgroundColor: '#FFFDF9',
        borderWidth: 1,
        borderColor: '#D6C4A7',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 9,
        color: '#171411',
        fontSize: 13,
        textAlignVertical: 'top',
    },
    twoCol: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    col: {
        flex: 1,
        minWidth: 190,
    },
    infoNote: {
        backgroundColor: '#F3EBDD',
        borderWidth: 1,
        borderColor: '#DFC79A',
        borderRadius: 8,
        padding: 10,
    },
    infoNoteText: {
        fontSize: 12,
        color: '#4B3E2B',
        lineHeight: 17,
    },
    rowBetween: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    darkBtn: {
        backgroundColor: '#171411',
        borderRadius: 7,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    darkBtnText: {
        color: '#FBF8F3',
        fontSize: 11.5,
        fontWeight: '700',
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    chip: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#D6C4A7',
        backgroundColor: '#FFFDF9',
    },
    chipActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    chipActiveGold: {
        backgroundColor: '#A78350',
        borderColor: '#A78350',
    },
    chipText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#4B4035',
    },
    chipTextActive: {
        color: '#FBF8F3',
    },
    galleryRow: {
        flexDirection: 'row',
        gap: 10,
        padding: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#E2D4BC',
        backgroundColor: '#FFFDF9',
        alignItems: 'center',
    },
    galleryThumb: {
        width: 58,
        height: 58,
        borderRadius: 6,
        backgroundColor: '#171411',
    },
    inlineInput: {
        backgroundColor: '#FAF5EC',
        borderWidth: 1,
        borderColor: '#D8C9B0',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 5,
        fontSize: 12,
        color: '#171411',
    },
    miniActionRow: {
        flexDirection: 'row',
        gap: 6,
    },
    miniBtn: {
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#D6C4A7',
        backgroundColor: '#F3ECE0',
    },
    miniBtnText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#171411',
    },
    miniDangerBtn: {
        borderColor: '#E6B8BC',
        backgroundColor: '#FDF0F1',
    },
    miniDangerText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#9C1C28',
    },
    footer: {
        backgroundColor: '#FFFDF9',
        borderTopWidth: 1,
        borderTopColor: '#E0D4BF',
        padding: 12,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        gap: 8,
    },
    cancelBtn: {
        borderWidth: 1,
        borderColor: '#CBBCA5',
        borderRadius: 8,
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    cancelBtnText: {
        color: '#4B4035',
        fontSize: 12,
        fontWeight: '700',
    },
    saveBtn: {
        backgroundColor: colors.champagneGold,
        borderRadius: 8,
        paddingHorizontal: 18,
        paddingVertical: 10,
        minWidth: 210,
        alignItems: 'center',
    },
    saveBtnText: {
        color: '#171411',
        fontSize: 12,
        fontWeight: '800',
    },
});
