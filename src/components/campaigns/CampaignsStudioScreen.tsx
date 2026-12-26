// ==============================================================================
// ATELIER DIGITAL — MÓDULO M15: CAMPAÑAS, BOLETINES Y EMAIL MARKETING LEGAL
// Archivo: src/components/campaigns/CampaignsStudioScreen.tsx
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    ImageSourcePropType,
    Modal,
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
import * as XLSX from 'xlsx';
import { fetchPublicEditorialBundle } from '../../services/editorialService';
import { PublicBrandArchiveEntry } from '../../services/publicBrandArchiveService';
import {
    CampaignContentPickerModal,
    ContentPickerSourceTab,
    resolveArchiveCoverImageUrl,
    resolveEditorialEmailHttpsUrl,
    resolveEditorialPreviewSource,
    resolveJournalPostCoverUrl,
} from './CampaignContentPickerModal';
import { CampaignRecipientPickerModal } from './CampaignRecipientPickerModal';
import {
    deleteMarketingCampaign,
    dispatchCampaignBatch,
    fetchCampaignRecipients,
    generateCampaignAiDraft,
    loadMarketingWorkspace,
    processDueScheduledCampaigns,
    saveMarketingCampaign,
    saveMarketingTransportConfig,
    sendCampaignTestEmail,
    upsertContactMarketingConsent,
} from '../../services/marketingCampaignService';
import { typography } from '../../theme/typography';
import { EditorialEvent, EditorialPost } from '../../types/editorial';
import {
    AUDIENCE_TYPE_LABELS,
    CAMPAIGN_STATUS_META,
    CAMPAIGN_TYPE_LABELS,
    MarketingAudienceType,
    MarketingCampaign,
    MarketingCampaignRecipient,
    MarketingCampaignType,
    MarketingEmailConfig,
    MarketingTransportProvider,
    UnifiedAudienceContact,
} from '../../types/marketingCampaigns';
import {
    computeCampaignRates,
    evaluateLey2300Window,
    isContactEligibleForCampaign,
} from '../../utils/marketingCompliance';

type StudioTab = 'dashboard' | 'composer' | 'audience' | 'config';

export interface CampaignsStudioScreenProps {
    backRoute: string;
    backLabel: string;
    roleLabel: string;
}

const AUDIENCE_SEGMENTS: MarketingAudienceType[] = ['client', 'lead', 'supplier', 'subscriber'];
const CAMPAIGN_PAGE_SIZE = 6;
const AUDIENCE_PAGE_SIZE = 10;

