// ==============================================================================
// ATELIER DIGITAL — PANEL CONFIGURADOR DE LANDING PÚBLICA (PROPUESTAS A–F)
// Archivo: src/components/settings/LandingConfigEditorPanel.tsx
// ==============================================================================
// Compartido entre app/(designer)/settings.tsx y app/(admin)/settings.tsx.
// Permite activar/desactivar bloques de la landing, editar textos ES/EN,
// seleccionar imágenes editoriales (activos del proyecto o URLs HTTPS) y
// parametrizar credenciales, actos bespoke, técnicas textiles y beneficios M09.
// ==============================================================================

import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import {
    cloneDefaultLandingConfig,
    LOCAL_LANDING_ASSET_OPTIONS,
    resolveLandingImageSource,
} from '../../data/landingDefaults';
import {
    fetchPublicLandingConfig,
    saveLandingShowcaseConfig,
} from '../../services/landingConfigService';
import { fetchPublicBrandArchive } from '../../services/publicBrandArchiveService';
import { LandingShowcaseConfig } from '../../types/landingConfig';

type EditorSubTab =
    | 'author'
    | 'journey'
    | 'craft'
    | 'portal'
    | 'voices'
    | 'faq'
    | 'concierge'
    | 'archive';

const SUB_TABS: readonly { key: EditorSubTab; label: string }[] = [
    { key: 'author', label: 'A · Autora & Atelier' },
    { key: 'journey', label: 'B · Viaje Bespoke' },
    { key: 'craft', label: 'C1 · Oficio & Telas' },
    { key: 'portal', label: 'C2 · Salón M09' },
    { key: 'voices', label: 'D1 · Voces del Atelier' },
    { key: 'faq', label: 'D2 · FAQ VIP' },
    { key: 'concierge', label: 'E · Concierge WhatsApp' },
    { key: 'archive', label: 'F · Archivo Histórico' },
];

export interface LandingConfigEditorPanelProps {
    onNotify?: (text: string, isError: boolean) => void;
}

