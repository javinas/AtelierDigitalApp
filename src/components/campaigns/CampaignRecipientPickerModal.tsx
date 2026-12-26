// ==============================================================================
// ATELIER DIGITAL — MODAL SELECTOR INDIVIDUAL DE DESTINATARIOS (M15)
// Archivo: src/components/campaigns/CampaignRecipientPickerModal.tsx
// ==============================================================================
// Permite elegir exactamente a qué personas autorizadas (Opt-In Ley 1581/2012)
// enviar una campaña, con buscador, filtro por segmento, acciones en lote y
// paginación optimizada para 5 a 1,000+ contactos en móvil, tableta y PC.
// ==============================================================================

import React, { useMemo, useState } from 'react';
import {
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { typography } from '../../theme/typography';
import {
    AUDIENCE_TYPE_LABELS,
    MarketingAudienceType,
    UnifiedAudienceContact,
} from '../../types/marketingCampaigns';
import { isContactEligibleForCampaign } from '../../utils/marketingCompliance';

export interface CampaignRecipientPickerModalProps {
    visible: boolean;
    audience: UnifiedAudienceContact[];
    requirePromotionsOptIn: boolean;
    selectedEmails: string[];
    onChangeSelectedEmails: (nextEmails: string[]) => void;
    onGoToAudienceTab: () => void;
    onClose: () => void;
}

const ALL_SEGMENTS: MarketingAudienceType[] = ['client', 'lead', 'supplier', 'subscriber'];
const PAGE_SIZE = 12;

function getBlockedReason(
    contact: UnifiedAudienceContact,
    requirePromotionsOptIn: boolean,
): string | null {
    if (contact.status === 'unconfirmed') return 'Sin autorización Opt-In';
    if (contact.status === 'unsubscribed') return 'Dio de baja (Ley 1581)';
    if (contact.status === 'bounced') return 'Rebotado (suprimido)';
    if (contact.status === 'complained') return 'Queja spam (suprimido)';
    if (requirePromotionsOptIn && !contact.allowPromotions) {
        return 'Solo autorizó noticias/eventos';
    }
    if (!contact.allowEventsNews && !contact.allowPromotions) {
        return 'Sin categorías activas';
    }
    return null;
}

export const CampaignRecipientPickerModal: React.FC<CampaignRecipientPickerModalProps> = ({
    visible,
    audience,
    requirePromotionsOptIn,
    selectedEmails,
    onChangeSelectedEmails,
    onGoToAudienceTab,
    onClose,
}) => {
    const { width } = useWindowDimensions();
    const isMobile = width < 640;

    const [search, setSearch] = useState('');
    const [segFilter, setSegFilter] = useState<MarketingAudienceType | 'all'>('all');
    const [onlyEligible, setOnlyEligible] = useState(true);
    const [page, setPage] = useState(1);

    const selectedSet = useMemo(
        () => new Set(selectedEmails.map((e) => e.trim().toLowerCase()).filter(Boolean)),
        [selectedEmails],
    );

    const eligibleAllCount = useMemo(
        () =>
            audience.filter((c) =>
                isContactEligibleForCampaign(c, ALL_SEGMENTS, requirePromotionsOptIn),
            ).length,
        [audience, requirePromotionsOptIn],
    );

    const filteredContacts = useMemo(() => {
        const q = search.trim().toLowerCase();
        return audience.filter((c) => {
            if (segFilter !== 'all' && c.audienceType !== segFilter) return false;
            const eligible = isContactEligibleForCampaign(c, ALL_SEGMENTS, requirePromotionsOptIn);
            if (onlyEligible && !eligible) return false;
            if (q) {
                const hay = `${c.fullName} ${c.email} ${c.sourceLabel}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [audience, segFilter, onlyEligible, search, requirePromotionsOptIn]);

    const filteredEligibleEmails = useMemo(
        () =>
            filteredContacts
                .filter((c) =>
                    isContactEligibleForCampaign(c, ALL_SEGMENTS, requirePromotionsOptIn),
                )
                .map((c) => c.emailNormalized),
        [filteredContacts, requirePromotionsOptIn],
    );

    const totalPages = Math.max(1, Math.ceil(filteredContacts.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * PAGE_SIZE;
    const pagedContacts = useMemo(
        () => filteredContacts.slice(startIdx, startIdx + PAGE_SIZE),
        [filteredContacts, startIdx],
    );

    const toggleEmail = (emailNorm: string) => {
        const next = new Set(selectedSet);
        if (next.has(emailNorm)) {
            next.delete(emailNorm);
        } else {
            next.add(emailNorm);
        }
        onChangeSelectedEmails(Array.from(next));
    };

    const selectAllFilteredEligible = () => {
        const next = new Set(selectedSet);
        for (const em of filteredEligibleEmails) {
            next.add(em);
        }
        onChangeSelectedEmails(Array.from(next));
    };

    const clearSelection = () => {
        onChangeSelectedEmails([]);
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={s.overlay}>
                <View style={[s.sheet, isMobile && s.sheetMobile]}>
                    {/* CABECERA */}
                    <View style={s.header}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                            <Text style={s.eyebrow}>✦ SELECCIÓN DE DESTINATARIOS · LEY 1581</Text>
                            <Text style={s.title}>¿A quiénes deseas enviar esta campaña?</Text>
                        </View>
                        <TouchableOpacity style={s.closeBtn} onPress={onClose} activeOpacity={0.8}>
                            <Text style={s.closeBtnText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    {/* BUSCADOR Y FILTROS */}
                    <View style={s.filtersZone}>
                        <TextInput
                            style={s.searchInput}
                            placeholder="Buscar persona por nombre o correo..."
                            placeholderTextColor="#8B7E70"
                            value={search}
                            onChangeText={(v) => {
                                setSearch(v);
                                setPage(1);
                            }}
                        />

                        <View style={s.chipsWrap}>
                            <TouchableOpacity
                                style={[s.chip, onlyEligible && s.chipGoldActive]}
                                onPress={() => {
                                    setOnlyEligible((v) => !v);
                                    setPage(1);
                                }}
                            >
                                <Text style={[s.chipText, onlyEligible && s.chipGoldActiveText]}>
                                    {onlyEligible
                                        ? `✓ Solo autorizados (${eligibleAllCount})`
                                        : `Mostrando todos (${audience.length})`}
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[s.chip, segFilter === 'all' && s.chipDarkActive]}
                                onPress={() => {
                                    setSegFilter('all');
                                    setPage(1);
                                }}
                            >
                                <Text style={[s.chipText, segFilter === 'all' && s.chipDarkActiveText]}>
                                    Todos los segmentos
                                </Text>
                            </TouchableOpacity>

                            {ALL_SEGMENTS.map((seg) => {
                                const active = segFilter === seg;
                                return (
                                    <TouchableOpacity
                                        key={seg}
                                        style={[s.chip, active && s.chipDarkActive]}
                                        onPress={() => {
                                            setSegFilter(seg);
                                            setPage(1);
                                        }}
                                    >
                                        <Text style={[s.chipText, active && s.chipDarkActiveText]}>
                                            {AUDIENCE_TYPE_LABELS[seg]}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={s.bulkRow}>
                            <TouchableOpacity
                                style={[
                                    s.bulkBtn,
                                    filteredEligibleEmails.length === 0 && { opacity: 0.45 },
                                ]}
                                disabled={filteredEligibleEmails.length === 0}
                                onPress={selectAllFilteredEligible}
                            >
                                <Text style={s.bulkBtnText}>
                                    ✓ Marcar elegibles visibles ({filteredEligibleEmails.length})
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[s.bulkBtnGhost, selectedEmails.length === 0 && { opacity: 0.45 }]}
                                disabled={selectedEmails.length === 0}
                                onPress={clearSelection}
                            >
                                <Text style={s.bulkBtnGhostText}>✕ Limpiar selección</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* LISTA PAGINADA */}
                    <ScrollView style={s.bodyScroll} contentContainerStyle={s.bodyContent}>
                        {filteredContacts.length === 0 ? (
                            <View style={s.emptyBox}>
                                <Text style={s.emptyTitle}>
                                    {onlyEligible && eligibleAllCount === 0
                                        ? 'Todavía no tienes contactos con autorización Opt-In'
                                        : 'Sin contactos que coincidan con este filtro'}
                                </Text>
                                <Text style={s.emptySub}>
                                    {onlyEligible && eligibleAllCount === 0
                                        ? 'Por protección legal (Ley 1581/2012), primero registra la autorización en "Audiencia & Permisos" para quienes ya te autorizaron por escrito o WhatsApp.'
                                        : 'Prueba cambiar el buscador o desactivar el filtro de segmento.'}
                                </Text>
                                {onlyEligible && eligibleAllCount === 0 ? (
                                    <TouchableOpacity
                                        style={s.goAudienceBtn}
                                        onPress={() => {
                                            onClose();
                                            onGoToAudienceTab();
                                        }}
                                    >
                                        <Text style={s.goAudienceBtnText}>
                                            Ir a Audiencia & Permisos →
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        ) : (
                            pagedContacts.map((c) => {
                                const blockedReason = getBlockedReason(c, requirePromotionsOptIn);
                                const eligible = blockedReason === null;
                                const checked = eligible && selectedSet.has(c.emailNormalized);
                                return (
                                    <TouchableOpacity
                                        key={c.emailNormalized}
                                        style={[
                                            s.row,
                                            checked && s.rowChecked,
                                            !eligible && s.rowDisabled,
                                        ]}
                                        activeOpacity={eligible ? 0.8 : 1}
                                        disabled={!eligible}
                                        onPress={() => eligible && toggleEmail(c.emailNormalized)}
                                    >
                                        <View
                                            style={[
                                                s.checkbox,
                                                checked && s.checkboxChecked,
                                                !eligible && s.checkboxDisabled,
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    s.checkboxMark,
                                                    checked && s.checkboxMarkChecked,
                                                ]}
                                            >
                                                {checked ? '✓' : !eligible ? '⊘' : ''}
                                            </Text>
                                        </View>

                                        <View style={{ flex: 1, gap: 2 }}>
                                            <Text style={s.name} numberOfLines={1}>
                                                {c.fullName}
                                            </Text>
                                            <Text style={s.email} numberOfLines={1}>
                                                {c.email} · {c.sourceLabel}
                                            </Text>
                                        </View>

                                        {eligible ? (
                                            <View style={s.okPill}>
                                                <Text style={s.okPillText}>✓ Opt-In</Text>
                                            </View>
                                        ) : (
                                            <View style={s.blockedPill}>
                                                <Text style={s.blockedPillText}>{blockedReason}</Text>
                                            </View>
                                        )}
                                    </TouchableOpacity>
                                );
                            })
                        )}
                    </ScrollView>

                    {/* PIE CON PAGINACIÓN Y CONFIRMACIÓN */}
                    <View style={s.footer}>
                        <View style={s.pagerBtns}>
                            <TouchableOpacity
                                style={[s.pagerBtn, safePage <= 1 && s.pagerBtnDisabled]}
                                disabled={safePage <= 1}
                                onPress={() => setPage((p) => Math.max(1, p - 1))}
                            >
                                <Text style={s.pagerBtnText}>←</Text>
                            </TouchableOpacity>
                            <Text style={s.pagerInfo}>
                                Pág. {safePage}/{totalPages}
                            </Text>
                            <TouchableOpacity
                                style={[s.pagerBtn, safePage >= totalPages && s.pagerBtnDisabled]}
                                disabled={safePage >= totalPages}
                                onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                            >
                                <Text style={s.pagerBtnText}>→</Text>
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            style={s.confirmBtn}
                            onPress={onClose}
                            activeOpacity={0.85}
                        >
                            <Text style={s.confirmBtnText}>
                                Confirmar ({selectedEmails.length} elegidos) →
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const s = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(17, 14, 11, 0.76)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    sheet: {
        width: '100%',
        maxWidth: 780,
        maxHeight: '88%',
        backgroundColor: '#FAF7F2',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#C8A870',
        overflow: 'hidden',
    },
    sheetMobile: { maxHeight: '94%', borderRadius: 12 },
    header: {
        backgroundColor: '#171411',
        paddingHorizontal: 18,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 2,
        borderBottomColor: '#C8A870',
    },
    eyebrow: { color: '#C8A870', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
    title: {
        color: '#FAF6EE',
        fontSize: 17,
        fontWeight: '700',
        fontFamily: typography.serif,
        marginTop: 2,
    },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: '#2B251F',
        borderWidth: 1,
        borderColor: '#564736',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeBtnText: { color: '#FAF6EE', fontSize: 14, fontWeight: '700' },
    filtersZone: {
        padding: 14,
        backgroundColor: '#FFFDF9',
        borderBottomWidth: 1,
        borderBottomColor: '#EAE0D0',
        gap: 9,
    },
    searchInput: {
        backgroundColor: '#FAF7F2',
        borderWidth: 1,
        borderColor: '#D9C8AE',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 13,
        color: '#171411',
    },
    chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 2 },
    chip: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#D9C8AE',
        backgroundColor: '#FAF7F2',
    },
    chipDarkActive: { backgroundColor: '#171411', borderColor: '#171411' },
    chipGoldActive: { backgroundColor: '#C8A870', borderColor: '#9E7B42' },
    chipText: { fontSize: 11.5, fontWeight: '700', color: '#4A4036' },
    chipDarkActiveText: { color: '#FAF6EE' },
    chipGoldActiveText: { color: '#171411' },
    bulkRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    bulkBtn: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#F3ECE0',
        borderWidth: 1,
        borderColor: '#D6BE93',
    },
    bulkBtnText: { fontSize: 11.5, fontWeight: '700', color: '#171411' },
    bulkBtnGhost: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#FDF3F2',
        borderWidth: 1,
        borderColor: '#E5B4AE',
    },
    bulkBtnGhostText: { fontSize: 11.5, fontWeight: '700', color: '#9D3B32' },
    bodyScroll: { flex: 1 },
    bodyContent: { padding: 14, gap: 8 },
    emptyBox: { paddingVertical: 36, paddingHorizontal: 16, alignItems: 'center', gap: 8 },
    emptyTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#171411',
        fontFamily: typography.serif,
        textAlign: 'center',
    },
    emptySub: {
        fontSize: 12.5,
        color: '#6E6359',
        textAlign: 'center',
        maxWidth: 420,
        lineHeight: 18,
    },
    goAudienceBtn: {
        marginTop: 6,
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 9,
        paddingHorizontal: 16,
        paddingVertical: 9,
    },
    goAudienceBtnText: { color: '#F5E7CE', fontSize: 12, fontWeight: '800' },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 11,
        borderRadius: 10,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E5DAC8',
    },
    rowChecked: {
        backgroundColor: '#FBF5E8',
        borderColor: '#C8A870',
    },
    rowDisabled: {
        backgroundColor: '#F5F1EB',
        opacity: 0.72,
    },
    checkbox: {
        width: 24,
        height: 24,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: '#B8A58B',
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxChecked: { backgroundColor: '#171411', borderColor: '#171411' },
    checkboxDisabled: { backgroundColor: '#EAE3D8', borderColor: '#CFC5B7' },
    checkboxMark: { fontSize: 13, fontWeight: '800', color: '#8B7E70' },
    checkboxMarkChecked: { color: '#DFBD83' },
    name: { fontSize: 13, fontWeight: '700', color: '#171411' },
    email: { fontSize: 11.5, color: '#6E6359' },
    okPill: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: '#EDF6F0',
        borderWidth: 1,
        borderColor: '#B8DEC5',
    },
    okPillText: { fontSize: 10.5, fontWeight: '700', color: '#1F6A45' },
    blockedPill: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: '#F4EDE2',
        borderWidth: 1,
        borderColor: '#DDD0BC',
    },
    blockedPillText: { fontSize: 10.5, fontWeight: '700', color: '#7A6E61' },
    footer: {
        backgroundColor: '#F3ECE0',
        borderTopWidth: 1,
        borderTopColor: '#E2D4BC',
        paddingHorizontal: 14,
        paddingVertical: 10,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    pagerBtns: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    pagerBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#FFFDF9',
        borderWidth: 1,
        borderColor: '#D9C8AE',
    },
    pagerBtnDisabled: { opacity: 0.45 },
    pagerBtnText: { fontSize: 12, fontWeight: '700', color: '#171411' },
    pagerInfo: { fontSize: 12, fontWeight: '700', color: '#4A4036' },
    confirmBtn: {
        backgroundColor: '#171411',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 9,
        paddingHorizontal: 16,
        paddingVertical: 9,
    },
    confirmBtnText: { color: '#F5E7CE', fontSize: 12, fontWeight: '800' },
});