export const CampaignsStudioScreen: React.FC<CampaignsStudioScreenProps> = ({
    backRoute,
    backLabel,
    roleLabel,
}) => {
    const { width } = useWindowDimensions();
    const isMobile = width < 700;
    const isWide = width >= 1020;

    const [activeTab, setActiveTab] = useState<StudioTab>('dashboard');
    const [loading, setLoading] = useState(true);
    const [banner, setBanner] = useState<{ text: string; isError?: boolean } | null>(null);

    const [config, setConfig] = useState<MarketingEmailConfig | null>(null);
    const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
    const [audience, setAudience] = useState<UnifiedAudienceContact[]>([]);
    const [journalPosts, setJournalPosts] = useState<EditorialPost[]>([]);
    const [journalEvents, setJournalEvents] = useState<EditorialEvent[]>([]);

    // Dashboard filtros y paginación
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [campaignPage, setCampaignPage] = useState(1);
    const [dispatchingId, setDispatchingId] = useState<string | null>(null);
    const [recipientsModalCampaign, setRecipientsModalCampaign] = useState<MarketingCampaign | null>(null);
    const [recipientsList, setRecipientsList] = useState<MarketingCampaignRecipient[]>([]);
    const [loadingRecipients, setLoadingRecipients] = useState(false);

    // Compositor de Campaña
    const [editingId, setEditingId] = useState<string | undefined>(undefined);
    const [cTitle, setCTitle] = useState('');
    const [cSubject, setCSubject] = useState('');
    const [cPreheader, setCPreheader] = useState('');
    const [cType, setCType] = useState<MarketingCampaignType>('news');
    const [cBody, setCBody] = useState('');
    const [cHeroUrl, setCHeroUrl] = useState('');
    const [cCtaLabel, setCCtaLabel] = useState('Conocer más en bykatherinecarroll.com');
    const [cCtaUrl, setCCtaUrl] = useState('https://www.bykatherinecarroll.com');
    const [cJournalType, setCJournalType] = useState<'event' | 'post' | null>(null);
    const [cJournalId, setCJournalId] = useState<string | null>(null);
    const [cSegments, setCSegments] = useState<MarketingAudienceType[]>(['client', 'lead']);
    const [cSelectionMode, setCSelectionMode] = useState<'segments' | 'manual'>('segments');
    const [cSelectedEmails, setCSelectedEmails] = useState<string[]>([]);
    const [recipientPickerOpen, setRecipientPickerOpen] = useState(false);
    const [cRequirePromo, setCRequirePromo] = useState(false);
    const [cScheduleDate, setCScheduleDate] = useState(''); // YYYY-MM-DD
    const [cScheduleTime, setCScheduleTime] = useState('09:30'); // HH:mm
    const [aiPrompt, setAiPrompt] = useState('');
    const [aiBusy, setAiBusy] = useState(false);
    const [testEmail, setTestEmail] = useState('notificaciones@bykatherinecarroll.com');
    const [testSending, setTestSending] = useState(false);
    const [savingCampaign, setSavingCampaign] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [pickerInitialTab, setPickerInitialTab] = useState<ContentPickerSourceTab>('legado');
    const [importedSource, setImportedSource] = useState<{
        originLabel: string;
        title: string;
        subtitle: string;
        thumbSource: ImageSourcePropType | null;
        tab: ContentPickerSourceTab;
    } | null>(null);

    // Audiencia filtros y modal consentimiento
    const [audSearch, setAudSearch] = useState('');
    const [audFilter, setAudFilter] = useState<'all' | 'subscribed' | 'unconfirmed' | 'suppressed'>('all');
    const [audTypeFilter, setAudTypeFilter] = useState<MarketingAudienceType | 'all'>('all');
    const [audPage, setAudPage] = useState(1);
    const [consentModalContact, setConsentModalContact] = useState<UnifiedAudienceContact | null>(null);
    const [modalAllowNews, setModalAllowNews] = useState(true);
    const [modalAllowPromo, setModalAllowPromo] = useState(true);
    const [modalEvidence, setModalEvidence] = useState('');
    const [savingConsent, setSavingConsent] = useState(false);

    // Configuración transporte
    const [cfgProvider, setCfgProvider] = useState<MarketingTransportProvider>('zimbra_smtp');
    const [cfgZimbraPurpose, setCfgZimbraPurpose] = useState('contact_support');
    const [cfgFromName, setCfgFromName] = useState('By Katherine Carroll · Atelier');
    const [cfgFromEmail, setCfgFromEmail] = useState('notificaciones@bykatherinecarroll.com');
    const [cfgReplyTo, setCfgReplyTo] = useState('notificaciones@bykatherinecarroll.com');
    const [cfgBatchSize, setCfgBatchSize] = useState('20');
    const [cfgDelayMs, setCfgDelayMs] = useState('600');
    const [cfgDailyLimit, setCfgDailyLimit] = useState('250');
    const [cfgEnforceLey2300, setCfgEnforceLey2300] = useState(true);
    const [cfgResendKey, setCfgResendKey] = useState('');
    const [cfgBrevoKey, setCfgBrevoKey] = useState('');
    const [cfgWebhookSecret, setCfgWebhookSecret] = useState('');
    const [savingConfig, setSavingConfig] = useState(false);

    const loadAll = useCallback(async () => {
        setLoading(true);
        const [ws, journal] = await Promise.all([
            loadMarketingWorkspace(),
            fetchPublicEditorialBundle().catch(() => ({ events: [], posts: [] })),
        ]);
        setConfig(ws.config);
        setCampaigns(ws.campaigns);
        setAudience(ws.audience);
        setJournalPosts(journal.posts || []);
        setJournalEvents(journal.events || []);

        setCfgProvider(ws.config.transport_provider);
        setCfgZimbraPurpose(ws.config.zimbra_account_purpose || 'contact_support');
        setCfgFromName(ws.config.from_name || 'By Katherine Carroll · Atelier');
        setCfgFromEmail(ws.config.from_email || 'notificaciones@bykatherinecarroll.com');
        setCfgReplyTo(ws.config.reply_to_email || 'notificaciones@bykatherinecarroll.com');
        setCfgBatchSize(String(ws.config.batch_size || 20));
        setCfgDelayMs(String(ws.config.delay_between_emails_ms || 600));
        setCfgDailyLimit(String(ws.config.daily_send_limit || 250));
        setCfgEnforceLey2300(Boolean(ws.config.enforce_ley2300_hours));

        if (ws.error) {
            setBanner({ text: ws.error, isError: true });
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) void loadAll();
        });
        return () => {
            cancelled = true;
        };
    }, [loadAll]);

    const kpis = useMemo(() => {
        const totalSent = campaigns.reduce((acc, c) => acc + (c.sent_count || 0), 0);
        const totalDelivered = campaigns.reduce((acc, c) => acc + (c.delivered_count || 0), 0);
        const totalOpened = campaigns.reduce((acc, c) => acc + (c.opened_count || 0), 0);
        const totalClicked = campaigns.reduce((acc, c) => acc + (c.clicked_count || 0), 0);
        const totalBounced = campaigns.reduce((acc, c) => acc + (c.bounced_count || 0), 0);
        const totalUnsub = campaigns.reduce((acc, c) => acc + (c.unsubscribed_count || 0), 0);
        const base = totalDelivered > 0 ? totalDelivered : totalSent;
        const openRate = base > 0 ? Math.round((totalOpened / base) * 1000) / 10 : 0;
        const clickRate = base > 0 ? Math.round((totalClicked / base) * 1000) / 10 : 0;
        const authorizedCount = audience.filter((a) => a.status === 'subscribed').length;
        const suppressedCount = audience.filter(
            (a) => a.status === 'unsubscribed' || a.status === 'bounced' || a.status === 'complained',
        ).length;
        return {
            totalSent,
            totalDelivered,
            totalOpened,
            totalClicked,
            totalBounced,
            totalUnsub,
            openRate,
            clickRate,
            authorizedCount,
            suppressedCount,
            totalContacts: audience.length,
        };
    }, [campaigns, audience]);

    const filteredCampaigns = useMemo(() => {
        if (statusFilter === 'all') return campaigns;
        return campaigns.filter((c) => c.status === statusFilter);
    }, [campaigns, statusFilter]);

    const totalCampaignPages = Math.max(1, Math.ceil(filteredCampaigns.length / CAMPAIGN_PAGE_SIZE));
    const safeCampaignPage = Math.min(campaignPage, totalCampaignPages);
    const pagedCampaigns = useMemo(
        () =>
            filteredCampaigns.slice(
                (safeCampaignPage - 1) * CAMPAIGN_PAGE_SIZE,
                safeCampaignPage * CAMPAIGN_PAGE_SIZE,
            ),
        [filteredCampaigns, safeCampaignPage],
    );

    const eligibleComposerCount = useMemo(
        () =>
            audience.filter((c) =>
                isContactEligibleForCampaign(
                    c,
                    cSegments,
                    cRequirePromo,
                    cSelectionMode === 'manual' ? cSelectedEmails : null,
                ),
            ).length,
        [audience, cSegments, cRequirePromo, cSelectionMode, cSelectedEmails],
    );

    const selectedContactsPreview = useMemo(() => {
        if (cSelectionMode !== 'manual' || cSelectedEmails.length === 0) return [];
        const set = new Set(cSelectedEmails.map((e) => e.trim().toLowerCase()));
        return audience.filter((c) => set.has(c.emailNormalized));
    }, [audience, cSelectionMode, cSelectedEmails]);

    const totalInSelectedSegments = useMemo(
        () => audience.filter((c) => cSegments.includes(c.audienceType)).length,
        [audience, cSegments],
    );

    const nowLey2300 = useMemo(() => evaluateLey2300Window(new Date()), []);

    const scheduledLey2300 = useMemo(() => {
        if (!cScheduleDate.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(cScheduleDate.trim())) return null;
        const [hh, mm] = (cScheduleTime || '09:30').split(':').map((n) => Number(n) || 0);
        const [y, m, d] = cScheduleDate.trim().split('-').map(Number);
        const utc = new Date(Date.UTC(y, m - 1, d, hh + 5, mm, 0));
        return evaluateLey2300Window(utc);
    }, [cScheduleDate, cScheduleTime]);

    const filteredAudience = useMemo(() => {
        const q = audSearch.trim().toLowerCase();
        return audience.filter((c) => {
            if (audTypeFilter !== 'all' && c.audienceType !== audTypeFilter) return false;
            if (audFilter === 'subscribed' && c.status !== 'subscribed') return false;
            if (audFilter === 'unconfirmed' && c.status !== 'unconfirmed') return false;
            if (
                audFilter === 'suppressed' &&
                c.status !== 'unsubscribed' &&
                c.status !== 'bounced' &&
                c.status !== 'complained'
            ) {
                return false;
            }
            if (q && !c.fullName.toLowerCase().includes(q) && !c.emailNormalized.includes(q)) {
                return false;
            }
            return true;
        });
    }, [audience, audSearch, audFilter, audTypeFilter]);

    const totalAudPages = Math.max(1, Math.ceil(filteredAudience.length / AUDIENCE_PAGE_SIZE));
    const safeAudPage = Math.min(audPage, totalAudPages);
    const pagedAudience = useMemo(
        () =>
            filteredAudience.slice(
                (safeAudPage - 1) * AUDIENCE_PAGE_SIZE,
                safeAudPage * AUDIENCE_PAGE_SIZE,
            ),
        [filteredAudience, safeAudPage],
    );

    const resetComposer = () => {
        setEditingId(undefined);
        setCTitle('');
        setCSubject('');
        setCPreheader('');
        setCType('news');
        setCBody('');
        setCHeroUrl('');
        setCCtaLabel('Explorar en bykatherinecarroll.com');
        setCCtaUrl('https://www.bykatherinecarroll.com');
        setCJournalType(null);
        setCJournalId(null);
        setCSegments(['client', 'lead']);
        setCSelectionMode('segments');
        setCSelectedEmails([]);
        setCRequirePromo(false);
        setCScheduleDate('');
        setCScheduleTime('09:30');
        setAiPrompt('');
        setImportedSource(null);
    };

    const loadCampaignIntoComposer = (camp: MarketingCampaign, duplicate = false) => {
        setEditingId(duplicate ? undefined : camp.id);
        setCTitle(duplicate ? `${camp.title} (Copia)` : camp.title);
        setCSubject(camp.subject);
        setCPreheader(camp.preheader || '');
        setCType(camp.campaign_type);
        setCBody(camp.content_text);
        setCHeroUrl(camp.hero_image_url || '');
        setCCtaLabel(camp.cta_label || '');
        setCCtaUrl(camp.cta_url || '');
        setCJournalType(camp.journal_source_type || null);
        setCJournalId(camp.journal_source_id || null);
        setImportedSource(null);
        setCSegments(
            Array.isArray(camp.target_segments) && camp.target_segments.length > 0
                ? camp.target_segments
                : ['client'],
        );
        if (Array.isArray(camp.target_recipient_emails) && camp.target_recipient_emails.length > 0) {
            setCSelectionMode('manual');
            setCSelectedEmails(camp.target_recipient_emails);
        } else {
            setCSelectionMode('segments');
            setCSelectedEmails([]);
        }
        setCRequirePromo(Boolean(camp.require_promotions_opt_in));
        if (camp.scheduled_at && !duplicate) {
            const bogota = new Date(new Date(camp.scheduled_at).getTime() - 5 * 60 * 60 * 1000);
            setCScheduleDate(bogota.toISOString().slice(0, 10));
            setCScheduleTime(bogota.toISOString().slice(11, 16));
        } else {
            setCScheduleDate('');
            setCScheduleTime('09:30');
        }
        setActiveTab('composer');
    };

    const handleImportJournalPost = (post: EditorialPost) => {
        setCTitle(post.title_es);
        setCSubject(`✦ ${post.title_es.slice(0, 72)}`);
        setCPreheader(post.summary_es.slice(0, 110));
        setCType(post.category === 'press_interviews' ? 'press' : 'article');
        setCBody(post.content_es || post.summary_es);
        const pubImg = resolveJournalPostCoverUrl(post) || '';
        setCHeroUrl(pubImg);
        setCCtaLabel('Leer publicación en The Journal');
        setCCtaUrl(`https://www.bykatherinecarroll.com/journal/${post.slug}`);
        setCJournalType('post');
        setCJournalId(post.id.startsWith('seed-') ? null : post.id);
        setCRequirePromo(false);
        setImportedSource({
            originLabel: 'THE JOURNAL · NOTICIA',
            title: post.title_es,
            subtitle: post.summary_es.slice(0, 95),
            thumbSource: resolveEditorialPreviewSource(post.cover_image_path),
            tab: 'journal_posts',
        });
        setBanner({ text: `Importado desde The Journal: "${post.title_es}".` });
    };

    const handleImportJournalEvent = (ev: EditorialEvent) => {
        setCTitle(ev.title_es);
        setCSubject(`✦ Invitación · ${ev.title_es.slice(0, 64)}`);
        setCPreheader(ev.summary_es.slice(0, 110));
        setCType('event');
        setCBody(ev.content_es || ev.summary_es);
        const pubImg = resolveEditorialEmailHttpsUrl(ev.hero_image_path) || '';
        setCHeroUrl(pubImg);
        setCCtaLabel(ev.cta_label_es || 'Conocer el evento');
        setCCtaUrl('https://www.bykatherinecarroll.com/journal');
        setCJournalType('event');
        setCJournalId(ev.id.startsWith('seed-') ? null : ev.id);
        setCRequirePromo(false);
        setImportedSource({
            originLabel: 'THE JOURNAL · EVENTO',
            title: ev.title_es,
            subtitle: ev.location_name || ev.event_date?.slice(0, 10) || ev.event_time_label || ev.summary_es.slice(0, 90),
            thumbSource: resolveEditorialPreviewSource(ev.hero_image_path),
            tab: 'journal_events',
        });
        setBanner({ text: `Evento importado desde The Journal: "${ev.title_es}".` });
    };

    const handleImportArchiveEntry = (entry: PublicBrandArchiveEntry) => {
        const displayTitle = (entry.design_name || entry.title || 'Pieza de Archivo').trim();
        const yearPart = entry.archive_year ? `${entry.archive_year}` : '';
        const metaParts = [entry.collection_name, entry.category, yearPart].filter(Boolean);
        const preheaderText =
            metaParts.length > 0
                ? `${metaParts.join(' · ')} — Archivo Histórico By Katherine Carroll`
                : 'Descubre una creación destacada de nuestro Legado de Alta Costura.';

        const bodyParagraphs: string[] = [];
        if (entry.editorial_description?.trim()) {
            bodyParagraphs.push(entry.editorial_description.trim());
        } else {
            if (entry.concept?.trim()) bodyParagraphs.push(entry.concept.trim());
            if (entry.silhouette_notes?.trim()) bodyParagraphs.push(entry.silhouette_notes.trim());
            if (entry.original_caption?.trim() && bodyParagraphs.length === 0) {
                bodyParagraphs.push(entry.original_caption.trim());
            }
        }
        if (entry.color_palette && entry.color_palette.length > 0) {
            bodyParagraphs.push(`Paleta cromática de la pieza: ${entry.color_palette.join(', ')}.`);
        }
        if (bodyParagraphs.length === 0) {
            bodyParagraphs.push(
                `Te compartimos "${displayTitle}", una creación emblemática de la trayectoria de By Katherine Carroll confeccionada en nuestro Atelier.`,
            );
        }

        const coverPhotoUrl = resolveArchiveCoverImageUrl(entry) || '';
        const hasVideoOnly =
            !coverPhotoUrl && (entry.media || []).some((m) => m.media_type === 'video');

        setCTitle(displayTitle);
        setCSubject(
            entry.collection_name
                ? `✦ ${entry.collection_name} · ${displayTitle.slice(0, 52)}`
                : `✦ Archivo & Legado · ${displayTitle.slice(0, 56)}`,
        );
        setCPreheader(preheaderText.slice(0, 120));
        setCType('article');
        setCBody(bodyParagraphs.join('\n\n'));
        setCHeroUrl(coverPhotoUrl);
        setCCtaLabel('Explorar pieza en nuestro Legado');
        setCCtaUrl('https://www.bykatherinecarroll.com/legado');
        setCJournalType(null);
        setCJournalId(null);
        setCRequirePromo(false);
        setImportedSource({
            originLabel: yearPart ? `LEGADO · ${yearPart}` : 'LEGADO · ARCHIVO HISTÓRICO',
            title: displayTitle,
            subtitle: metaParts.join(' · ') || 'Pieza validada del Archivo Histórico',
            thumbSource: coverPhotoUrl ? { uri: coverPhotoUrl } : null,
            tab: 'legado',
        });
        setBanner({
            text: hasVideoOnly
                ? `Importado desde Legado: "${displayTitle}". Nota: esta pieza solo tiene Reel/video; agrega una URL de foto fija si deseas portada en el correo.`
                : `Pieza importada desde Legado: "${displayTitle}".`,
        });
    };

    const handleGenerateAi = async () => {
        if (!aiPrompt.trim()) {
            setBanner({ text: 'Escribe una breve idea para que el Copiloto IA redacte la campaña.', isError: true });
            return;
        }
        setAiBusy(true);
        const res = await generateCampaignAiDraft(aiPrompt.trim(), cType);
        setAiBusy(false);
        if (!res.ok || !res.draft) {
            setBanner({ text: res.error || 'No se pudo generar el texto.', isError: true });
            return;
        }
        setCSubject(res.draft.subject || cSubject);
        setCPreheader(res.draft.preheader || cPreheader);
        setCTitle(res.draft.title || cTitle);
        setCBody(res.draft.content_text || cBody);
        if (res.draft.cta_label) setCCtaLabel(res.draft.cta_label);
        setBanner({ text: `✦ Borrador editorial generado (${res.provider || 'IA'}). Revisa y ajusta libremente.` });
    };

    const handleSendTest = async () => {
        if (!cSubject.trim() || !cBody.trim()) {
            setBanner({ text: 'Completa el asunto y el mensaje antes de enviar la prueba.', isError: true });
            return;
        }
        setTestSending(true);
        const res = await sendCampaignTestEmail(testEmail, {
            title: cTitle || cSubject,
            subject: cSubject,
            preheader: cPreheader,
            campaign_type: cType,
            content_text: cBody,
            hero_image_url: cHeroUrl,
            cta_label: cCtaLabel,
            cta_url: cCtaUrl,
        });
        setTestSending(false);
        setBanner({
            text: res.ok ? res.message || 'Correo de prueba enviado.' : res.error || 'Error enviando prueba.',
            isError: !res.ok,
        });
    };

    const handleSaveOrSchedule = async (mode: 'draft' | 'schedule' | 'send_now') => {
        if (!cTitle.trim() || !cSubject.trim() || !cBody.trim()) {
            setBanner({ text: 'Título, Asunto y Cuerpo del correo son obligatorios.', isError: true });
            return;
        }

        let scheduledIso: string | null = null;
        if (mode === 'schedule') {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(cScheduleDate.trim())) {
                setBanner({ text: 'Indica una fecha de programación válida (AAAA-MM-DD).', isError: true });
                return;
            }
            const [hh, mm] = (cScheduleTime || '09:30').split(':').map((n) => Number(n) || 0);
            const [y, m, d] = cScheduleDate.trim().split('-').map(Number);
            scheduledIso = new Date(Date.UTC(y, m - 1, d, hh + 5, mm, 0)).toISOString();
            if (cfgEnforceLey2300 && scheduledLey2300 && !scheduledLey2300.allowed) {
                setBanner({
                    text: `${scheduledLey2300.reason} Usa el botón "Siguiente horario hábil Ley 2300".`,
                    isError: true,
                });
                return;
            }
        }

        if ((mode === 'schedule' || mode === 'send_now') && eligibleComposerCount === 0) {
            setBanner({
                text:
                    cSelectionMode === 'manual'
                        ? 'Selecciona al menos 1 persona autorizada en el Paso 2 antes de programar o enviar.'
                        : 'No hay destinatarios con autorización comercial (Opt-In) en los segmentos seleccionados. Activa consentimientos verificados en la pestaña "Audiencia & Permisos".',
                isError: true,
            });
            return;
        }

        setSavingCampaign(true);
        const saved = await saveMarketingCampaign({
            id: editingId,
            title: cTitle,
            subject: cSubject,
            preheader: cPreheader,
            campaign_type: cType,
            content_text: cBody,
            hero_image_url: cHeroUrl,
            cta_label: cCtaLabel,
            cta_url: cCtaUrl,
            journal_source_type: cJournalType,
            journal_source_id: cJournalId,
            target_segments: cSegments,
            target_recipient_emails: cSelectionMode === 'manual' ? cSelectedEmails : null,
            require_promotions_opt_in: cRequirePromo,
            status: mode === 'schedule' ? 'scheduled' : 'draft',
            scheduled_at: scheduledIso,
        });

        if (saved.error || !saved.data) {
            setSavingCampaign(false);
            setBanner({ text: saved.error || 'No se pudo guardar la campaña.', isError: true });
            return;
        }

        if (mode === 'send_now') {
            const disp = await dispatchCampaignBatch(saved.data.id, false);
            setSavingCampaign(false);
            await loadAll();
            setActiveTab('dashboard');
            if (!disp.ok) {
                setBanner({ text: disp.error || 'No se pudo iniciar el envío.', isError: true });
            } else {
                setBanner({
                    text: `✓ Lote procesado vía ${config?.transport_provider || 'zimbra_smtp'}: ${disp.batchSent || 0} enviados${(disp.remaining || 0) > 0 ? ` · ${disp.remaining} pendientes para siguiente lote anti-spam` : ' · Campaña completada'}.`,
                });
            }
            resetComposer();
            return;
        }

        setSavingCampaign(false);
        await loadAll();
        setActiveTab('dashboard');
        setBanner({
            text:
                mode === 'schedule'
                    ? `✓ Campaña programada para ${cScheduleDate} a las ${cScheduleTime} (hora Colombia).`
                    : '✓ Borrador de campaña guardado.',
        });
        resetComposer();
    };

    const handleDispatchExisting = async (camp: MarketingCampaign) => {
        setDispatchingId(camp.id);
        const res = await dispatchCampaignBatch(camp.id, false);
        setDispatchingId(null);
        await loadAll();
        setBanner({
            text: res.ok
                ? `✓ Lote despachado: ${res.batchSent || 0} enviados${(res.remaining || 0) > 0 ? ` · Restan ${res.remaining}` : ' · Campaña completada'}.`
                : res.error || 'No se pudo despachar el lote.',
            isError: !res.ok,
        });
    };

    const handleOpenRecipients = async (camp: MarketingCampaign) => {
        setRecipientsModalCampaign(camp);
        setLoadingRecipients(true);
        const list = await fetchCampaignRecipients(camp.id);
        setRecipientsList(list);
        setLoadingRecipients(false);
    };

    const handleExportExcel = () => {
        if (Platform.OS !== 'web') return;
        const rows = campaigns.map((c) => {
            const rates = computeCampaignRates(c);
            return {
                Campaña: c.title,
                Asunto: c.subject,
                Tipo: CAMPAIGN_TYPE_LABELS[c.campaign_type]?.label || c.campaign_type,
                Estado: CAMPAIGN_STATUS_META[c.status]?.label || c.status,
                Transporte: c.transport_used || config?.transport_provider || 'zimbra_smtp',
                Programada: c.scheduled_at ? c.scheduled_at.slice(0, 16).replace('T', ' ') : '',
                Destinatarios: c.total_recipients,
                Enviados: c.sent_count,
                Entregados: c.delivered_count,
                'Aperturas': c.opened_count,
                'Tasa Apertura (%)': rates.openRate,
                Clics: c.clicked_count,
                'CTR (%)': rates.clickRate,
                Rebotes: c.bounced_count,
                Bajas: c.unsubscribed_count,
            };
        });
        const ws = XLSX.utils.json_to_sheet(rows);
        ws['!cols'] = [
            { wch: 28 }, { wch: 34 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 18 },
            { wch: 13 }, { wch: 10 }, { wch: 11 }, { wch: 10 }, { wch: 16 }, { wch: 8 },
            { wch: 10 }, { wch: 9 }, { wch: 8 },
        ];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Campañas M15');
        XLSX.writeFile(wb, `campanas-email-bykatherinecarroll-${new Date().toISOString().slice(0, 10)}.xlsx`);
        setBanner({ text: `Exportadas ${campaigns.length} campaña(s) a Excel (.xlsx).` });
    };

    const handleSaveConsentModal = async () => {
        if (!consentModalContact) return;
        setSavingConsent(true);
        const res = await upsertContactMarketingConsent({
            email: consentModalContact.email,
            fullName: consentModalContact.fullName,
            audienceType: consentModalContact.audienceType,
            sourceRecordId: consentModalContact.sourceRecordId,
            allowEventsNews: modalAllowNews,
            allowPromotions: modalAllowPromo,
            optInSource: 'manual_atelier_verified',
            optInEvidence: modalEvidence.trim() || 'Autorización verificada por el Atelier (Ley 1581/2012)',
        });
        setSavingConsent(false);
        if (!res.ok) {
            setBanner({ text: res.error || 'No se pudo actualizar el consentimiento.', isError: true });
            return;
        }
        setConsentModalContact(null);
        await loadAll();
        setBanner({ text: `✓ Preferencias legales actualizadas para ${consentModalContact.email}.` });
    };

    const handleSaveConfig = async () => {
        setSavingConfig(true);
        const res = await saveMarketingTransportConfig({
            transport_provider: cfgProvider,
            zimbra_account_purpose: cfgZimbraPurpose,
            from_name: cfgFromName,
            from_email: cfgFromEmail,
            reply_to_email: cfgReplyTo,
            batch_size: Number(cfgBatchSize) || 20,
            delay_between_emails_ms: Number(cfgDelayMs) || 600,
            daily_send_limit: Number(cfgDailyLimit) || 250,
            enforce_ley2300_hours: cfgEnforceLey2300,
            resend_api_key: cfgResendKey.trim() || undefined,
            brevo_api_key: cfgBrevoKey.trim() || undefined,
            webhook_secret: cfgWebhookSecret.trim() || undefined,
        });
        setSavingConfig(false);
        if (!res.ok) {
            setBanner({ text: res.error || 'Error guardando configuración.', isError: true });
            return;
        }
        setCfgResendKey('');
        setCfgBrevoKey('');
        setCfgWebhookSecret('');
        await loadAll();
        setBanner({ text: `✓ Configuración guardada (transporte activo: ${cfgProvider}).` });
    };

    const webhookEndpointUrl =
        'https://trgoqqvsprknswobvniu.supabase.co/functions/v1/marketing-email-webhook?secret=TU_WEBHOOK_SECRET';

    return (
        <View style={s.screen}>
            <ScrollView contentContainerStyle={s.scrollContent}>
                {/* CABECERA OBSIDIAN & ORO CHAMPAGNE */}
                <View style={s.hero}>
                    <View style={s.heroTopRow}>
                        <TouchableOpacity
                            style={s.backBtn}
                            onPress={() => router.replace(backRoute as any)}
                        >
                            <Text style={s.backBtnText}>{backLabel}</Text>
                        </TouchableOpacity>
                        <View style={s.heroRightActions}>
                            <View style={s.providerPill}>
                                <Text style={s.providerPillText}>
                                    ●{' '}
                                    {config?.transport_provider === 'resend'
                                        ? 'RESEND API'
                                        : config?.transport_provider === 'brevo'
                                          ? 'BREVO API'
                                          : 'ZIMBRA SMTP (info@)'}
                                </Text>
                            </View>
                            <TouchableOpacity style={s.exportBtn} onPress={handleExportExcel}>
                                <Text style={s.exportBtnText}>⬇ Excel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={s.goldBtn}
                                onPress={() => {
                                    resetComposer();
                                    setActiveTab('composer');
                                }}
                            >
                                <Text style={s.goldBtnText}>+ Nueva Campaña</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <Text style={s.eyebrow}>
                        ✦ MÓDULO 15 · {roleLabel.toUpperCase()} · CUMPLIMIENTO LEY 1581 & LEY 2300
                    </Text>
                    <Text style={[s.heroTitle, isMobile && { fontSize: 22 }]}>
                        Campañas, Boletines & Email Marketing
                    </Text>
                    <Text style={s.heroSub}>
                        Envíos editoriales y comerciales parametrizables (Eventos, Noticias, Prensa, Promociones y futuro E-commerce) con control anti-spam en lotes, horarios legales Colombia y métricas reales.
                    </Text>

                    {/* 4 KPIs OBSIDIAN */}
                    <View style={s.kpiGrid}>
                        <TouchableOpacity
                            style={[s.kpiTile, { width: isMobile ? '48%' : '23.6%' }]}
                            onPress={() => setActiveTab('dashboard')}
                        >
                            <Text style={s.kpiVal}>
                                {kpis.totalSent}
                                {kpis.totalDelivered > 0 ? ` / ${kpis.totalDelivered}` : ''}
                            </Text>
                            <Text style={s.kpiLabel}>ENVIADOS / ENTREGADOS</Text>
                            <Text style={s.kpiHint}>{campaigns.length} campaña(s) registradas</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[s.kpiTile, { width: isMobile ? '48%' : '23.6%' }]}
                            onPress={() => setActiveTab('dashboard')}
                        >
                            <Text style={s.kpiVal}>{kpis.openRate}%</Text>
                            <Text style={s.kpiLabel}>TASA DE APERTURA</Text>
                            <Text style={s.kpiHint}>{kpis.totalOpened} aperturas registradas</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[s.kpiTile, { width: isMobile ? '48%' : '23.6%' }]}
                            onPress={() => setActiveTab('dashboard')}
                        >
                            <Text style={s.kpiVal}>{kpis.clickRate}%</Text>
                            <Text style={s.kpiLabel}>CLICS / CTR (GA4 UTM)</Text>
                            <Text style={s.kpiHint}>{kpis.totalClicked} clics hacia tu web</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[s.kpiTile, { width: isMobile ? '48%' : '23.6%' }]}
                            onPress={() => setActiveTab('audience')}
                        >
                            <Text style={s.kpiVal}>{kpis.authorizedCount}</Text>
                            <Text style={s.kpiLabel}>AUDIENCIA OPT-IN LEGAL</Text>
                            <Text style={s.kpiHint}>
                                de {kpis.totalContacts} contactos · {kpis.suppressedCount} baja/rebote
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* BARRA DE PESTAÑAS */}
                <View style={s.tabsRow}>
                    {(
                        [
                            ['dashboard', '📊 Dashboard & Campañas'],
                            ['composer', editingId ? '✎ Editando Campaña' : '✦ Nueva Campaña'],
                            ['audience', `👥 Audiencia & Permisos (${kpis.authorizedCount})`],
                            ['config', '⚙ Envío & Anti-Spam'],
                        ] as [StudioTab, string][]
                    ).map(([key, label]) => (
                        <TouchableOpacity
                            key={key}
                            style={[s.tabBtn, activeTab === key && s.tabBtnActive]}
                            onPress={() => setActiveTab(key)}
                        >
                            <Text style={[s.tabBtnText, activeTab === key && s.tabBtnTextActive]}>
                                {label}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>

                {banner && (
                    <View style={[s.banner, banner.isError && s.bannerError]}>
                        <Text style={[s.bannerText, banner.isError && s.bannerTextError]}>
                            {banner.text}
                        </Text>
                        <TouchableOpacity onPress={() => setBanner(null)}>
                            <Text style={{ fontWeight: '800', color: banner.isError ? '#9C1C28' : '#6E5125' }}>
                                ✕
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}

                {loading ? (
                    <View style={s.card}>
                        <ActivityIndicator size="large" color="#C8A870" />
                        <Text style={{ textAlign: 'center', color: '#6E6359', marginTop: 10 }}>
                            Cargando estudio de campañas...
                        </Text>
                    </View>
                ) : activeTab === 'dashboard' ? (
                    <View style={{ gap: 14 }}>
                        {/* Barra superior de acciones del dashboard */}
                        <View style={s.card}>
                            <View style={s.rowBetween}>
                                <View style={s.chipsRow}>
                                    {(
                                        [
                                            ['all', `Todas (${campaigns.length})`],
                                            ['draft', 'Borradores'],
                                            ['scheduled', 'Programadas'],
                                            ['sending', 'Enviando'],
                                            ['sent', 'Enviadas'],
                                        ] as const
                                    ).map(([st, lbl]) => (
                                        <TouchableOpacity
                                            key={st}
                                            style={[s.chip, statusFilter === st && s.chipActiveDark]}
                                            onPress={() => {
                                                setStatusFilter(st);
                                                setCampaignPage(1);
                                            }}
                                        >
                                            <Text
                                                style={[
                                                    s.chipText,
                                                    statusFilter === st && s.chipTextActive,
                                                ]}
                                            >
                                                {lbl}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                                <TouchableOpacity
                                    style={s.secondaryBtn}
                                    onPress={async () => {
                                        const r = await processDueScheduledCampaigns();
                                        await loadAll();
                                        setBanner({
                                            text: r.ok
                                                ? `Cola revisada: ${r.processed || 0} campaña(s) procesada(s).`
                                                : r.error || 'No se pudo revisar la cola.',
                                            isError: !r.ok,
                                        });
                                    }}
                                >
                                    <Text style={s.secondaryBtnText}>⏱ Procesar programadas</Text>
                                </TouchableOpacity>
                            </View>

                            {/* Estado actual Ley 2300 */}
                            <View
                                style={[
                                    s.leyBox,
                                    !nowLey2300.allowed && { backgroundColor: '#FFF6E8', borderColor: '#E5BE75' },
                                ]}
                            >
                                <Text style={s.leyText}>
                                    {nowLey2300.allowed
                                        ? `✓ Ventana comercial activa ahora (${nowLey2300.bogotaTimeLabel}) · Cumple Ley 2300 de 2023.`
                                        : `⏳ ${nowLey2300.reason} Puedes crear y programar campañas para el próximo horario hábil.`}
                                </Text>
                            </View>
                        </View>

                        {pagedCampaigns.length === 0 ? (
                            <View style={s.card}>
                                <Text style={s.emptyTitle}>Aún no hay campañas en esta vista</Text>
                                <Text style={s.emptySub}>
                                    Crea tu primer boletín editorial importando una noticia de The Journal o redactando con el Copiloto IA.
                                </Text>
                                <TouchableOpacity
                                    style={[s.primaryBtn, { alignSelf: 'center', marginTop: 8 }]}
                                    onPress={() => {
                                        resetComposer();
                                        setActiveTab('composer');
                                    }}
                                >
                                    <Text style={s.primaryBtnText}>✦ Crear Primera Campaña</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={{ gap: 12 }}>
                                {pagedCampaigns.map((camp) => {
                                    const stMeta = CAMPAIGN_STATUS_META[camp.status];
                                    const tMeta = CAMPAIGN_TYPE_LABELS[camp.campaign_type];
                                    const rates = computeCampaignRates(camp);
                                    return (
                                        <View key={camp.id} style={s.card}>
                                            <View style={s.rowBetween}>
                                                <View style={s.chipsRow}>
                                                    <View
                                                        style={[
                                                            s.badge,
                                                            {
                                                                backgroundColor: stMeta.bg,
                                                                borderColor: stMeta.border,
                                                            },
                                                        ]}
                                                    >
                                                        <Text style={[s.badgeText, { color: stMeta.color }]}>
                                                            {stMeta.label}
                                                        </Text>
                                                    </View>
                                                    <Text style={s.metaTag}>
                                                        {tMeta.icon} {tMeta.label}
                                                    </Text>
                                                    {camp.scheduled_at && (
                                                        <Text style={s.metaTag}>
                                                            📅 {camp.scheduled_at.slice(0, 16).replace('T', ' ')} UTC
                                                        </Text>
                                                    )}
                                                </View>
                                                <Text style={s.metaTag}>
                                                    Audiencia: {(camp.target_segments || []).map((seg) => AUDIENCE_TYPE_LABELS[seg] || seg).join(', ')}
                                                </Text>
                                            </View>

                                            <Text style={s.campTitle}>{camp.title}</Text>
                                            <Text style={s.campSubject}>Asunto: {camp.subject}</Text>

                                            {/* Mini métricas */}
                                            <View style={s.miniMetricsRow}>
                                                <Text style={s.miniMetric}>
                                                    Enviados: <Text style={s.miniMetricStrong}>{camp.sent_count}/{camp.total_recipients || 0}</Text>
                                                </Text>
                                                <Text style={s.miniMetric}>
                                                    Entregados: <Text style={s.miniMetricStrong}>{camp.delivered_count}</Text>
                                                </Text>
                                                <Text style={s.miniMetric}>
                                                    Aperturas: <Text style={s.miniMetricStrong}>{camp.opened_count} ({rates.openRate}%)</Text>
                                                </Text>
                                                <Text style={s.miniMetric}>
                                                    Clics: <Text style={s.miniMetricStrong}>{camp.clicked_count} ({rates.clickRate}%)</Text>
                                                </Text>
                                                <Text style={s.miniMetric}>
                                                    Rebotes/Bajas: <Text style={s.miniMetricStrong}>{camp.bounced_count}/{camp.unsubscribed_count}</Text>
                                                </Text>
                                            </View>

                                            <View style={s.actionsRow}>
                                                {(camp.status === 'draft' || camp.status === 'scheduled' || camp.status === 'paused') && (
                                                    <TouchableOpacity
                                                        style={s.secondaryBtn}
                                                        onPress={() => loadCampaignIntoComposer(camp, false)}
                                                    >
                                                        <Text style={s.secondaryBtnText}>✎ Editar</Text>
                                                    </TouchableOpacity>
                                                )}
                                                {(camp.status === 'draft' || camp.status === 'scheduled' || camp.status === 'sending') && (
                                                    <TouchableOpacity
                                                        style={s.primaryBtn}
                                                        disabled={dispatchingId === camp.id}
                                                        onPress={() => handleDispatchExisting(camp)}
                                                    >
                                                        {dispatchingId === camp.id ? (
                                                            <ActivityIndicator size="small" color="#F5E7CE" />
                                                        ) : (
                                                            <Text style={s.primaryBtnText}>
                                                                {camp.status === 'sending'
                                                                    ? '▶ Procesar siguiente lote'
                                                                    : '▶ Enviar lote ahora'}
                                                            </Text>
                                                        )}
                                                    </TouchableOpacity>
                                                )}
                                                <TouchableOpacity
                                                    style={s.secondaryBtn}
                                                    onPress={() => handleOpenRecipients(camp)}
                                                >
                                                    <Text style={s.secondaryBtnText}>📋 Destinatarios</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={s.secondaryBtn}
                                                    onPress={() => loadCampaignIntoComposer(camp, true)}
                                                >
                                                    <Text style={s.secondaryBtnText}>⧉ Duplicar</Text>
                                                </TouchableOpacity>
                                                {camp.status === 'draft' && (
                                                    <TouchableOpacity
                                                        style={[s.secondaryBtn, { borderColor: '#E5B4B4' }]}
                                                        onPress={async () => {
                                                            await deleteMarketingCampaign(camp.id);
                                                            await loadAll();
                                                            setBanner({ text: 'Borrador eliminado.' });
                                                        }}
                                                    >
                                                        <Text style={[s.secondaryBtnText, { color: '#9C1C28' }]}>
                                                            🗑 Eliminar
                                                        </Text>
                                                    </TouchableOpacity>
                                                )}
                                            </View>
                                        </View>
                                    );
                                })}

                                {totalCampaignPages > 1 && (
                                    <View style={s.pagerRow}>
                                        <TouchableOpacity
                                            style={s.secondaryBtn}
                                            disabled={safeCampaignPage <= 1}
                                            onPress={() => setCampaignPage((p) => Math.max(1, p - 1))}
                                        >
                                            <Text style={s.secondaryBtnText}>← Anterior</Text>
                                        </TouchableOpacity>
                                        <Text style={s.pagerLabel}>
                                            Pág. {safeCampaignPage} de {totalCampaignPages}
                                        </Text>
                                        <TouchableOpacity
                                            style={s.secondaryBtn}
                                            disabled={safeCampaignPage >= totalCampaignPages}
                                            onPress={() =>
                                                setCampaignPage((p) => Math.min(totalCampaignPages, p + 1))
                                            }
                                        >
                                            <Text style={s.secondaryBtnText}>Siguiente →</Text>
                                        </TouchableOpacity>
                                    </View>
                                )}
                            </View>
                        )}
                    </View>
                ) : activeTab === 'composer' ? (
                    <View style={[s.composerGrid, isWide && s.composerGridWide]}>
                        {/* COLUMNA IZQUIERDA: FORMULARIO 3 PASOS */}
                        <View style={{ flex: 1.25, gap: 14 }}>
                            {/* IMPORTAR DESDE LEGADO O THE JOURNAL + COPILOTO IA */}
                            <View style={s.card}>
                                <Text style={s.sectionEyebrow}>PASO 1 · CONTENIDO EDITORIAL O COMERCIAL</Text>

                                <View style={s.importBox}>
                                    <View style={s.importBoxHeader}>
                                        <Text style={s.importBoxTitle}>
                                            Importar contenido del Atelier (con buscador y filtros)
                                        </Text>
                                        <Text style={s.importBoxSub}>
                                            Trae automáticamente foto, historia editorial y enlace UTM desde Legado o The Journal.
                                        </Text>
                                    </View>
                                    <View style={[s.importBtnsRow, isMobile && { flexDirection: 'column' }]}>
                                        <TouchableOpacity
                                            style={s.importBtnPrimary}
                                            activeOpacity={0.85}
                                            onPress={() => {
                                                setPickerInitialTab('legado');
                                                setPickerOpen(true);
                                            }}
                                        >
                                            <Text style={s.importBtnPrimaryText}>
                                                🏛 Importar desde Legado
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={s.importBtnSecondary}
                                            activeOpacity={0.85}
                                            onPress={() => {
                                                setPickerInitialTab('journal_posts');
                                                setPickerOpen(true);
                                            }}
                                        >
                                            <Text style={s.importBtnSecondaryText}>
                                                📰 Importar desde The Journal ({journalPosts.length + journalEvents.length})
                                            </Text>
                                        </TouchableOpacity>
                                    </View>

                                    {importedSource ? (
                                        <View style={s.importedBanner}>
                                            {importedSource.thumbSource ? (
                                                <Image
                                                    source={importedSource.thumbSource}
                                                    style={s.importedThumb}
                                                    resizeMode="contain"
                                                />
                                            ) : (
                                                <View style={s.importedThumbFallback}>
                                                    <Text style={{ fontSize: 18 }}>✦</Text>
                                                </View>
                                            )}
                                            <View style={{ flex: 1, gap: 2 }}>
                                                <Text style={s.importedOrigin}>
                                                    {importedSource.originLabel}
                                                </Text>
                                                <Text style={s.importedTitle} numberOfLines={2}>
                                                    {importedSource.title}
                                                </Text>
                                                <Text style={s.importedSub} numberOfLines={1}>
                                                    {importedSource.subtitle}
                                                </Text>
                                            </View>
                                            <View style={s.importedActions}>
                                                <TouchableOpacity
                                                    style={s.miniActionBtn}
                                                    onPress={() => {
                                                        setPickerInitialTab(importedSource.tab);
                                                        setPickerOpen(true);
                                                    }}
                                                >
                                                    <Text style={s.miniActionBtnText}>Cambiar</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={s.miniActionBtnGhost}
                                                    onPress={() => setImportedSource(null)}
                                                >
                                                    <Text style={s.miniActionBtnGhostText}>✕</Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    ) : null}
                                </View>

                                {/* Copiloto IA */}
                                <View style={s.aiBox}>
                                    <Text style={s.aiTitle}>✨ Copiloto IA · Redacción Alta Costura</Text>
                                    <TextInput
                                        style={s.aiInput}
                                        placeholder="Ej: Invitar a nuestras clientas a la pasarela Runway 7 y adelanto de nueva colección..."
                                        placeholderTextColor="#9A8F82"
                                        value={aiPrompt}
                                        onChangeText={setAiPrompt}
                                    />
                                    <TouchableOpacity
                                        style={[s.goldBtn, { alignSelf: 'flex-start' }]}
                                        disabled={aiBusy}
                                        onPress={handleGenerateAi}
                                    >
                                        {aiBusy ? (
                                            <ActivityIndicator size="small" color="#171411" />
                                        ) : (
                                            <Text style={s.goldBtnText}>✨ Generar asunto y texto con IA</Text>
                                        )}
                                    </TouchableOpacity>
                                </View>

                                <Text style={s.fieldLabel}>Tipo de Campaña</Text>
                                <View style={s.chipsRow}>
                                    {(Object.keys(CAMPAIGN_TYPE_LABELS) as MarketingCampaignType[]).map((t) => {
                                        const meta = CAMPAIGN_TYPE_LABELS[t];
                                        const active = cType === t;
                                        return (
                                            <TouchableOpacity
                                                key={t}
                                                style={[s.chip, active && s.chipActiveDark]}
                                                onPress={() => {
                                                    setCType(t);
                                                    setCRequirePromo(meta.isPromotional);
                                                }}
                                            >
                                                <Text style={[s.chipText, active && s.chipTextActive]}>
                                                    {meta.icon} {meta.label}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>

                                <Text style={s.fieldLabel}>Título Editorial del Correo *</Text>
                                <TextInput
                                    style={s.input}
                                    value={cTitle}
                                    onChangeText={setCTitle}
                                    placeholder="Ej: Nueva Cápsula Caribe · By Katherine Carroll"
                                />

                                <Text style={s.fieldLabel}>Asunto (Subject) * — Evita mayúsculas gritadas</Text>
                                <TextInput
                                    style={s.input}
                                    value={cSubject}
                                    onChangeText={setCSubject}
                                    placeholder="Ej: ✦ Invitación especial desde nuestro Atelier"
                                />

                                <Text style={s.fieldLabel}>Texto de vista previa (Preheader opcional)</Text>
                                <TextInput
                                    style={s.input}
                                    value={cPreheader}
                                    onChangeText={setCPreheader}
                                    placeholder="Frase breve que se ve junto al asunto en Gmail..."
                                />

                                <Text style={s.fieldLabel}>Mensaje principal *</Text>
                                <TextInput
                                    style={[s.input, s.textArea]}
                                    multiline
                                    numberOfLines={5}
                                    value={cBody}
                                    onChangeText={setCBody}
                                    placeholder="Escribe el contenido del correo (párrafos separados por línea en blanco)..."
                                />

                                <Text style={s.fieldLabel}>URL Imagen de Portada (HTTPS opcional)</Text>
                                <TextInput
                                    style={s.input}
                                    value={cHeroUrl}
                                    onChangeText={setCHeroUrl}
                                    placeholder="https://www.bykatherinecarroll.com/editorial/..."
                                />

                                <View style={[s.twoCol, isMobile && { flexDirection: 'column' }]}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={s.fieldLabel}>Texto del Botón (CTA)</Text>
                                        <TextInput
                                            style={s.input}
                                            value={cCtaLabel}
                                            onChangeText={setCCtaLabel}
                                        />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={s.fieldLabel}>Enlace destino (HTTPS · UTM automático)</Text>
                                        <TextInput
                                            style={s.input}
                                            value={cCtaUrl}
                                            onChangeText={setCCtaUrl}
                                        />
                                    </View>
                                </View>
                            </View>

                            {/* PASO 2: AUDIENCIA LEGAL Y SELECCIÓN DE DESTINATARIOS */}
                            <View style={s.card}>
                                <Text style={s.sectionEyebrow}>PASO 2 · AUDIENCIA Y DESTINATARIOS</Text>

                                {/* Selector de modo: Segmentos completos vs Personas específicas */}
                                <View style={[s.importBtnsRow, isMobile && { flexDirection: 'column' }]}>
                                    <TouchableOpacity
                                        style={
                                            cSelectionMode === 'segments'
                                                ? s.importBtnPrimary
                                                : s.importBtnSecondary
                                        }
                                        activeOpacity={0.85}
                                        onPress={() => setCSelectionMode('segments')}
                                    >
                                        <Text
                                            style={
                                                cSelectionMode === 'segments'
                                                    ? s.importBtnPrimaryText
                                                    : s.importBtnSecondaryText
                                            }
                                        >
                                            {cSelectionMode === 'segments' ? '✓ ' : ''}Todos los autorizados del segmento
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={
                                            cSelectionMode === 'manual'
                                                ? s.importBtnPrimary
                                                : s.importBtnSecondary
                                        }
                                        activeOpacity={0.85}
                                        onPress={() => {
                                            setCSelectionMode('manual');
                                            setRecipientPickerOpen(true);
                                        }}
                                    >
                                        <Text
                                            style={
                                                cSelectionMode === 'manual'
                                                    ? s.importBtnPrimaryText
                                                    : s.importBtnSecondaryText
                                            }
                                        >
                                            {cSelectionMode === 'manual' ? '✓ ' : ''}👥 Elegir personas específicas ({cSelectedEmails.length})
                                        </Text>
                                    </TouchableOpacity>
                                </View>

                                {cSelectionMode === 'segments' ? (
                                    <View style={s.chipsRow}>
                                        {AUDIENCE_SEGMENTS.map((seg) => {
                                            const active = cSegments.includes(seg);
                                            return (
                                                <TouchableOpacity
                                                    key={seg}
                                                    style={[s.chip, active && s.chipActiveGold]}
                                                    onPress={() =>
                                                        setCSegments((prev) =>
                                                            prev.includes(seg)
                                                                ? prev.filter((x) => x !== seg)
                                                                : [...prev, seg],
                                                        )
                                                    }
                                                >
                                                    <Text style={[s.chipText, active && s.chipTextActive]}>
                                                        {active ? '✓ ' : ''}{AUDIENCE_TYPE_LABELS[seg]}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                ) : (
                                    <View style={s.manualRecipientBox}>
                                        <View style={s.manualRecipientTop}>
                                            <Text style={s.manualRecipientTitle}>
                                                Selección individual activa ({selectedContactsPreview.length} persona(s))
                                            </Text>
                                            <TouchableOpacity
                                                style={s.miniActionBtn}
                                                onPress={() => setRecipientPickerOpen(true)}
                                            >
                                                <Text style={s.miniActionBtnText}>
                                                    👥 Abrir lista / Editar
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                        {selectedContactsPreview.length === 0 ? (
                                            <Text style={s.legalCounterSub}>
                                                Toca «Abrir lista / Editar» para marcar exactamente a quiénes enviar esta campaña.
                                            </Text>
                                        ) : (
                                            <View style={s.chipsRow}>
                                                {selectedContactsPreview.slice(0, 8).map((c) => (
                                                    <TouchableOpacity
                                                        key={c.emailNormalized}
                                                        style={[s.chip, s.chipActiveGold]}
                                                        onPress={() =>
                                                            setCSelectedEmails((prev) =>
                                                                prev.filter((e) => e !== c.emailNormalized),
                                                            )
                                                        }
                                                    >
                                                        <Text style={[s.chipText, s.chipTextActive]}>
                                                            {c.fullName} ✕
                                                        </Text>
                                                    </TouchableOpacity>
                                                ))}
                                                {selectedContactsPreview.length > 8 ? (
                                                    <View style={s.chip}>
                                                        <Text style={s.chipText}>
                                                            +{selectedContactsPreview.length - 8} más
                                                        </Text>
                                                    </View>
                                                ) : null}
                                            </View>
                                        )}
                                    </View>
                                )}

                                <TouchableOpacity
                                    style={[s.chip, { alignSelf: 'flex-start', marginTop: 4 }, cRequirePromo && s.chipActiveDark]}
                                    onPress={() => setCRequirePromo((v) => !v)}
                                >
                                    <Text style={[s.chipText, cRequirePromo && s.chipTextActive]}>
                                        {cRequirePromo
                                            ? '✓ Exigir permiso específico de Promociones / E-commerce'
                                            : 'Permiso general de Noticias / Eventos o Promociones'}
                                    </Text>
                                </TouchableOpacity>

                                <View style={s.legalCounterBox}>
                                    <Text style={s.legalCounterTitle}>
                                        ✓ {eligibleComposerCount} destinatario(s) elegibles con autorización Opt-In
                                    </Text>
                                    <Text style={s.legalCounterSub}>
                                        {cSelectionMode === 'manual'
                                            ? 'Envío restringido exclusivamente a las personas que marcaste (con doble verificación de autorización Ley 1581 al despachar).'
                                            : `De ${totalInSelectedSegments} contactos en los segmentos seleccionados. El sistema excluye automáticamente a quienes no han autorizado, se dieron de baja o rebotaron (Ley 1581/2012).`}
                                    </Text>
                                </View>
                            </View>
                        </View>

                        {/* COLUMNA DERECHA: PRUEBA, PROGRAMACIÓN Y LEY 2300 */}
                        <View style={{ flex: 0.85, gap: 14 }}>
                            <View style={s.card}>
                                <Text style={s.sectionEyebrow}>PASO 3 · PRUEBA Y PROGRAMACIÓN</Text>

                                <Text style={s.fieldLabel}>Enviar prueba previa a tu correo</Text>
                                <View style={{ flexDirection: 'row', gap: 8 }}>
                                    <TextInput
                                        style={[s.input, { flex: 1 }]}
                                        value={testEmail}
                                        onChangeText={setTestEmail}
                                        placeholder="tu-correo@bykatherinecarroll.com"
                                    />
                                    <TouchableOpacity
                                        style={s.secondaryBtn}
                                        disabled={testSending}
                                        onPress={handleSendTest}
                                    >
                                        {testSending ? (
                                            <ActivityIndicator size="small" color="#171411" />
                                        ) : (
                                            <Text style={s.secondaryBtnText}>✉ Probar</Text>
                                        )}
                                    </TouchableOpacity>
                                </View>

                                <Text style={[s.fieldLabel, { marginTop: 10 }]}>
                                    Programar fecha y hora (hora Colombia · Ley 2300/2023)
                                </Text>
                                <View style={{ flexDirection: 'row', gap: 8 }}>
                                    {Platform.OS === 'web' ? (
                                        <input
                                            type="date"
                                            value={cScheduleDate}
                                            onChange={(e: any) => setCScheduleDate(e.target.value)}
                                            style={{
                                                flex: 1,
                                                border: '1px solid #DFD0B8',
                                                borderRadius: 8,
                                                padding: '8px 10px',
                                                fontSize: 13,
                                                backgroundColor: '#FFFFFF',
                                            }}
                                        />
                                    ) : (
                                        <TextInput
                                            style={[s.input, { flex: 1 }]}
                                            value={cScheduleDate}
                                            onChangeText={setCScheduleDate}
                                            placeholder="AAAA-MM-DD"
                                        />
                                    )}
                                    <TextInput
                                        style={[s.input, { width: 92 }]}
                                        value={cScheduleTime}
                                        onChangeText={setCScheduleTime}
                                        placeholder="09:30"
                                    />
                                </View>

                                <TouchableOpacity
                                    style={[s.chip, { alignSelf: 'flex-start', marginTop: 6 }]}
                                    onPress={() => {
                                        const nextUtc = new Date(nowLey2300.nextAllowedIso);
                                        const bog = new Date(nextUtc.getTime() - 5 * 60 * 60 * 1000);
                                        setCScheduleDate(bog.toISOString().slice(0, 10));
                                        setCScheduleTime(bog.toISOString().slice(11, 16));
                                    }}
                                >
                                    <Text style={s.chipText}>
                                        🗓 Usar próximo horario hábil Ley 2300
                                    </Text>
                                </TouchableOpacity>

                                {scheduledLey2300 && !scheduledLey2300.allowed && (
                                    <View style={[s.leyBox, { backgroundColor: '#FDEEEE', borderColor: '#F2B8B8' }]}>
                                        <Text style={[s.leyText, { color: '#9C1C28' }]}>
                                            ⚠ {scheduledLey2300.reason}
                                        </Text>
                                    </View>
                                )}

                                <View style={{ gap: 8, marginTop: 12 }}>
                                    <TouchableOpacity
                                        style={s.primaryBtn}
                                        disabled={savingCampaign}
                                        onPress={() => handleSaveOrSchedule('schedule')}
                                    >
                                        <Text style={s.primaryBtnText}>
                                            🗓 Programar Campaña ({eligibleComposerCount})
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={s.goldBtn}
                                        disabled={savingCampaign}
                                        onPress={() => handleSaveOrSchedule('send_now')}
                                    >
                                        <Text style={[s.goldBtnText, { textAlign: 'center' }]}>
                                            ▶ Guardar y Enviar Primer Lote Ahora
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={s.secondaryBtn}
                                        disabled={savingCampaign}
                                        onPress={() => handleSaveOrSchedule('draft')}
                                    >
                                        <Text style={[s.secondaryBtnText, { textAlign: 'center' }]}>
                                            💾 Guardar como Borrador
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {/* Vista previa rápida del correo */}
                            <View style={s.previewShell}>
                                <View style={s.previewHeader}>
                                    <Text style={s.previewBrand}>BY KATHERINE CARROLL</Text>
                                    <Text style={s.previewSubBrand}>VISTA PREVIA DEL CORREO</Text>
                                </View>
                                {cSubject ? (
                                    <View style={s.previewMetaStrip}>
                                        <Text style={s.previewMetaLine} numberOfLines={1}>
                                            <Text style={{ fontWeight: '800' }}>Asunto: </Text>
                                            {cSubject}
                                        </Text>
                                        {cPreheader ? (
                                            <Text style={s.previewMetaPre} numberOfLines={1}>
                                                {cPreheader}
                                            </Text>
                                        ) : null}
                                    </View>
                                ) : null}
                                {importedSource?.thumbSource || cHeroUrl.trim().startsWith('https://') ? (
                                    <View style={s.previewHeroWrap}>
                                        <Image
                                            source={
                                                importedSource?.thumbSource || { uri: cHeroUrl.trim() }
                                            }
                                            style={s.previewHeroImg}
                                            resizeMode="contain"
                                        />
                                    </View>
                                ) : null}
                                <View style={{ padding: 14, gap: 8 }}>
                                    <Text style={s.previewSubject}>
                                        {cTitle || cSubject || 'Título de tu campaña editorial'}
                                    </Text>
                                    <Text style={s.previewBody} numberOfLines={6}>
                                        {cBody || 'Aquí aparecerá tu mensaje redactado con saludo personalizado por nombre y pie legal automático de baja en 1 clic.'}
                                    </Text>
                                    {cCtaLabel ? (
                                        <View style={s.previewCta}>
                                            <Text style={s.previewCtaText}>{cCtaLabel}</Text>
                                        </View>
                                    ) : null}
                                    <Text style={s.previewFooterLegal}>
                                        Pie legal automático incluido: Ley 1581/2012 · Ley 2300/2023 · Enlace de baja inmediata en 1 clic (/baja-comunicaciones).
                                    </Text>
                                </View>
                            </View>
                        </View>
                    </View>
                ) : activeTab === 'audience' ? (
                    <View style={s.card}>
                        <Text style={s.sectionEyebrow}>
                            AUDIENCIA UNIFICADA & CONSENTIMIENTO LEGAL (OPT-IN ESTRICTO)
                        </Text>
                        <Text style={s.emptySub}>
                            Por máximo blindaje legal, todos los contactos anteriores arrancan sin autorización comercial hasta que registres su consentimiento verificado (WhatsApp/escrito) o ellos lo activen al registrarse en tu web/Portal VIP.
                        </Text>

                        <TextInput
                            style={[s.input, { marginTop: 8 }]}
                            placeholder="Buscar por nombre o correo..."
                            value={audSearch}
                            onChangeText={(v) => {
                                setAudSearch(v);
                                setAudPage(1);
                            }}
                        />

                        <View style={s.chipsRow}>
                            {(
                                [
                                    ['all', `Todos (${audience.length})`],
                                    ['subscribed', `✓ Autorizados (${kpis.authorizedCount})`],
                                    ['unconfirmed', 'Sin autorización'],
                                    ['suppressed', `Bajas / Rebotes (${kpis.suppressedCount})`],
                                ] as const
                            ).map(([k, lbl]) => (
                                <TouchableOpacity
                                    key={k}
                                    style={[s.chip, audFilter === k && s.chipActiveDark]}
                                    onPress={() => {
                                        setAudFilter(k);
                                        setAudPage(1);
                                    }}
                                >
                                    <Text style={[s.chipText, audFilter === k && s.chipTextActive]}>
                                        {lbl}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <View style={s.chipsRow}>
                            <TouchableOpacity
                                style={[s.chip, audTypeFilter === 'all' && s.chipActiveGold]}
                                onPress={() => {
                                    setAudTypeFilter('all');
                                    setAudPage(1);
                                }}
                            >
                                <Text style={[s.chipText, audTypeFilter === 'all' && s.chipTextActive]}>
                                    Todos los segmentos
                                </Text>
                            </TouchableOpacity>
                            {AUDIENCE_SEGMENTS.map((seg) => (
                                <TouchableOpacity
                                    key={seg}
                                    style={[s.chip, audTypeFilter === seg && s.chipActiveGold]}
                                    onPress={() => {
                                        setAudTypeFilter(seg);
                                        setAudPage(1);
                                    }}
                                >
                                    <Text style={[s.chipText, audTypeFilter === seg && s.chipTextActive]}>
                                        {AUDIENCE_TYPE_LABELS[seg]}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <View style={{ gap: 8, marginTop: 8 }}>
                            {pagedAudience.map((contact) => {
                                const isSub = contact.status === 'subscribed';
                                const isSup =
                                    contact.status === 'unsubscribed' ||
                                    contact.status === 'bounced' ||
                                    contact.status === 'complained';
                                return (
                                    <View key={contact.emailNormalized} style={s.audRow}>
                                        <View style={{ flex: 1, minWidth: 180 }}>
                                            <Text style={s.audName}>{contact.fullName}</Text>
                                            <Text style={s.audEmail}>
                                                {contact.email} · {contact.sourceLabel}
                                            </Text>
                                            {contact.optInEvidence && (
                                                <Text style={s.audEvidence} numberOfLines={1}>
                                                    Evidencia: {contact.optInEvidence}
                                                </Text>
                                            )}
                                        </View>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                                            <View
                                                style={[
                                                    s.badge,
                                                    isSub
                                                        ? { backgroundColor: '#EEF7F0', borderColor: '#B9DEC2' }
                                                        : isSup
                                                          ? { backgroundColor: '#FDEEEE', borderColor: '#F2B8B8' }
                                                          : { backgroundColor: '#FDF6E9', borderColor: '#E5CFA2' },
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        s.badgeText,
                                                        {
                                                            color: isSub
                                                                ? '#215B32'
                                                                : isSup
                                                                  ? '#9C1C28'
                                                                  : '#8D611E',
                                                        },
                                                    ]}
                                                >
                                                    {isSub
                                                        ? '✓ Autorizado'
                                                        : contact.status === 'bounced'
                                                          ? '⚠ Rebotado'
                                                          : contact.status === 'unsubscribed'
                                                            ? '✕ Dado de baja'
                                                            : '○ Sin autorización'}
                                                </Text>
                                            </View>
                                            <TouchableOpacity
                                                style={s.secondaryBtn}
                                                onPress={() => {
                                                    setConsentModalContact(contact);
                                                    setModalAllowNews(isSub ? contact.allowEventsNews : true);
                                                    setModalAllowPromo(isSub ? contact.allowPromotions : true);
                                                    setModalEvidence(contact.optInEvidence || '');
                                                }}
                                            >
                                                <Text style={s.secondaryBtnText}>
                                                    {isSub ? 'Editar permiso' : '+ Registrar autorización'}
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                );
                            })}
                        </View>

                        {totalAudPages > 1 && (
                            <View style={s.pagerRow}>
                                <TouchableOpacity
                                    style={s.secondaryBtn}
                                    disabled={safeAudPage <= 1}
                                    onPress={() => setAudPage((p) => Math.max(1, p - 1))}
                                >
                                    <Text style={s.secondaryBtnText}>← Anterior</Text>
                                </TouchableOpacity>
                                <Text style={s.pagerLabel}>
                                    Pág. {safeAudPage} de {totalAudPages} ({filteredAudience.length})
                                </Text>
                                <TouchableOpacity
                                    style={s.secondaryBtn}
                                    disabled={safeAudPage >= totalAudPages}
                                    onPress={() => setAudPage((p) => Math.min(totalAudPages, p + 1))}
                                >
                                    <Text style={s.secondaryBtnText}>Siguiente →</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>
                ) : (
                    /* TAB 4: CONFIGURACIÓN PARAMETRIZABLE (ZIMBRA / RESEND / BREVO) Y ANTI-SPAM */
                    <View style={s.card}>
                        <Text style={s.sectionEyebrow}>
                            TRANSPORTE PARAMETRIZABLE & PROTECCIÓN ANTI-SPAM
                        </Text>

                        <Text style={s.fieldLabel}>Motor de envío activo para Campañas</Text>
                        <View style={s.chipsRow}>
                            {(
                                [
                                    ['zimbra_smtp', 'Zimbra SMTP (info@ activo ya)'],
                                    ['resend', 'Resend API (Métricas entrega/rebote)'],
                                    ['brevo', 'Brevo API (Marketing & Webhooks)'],
                                ] as [MarketingTransportProvider, string][]
                            ).map(([prov, lbl]) => (
                                <TouchableOpacity
                                    key={prov}
                                    style={[s.chip, cfgProvider === prov && s.chipActiveDark]}
                                    onPress={() => setCfgProvider(prov)}
                                >
                                    <Text style={[s.chipText, cfgProvider === prov && s.chipTextActive]}>
                                        {lbl}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <View style={[s.twoCol, isMobile && { flexDirection: 'column' }]}>
                            <View style={{ flex: 1 }}>
                                <Text style={s.fieldLabel}>Nombre remitente</Text>
                                <TextInput style={s.input} value={cfgFromName} onChangeText={setCfgFromName} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={s.fieldLabel}>Correo remitente</Text>
                                <TextInput style={s.input} value={cfgFromEmail} onChangeText={setCfgFromEmail} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={s.fieldLabel}>Responder a (Reply-To)</Text>
                                <TextInput style={s.input} value={cfgReplyTo} onChangeText={setCfgReplyTo} />
                            </View>
                        </View>

                        {cfgProvider === 'zimbra_smtp' && (
                            <View style={{ gap: 6 }}>
                                <Text style={s.fieldLabel}>Cuenta Zimbra Vault vinculada</Text>
                                <View style={s.chipsRow}>
                                    {[
                                        ['contact_support', 'Contacto (notificaciones@bykatherinecarroll.com)'],
                                        ['agenda_reminders', 'Agenda M08 (notificaciones@bykatherinecarroll.com)'],
                                    ].map(([pKey, pLbl]) => (
                                        <TouchableOpacity
                                            key={pKey}
                                            style={[s.chip, cfgZimbraPurpose === pKey && s.chipActiveGold]}
                                            onPress={() => setCfgZimbraPurpose(pKey)}
                                        >
                                            <Text style={[s.chipText, cfgZimbraPurpose === pKey && s.chipTextActive]}>
                                                {pLbl}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>
                        )}

                        {cfgProvider === 'resend' && (
                            <View style={{ gap: 6 }}>
                                <Text style={s.fieldLabel}>
                                    Resend API Key {config?.has_resend_api_key ? '(✓ Ya guardada en servidor — escribe solo si deseas reemplazarla)' : '(Pendiente)'}
                                </Text>
                                <TextInput
                                    style={s.input}
                                    secureTextEntry
                                    placeholder="re_xxxxxxxxxxxxxxxxx"
                                    value={cfgResendKey}
                                    onChangeText={setCfgResendKey}
                                />
                            </View>
                        )}

                        {cfgProvider === 'brevo' && (
                            <View style={{ gap: 6 }}>
                                <Text style={s.fieldLabel}>
                                    Brevo API Key {config?.has_brevo_api_key ? '(✓ Ya guardada en servidor — escribe solo si deseas reemplazarla)' : '(Pendiente)'}
                                </Text>
                                <TextInput
                                    style={s.input}
                                    secureTextEntry
                                    placeholder="xkeysib-xxxxxxxxxxxxxxxxx"
                                    value={cfgBrevoKey}
                                    onChangeText={setCfgBrevoKey}
                                />
                            </View>
                        )}

                        <View style={[s.twoCol, isMobile && { flexDirection: 'column' }]}>
                            <View style={{ flex: 1 }}>
                                <Text style={s.fieldLabel}>Tamaño de lote anti-spam (5–100)</Text>
                                <TextInput
                                    style={s.input}
                                    keyboardType="numeric"
                                    value={cfgBatchSize}
                                    onChangeText={setCfgBatchSize}
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={s.fieldLabel}>Pausa entre correos (ms)</Text>
                                <TextInput
                                    style={s.input}
                                    keyboardType="numeric"
                                    value={cfgDelayMs}
                                    onChangeText={setCfgDelayMs}
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={s.fieldLabel}>Límite diario anti-spam (24h)</Text>
                                <TextInput
                                    style={s.input}
                                    keyboardType="numeric"
                                    value={cfgDailyLimit}
                                    onChangeText={setCfgDailyLimit}
                                />
                            </View>
                        </View>

                        <TouchableOpacity
                            style={[s.chip, { alignSelf: 'flex-start', marginTop: 6 }, cfgEnforceLey2300 && s.chipActiveDark]}
                            onPress={() => setCfgEnforceLey2300((v) => !v)}
                        >
                            <Text style={[s.chipText, cfgEnforceLey2300 && s.chipTextActive]}>
                                {cfgEnforceLey2300
                                    ? '✓ Guardián Ley 2300/2023 ACTIVO (L-V 7am–7pm, Sáb 8am–3pm, sin dom/festivos)'
                                    : '⚠ Guardián Ley 2300/2023 desactivado (no recomendado)'}
                            </Text>
                        </TouchableOpacity>

                        <View style={s.webhookBox}>
                            <Text style={s.fieldLabel}>
                                Webhook Secret (para métricas reales de Resend / Brevo) {config?.has_webhook_secret ? '· ✓ Configurado' : ''}
                            </Text>
                            <TextInput
                                style={s.input}
                                secureTextEntry
                                placeholder="Opcional: frase secreta para autenticar webhooks"
                                value={cfgWebhookSecret}
                                onChangeText={setCfgWebhookSecret}
                            />
                            <Text style={{ fontSize: 11.5, color: '#6E6359', marginTop: 4 }}>
                                URL para pegar en Resend o Brevo Webhooks:{'\n'}
                                <Text style={{ fontWeight: '700', color: '#171411' }}>{webhookEndpointUrl}</Text>
                            </Text>
                        </View>

                        <TouchableOpacity
                            style={[s.primaryBtn, { alignSelf: 'flex-start', marginTop: 8 }]}
                            disabled={savingConfig}
                            onPress={handleSaveConfig}
                        >
                            {savingConfig ? (
                                <ActivityIndicator size="small" color="#F5E7CE" />
                            ) : (
                                <Text style={s.primaryBtnText}>💾 Guardar Configuración de Envío</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                )}
            </ScrollView>

            {/* MODAL CONSENTIMIENTO LEGAL MANUAL */}
            <Modal visible={Boolean(consentModalContact)} transparent animationType="fade">
                <View style={s.modalOverlay}>
                    <View style={s.modalCard}>
                        <View style={s.modalHeader}>
                            <Text style={s.modalTitle}>Autorización Comercial (Ley 1581)</Text>
                            <TouchableOpacity onPress={() => setConsentModalContact(null)}>
                                <Text style={{ color: '#FAF6EE', fontSize: 16, fontWeight: '800' }}>✕</Text>
                            </TouchableOpacity>
                        </View>
                        <View style={{ padding: 18, gap: 10 }}>
                            <Text style={{ fontWeight: '700', color: '#171411' }}>
                                {consentModalContact?.fullName} ({consentModalContact?.email})
                            </Text>
                            <TouchableOpacity
                                style={[s.chip, modalAllowNews && s.chipActiveDark]}
                                onPress={() => setModalAllowNews((v) => !v)}
                            >
                                <Text style={[s.chipText, modalAllowNews && s.chipTextActive]}>
                                    {modalAllowNews ? '✓ ' : ''}Autoriza Eventos, Noticias, Prensa y Artículos
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[s.chip, modalAllowPromo && s.chipActiveGold]}
                                onPress={() => setModalAllowPromo((v) => !v)}
                            >
                                <Text style={[s.chipText, modalAllowPromo && s.chipTextActive]}>
                                    {modalAllowPromo ? '✓ ' : ''}Autoriza Promociones y Futuro E-commerce
                                </Text>
                            </TouchableOpacity>
                            <Text style={s.fieldLabel}>Evidencia auditable (ej. WhatsApp / correo / fecha)</Text>
                            <TextInput
                                style={s.input}
                                value={modalEvidence}
                                onChangeText={setModalEvidence}
                                placeholder="Ej: Autorizó por WhatsApp el 25/12/2026"
                            />
                            <View style={s.actionsRow}>
                                <TouchableOpacity
                                    style={s.secondaryBtn}
                                    onPress={() => setConsentModalContact(null)}
                                >
                                    <Text style={s.secondaryBtnText}>Cancelar</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={s.primaryBtn}
                                    disabled={savingConsent}
                                    onPress={handleSaveConsentModal}
                                >
                                    <Text style={s.primaryBtnText}>
                                        {savingConsent ? 'Guardando...' : 'Guardar Consentimiento'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* MODAL DESTINATARIOS Y EFECTIVIDAD */}
            <Modal visible={Boolean(recipientsModalCampaign)} transparent animationType="fade">
                <View style={s.modalOverlay}>
                    <View style={[s.modalCard, { maxWidth: 680, maxHeight: '85%' }]}>
                        <View style={s.modalHeader}>
                            <Text style={s.modalTitle} numberOfLines={1}>
                                Efectividad · {recipientsModalCampaign?.title}
                            </Text>
                            <TouchableOpacity onPress={() => setRecipientsModalCampaign(null)}>
                                <Text style={{ color: '#FAF6EE', fontSize: 16, fontWeight: '800' }}>✕</Text>
                            </TouchableOpacity>
                        </View>
                        <ScrollView contentContainerStyle={{ padding: 16, gap: 8 }}>
                            {loadingRecipients ? (
                                <ActivityIndicator size="small" color="#C8A870" />
                            ) : recipientsList.length === 0 ? (
                                <Text style={s.emptySub}>
                                    Aún no se han congelado destinatarios para esta campaña.
                                </Text>
                            ) : (
                                recipientsList.map((r) => (
                                    <View key={r.id} style={s.audRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={s.audName}>{r.full_name || r.email}</Text>
                                            <Text style={s.audEmail}>{r.email}</Text>
                                            {r.error_message && (
                                                <Text style={{ fontSize: 11, color: '#9C1C28' }}>
                                                    {r.error_message}
                                                </Text>
                                            )}
                                        </View>
                                        <View style={s.chipsRow}>
                                            <Text style={s.metaTag}>{r.status}</Text>
                                            {r.open_count > 0 && (
                                                <Text style={[s.metaTag, { color: '#1E4688' }]}>
                                                    👁 {r.open_count}
                                                </Text>
                                            )}
                                            {r.click_count > 0 && (
                                                <Text style={[s.metaTag, { color: '#215B32' }]}>
                                                    🔗 {r.click_count}
                                                </Text>
                                            )}
                                            {r.unsubscribed_at && (
                                                <Text style={[s.metaTag, { color: '#9C1C28' }]}>
                                                    ✕ Baja
                                                </Text>
                                            )}
                                        </View>
                                    </View>
                                ))
                            )}
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL SELECTOR EDITORIAL UNIFICADO (LEGADO + THE JOURNAL) */}
            <CampaignContentPickerModal
                visible={pickerOpen}
                initialTab={pickerInitialTab}
                journalPosts={journalPosts}
                journalEvents={journalEvents}
                onClose={() => setPickerOpen(false)}
                onSelectArchiveEntry={handleImportArchiveEntry}
                onSelectJournalPost={handleImportJournalPost}
                onSelectJournalEvent={handleImportJournalEvent}
            />

            {/* MODAL SELECTOR INDIVIDUAL DE DESTINATARIOS */}
            <CampaignRecipientPickerModal
                visible={recipientPickerOpen}
                audience={audience}
                requirePromotionsOptIn={cRequirePromo}
                selectedEmails={cSelectedEmails}
                onChangeSelectedEmails={setCSelectedEmails}
                onGoToAudienceTab={() => setActiveTab('audience')}
                onClose={() => setRecipientPickerOpen(false)}
            />
        </View>
    );
};

const s = StyleSheet.create({
    screen: { flex: 1, backgroundColor: '#F5F0E8' },
    scrollContent: { padding: 16, maxWidth: 1360, width: '100%', alignSelf: 'center', gap: 14 },
    hero: {
        backgroundColor: '#171411',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#362D24',
        padding: 18,
        gap: 10,
    },
    heroTopRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    heroRightActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    backBtn: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(200,168,112,0.45)',
        backgroundColor: 'rgba(255,255,255,0.06)',
    },
    backBtnText: { color: '#F5E7CE', fontSize: 12, fontWeight: '700' },
    providerPill: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#C8A870',
        backgroundColor: 'rgba(200,168,112,0.14)',
    },
    providerPillText: { color: '#E8CFA2', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
    exportBtn: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(200,168,112,0.45)',
    },
    exportBtnText: { color: '#F5E7CE', fontSize: 12, fontWeight: '700' },
    goldBtn: {
        backgroundColor: '#C8A870',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
    },
    goldBtnText: { color: '#171411', fontSize: 12, fontWeight: '800' },
    eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.5, color: '#C8A870' },
    heroTitle: { fontSize: 26, fontWeight: '700', color: '#FAF6EE', fontFamily: typography.serif },
    heroSub: { fontSize: 13, lineHeight: 19, color: '#D6C8B4' },
    kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
    kpiTile: {
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderWidth: 1,
        borderColor: 'rgba(200,168,112,0.32)',
        borderRadius: 12,
        padding: 12,
        gap: 3,
    },
    kpiVal: { fontSize: 22, fontWeight: '800', color: '#FAF6EE', fontFamily: typography.serif },
    kpiLabel: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1, color: '#C8A870' },
    kpiHint: { fontSize: 11, color: '#BFB19D' },
    tabsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tabBtn: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#DFD0B8',
        backgroundColor: '#FFFDF9',
    },
    tabBtnActive: { backgroundColor: '#171411', borderColor: '#C8A870' },
    tabBtnText: { fontSize: 12.5, fontWeight: '700', color: '#5A4F44' },
    tabBtnTextActive: { color: '#F5E7CE' },
    banner: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#FAF2E4',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 10,
        padding: 12,
    },
    bannerError: { backgroundColor: '#FDEEEE', borderColor: '#F2B8B8' },
    bannerText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: '#5B421A' },
    bannerTextError: { color: '#9C1C28' },
    card: {
        backgroundColor: '#FFFDF9',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E5DAC8',
        padding: 16,
        gap: 10,
    },
    sectionEyebrow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.3, color: '#8D6A35' },
    rowBetween: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
    chip: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#DFD0B8',
        backgroundColor: '#FAF6EE',
    },
    chipActiveDark: { backgroundColor: '#171411', borderColor: '#171411' },
    chipActiveGold: { backgroundColor: '#C8A870', borderColor: '#C8A870' },
    chipText: { fontSize: 11.5, fontWeight: '700', color: '#4A4036' },
    chipTextActive: { color: '#FFFFFF' },
    leyBox: {
        backgroundColor: '#EEF7F0',
        borderWidth: 1,
        borderColor: '#B9DEC2',
        borderRadius: 8,
        padding: 10,
    },
    leyText: { fontSize: 12, fontWeight: '600', color: '#215B32' },
    badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
    badgeText: { fontSize: 10.5, fontWeight: '800' },
    metaTag: { fontSize: 11.5, fontWeight: '600', color: '#6E6359' },
    campTitle: { fontSize: 17, fontWeight: '700', color: '#171411', fontFamily: typography.serif },
    campSubject: { fontSize: 13, color: '#5A4F44' },
    miniMetricsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        paddingVertical: 8,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: '#EFE7DA',
    },
    miniMetric: { fontSize: 12, color: '#6E6359' },
    miniMetricStrong: { fontWeight: '800', color: '#171411' },
    actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
    primaryBtn: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C8A870',
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
        alignItems: 'center',
    },
    primaryBtnText: { color: '#F5E7CE', fontSize: 12, fontWeight: '800' },
    secondaryBtn: {
        backgroundColor: '#FAF6EE',
        borderWidth: 1,
        borderColor: '#D6C2A3',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        alignItems: 'center',
    },
    secondaryBtnText: { color: '#171411', fontSize: 12, fontWeight: '700' },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: '#171411', textAlign: 'center', fontFamily: typography.serif },
    emptySub: { fontSize: 12.5, color: '#6E6359', lineHeight: 18 },
    composerGrid: { gap: 14 },
    composerGridWide: { flexDirection: 'row', alignItems: 'flex-start' },
    aiBox: {
        backgroundColor: '#171411',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#C8A870',
        padding: 12,
        gap: 8,
    },
    aiTitle: { fontSize: 11.5, fontWeight: '800', color: '#C8A870', letterSpacing: 0.8 },
    aiInput: {
        backgroundColor: '#241F1A',
        borderWidth: 1,
        borderColor: '#4A3E31',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        color: '#FAF6EE',
        fontSize: 12.5,
    },
    fieldLabel: { fontSize: 11.5, fontWeight: '700', color: '#5A4F44', marginTop: 4 },
    input: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DFD0B8',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        fontSize: 13,
        color: '#171411',
    },
    textArea: { minHeight: 110, textAlignVertical: 'top' },
    twoCol: { flexDirection: 'row', gap: 10 },
    legalCounterBox: {
        backgroundColor: '#F3ECE0',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#D6BE93',
        padding: 12,
        gap: 4,
        marginTop: 6,
    },
    legalCounterTitle: { fontSize: 13, fontWeight: '800', color: '#171411' },
    legalCounterSub: { fontSize: 11.5, color: '#5A4F44', lineHeight: 16 },
    previewShell: {
        backgroundColor: '#FBF8F3',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#D6BE93',
        overflow: 'hidden',
    },
    previewHeader: { backgroundColor: '#171411', padding: 14, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: '#C8A870' },
    previewBrand: { color: '#FAF6EE', fontSize: 15, fontWeight: '700', fontFamily: typography.serif, letterSpacing: 1 },
    previewSubBrand: { color: '#C8A870', fontSize: 9.5, fontWeight: '800', letterSpacing: 1.4, marginTop: 2 },
    previewMetaStrip: {
        backgroundColor: '#F3ECE0',
        borderBottomWidth: 1,
        borderBottomColor: '#E5DAC8',
        paddingHorizontal: 14,
        paddingVertical: 8,
        gap: 2,
    },
    previewMetaLine: { fontSize: 11.5, color: '#2B241D' },
    previewMetaPre: { fontSize: 11, color: '#7A6E61' },
    previewHeroWrap: {
        backgroundColor: '#EFE7DA',
        borderBottomWidth: 1,
        borderBottomColor: '#E5DAC8',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 8,
    },
    previewHeroImg: { width: '100%', height: 220 },
    importBox: {
        backgroundColor: '#FAF6EE',
        borderWidth: 1,
        borderColor: '#E0D0B5',
        borderRadius: 10,
        padding: 12,
        gap: 10,
        marginBottom: 8,
    },
    importBoxHeader: { gap: 2 },
    importBoxTitle: { fontSize: 12.5, fontWeight: '800', color: '#171411' },
    importBoxSub: { fontSize: 11.5, color: '#6E6359', lineHeight: 16 },
    importBtnsRow: { flexDirection: 'row', gap: 8 },
    importBtnPrimary: {
        flex: 1,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 9,
        paddingVertical: 10,
        paddingHorizontal: 12,
        alignItems: 'center',
    },
    importBtnPrimaryText: { color: '#F5E7CE', fontSize: 12, fontWeight: '800' },
    importBtnSecondary: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 9,
        paddingVertical: 10,
        paddingHorizontal: 12,
        alignItems: 'center',
    },
    importBtnSecondaryText: { color: '#171411', fontSize: 12, fontWeight: '800' },
    importedBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D6BE93',
        borderRadius: 9,
        padding: 8,
    },
    importedThumb: { width: 52, height: 52, borderRadius: 6, backgroundColor: '#EFE7DA' },
    importedThumbFallback: {
        width: 52,
        height: 52,
        borderRadius: 6,
        backgroundColor: '#F3ECE0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    importedOrigin: { fontSize: 10, fontWeight: '800', color: '#8D6A35', letterSpacing: 0.7 },
    importedTitle: { fontSize: 12.5, fontWeight: '700', color: '#171411', fontFamily: typography.serif },
    importedSub: { fontSize: 11, color: '#6E6359' },
    importedActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    miniActionBtn: {
        paddingHorizontal: 9,
        paddingVertical: 6,
        borderRadius: 7,
        backgroundColor: '#F3ECE0',
        borderWidth: 1,
        borderColor: '#D6BE93',
    },
    miniActionBtnText: { fontSize: 11, fontWeight: '700', color: '#171411' },
    miniActionBtnGhost: {
        paddingHorizontal: 8,
        paddingVertical: 6,
        borderRadius: 7,
        backgroundColor: '#FDF3F2',
        borderWidth: 1,
        borderColor: '#E5B4AE',
    },
    miniActionBtnGhostText: { fontSize: 11, fontWeight: '700', color: '#9D3B32' },
    manualRecipientBox: {
        backgroundColor: '#FAF6EE',
        borderWidth: 1,
        borderColor: '#E0D0B5',
        borderRadius: 10,
        padding: 10,
        gap: 8,
    },
    manualRecipientTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    manualRecipientTitle: { fontSize: 12, fontWeight: '800', color: '#171411' },
    previewSubject: { fontSize: 16, fontWeight: '700', color: '#171411', fontFamily: typography.serif },
    previewBody: { fontSize: 12.5, lineHeight: 19, color: '#4A4036' },
    previewCta: { alignSelf: 'center', backgroundColor: '#171411', borderWidth: 1, borderColor: '#C8A870', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 6, marginTop: 4 },
    previewCtaText: { color: '#F5E7CE', fontSize: 11, fontWeight: '800' },
    previewFooterLegal: { fontSize: 10.5, color: '#7A6E61', textAlign: 'center', marginTop: 6, borderTopWidth: 1, borderTopColor: '#E5DAC8', paddingTop: 8 },
    audRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
        padding: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#EDE4D5',
        backgroundColor: '#FFFFFF',
    },
    audName: { fontSize: 13, fontWeight: '700', color: '#171411' },
    audEmail: { fontSize: 11.5, color: '#6E6359' },
    audEvidence: { fontSize: 11, color: '#8D6A35', fontStyle: 'italic' },
    pagerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
    pagerLabel: { fontSize: 12, fontWeight: '700', color: '#5A4F44' },
    webhookBox: { backgroundColor: '#FAF6EE', borderRadius: 8, borderWidth: 1, borderColor: '#E2D4BC', padding: 12, gap: 6, marginTop: 8 },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(17,14,11,0.7)', justifyContent: 'center', alignItems: 'center', padding: 16 },
    modalCard: { width: '100%', maxWidth: 480, backgroundColor: '#FFFDF9', borderRadius: 14, borderWidth: 1, borderColor: '#C8A870', overflow: 'hidden' },
    modalHeader: { backgroundColor: '#171411', padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    modalTitle: { color: '#FAF6EE', fontSize: 15, fontWeight: '700', fontFamily: typography.serif, flex: 1, paddingRight: 8 },
});