export function LandingConfigEditorPanel({ onNotify }: LandingConfigEditorPanelProps) {
    const { role } = useAuth();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [schemaPending, setSchemaPending] = useState(false);
    const [subTab, setSubTab] = useState<EditorSubTab>('author');
    const [editLang, setEditLang] = useState<'es' | 'en'>('es');
    const [draft, setDraft] = useState<LandingShowcaseConfig>(() => cloneDefaultLandingConfig());
    const [archiveSummary, setArchiveSummary] = useState<{
        modeACount: number;
        modeBCount: number;
        periodsCount: number;
    } | null>(null);
    const [localFeedback, setLocalFeedback] = useState<{ text: string; isError: boolean } | null>(
        null,
    );

    useEffect(() => {
        let active = true;
        (async () => {
            const [res, modeARes, modeBRes] = await Promise.all([
                fetchPublicLandingConfig(),
                fetchPublicBrandArchive({ mode: 'mode_a', limit: 1 }),
                fetchPublicBrandArchive({ mode: 'mode_b', limit: 1 }),
            ]);
            if (!active) return;
            setDraft(res.config);
            setSchemaPending(res.schemaPendingMigration);
            setArchiveSummary({
                modeACount: modeARes.total_count,
                modeBCount: modeBRes.total_count,
                periodsCount: modeARes.periods.length,
            });
            setLoading(false);
        })();
        return () => {
            active = false;
        };
    }, []);

    const showMsg = (text: string, isError: boolean) => {
        setLocalFeedback({ text, isError });
        onNotify?.(text, isError);
    };

    const handleSave = async () => {
        setSaving(true);
        setLocalFeedback(null);
        const res = await saveLandingShowcaseConfig(draft);
        setSaving(false);

        if (!res.success) {
            if (res.schemaPendingMigration) setSchemaPending(true);
            showMsg(res.error || 'No se pudo guardar la configuración de portada.', true);
            return;
        }

        if (res.config) setDraft(res.config);
        setSchemaPending(false);
        showMsg('Configuración parametrizable de la portada pública guardada con éxito.', false);
    };

    const handleResetToDefaults = () => {
        setDraft(cloneDefaultLandingConfig());
        showMsg(
            'Valores base cargados en borrador. Pulsa Guardar para aplicarlos en la nube.',
            false,
        );
    };

    const renderImageSelector = (
        label: string,
        currentValue: string,
        onChangeValue: (next: string) => void,
    ) => (
        <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>{label}</Text>
            <View style={styles.imagePreviewRow}>
                <Image
                    source={resolveLandingImageSource(currentValue)}
                    style={styles.thumbPreview}
                    resizeMode="cover"
                />
                <View style={styles.imageInputsCol}>
                    <TextInput
                        value={currentValue}
                        onChangeText={onChangeValue}
                        placeholder="local:editorial/... o https://..."
                        placeholderTextColor="#9A8F82"
                        style={styles.input}
                        autoCapitalize="none"
                        autoCorrect={false}
                    />
                    <View style={styles.presetChipsRow}>
                        {LOCAL_LANDING_ASSET_OPTIONS.map((opt) => {
                            const selected = currentValue.trim() === opt.key;
                            return (
                                <TouchableOpacity
                                    key={opt.key}
                                    style={[
                                        styles.presetChip,
                                        selected && styles.presetChipActive,
                                    ]}
                                    onPress={() => onChangeValue(opt.key)}
                                >
                                    <Text
                                        style={[
                                            styles.presetChipText,
                                            selected && styles.presetChipTextActive,
                                        ]}
                                    >
                                        {opt.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            </View>
        </View>
    );

    if (loading) {
        return (
            <View style={styles.loadingCard}>
                <ActivityIndicator color={colors.champagneGold} size="small" />
                <Text style={styles.loadingText}>Cargando parámetros de la portada web...</Text>
            </View>
        );
    }

    const isEs = editLang === 'es';

    return (
        <View style={styles.card}>
            {/* Encabezado */}
            <View style={styles.headerRow}>
                <View style={styles.headerTextCol}>
                    <Text style={styles.eyebrow}>PARAMETRIZACIÓN DE PORTADA WEB · PROPUESTAS A–F</Text>
                    <Text style={styles.title}>Configurador Editorial de la Landing Page</Text>
                    <Text style={styles.subtitle}>
                        Activa u oculta cada sección y personaliza textos bilingües (ES/EN),
                        fotografías y tarjetas visibles al público.
                    </Text>
                </View>

                <View style={styles.langToggleRow}>
                    {(['es', 'en'] as const).map((code) => (
                        <TouchableOpacity
                            key={code}
                            style={[styles.langBtn, editLang === code && styles.langBtnActive]}
                            onPress={() => setEditLang(code)}
                        >
                            <Text
                                style={[
                                    styles.langBtnText,
                                    editLang === code && styles.langBtnTextActive,
                                ]}
                            >
                                {code.toUpperCase()}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>

            {schemaPending ? (
                <View style={styles.noticeBox}>
                    <Text style={styles.noticeText}>
                        ℹ Migración `20261218100000_landing_showcase_config.sql` pendiente de
                        aplicar en Supabase: los valores por defecto operan en local hasta habilitar
                        la tabla en la nube.
                    </Text>
                </View>
            ) : null}

            {localFeedback ? (
                <View
                    style={[
                        styles.feedbackBox,
                        localFeedback.isError ? styles.feedbackError : styles.feedbackSuccess,
                    ]}
                >
                    <Text
                        style={
                            localFeedback.isError
                                ? styles.feedbackTextError
                                : styles.feedbackTextSuccess
                        }
                    >
                        {localFeedback.isError ? '⚠ ' : '✦ '}
                        {localFeedback.text}
                    </Text>
                </View>
            ) : null}

            {/* Interruptores Globales de Visibilidad */}
            <View style={styles.visibilityBox}>
                <Text style={styles.sectionMiniTitle}>VISIBILIDAD DE MÓDULOS EN LA PORTADA</Text>
                <View style={styles.toggleRow}>
                    <Text style={styles.toggleLabel}>Propuesta A · La Autora & El Atelier</Text>
                    <Switch
                        value={draft.sections.showAuthorAtelier}
                        onValueChange={(v) =>
                            setDraft((prev) => ({
                                ...prev,
                                sections: { ...prev.sections, showAuthorAtelier: v },
                            }))
                        }
                        trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                    />
                </View>
                <View style={styles.toggleRow}>
                    <Text style={styles.toggleLabel}>Propuesta B · Tu Pieza en 4 Actos</Text>
                    <Switch
                        value={draft.sections.showBespokeJourney}
                        onValueChange={(v) =>
                            setDraft((prev) => ({
                                ...prev,
                                sections: { ...prev.sections, showBespokeJourney: v },
                            }))
                        }
                        trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                    />
                </View>
                <View style={styles.toggleRow}>
                    <Text style={styles.toggleLabel}>Propuesta C1 · Verdad Material & El Oficio</Text>
                    <Switch
                        value={draft.sections.showMaterialCraft}
                        onValueChange={(v) =>
                            setDraft((prev) => ({
                                ...prev,
                                sections: { ...prev.sections, showMaterialCraft: v },
                            }))
                        }
                        trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                    />
                </View>
                <View style={styles.toggleRow}>
                    <Text style={styles.toggleLabel}>
                        Propuesta C2 · Anticipo del Salón Privado M09
                    </Text>
                    <Switch
                        value={draft.sections.showPortalPreview}
                        onValueChange={(v) =>
                            setDraft((prev) => ({
                                ...prev,
                                sections: { ...prev.sections, showPortalPreview: v },
                            }))
                        }
                        trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                    />
                </View>
                <View style={styles.toggleRow}>
                    <Text style={styles.toggleLabel}>
                        Propuesta D1 · Voces del Atelier (Experiencia de Clientas)
                    </Text>
                    <Switch
                        value={draft.sections.showAtelierVoices}
                        onValueChange={(v) =>
                            setDraft((prev) => ({
                                ...prev,
                                sections: { ...prev.sections, showAtelierVoices: v },
                            }))
                        }
                        trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                    />
                </View>
                <View style={styles.toggleRow}>
                    <Text style={styles.toggleLabel}>
                        Propuesta D2 · Preguntas Frecuentes VIP (FAQ + Schema)
                    </Text>
                    <Switch
                        value={draft.sections.showFaqSection}
                        onValueChange={(v) =>
                            setDraft((prev) => ({
                                ...prev,
                                sections: { ...prev.sections, showFaqSection: v },
                            }))
                        }
                        trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                    />
                </View>
                <View style={styles.toggleRow}>
                    <Text style={styles.toggleLabel}>
                        Propuesta E · Botón Flotante Concierge WhatsApp
                    </Text>
                    <Switch
                        value={draft.sections.showConciergeFab}
                        onValueChange={(v) =>
                            setDraft((prev) => ({
                                ...prev,
                                sections: { ...prev.sections, showConciergeFab: v },
                            }))
                        }
                        trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                    />
                </View>
                <View style={styles.toggleRow}>
                    <Text style={styles.toggleLabel}>
                        Propuesta F · Archivo Histórico & Legado (/legado)
                    </Text>
                    <Switch
                        value={draft.sections.showBrandArchive}
                        onValueChange={(v) =>
                            setDraft((prev) => ({
                                ...prev,
                                sections: { ...prev.sections, showBrandArchive: v },
                            }))
                        }
                        trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                    />
                </View>
            </View>

            {/* Sub-navegación de bloques */}
            <View style={styles.subTabsRow}>
                {SUB_TABS.map((tab) => {
                    const active = subTab === tab.key;
                    return (
                        <TouchableOpacity
                            key={tab.key}
                            style={[styles.subTabChip, active && styles.subTabChipActive]}
                            onPress={() => setSubTab(tab.key)}
                        >
                            <Text
                                style={[
                                    styles.subTabText,
                                    active && styles.subTabTextActive,
                                ]}
                            >
                                {tab.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            {/* CONTENIDO DE CADA SUB-TAB */}
            {subTab === 'author' ? (
                <View style={styles.editorBlock}>
                    <View style={styles.toggleRow}>
                        <Text style={styles.toggleLabel}>
                            Sincronizar nombre de diseñadora y sede desde Identidad del Atelier
                        </Text>
                        <Switch
                            value={draft.authorAtelier.syncIdentityFromAtelierSettings}
                            onValueChange={(v) =>
                                setDraft((p) => ({
                                    ...p,
                                    authorAtelier: {
                                        ...p.authorAtelier,
                                        syncIdentityFromAtelierSettings: v,
                                    },
                                }))
                            }
                            trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                        />
                    </View>

                    <Text style={styles.fieldLabel}>Antetítulo ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={
                            isEs
                                ? draft.authorAtelier.overline_es
                                : draft.authorAtelier.overline_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                authorAtelier: {
                                    ...p.authorAtelier,
                                    [isEs ? 'overline_es' : 'overline_en']: txt,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>Titular ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={
                            isEs
                                ? draft.authorAtelier.headline_es
                                : draft.authorAtelier.headline_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                authorAtelier: {
                                    ...p.authorAtelier,
                                    [isEs ? 'headline_es' : 'headline_en']: txt,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>Párrafo 1 ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={
                            isEs
                                ? draft.authorAtelier.paragraph1_es
                                : draft.authorAtelier.paragraph1_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                authorAtelier: {
                                    ...p.authorAtelier,
                                    [isEs ? 'paragraph1_es' : 'paragraph1_en']: txt,
                                },
                            }))
                        }
                        multiline
                        style={[styles.input, styles.textArea]}
                    />

                    <Text style={styles.fieldLabel}>Párrafo 2 ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={
                            isEs
                                ? draft.authorAtelier.paragraph2_es
                                : draft.authorAtelier.paragraph2_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                authorAtelier: {
                                    ...p.authorAtelier,
                                    [isEs ? 'paragraph2_es' : 'paragraph2_en']: txt,
                                },
                            }))
                        }
                        multiline
                        style={[styles.input, styles.textArea]}
                    />

                    {renderImageSelector(
                        'Retrato Principal de Katherine Carroll',
                        draft.authorAtelier.portrait_image_path,
                        (val) =>
                            setDraft((p) => ({
                                ...p,
                                authorAtelier: { ...p.authorAtelier, portrait_image_path: val },
                            })),
                    )}

                    {renderImageSelector(
                        'Fotografía del Espacio Creativo del Atelier',
                        draft.authorAtelier.workspace_image_path,
                        (val) =>
                            setDraft((p) => ({
                                ...p,
                                authorAtelier: { ...p.authorAtelier, workspace_image_path: val },
                            })),
                    )}

                    <Text style={styles.fieldLabel}>Enlace Oficial Runway 7 (HTTPS)</Text>
                    <TextInput
                        value={draft.authorAtelier.runway_profile_url}
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                authorAtelier: { ...p.authorAtelier, runway_profile_url: txt },
                            }))
                        }
                        style={styles.input}
                        autoCapitalize="none"
                    />

                    <Text style={styles.sectionMiniTitle}>3 CREDENCIALES VERIFICADAS</Text>
                    {draft.authorAtelier.facts.map((fact, idx) => (
                        <View key={fact.id} style={styles.itemBox}>
                            <View style={styles.toggleRow}>
                                <Text style={styles.itemBoxTitle}>Credencial #{idx + 1}</Text>
                                <Switch
                                    value={fact.visible}
                                    onValueChange={(v) =>
                                        setDraft((p) => ({
                                            ...p,
                                            authorAtelier: {
                                                ...p.authorAtelier,
                                                facts: p.authorAtelier.facts.map((f) =>
                                                    f.id === fact.id ? { ...f, visible: v } : f,
                                                ),
                                            },
                                        }))
                                    }
                                    trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                                />
                            </View>
                            <TextInput
                                value={isEs ? fact.value_es : fact.value_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        authorAtelier: {
                                            ...p.authorAtelier,
                                            facts: p.authorAtelier.facts.map((f) =>
                                                f.id === fact.id
                                                    ? {
                                                          ...f,
                                                          [isEs ? 'value_es' : 'value_en']: txt,
                                                      }
                                                    : f,
                                            ),
                                        },
                                    }))
                                }
                                placeholder="Valor destacado"
                                style={[styles.input, styles.spacedInput]}
                            />
                            <TextInput
                                value={isEs ? fact.label_es : fact.label_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        authorAtelier: {
                                            ...p.authorAtelier,
                                            facts: p.authorAtelier.facts.map((f) =>
                                                f.id === fact.id
                                                    ? {
                                                          ...f,
                                                          [isEs ? 'label_es' : 'label_en']: txt,
                                                      }
                                                    : f,
                                            ),
                                        },
                                    }))
                                }
                                placeholder="Descripción corta"
                                style={styles.input}
                            />
                        </View>
                    ))}
                </View>
            ) : null}

            {subTab === 'journey' ? (
                <View style={styles.editorBlock}>
                    <Text style={styles.fieldLabel}>Titular ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={isEs ? draft.bespokeJourney.title_es : draft.bespokeJourney.title_en}
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                bespokeJourney: {
                                    ...p.bespokeJourney,
                                    [isEs ? 'title_es' : 'title_en']: txt,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>Subtítulo ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={
                            isEs
                                ? draft.bespokeJourney.subtitle_es
                                : draft.bespokeJourney.subtitle_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                bespokeJourney: {
                                    ...p.bespokeJourney,
                                    [isEs ? 'subtitle_es' : 'subtitle_en']: txt,
                                },
                            }))
                        }
                        multiline
                        style={[styles.input, styles.textArea]}
                    />

                    <Text style={styles.fieldLabel}>
                        Nota de Exclusividad Estacional ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={
                            isEs
                                ? draft.bespokeJourney.exclusivity_note_es
                                : draft.bespokeJourney.exclusivity_note_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                bespokeJourney: {
                                    ...p.bespokeJourney,
                                    [isEs ? 'exclusivity_note_es' : 'exclusivity_note_en']: txt,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.sectionMiniTitle}>ACTOS DEL PROCESO BESPOKE</Text>
                    {draft.bespokeJourney.acts.map((act) => (
                        <View key={act.id} style={styles.itemBox}>
                            <View style={styles.toggleRow}>
                                <Text style={styles.itemBoxTitle}>
                                    {isEs ? act.code_es : act.code_en} ·{' '}
                                    {isEs ? act.title_es : act.title_en}
                                </Text>
                                <Switch
                                    value={act.visible}
                                    onValueChange={(v) =>
                                        setDraft((p) => ({
                                            ...p,
                                            bespokeJourney: {
                                                ...p.bespokeJourney,
                                                acts: p.bespokeJourney.acts.map((a) =>
                                                    a.id === act.id ? { ...a, visible: v } : a,
                                                ),
                                            },
                                        }))
                                    }
                                    trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                                />
                            </View>
                            <TextInput
                                value={isEs ? act.title_es : act.title_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        bespokeJourney: {
                                            ...p.bespokeJourney,
                                            acts: p.bespokeJourney.acts.map((a) =>
                                                a.id === act.id
                                                    ? { ...a, [isEs ? 'title_es' : 'title_en']: txt }
                                                    : a,
                                            ),
                                        },
                                    }))
                                }
                                style={[styles.input, styles.spacedInput]}
                            />
                            <TextInput
                                value={isEs ? act.desc_es : act.desc_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        bespokeJourney: {
                                            ...p.bespokeJourney,
                                            acts: p.bespokeJourney.acts.map((a) =>
                                                a.id === act.id
                                                    ? { ...a, [isEs ? 'desc_es' : 'desc_en']: txt }
                                                    : a,
                                            ),
                                        },
                                    }))
                                }
                                multiline
                                style={[styles.input, styles.textArea]}
                            />
                        </View>
                    ))}
                </View>
            ) : null}

            {subTab === 'craft' ? (
                <View style={styles.editorBlock}>
                    <Text style={styles.fieldLabel}>Titular ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={isEs ? draft.materialCraft.title_es : draft.materialCraft.title_en}
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                materialCraft: {
                                    ...p.materialCraft,
                                    [isEs ? 'title_es' : 'title_en']: txt,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>Subtítulo ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={
                            isEs ? draft.materialCraft.subtitle_es : draft.materialCraft.subtitle_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                materialCraft: {
                                    ...p.materialCraft,
                                    [isEs ? 'subtitle_es' : 'subtitle_en']: txt,
                                },
                            }))
                        }
                        multiline
                        style={[styles.input, styles.textArea]}
                    />

                    <Text style={styles.sectionMiniTitle}>VITRINA DE TÉCNICAS & MATERIALES</Text>
                    {draft.materialCraft.items.map((item) => (
                        <View key={item.id} style={styles.itemBox}>
                            <View style={styles.toggleRow}>
                                <Text style={styles.itemBoxTitle}>
                                    {item.code} · {isEs ? item.title_es : item.title_en}
                                </Text>
                                <Switch
                                    value={item.visible}
                                    onValueChange={(v) =>
                                        setDraft((p) => ({
                                            ...p,
                                            materialCraft: {
                                                ...p.materialCraft,
                                                items: p.materialCraft.items.map((it) =>
                                                    it.id === item.id ? { ...it, visible: v } : it,
                                                ),
                                            },
                                        }))
                                    }
                                    trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                                />
                            </View>
                            <TextInput
                                value={isEs ? item.title_es : item.title_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        materialCraft: {
                                            ...p.materialCraft,
                                            items: p.materialCraft.items.map((it) =>
                                                it.id === item.id
                                                    ? { ...it, [isEs ? 'title_es' : 'title_en']: txt }
                                                    : it,
                                            ),
                                        },
                                    }))
                                }
                                style={[styles.input, styles.spacedInput]}
                            />
                            <TextInput
                                value={isEs ? item.detail_es : item.detail_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        materialCraft: {
                                            ...p.materialCraft,
                                            items: p.materialCraft.items.map((it) =>
                                                it.id === item.id
                                                    ? {
                                                          ...it,
                                                          [isEs ? 'detail_es' : 'detail_en']: txt,
                                                      }
                                                    : it,
                                            ),
                                        },
                                    }))
                                }
                                multiline
                                style={[styles.input, styles.textArea, styles.spacedInput]}
                            />
                            {renderImageSelector(
                                `Imagen para ${item.code}`,
                                item.image_path,
                                (val) =>
                                    setDraft((p) => ({
                                        ...p,
                                        materialCraft: {
                                            ...p.materialCraft,
                                            items: p.materialCraft.items.map((it) =>
                                                it.id === item.id ? { ...it, image_path: val } : it,
                                            ),
                                        },
                                    })),
                            )}
                        </View>
                    ))}
                </View>
            ) : null}

            {subTab === 'portal' ? (
                <View style={styles.editorBlock}>
                    <Text style={styles.fieldLabel}>Titular ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={isEs ? draft.portalPreview.title_es : draft.portalPreview.title_en}
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                portalPreview: {
                                    ...p.portalPreview,
                                    [isEs ? 'title_es' : 'title_en']: txt,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>Subtítulo ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={
                            isEs ? draft.portalPreview.subtitle_es : draft.portalPreview.subtitle_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                portalPreview: {
                                    ...p.portalPreview,
                                    [isEs ? 'subtitle_es' : 'subtitle_en']: txt,
                                },
                            }))
                        }
                        multiline
                        style={[styles.input, styles.textArea]}
                    />

                    {renderImageSelector(
                        'Imagen del Salón Privado M09',
                        draft.portalPreview.hero_image_path,
                        (val) =>
                            setDraft((p) => ({
                                ...p,
                                portalPreview: { ...p.portalPreview, hero_image_path: val },
                            })),
                    )}

                    <Text style={styles.sectionMiniTitle}>4 BENEFICIOS DEL SALÓN PRIVADO</Text>
                    {draft.portalPreview.benefits.map((b) => (
                        <View key={b.id} style={styles.itemBox}>
                            <View style={styles.toggleRow}>
                                <Text style={styles.itemBoxTitle}>
                                    {b.code} · {isEs ? b.title_es : b.title_en}
                                </Text>
                                <Switch
                                    value={b.visible}
                                    onValueChange={(v) =>
                                        setDraft((p) => ({
                                            ...p,
                                            portalPreview: {
                                                ...p.portalPreview,
                                                benefits: p.portalPreview.benefits.map((item) =>
                                                    item.id === b.id
                                                        ? { ...item, visible: v }
                                                        : item,
                                                ),
                                            },
                                        }))
                                    }
                                    trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                                />
                            </View>
                            <TextInput
                                value={isEs ? b.title_es : b.title_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        portalPreview: {
                                            ...p.portalPreview,
                                            benefits: p.portalPreview.benefits.map((item) =>
                                                item.id === b.id
                                                    ? {
                                                          ...item,
                                                          [isEs ? 'title_es' : 'title_en']: txt,
                                                      }
                                                    : item,
                                            ),
                                        },
                                    }))
                                }
                                style={[styles.input, styles.spacedInput]}
                            />
                            <TextInput
                                value={isEs ? b.desc_es : b.desc_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        portalPreview: {
                                            ...p.portalPreview,
                                            benefits: p.portalPreview.benefits.map((item) =>
                                                item.id === b.id
                                                    ? {
                                                          ...item,
                                                          [isEs ? 'desc_es' : 'desc_en']: txt,
                                                      }
                                                    : item,
                                            ),
                                        },
                                    }))
                                }
                                multiline
                                style={[styles.input, styles.textArea]}
                            />
                        </View>
                    ))}
                </View>
            ) : null}

            {subTab === 'voices' ? (
                <View style={styles.editorBlock}>
                    <Text style={styles.fieldLabel}>Titular ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={isEs ? draft.atelierVoices.title_es : draft.atelierVoices.title_en}
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                atelierVoices: {
                                    ...p.atelierVoices,
                                    [isEs ? 'title_es' : 'title_en']: txt,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>Subtítulo ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={
                            isEs ? draft.atelierVoices.subtitle_es : draft.atelierVoices.subtitle_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                atelierVoices: {
                                    ...p.atelierVoices,
                                    [isEs ? 'subtitle_es' : 'subtitle_en']: txt,
                                },
                            }))
                        }
                        multiline
                        style={[styles.input, styles.textArea]}
                    />

                    <Text style={styles.fieldLabel}>
                        Cintillo de Reconocimiento ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={
                            isEs
                                ? draft.atelierVoices.press_strip_es
                                : draft.atelierVoices.press_strip_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                atelierVoices: {
                                    ...p.atelierVoices,
                                    [isEs ? 'press_strip_es' : 'press_strip_en']: txt,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.sectionMiniTitle}>
                        TESTIMONIOS / VOCES CURADAS (EDITABLES)
                    </Text>
                    {draft.atelierVoices.items.map((voice) => (
                        <View key={voice.id} style={styles.itemBox}>
                            <View style={styles.toggleRow}>
                                <Text style={styles.itemBoxTitle}>
                                    {voice.code} · {isEs ? voice.author_es : voice.author_en}
                                </Text>
                                <Switch
                                    value={voice.visible}
                                    onValueChange={(v) =>
                                        setDraft((p) => ({
                                            ...p,
                                            atelierVoices: {
                                                ...p.atelierVoices,
                                                items: p.atelierVoices.items.map((it) =>
                                                    it.id === voice.id
                                                        ? { ...it, visible: v }
                                                        : it,
                                                ),
                                            },
                                        }))
                                    }
                                    trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                                />
                            </View>
                            <TextInput
                                value={isEs ? voice.quote_es : voice.quote_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        atelierVoices: {
                                            ...p.atelierVoices,
                                            items: p.atelierVoices.items.map((it) =>
                                                it.id === voice.id
                                                    ? {
                                                          ...it,
                                                          [isEs ? 'quote_es' : 'quote_en']: txt,
                                                      }
                                                    : it,
                                            ),
                                        },
                                    }))
                                }
                                multiline
                                placeholder="Cita editorial"
                                style={[styles.input, styles.textArea, styles.spacedInput]}
                            />
                            <TextInput
                                value={isEs ? voice.author_es : voice.author_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        atelierVoices: {
                                            ...p.atelierVoices,
                                            items: p.atelierVoices.items.map((it) =>
                                                it.id === voice.id
                                                    ? {
                                                          ...it,
                                                          [isEs ? 'author_es' : 'author_en']: txt,
                                                      }
                                                    : it,
                                            ),
                                        },
                                    }))
                                }
                                placeholder="Perfil o nombre autorizado"
                                style={[styles.input, styles.spacedInput]}
                            />
                            <TextInput
                                value={isEs ? voice.occasion_es : voice.occasion_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        atelierVoices: {
                                            ...p.atelierVoices,
                                            items: p.atelierVoices.items.map((it) =>
                                                it.id === voice.id
                                                    ? {
                                                          ...it,
                                                          [isEs ? 'occasion_es' : 'occasion_en']:
                                                              txt,
                                                      }
                                                    : it,
                                            ),
                                        },
                                    }))
                                }
                                placeholder="Ocasión / Ciudad"
                                style={styles.input}
                            />
                        </View>
                    ))}
                </View>
            ) : null}

            {subTab === 'faq' ? (
                <View style={styles.editorBlock}>
                    <Text style={styles.fieldLabel}>Titular FAQ ({editLang.toUpperCase()})</Text>
                    <TextInput
                        value={isEs ? draft.faqSection.title_es : draft.faqSection.title_en}
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                faqSection: {
                                    ...p.faqSection,
                                    [isEs ? 'title_es' : 'title_en']: txt,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.sectionMiniTitle}>PREGUNTAS Y RESPUESTAS VIP</Text>
                    {draft.faqSection.items.map((item, idx) => (
                        <View key={item.id} style={styles.itemBox}>
                            <View style={styles.toggleRow}>
                                <Text style={styles.itemBoxTitle}>Pregunta #{idx + 1}</Text>
                                <Switch
                                    value={item.visible}
                                    onValueChange={(v) =>
                                        setDraft((p) => ({
                                            ...p,
                                            faqSection: {
                                                ...p.faqSection,
                                                items: p.faqSection.items.map((it) =>
                                                    it.id === item.id ? { ...it, visible: v } : it,
                                                ),
                                            },
                                        }))
                                    }
                                    trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                                />
                            </View>
                            <TextInput
                                value={isEs ? item.question_es : item.question_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        faqSection: {
                                            ...p.faqSection,
                                            items: p.faqSection.items.map((it) =>
                                                it.id === item.id
                                                    ? {
                                                          ...it,
                                                          [isEs ? 'question_es' : 'question_en']:
                                                              txt,
                                                      }
                                                    : it,
                                            ),
                                        },
                                    }))
                                }
                                placeholder="Pregunta"
                                style={[styles.input, styles.spacedInput]}
                            />
                            <TextInput
                                value={isEs ? item.answer_es : item.answer_en}
                                onChangeText={(txt) =>
                                    setDraft((p) => ({
                                        ...p,
                                        faqSection: {
                                            ...p.faqSection,
                                            items: p.faqSection.items.map((it) =>
                                                it.id === item.id
                                                    ? {
                                                          ...it,
                                                          [isEs ? 'answer_es' : 'answer_en']: txt,
                                                      }
                                                    : it,
                                            ),
                                        },
                                    }))
                                }
                                multiline
                                placeholder="Respuesta"
                                style={[styles.input, styles.textArea]}
                            />
                        </View>
                    ))}
                </View>
            ) : null}

            {subTab === 'concierge' ? (
                <View style={styles.editorBlock}>
                    <Text style={styles.fieldLabel}>
                        Etiqueta Botón Flotante ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={isEs ? draft.concierge.fab_label_es : draft.concierge.fab_label_en}
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                concierge: {
                                    ...p.concierge,
                                    [isEs ? 'fab_label_es' : 'fab_label_en']: txt,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>
                        Botón en Banner Final ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={
                            isEs
                                ? draft.concierge.banner_whatsapp_cta_es
                                : draft.concierge.banner_whatsapp_cta_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                concierge: {
                                    ...p.concierge,
                                    [isEs
                                        ? 'banner_whatsapp_cta_es'
                                        : 'banner_whatsapp_cta_en']: txt,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>
                        Mensaje Prellenado de WhatsApp ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={
                            isEs
                                ? draft.concierge.whatsapp_prefill_es
                                : draft.concierge.whatsapp_prefill_en
                        }
                        onChangeText={(txt) =>
                            setDraft((p) => ({
                                ...p,
                                concierge: {
                                    ...p.concierge,
                                    [isEs ? 'whatsapp_prefill_es' : 'whatsapp_prefill_en']: txt,
                                },
                            }))
                        }
                        multiline
                        style={[styles.input, styles.textArea]}
                    />
                </View>
            ) : null}

            {/* Sub-tab F · Archivo Histórico & Legado */}
            {subTab === 'archive' ? (
                <View style={styles.editorBlock}>
                    <View style={styles.itemBox}>
                        <Text style={styles.sectionMiniTitle}>
                            ESTADO EN VIVO DEL ARCHIVO PÚBLICO
                        </Text>
                        <Text style={styles.subtitle}>
                            {archiveSummary
                                ? `Modo A elegibles: ${archiveSummary.modeACount} pieza(s) · Modo B (todas las validadas): ${archiveSummary.modeBCount} pieza(s) · Etapas activas: ${archiveSummary.periodsCount}`
                                : 'Consultando piezas elegibles en Supabase...'}
                        </Text>
                        <View style={[styles.presetChipsRow, { marginTop: 6 }]}>
                            {role === 'designer' ? (
                                <TouchableOpacity
                                    style={styles.presetChipActive}
                                    onPress={() => router.push('/(designer)/brand-archive' as any)}
                                >
                                    <Text style={[styles.presetChipText, styles.presetChipTextActive, { paddingHorizontal: 10, paddingVertical: 6 }]}>
                                        ✦ Curar piezas en Archivo Histórico →
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                            <TouchableOpacity
                                style={[styles.presetChip, { paddingHorizontal: 10, paddingVertical: 6 }]}
                                onPress={() =>
                                    router.push({
                                        pathname: '/legado' as any,
                                        params: {
                                            returnTo:
                                                role === 'admin'
                                                    ? '/(admin)/settings'
                                                    : '/(designer)/settings',
                                            returnLabel: '← Volver a Configuración',
                                        },
                                    })
                                }
                            >
                                <Text style={styles.presetChipText}>Abrir vista pública /legado ↗</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.presetChip, { paddingHorizontal: 10, paddingVertical: 6 }]}
                                onPress={() => router.push('/inicio' as any)}
                            >
                                <Text style={styles.presetChipText}>Abrir Landing Pública /inicio ↗</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View style={styles.itemBox}>
                        <Text style={styles.sectionMiniTitle}>
                            REGLA DE PUBLICACIÓN (SEGURIDAD ZERO-DRAFTS)
                        </Text>
                        <View style={styles.presetChipsRow}>
                            {(
                                [
                                    ['mode_a', 'Modo A · Validado + Listo Portafolio / Confirmado'],
                                    ['mode_b', 'Modo B · Todo lo que esté Validado'],
                                ] as const
                            ).map(([modeKey, modeLabel]) => (
                                <TouchableOpacity
                                    key={modeKey}
                                    style={[
                                        styles.presetChip,
                                        draft.brandArchive.filter_mode === modeKey &&
                                            styles.presetChipActive,
                                    ]}
                                    onPress={() =>
                                        setDraft((prev) => ({
                                            ...prev,
                                            brandArchive: {
                                                ...prev.brandArchive,
                                                filter_mode: modeKey,
                                            },
                                        }))
                                    }
                                >
                                    <Text
                                        style={[
                                            styles.presetChipText,
                                            draft.brandArchive.filter_mode === modeKey &&
                                                styles.presetChipTextActive,
                                        ]}
                                    >
                                        {modeLabel}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <Text style={[styles.fieldLabel, { marginTop: 8 }]}>
                            Cantidad máxima de piezas en la portada (Landing Page)
                        </Text>
                        <View style={styles.presetChipsRow}>
                            {[4, 6, 8, 9, 12].map((limitVal) => (
                                <TouchableOpacity
                                    key={limitVal}
                                    style={[
                                        styles.presetChip,
                                        draft.brandArchive.landing_limit === limitVal &&
                                            styles.presetChipActive,
                                    ]}
                                    onPress={() =>
                                        setDraft((prev) => ({
                                            ...prev,
                                            brandArchive: {
                                                ...prev.brandArchive,
                                                landing_limit: limitVal,
                                            },
                                        }))
                                    }
                                >
                                    <Text
                                        style={[
                                            styles.presetChipText,
                                            draft.brandArchive.landing_limit === limitVal &&
                                                styles.presetChipTextActive,
                                        ]}
                                    >
                                        {limitVal} piezas
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <Text style={[styles.fieldLabel, { marginTop: 8 }]}>
                            Piezas por página en /legado
                        </Text>
                        <View style={styles.presetChipsRow}>
                            {[12, 24, 36].map((pageSizeVal) => (
                                <TouchableOpacity
                                    key={pageSizeVal}
                                    style={[
                                        styles.presetChip,
                                        draft.brandArchive.legado_page_size === pageSizeVal &&
                                            styles.presetChipActive,
                                    ]}
                                    onPress={() =>
                                        setDraft((prev) => ({
                                            ...prev,
                                            brandArchive: {
                                                ...prev.brandArchive,
                                                legado_page_size: pageSizeVal,
                                            },
                                        }))
                                    }
                                >
                                    <Text
                                        style={[
                                            styles.presetChipText,
                                            draft.brandArchive.legado_page_size === pageSizeVal &&
                                                styles.presetChipTextActive,
                                        ]}
                                    >
                                        {pageSizeVal} por página
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <Text style={[styles.fieldLabel, { marginTop: 8 }]}>Orden cronológico</Text>
                        <View style={styles.presetChipsRow}>
                            {(
                                [
                                    ['desc', 'Más recientes primero'],
                                    ['asc', 'Más antiguos primero'],
                                ] as const
                            ).map(([dir, dirLabel]) => (
                                <TouchableOpacity
                                    key={dir}
                                    style={[
                                        styles.presetChip,
                                        draft.brandArchive.sort_dir === dir &&
                                            styles.presetChipActive,
                                    ]}
                                    onPress={() =>
                                        setDraft((prev) => ({
                                            ...prev,
                                            brandArchive: {
                                                ...prev.brandArchive,
                                                sort_dir: dir,
                                            },
                                        }))
                                    }
                                >
                                    <Text
                                        style={[
                                            styles.presetChipText,
                                            draft.brandArchive.sort_dir === dir &&
                                                styles.presetChipTextActive,
                                        ]}
                                    >
                                        {dirLabel}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <View style={{ marginTop: 10, gap: 6 }}>
                            {(
                                [
                                    ['include_videos', 'Incluir Reels y videos del archivo'],
                                    ['show_period_filters', 'Mostrar cintillo y filtros por Etapas'],
                                    ['show_search_bar', 'Mostrar buscador y barra de filtros en /legado'],
                                    ['show_year', 'Mostrar año / época'],
                                    ['show_collection', 'Mostrar colección'],
                                    ['show_category', 'Mostrar categoría'],
                                    ['show_palette', 'Mostrar paleta cromática'],
                                    ['show_description', 'Mostrar descripción editorial'],
                                    ['show_inquiry_cta', 'Mostrar botón de consulta en Modal Museo'],
                                ] as const
                            ).map(([flagKey, flagLabel]) => (
                                <View key={flagKey} style={styles.toggleRow}>
                                    <Text style={styles.toggleLabel}>{flagLabel}</Text>
                                    <Switch
                                        value={draft.brandArchive[flagKey]}
                                        onValueChange={(v) =>
                                            setDraft((prev) => ({
                                                ...prev,
                                                brandArchive: {
                                                    ...prev.brandArchive,
                                                    [flagKey]: v,
                                                },
                                            }))
                                        }
                                        trackColor={{ false: '#D8CFC2', true: colors.champagneGold }}
                                    />
                                </View>
                            ))}
                        </View>
                    </View>

                    <Text style={styles.fieldLabel}>
                        Overline ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={
                            editLang === 'es'
                                ? draft.brandArchive.overline_es
                                : draft.brandArchive.overline_en
                        }
                        onChangeText={(text) =>
                            setDraft((prev) => ({
                                ...prev,
                                brandArchive: {
                                    ...prev.brandArchive,
                                    [editLang === 'es' ? 'overline_es' : 'overline_en']: text,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>
                        Título principal ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={
                            editLang === 'es'
                                ? draft.brandArchive.title_es
                                : draft.brandArchive.title_en
                        }
                        onChangeText={(text) =>
                            setDraft((prev) => ({
                                ...prev,
                                brandArchive: {
                                    ...prev.brandArchive,
                                    [editLang === 'es' ? 'title_es' : 'title_en']: text,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>
                        Subtítulo ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={
                            editLang === 'es'
                                ? draft.brandArchive.subtitle_es
                                : draft.brandArchive.subtitle_en
                        }
                        onChangeText={(text) =>
                            setDraft((prev) => ({
                                ...prev,
                                brandArchive: {
                                    ...prev.brandArchive,
                                    [editLang === 'es' ? 'subtitle_es' : 'subtitle_en']: text,
                                },
                            }))
                        }
                        multiline
                        style={[styles.input, styles.textArea]}
                    />

                    <Text style={styles.fieldLabel}>
                        Texto CTA Explorar Archivo ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={
                            editLang === 'es'
                                ? draft.brandArchive.cta_explore_es
                                : draft.brandArchive.cta_explore_en
                        }
                        onChangeText={(text) =>
                            setDraft((prev) => ({
                                ...prev,
                                brandArchive: {
                                    ...prev.brandArchive,
                                    [editLang === 'es' ? 'cta_explore_es' : 'cta_explore_en']: text,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>
                        Texto botón consulta en Modal Museo ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={
                            editLang === 'es'
                                ? draft.brandArchive.modal_inquiry_cta_es
                                : draft.brandArchive.modal_inquiry_cta_en
                        }
                        onChangeText={(text) =>
                            setDraft((prev) => ({
                                ...prev,
                                brandArchive: {
                                    ...prev.brandArchive,
                                    [editLang === 'es'
                                        ? 'modal_inquiry_cta_es'
                                        : 'modal_inquiry_cta_en']: text,
                                },
                            }))
                        }
                        style={styles.input}
                    />

                    <Text style={styles.fieldLabel}>
                        Mensaje si no hay piezas validadas ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={
                            editLang === 'es'
                                ? draft.brandArchive.empty_note_es
                                : draft.brandArchive.empty_note_en
                        }
                        onChangeText={(text) =>
                            setDraft((prev) => ({
                                ...prev,
                                brandArchive: {
                                    ...prev.brandArchive,
                                    [editLang === 'es' ? 'empty_note_es' : 'empty_note_en']: text,
                                },
                            }))
                        }
                        multiline
                        style={[styles.input, styles.textArea]}
                    />

                    <Text style={styles.fieldLabel}>
                        Título SEO de la página /legado ({editLang.toUpperCase()})
                    </Text>
                    <TextInput
                        value={
                            editLang === 'es'
                                ? draft.brandArchive.legado_seo_title_es
                                : draft.brandArchive.legado_seo_title_en
                        }
                        onChangeText={(text) =>
                            setDraft((prev) => ({
                                ...prev,
                                brandArchive: {
                                    ...prev.brandArchive,
                                    [editLang === 'es'
                                        ? 'legado_seo_title_es'
                                        : 'legado_seo_title_en']: text,
                                },
                            }))
                        }
                        style={styles.input}
                    />
                </View>
            ) : null}

            {/* Barra de guardado */}
            <View style={styles.actionsBar}>
                <TouchableOpacity
                    style={styles.resetBtn}
                    onPress={handleResetToDefaults}
                    disabled={saving}
                >
                    <Text style={styles.resetBtnText}>Restablecer Base</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.saveBtn}
                    onPress={handleSave}
                    disabled={saving}
                >
                    {saving ? (
                        <ActivityIndicator color="#171411" size="small" />
                    ) : (
                        <Text style={styles.saveBtnText}>Guardar Portada Web</Text>
                    )}
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    loadingCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        padding: 32,
        alignItems: 'center',
        gap: 10,
        borderWidth: 1,
        borderColor: '#E5DAC8',
    },
    loadingText: {
        color: '#6E6256',
        fontSize: 13,
        fontFamily: typography.sans,
    },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E5DAC8',
        padding: 22,
        gap: 18,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
        flexWrap: 'wrap',
    },
    headerTextCol: {
        flex: 1,
        minWidth: 220,
    },
    eyebrow: {
        color: colors.bronze,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.8,
        marginBottom: 4,
        fontFamily: typography.sans,
    },
    title: {
        color: '#171411',
        fontSize: 20,
        fontFamily: typography.serif,
        fontWeight: '600',
        marginBottom: 4,
    },
    subtitle: {
        color: '#6E6256',
        fontSize: 13,
        lineHeight: 19,
        fontFamily: typography.sans,
    },
    langToggleRow: {
        flexDirection: 'row',
        borderWidth: 1,
        borderColor: '#D6C9B6',
        borderRadius: 6,
        overflow: 'hidden',
    },
    langBtn: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        backgroundColor: '#FAF5EC',
    },
    langBtnActive: {
        backgroundColor: '#171411',
    },
    langBtnText: {
        color: '#6E6256',
        fontSize: 11,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    langBtnTextActive: {
        color: colors.champagneGold,
    },
    noticeBox: {
        backgroundColor: '#FAF4E8',
        borderWidth: 1,
        borderColor: '#E0CBA6',
        borderRadius: 6,
        padding: 12,
    },
    noticeText: {
        color: '#6A5334',
        fontSize: 12,
        lineHeight: 18,
        fontFamily: typography.sans,
    },
    feedbackBox: {
        borderRadius: 6,
        padding: 12,
        borderWidth: 1,
    },
    feedbackSuccess: {
        backgroundColor: '#EEF7F0',
        borderColor: '#B8DEC2',
    },
    feedbackError: {
        backgroundColor: '#FDEEEE',
        borderColor: '#E9B9B9',
    },
    feedbackTextSuccess: {
        color: '#205B32',
        fontSize: 12.5,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    feedbackTextError: {
        color: '#8C2323',
        fontSize: 12.5,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    visibilityBox: {
        backgroundColor: '#FAF6F0',
        borderWidth: 1,
        borderColor: '#E7DCCB',
        borderRadius: 8,
        padding: 14,
        gap: 8,
    },
    sectionMiniTitle: {
        color: '#7A6046',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginTop: 4,
        marginBottom: 4,
        fontFamily: typography.sans,
    },
    toggleRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    toggleLabel: {
        flex: 1,
        color: '#2B241E',
        fontSize: 13,
        fontWeight: '500',
        fontFamily: typography.sans,
    },
    subTabsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    subTabChip: {
        borderWidth: 1,
        borderColor: '#DCD0BE',
        backgroundColor: '#FAF6F0',
        borderRadius: 6,
        paddingVertical: 8,
        paddingHorizontal: 12,
    },
    subTabChipActive: {
        backgroundColor: '#171411',
        borderColor: colors.champagneGold,
    },
    subTabText: {
        color: '#5C5147',
        fontSize: 12,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    subTabTextActive: {
        color: '#E5C890',
    },
    editorBlock: {
        gap: 10,
    },
    fieldGroup: {
        gap: 6,
    },
    fieldLabel: {
        color: '#4B4138',
        fontSize: 11.5,
        fontWeight: '700',
        fontFamily: typography.sans,
    },
    input: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#DDD2C1',
        borderRadius: 6,
        paddingHorizontal: 12,
        paddingVertical: 9,
        color: '#171411',
        fontSize: 13,
        fontFamily: typography.sans,
    },
    spacedInput: {
        marginBottom: 8,
    },
    textArea: {
        minHeight: 72,
        textAlignVertical: 'top',
    },
    imagePreviewRow: {
        flexDirection: 'row',
        gap: 12,
        alignItems: 'flex-start',
        flexWrap: 'wrap',
    },
    thumbPreview: {
        width: 88,
        height: 88,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#D6C4A4',
        backgroundColor: '#171411',
    },
    imageInputsCol: {
        flex: 1,
        minWidth: 210,
        gap: 6,
    },
    presetChipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    presetChip: {
        borderWidth: 1,
        borderColor: '#E1D5C3',
        backgroundColor: '#F6EFE4',
        borderRadius: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    presetChipActive: {
        backgroundColor: '#171411',
        borderColor: colors.champagneGold,
    },
    presetChipText: {
        color: '#5B4F44',
        fontSize: 10.5,
        fontFamily: typography.sans,
    },
    presetChipTextActive: {
        color: '#E5C890',
        fontWeight: '600',
    },
    itemBox: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#E5DAC8',
        borderRadius: 8,
        padding: 12,
        gap: 6,
    },
    itemBoxTitle: {
        color: '#171411',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: typography.sans,
        flex: 1,
    },
    actionsBar: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap',
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#EAE0D0',
    },
    resetBtn: {
        borderWidth: 1,
        borderColor: '#CBBCA5',
        borderRadius: 6,
        paddingVertical: 10,
        paddingHorizontal: 16,
    },
    resetBtnText: {
        color: '#5C5044',
        fontSize: 12,
        fontWeight: '600',
        fontFamily: typography.sans,
    },
    saveBtn: {
        backgroundColor: colors.champagneGold,
        borderRadius: 6,
        paddingVertical: 11,
        paddingHorizontal: 22,
        minWidth: 168,
        alignItems: 'center',
    },
    saveBtnText: {
        color: '#171411',
        fontSize: 12.5,
        fontWeight: '700',
        letterSpacing: 0.6,
        fontFamily: typography.sans,
    },
});
