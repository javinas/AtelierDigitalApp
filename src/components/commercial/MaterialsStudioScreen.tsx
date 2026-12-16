// ==============================================================================
// ATELIER DIGITAL — MÓDULO 05: PANTALLA MAESTRA DE MATERIALES, PROVEEDORES Y TRM
// Archivo: src/components/commercial/MaterialsStudioScreen.tsx
// ==============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Linking,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import {
    AtelierCurrencyRate,
    AtelierSupplier,
    LiveTrmSnapshot,
    MaterialCategory,
    MaterialDrapeProfile,
    MaterialItem,
    MaterialStockAdjustment,
    StockAdjustmentType,
    SupplierCurrency,
    SupplierType,
} from '../../types/commercial';
import {
    archiveSupplier,
    createCommercialAssetSignedUrls,
    fetchActiveCurrencyRates,
    fetchLiveTrmRates,
    fetchMaterials,
    fetchRecentStockAdjustments,
    fetchSuppliers,
    updateMaterial,
    updateSupplier,
} from '../../services/commercialService';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../theme/colors';
import { MaterialFormModal } from './MaterialFormModal';
import { SupplierFormModal } from './SupplierFormModal';
import { StockAdjustmentModal } from './StockAdjustmentModal';
import { ManualTrmPanel } from './ManualTrmPanel';
import {
    MATERIAL_CATEGORY_LABELS,
    MATERIAL_CATEGORY_OPTIONS,
    MATERIAL_DRAPE_LABELS,
    MATERIAL_DRAPE_OPTIONS,
    STOCK_ADJUSTMENT_TYPE_LABELS,
    SUPPLIER_TYPE_LABELS,
    SUPPLIER_TYPE_OPTIONS,
    formatCurrencyRateValue,
    formatMaterialMoney,
    formatShortDateEs,
    getSwatchContrastTextColor,
    isValidHexColor,
} from './materialLabels';

export interface MaterialsStudioScreenProps {
    onBack: () => void;
    onOpenCreations?: () => void;
}

type StudioTab = 'catalog' | 'suppliers' | 'stock' | 'trm';
type StockGridFilter = 'all' | 'in_stock' | 'empty';
type LedgerTypeFilter = 'all' | 'entries' | 'outs' | 'counts';

const TEST_MATERIAL_REGEX = /\[(e2e|piloto?|propuesta conceptual ia|test)/i;

function isTestMaterial(mat: MaterialItem): boolean {
    if (TEST_MATERIAL_REGEX.test(mat.name)) return true;
    const sku = (mat.sku_code || '').trim();
    return /^(e2e|pilot)-/i.test(sku);
}

const LEDGER_TYPE_BADGE: Record<
    StockAdjustmentType,
    { short: string; bg: string; fg: string; border: string }
> = {
    purchase_entry: { short: '+ Compra', bg: '#EBF5EE', fg: '#255C37', border: '#255C37' },
    manual_in: { short: '+ Ingreso', bg: '#FAF3E6', fg: '#8A6A4A', border: '#A78350' },
    manual_out: { short: '− Salida', bg: '#FCEEEE', fg: '#8E2A2A', border: '#A83838' },
    manual_count: { short: '⚖ Arqueo', bg: '#EDF3FA', fg: '#2A4E7A', border: '#2A4E7A' },
    initial_load: { short: '✦ Inicial', bg: '#EFECE6', fg: '#171411', border: '#171411' },
};

export const MaterialsStudioScreen: React.FC<MaterialsStudioScreenProps> = ({
    onBack,
    onOpenCreations,
}) => {
    const { role, loading: authLoading } = useAuth();
    const { width } = useWindowDimensions();
    const isMobile = width < 720;
    const isTablet = width >= 720 && width < 1140;
    const isWideDesktop = width >= 1140;
    const isAuthorizedDesigner = role === 'designer' || role === 'admin';

    const [activeTab, setActiveTab] = useState<StudioTab>('catalog');

    // Catálogo textil
    const [materials, setMaterials] = useState<MaterialItem[]>([]);
    const [allActiveMaterials, setAllActiveMaterials] = useState<MaterialItem[]>([]);
    const [materialsLoading, setMaterialsLoading] = useState(true);
    const [materialsError, setMaterialsError] = useState<string | null>(null);
    const [materialCategoryFilter, setMaterialCategoryFilter] = useState<MaterialCategory | 'all'>('all');
    const [materialDrapeFilter, setMaterialDrapeFilter] = useState<MaterialDrapeProfile | 'all'>('all');
    const [materialSearch, setMaterialSearch] = useState('');
    const [materialWithStockOnly, setMaterialWithStockOnly] = useState(false);
    const [showArchivedMaterials, setShowArchivedMaterials] = useState(false);
    const [hideTestMaterials, setHideTestMaterials] = useState(false);
    const [filterSupplierId, setFilterSupplierId] = useState<string | null>(null);

    // Proveedores
    const [suppliers, setSuppliers] = useState<AtelierSupplier[]>([]);
    const [allSuppliersForPickers, setAllSuppliersForPickers] = useState<AtelierSupplier[]>([]);
    const [suppliersLoading, setSuppliersLoading] = useState(true);
    const [suppliersError, setSuppliersError] = useState<string | null>(null);
    const [supplierTypeFilter, setSupplierTypeFilter] = useState<SupplierType | 'all'>('all');
    const [supplierCurrencyFilter, setSupplierCurrencyFilter] = useState<SupplierCurrency | 'all'>('all');
    const [onlyPreferredSuppliers, setOnlyPreferredSuppliers] = useState(false);
    const [showArchivedSuppliers, setShowArchivedSuppliers] = useState(false);
    const [supplierSearch, setSupplierSearch] = useState('');

    // Bitácora global de stock + TRM en vivo + URLs firmadas
    const [recentAdjustments, setRecentAdjustments] = useState<MaterialStockAdjustment[]>([]);
    const [adjustmentsLoading, setAdjustmentsLoading] = useState(false);
    const [adjustmentsError, setAdjustmentsError] = useState<string | null>(null);
    const [stockSearch, setStockSearch] = useState('');
    const [stockGridFilter, setStockGridFilter] = useState<StockGridFilter>('all');
    const [ledgerFilter, setLedgerFilter] = useState<LedgerTypeFilter>('all');

    const [activeRates, setActiveRates] = useState<AtelierCurrencyRate[]>([]);
    const [liveTrm, setLiveTrm] = useState<LiveTrmSnapshot | null>(null);
    const [signedUrlMap, setSignedUrlMap] = useState<Record<string, string | null>>({});

    // Modales y Lightbox
    const [materialModalOpen, setMaterialModalOpen] = useState(false);
    const [editingMaterial, setEditingMaterial] = useState<MaterialItem | null>(null);
    const [supplierModalOpen, setSupplierModalOpen] = useState(false);
    const [editingSupplier, setEditingSupplier] = useState<AtelierSupplier | null>(null);
    const [stockModalOpen, setStockModalOpen] = useState(false);
    const [stockTargetMaterial, setStockTargetMaterial] = useState<MaterialItem | null>(null);
    const [lightboxItem, setLightboxItem] = useState<{
        material: MaterialItem;
        imageUri: string;
    } | null>(null);
    const [actionBannerError, setActionBannerError] = useState<string | null>(null);
    const [pendingArchiveTarget, setPendingArchiveTarget] = useState<
        | { kind: 'material'; item: MaterialItem }
        | { kind: 'supplier'; item: AtelierSupplier }
        | null
    >(null);
    const [archivingConfirming, setArchivingConfirming] = useState(false);

    const signStoragePaths = useCallback(async (paths: (string | null | undefined)[]) => {
        const clean = paths.filter((p): p is string => Boolean(p && p.trim().length > 0));
        if (clean.length === 0) return;
        const { data } = await createCommercialAssetSignedUrls(clean, 3600);
        if (Object.keys(data).length > 0) {
            setSignedUrlMap((prev) => ({ ...prev, ...data }));
        }
    }, []);

    const applyMaterialsResults = useCallback(
        async (
            filteredRes: Awaited<ReturnType<typeof fetchMaterials>>,
            activeAllRes: Awaited<ReturnType<typeof fetchMaterials>>,
            isStillActive?: () => boolean
        ) => {
            if (isStillActive && !isStillActive()) return;
            setMaterials(filteredRes.data);
            setAllActiveMaterials(activeAllRes.data);
            setMaterialsError(filteredRes.error);
            setMaterialsLoading(false);
            await signStoragePaths([
                ...filteredRes.data.map((m) => m.storage_path),
                ...activeAllRes.data.map((m) => m.storage_path),
            ]);
        },
        [signStoragePaths]
    );

    const loadMaterialsData = useCallback(async () => {
        if (!isAuthorizedDesigner) return;
        setMaterialsLoading(true);
        setMaterialsError(null);
        const [filteredRes, activeAllRes] = await Promise.all([
            fetchMaterials({
                category: materialCategoryFilter,
                drapeProfile: materialDrapeFilter,
                searchQuery: materialSearch,
                onlyActive: !showArchivedMaterials,
                withStockOnly: materialWithStockOnly,
                supplierId: filterSupplierId || undefined,
            }),
            fetchMaterials({ onlyActive: true }),
        ]);
        await applyMaterialsResults(filteredRes, activeAllRes);
    }, [
        isAuthorizedDesigner,
        materialCategoryFilter,
        materialDrapeFilter,
        materialSearch,
        showArchivedMaterials,
        materialWithStockOnly,
        filterSupplierId,
        applyMaterialsResults,
    ]);

    const applySuppliersResults = useCallback(
        async (
            filteredRes: Awaited<ReturnType<typeof fetchSuppliers>>,
            allRes: Awaited<ReturnType<typeof fetchSuppliers>>,
            isStillActive?: () => boolean
        ) => {
            if (isStillActive && !isStillActive()) return;
            setSuppliers(filteredRes.data);
            setAllSuppliersForPickers(allRes.data);
            setSuppliersError(filteredRes.error);
            setSuppliersLoading(false);
            await signStoragePaths(filteredRes.data.map((s) => s.storage_path));
        },
        [signStoragePaths]
    );

    const loadSuppliersData = useCallback(async () => {
        if (!isAuthorizedDesigner) return;
        setSuppliersLoading(true);
        setSuppliersError(null);
        const [filteredRes, allRes] = await Promise.all([
            fetchSuppliers({
                onlyActive: !showArchivedSuppliers,
                onlyPreferred: onlyPreferredSuppliers,
                supplierType: supplierTypeFilter,
                currency: supplierCurrencyFilter,
                searchQuery: supplierSearch,
            }),
            fetchSuppliers({ onlyActive: false }),
        ]);
        await applySuppliersResults(filteredRes, allRes);
    }, [
        isAuthorizedDesigner,
        showArchivedSuppliers,
        onlyPreferredSuppliers,
        supplierTypeFilter,
        supplierCurrencyFilter,
        supplierSearch,
        applySuppliersResults,
    ]);

    const loadStockAndRates = useCallback(async () => {
        if (!isAuthorizedDesigner) return;
        setAdjustmentsLoading(true);
        const [adjRes, ratesRes] = await Promise.all([
            fetchRecentStockAdjustments(60),
            fetchActiveCurrencyRates(),
        ]);
        setRecentAdjustments(adjRes.data);
        setAdjustmentsError(adjRes.error);
        setActiveRates(ratesRes.data);
        setAdjustmentsLoading(false);
    }, [isAuthorizedDesigner]);

    useEffect(() => {
        if (!isAuthorizedDesigner) return;
        let active = true;
        Promise.all([
            fetchMaterials({
                category: materialCategoryFilter,
                drapeProfile: materialDrapeFilter,
                searchQuery: materialSearch,
                onlyActive: !showArchivedMaterials,
                withStockOnly: materialWithStockOnly,
                supplierId: filterSupplierId || undefined,
            }),
            fetchMaterials({ onlyActive: true }),
        ]).then(([filteredRes, activeAllRes]) =>
            applyMaterialsResults(filteredRes, activeAllRes, () => active)
        );
        return () => {
            active = false;
        };
    }, [
        isAuthorizedDesigner,
        materialCategoryFilter,
        materialDrapeFilter,
        materialSearch,
        showArchivedMaterials,
        materialWithStockOnly,
        filterSupplierId,
        applyMaterialsResults,
    ]);

    useEffect(() => {
        if (!isAuthorizedDesigner) return;
        let active = true;
        Promise.all([
            fetchSuppliers({
                onlyActive: !showArchivedSuppliers,
                onlyPreferred: onlyPreferredSuppliers,
                supplierType: supplierTypeFilter,
                currency: supplierCurrencyFilter,
                searchQuery: supplierSearch,
            }),
            fetchSuppliers({ onlyActive: false }),
        ]).then(([filteredRes, allRes]) =>
            applySuppliersResults(filteredRes, allRes, () => active)
        );
        return () => {
            active = false;
        };
    }, [
        isAuthorizedDesigner,
        showArchivedSuppliers,
        onlyPreferredSuppliers,
        supplierTypeFilter,
        supplierCurrencyFilter,
        supplierSearch,
        applySuppliersResults,
    ]);

    useEffect(() => {
        if (!isAuthorizedDesigner) return;
        let active = true;
        Promise.all([
            fetchRecentStockAdjustments(60),
            fetchActiveCurrencyRates(),
            fetchLiveTrmRates(undefined, false),
        ]).then(([adjRes, ratesRes, liveRes]) => {
            if (!active) return;
            setRecentAdjustments(adjRes.data);
            setAdjustmentsError(adjRes.error);
            setActiveRates(ratesRes.data);
            if (liveRes.data) {
                setLiveTrm(liveRes.data);
            }
            setAdjustmentsLoading(false);
        });
        return () => {
            active = false;
        };
    }, [isAuthorizedDesigner]);

    const manualUsdCopRate = useMemo(
        () =>
            activeRates.find(
                (r) => r.base_currency === 'USD' && r.target_currency === 'COP' && r.is_active
            ) || null,
        [activeRates]
    );

    const selectedSupplierFilterObj = useMemo(
        () => allSuppliersForPickers.find((s) => s.id === filterSupplierId) || null,
        [allSuppliersForPickers, filterSupplierId]
    );

    const displayedMaterials = useMemo(() => {
        if (!hideTestMaterials) return materials;
        return materials.filter((m) => !isTestMaterial(m));
    }, [materials, hideTestMaterials]);

    const supplierMaterialCounts = useMemo(() => {
        const counts = new Map<string, number>();
        for (const m of allActiveMaterials) {
            if (m.supplier_id) {
                counts.set(m.supplier_id, (counts.get(m.supplier_id) || 0) + 1);
            }
        }
        return counts;
    }, [allActiveMaterials]);

    const materialsById = useMemo(() => {
        const map = new Map<string, MaterialItem>();
        for (const m of allActiveMaterials) {
            map.set(m.id, m);
        }
        return map;
    }, [allActiveMaterials]);

    const kpiStats = useMemo(() => {
        const activeCount = allActiveMaterials.length;
        const withStockCount = allActiveMaterials.filter(
            (m) => Number(m.current_stock ?? 0) > 0
        ).length;
        const activeSuppliersCount = allSuppliersForPickers.filter((s) => s.is_active).length;
        return {
            activeCount,
            withStockCount,
            activeSuppliersCount,
        };
    }, [allActiveMaterials, allSuppliersForPickers]);

    const stockTabStats = useMemo(() => {
        let inStock = 0;
        let outOfStock = 0;
        let maxStock = 10;
        for (const m of allActiveMaterials) {
            const st = Number(m.current_stock ?? 0);
            if (st > 0) inStock += 1;
            else outOfStock += 1;
            if (st > maxStock) maxStock = st;
        }
        const entries = recentAdjustments.filter((a) => a.quantity_delta >= 0).length;
        const outs = recentAdjustments.filter((a) => a.quantity_delta < 0).length;
        return { inStock, outOfStock, maxStock, entries, outs };
    }, [allActiveMaterials, recentAdjustments]);

    const filteredStockMaterials = useMemo(() => {
        const q = stockSearch.trim().toLowerCase();
        return allActiveMaterials.filter((m) => {
            const st = Number(m.current_stock ?? 0);
            if (stockGridFilter === 'in_stock' && st <= 0) return false;
            if (stockGridFilter === 'empty' && st > 0) return false;
            if (!q) return true;
            return (
                m.name.toLowerCase().includes(q) ||
                (m.sku_code || '').toLowerCase().includes(q) ||
                (m.color_name || '').toLowerCase().includes(q)
            );
        });
    }, [allActiveMaterials, stockSearch, stockGridFilter]);

    const filteredAdjustments = useMemo(() => {
        return recentAdjustments.filter((adj) => {
            if (ledgerFilter === 'entries') {
                return adj.adjustment_type === 'purchase_entry' || adj.adjustment_type === 'manual_in' || adj.adjustment_type === 'initial_load';
            }
            if (ledgerFilter === 'outs') {
                return adj.adjustment_type === 'manual_out';
            }
            if (ledgerFilter === 'counts') {
                return adj.adjustment_type === 'manual_count';
            }
            return true;
        });
    }, [recentAdjustments, ledgerFilter]);

    const handleToggleMaterialArchive = async (item: MaterialItem) => {
        if (item.is_active) {
            setPendingArchiveTarget({ kind: 'material', item });
            return;
        }
        setActionBannerError(null);
        const res = await updateMaterial(item.id, { is_active: true });
        if (res.error) {
            setActionBannerError(res.error);
            return;
        }
        await loadMaterialsData();
    };

    const handleToggleSupplierArchive = async (sup: AtelierSupplier) => {
        if (sup.is_active) {
            setPendingArchiveTarget({ kind: 'supplier', item: sup });
            return;
        }
        setActionBannerError(null);
        const res = await updateSupplier(sup.id, { is_active: true });
        if (res.error) {
            setActionBannerError(res.error);
            return;
        }
        await loadSuppliersData();
    };

    const handleConfirmArchive = async () => {
        if (!pendingArchiveTarget) return;
        setArchivingConfirming(true);
        setActionBannerError(null);

        if (pendingArchiveTarget.kind === 'material') {
            const res = await updateMaterial(pendingArchiveTarget.item.id, { is_active: false });
            setArchivingConfirming(false);
            if (res.error) {
                setActionBannerError(res.error);
                setPendingArchiveTarget(null);
                return;
            }
            setPendingArchiveTarget(null);
            await loadMaterialsData();
            return;
        }

        const res = await archiveSupplier(pendingArchiveTarget.item.id);
        setArchivingConfirming(false);
        if (res.error) {
            setActionBannerError(res.error);
            setPendingArchiveTarget(null);
            return;
        }
        setPendingArchiveTarget(null);
        await loadSuppliersData();
    };

    const openExternalLink = (url: string) => {
        void Linking.openURL(url).catch(() => {
            setActionBannerError('No fue posible abrir el enlace externo.');
        });
    };

    const threeColCardWidth = isWideDesktop ? '32%' : isTablet ? '48.6%' : '100%';
    const twoColCardWidth = isMobile ? '100%' : '48.8%';
    const activeLiveUsdCop = liveTrm?.rates.usd_cop ?? manualUsdCopRate?.rate_value ?? null;

    if (!authLoading && !isAuthorizedDesigner) {
        return (
            <View style={s.screen}>
                <View style={s.topBar}>
                    <TouchableOpacity onPress={onBack} style={s.backBtn} activeOpacity={0.8}>
                        <Text style={s.backBtnText}>← Volver</Text>
                    </TouchableOpacity>
                </View>
                <View style={{ padding: 28, maxWidth: 560, alignSelf: 'center', marginTop: 40 }}>
                    <View style={s.sectionCard}>
                        <Text style={{ fontFamily: 'serif', fontSize: 22, fontWeight: '700', color: colors.atelierBlack }}>
                            Acceso Exclusivo del Atelier
                        </Text>
                        <Text style={{ fontSize: 13, color: colors.textSecondary, marginTop: 8, marginBottom: 16 }}>
                            La administración de materiales, directorio de proveedores, bitácora de stock y TRM está reservada para el perfil de diseñadora y administración.
                        </Text>
                        <TouchableOpacity style={s.primaryTopBtn} onPress={onBack}>
                            <Text style={s.primaryTopBtnText}>Regresar</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        );
    }

    return (
        <View style={s.screen}>
            {/* Barra superior editorial */}
            <View style={s.topBar}>
                <TouchableOpacity onPress={onBack} style={s.backBtn} activeOpacity={0.8}>
                    <Text style={s.backBtnText}>← Volver al Atelier Diseñadora</Text>
                </TouchableOpacity>

                <View style={s.topActions}>
                    {onOpenCreations ? (
                        <TouchableOpacity style={s.secondaryTopBtn} onPress={onOpenCreations}>
                            <Text style={s.secondaryTopBtnText}>Ir a Creaciones (M03)</Text>
                        </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                        style={s.secondaryTopBtn}
                        onPress={() => {
                            setEditingSupplier(null);
                            setSupplierModalOpen(true);
                        }}
                    >
                        <Text style={s.secondaryTopBtnText}>+ Nuevo Proveedor</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={s.primaryTopBtn}
                        onPress={() => {
                            setEditingMaterial(null);
                            setMaterialModalOpen(true);
                        }}
                    >
                        <Text style={s.primaryTopBtnText}>+ Nuevo Material</Text>
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView
                contentContainerStyle={[s.scrollContent, isMobile && { padding: 14 }]}
                showsVerticalScrollIndicator={true}
            >
                {/* Hero Editorial Obsidian M05 */}
                <View style={s.obsidianHero}>
                    <Text style={s.heroEyebrow}>
                        ✦ MÓDULO 05 · ATELIER DE AUTOR · KATHERINE CARROLL
                    </Text>
                    <Text style={[s.heroTitle, isMobile && { fontSize: 22 }]}>
                        Materiales, Proveedores & Control Textil
                    </Text>
                    <Text style={s.heroSubtitle}>
                        Muestrario editorial de telas e insumos con selector visual de color, directorio de casas textiles, control visual append-only de inventario y TRM oficial en vivo bajo demanda.
                    </Text>

                    <View style={s.kpiGrid}>
                        <View style={[s.kpiBox, isMobile && s.kpiBoxMobile]}>
                            <Text style={[s.kpiValue, isMobile && s.kpiValueMobile]}>
                                {kpiStats.activeCount}
                            </Text>
                            <Text style={s.kpiLabel}>MATERIALES ACTIVOS</Text>
                        </View>
                        <View style={[s.kpiBox, isMobile && s.kpiBoxMobile]}>
                            <Text style={[s.kpiValue, isMobile && s.kpiValueMobile]}>
                                {kpiStats.withStockCount}
                            </Text>
                            <Text style={s.kpiLabel}>CON EXISTENCIA &gt; 0</Text>
                        </View>
                        <View style={[s.kpiBox, isMobile && s.kpiBoxMobile]}>
                            <Text style={[s.kpiValue, isMobile && s.kpiValueMobile]}>
                                {kpiStats.activeSuppliersCount}
                            </Text>
                            <Text style={s.kpiLabel}>PROVEEDORES ACTIVOS</Text>
                        </View>
                        <TouchableOpacity
                            style={[
                                s.kpiBox,
                                isMobile && s.kpiBoxMobile,
                                { borderColor: 'rgba(197, 168, 128, 0.5)' },
                            ]}
                            onPress={() => setActiveTab('trm')}
                        >
                            <Text
                                style={[
                                    s.kpiValue,
                                    {
                                        color: '#E6C999',
                                        fontSize: activeLiveUsdCop ? (isMobile ? 15 : 18) : 13,
                                    },
                                ]}
                            >
                                {activeLiveUsdCop
                                    ? formatCurrencyRateValue(activeLiveUsdCop, 'COP')
                                    : 'Consultar TRM'}
                            </Text>
                            <Text style={s.kpiLabel}>
                                {liveTrm
                                    ? `TRM OFICIAL (${formatShortDateEs(liveTrm.effective_date)})`
                                    : manualUsdCopRate
                                      ? 'TRM GUARDADA USD → COP'
                                      : 'TRM EN VIVO USD → COP'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {actionBannerError ? (
                    <View style={s.errorBox}>
                        <Text style={s.errorText}>{actionBannerError}</Text>
                    </View>
                ) : null}

                {/* Pestañas M05 con contadores */}
                <View style={s.tabsRow}>
                    {(
                        [
                            { id: 'catalog', label: `Catálogo Textil (${kpiStats.activeCount})` },
                            { id: 'suppliers', label: `Proveedores (${kpiStats.activeSuppliersCount})` },
                            { id: 'stock', label: `Bitácora de Stock (${recentAdjustments.length})` },
                            { id: 'trm', label: 'TRM & Divisas en Vivo' },
                        ] as { id: StudioTab; label: string }[]
                    ).map((tab) => {
                        const active = activeTab === tab.id;
                        return (
                            <TouchableOpacity
                                key={tab.id}
                                style={[s.tabBtn, isMobile && s.tabBtnMobile, active && s.tabBtnActive]}
                                onPress={() => setActiveTab(tab.id)}
                            >
                                <Text style={[s.tabBtnText, active && s.tabBtnTextActive]}>
                                    {tab.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {/* ============================================================== */}
                {/* TAB 1: CATÁLOGO TEXTIL EDITORIAL                               */}
                {/* ============================================================== */}
                {activeTab === 'catalog' && (
                    <View>
                        <View style={s.filterCard}>
                            <View style={[s.searchRow, isMobile && { flexDirection: 'column' }]}>
                                <TextInput
                                    style={[s.searchInput, { flex: 1 }]}
                                    placeholder="Buscar por nombre, SKU, color, casa textil o composición..."
                                    placeholderTextColor={colors.textMuted}
                                    value={materialSearch}
                                    onChangeText={setMaterialSearch}
                                />
                                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                                    <TouchableOpacity
                                        style={[s.togglePill, materialWithStockOnly && s.togglePillActive]}
                                        onPress={() => setMaterialWithStockOnly(!materialWithStockOnly)}
                                    >
                                        <Text
                                            style={[
                                                s.togglePillText,
                                                materialWithStockOnly && s.togglePillTextActive,
                                            ]}
                                        >
                                            Solo Stock &gt; 0
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[s.togglePill, hideTestMaterials && s.togglePillActive]}
                                        onPress={() => setHideTestMaterials(!hideTestMaterials)}
                                    >
                                        <Text
                                            style={[
                                                s.togglePillText,
                                                hideTestMaterials && s.togglePillTextActive,
                                            ]}
                                        >
                                            {hideTestMaterials ? '✓ Ocultando Pruebas' : 'Ocultar Pruebas'}
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[s.togglePill, showArchivedMaterials && s.togglePillActive]}
                                        onPress={() => setShowArchivedMaterials(!showArchivedMaterials)}
                                    >
                                        <Text
                                            style={[
                                                s.togglePillText,
                                                showArchivedMaterials && s.togglePillTextActive,
                                            ]}
                                        >
                                            Incluir Archivados
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {selectedSupplierFilterObj ? (
                                <View style={s.activeSupplierBanner}>
                                    <Text style={{ fontSize: 12, color: colors.bronze, fontWeight: '700' }}>
                                        Filtrando por proveedor: {selectedSupplierFilterObj.name}
                                    </Text>
                                    <TouchableOpacity onPress={() => setFilterSupplierId(null)}>
                                        <Text style={{ fontSize: 12, color: colors.atelierBlack, fontWeight: '700' }}>
                                            Limpiar ×
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            ) : null}

                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={s.chipsRow}
                            >
                                <TouchableOpacity
                                    style={[s.chip, materialCategoryFilter === 'all' && s.chipActive]}
                                    onPress={() => setMaterialCategoryFilter('all')}
                                >
                                    <Text
                                        style={[
                                            s.chipText,
                                            materialCategoryFilter === 'all' && s.chipTextActive,
                                        ]}
                                    >
                                        Todas las Categorías
                                    </Text>
                                </TouchableOpacity>
                                {MATERIAL_CATEGORY_OPTIONS.map((cat) => (
                                    <TouchableOpacity
                                        key={cat.id}
                                        style={[
                                            s.chip,
                                            materialCategoryFilter === cat.id && s.chipActive,
                                        ]}
                                        onPress={() => setMaterialCategoryFilter(cat.id)}
                                    >
                                        <Text
                                            style={[
                                                s.chipText,
                                                materialCategoryFilter === cat.id && s.chipTextActive,
                                            ]}
                                        >
                                            {cat.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>

                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={{ gap: 6, paddingTop: 6 }}
                            >
                                <TouchableOpacity
                                    style={[s.chipSub, materialDrapeFilter === 'all' && s.chipSubActive]}
                                    onPress={() => setMaterialDrapeFilter('all')}
                                >
                                    <Text
                                        style={[
                                            s.chipSubText,
                                            materialDrapeFilter === 'all' && s.chipSubTextActive,
                                        ]}
                                    >
                                        Cualquier Caída
                                    </Text>
                                </TouchableOpacity>
                                {MATERIAL_DRAPE_OPTIONS.map((d) => (
                                    <TouchableOpacity
                                        key={d.id}
                                        style={[
                                            s.chipSub,
                                            materialDrapeFilter === d.id && s.chipSubActive,
                                        ]}
                                        onPress={() => setMaterialDrapeFilter(d.id)}
                                    >
                                        <Text
                                            style={[
                                                s.chipSubText,
                                                materialDrapeFilter === d.id && s.chipSubTextActive,
                                            ]}
                                        >
                                            {d.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        </View>

                        {materialsError ? (
                            <View style={s.errorBox}>
                                <Text style={s.errorText}>{materialsError}</Text>
                            </View>
                        ) : null}

                        {materialsLoading ? (
                            <View style={{ padding: 40, alignItems: 'center' }}>
                                <ActivityIndicator size="small" color={colors.champagneGold} />
                                <Text style={{ marginTop: 10, color: colors.textSecondary, fontSize: 13 }}>
                                    Cargando muestrario textil...
                                </Text>
                            </View>
                        ) : displayedMaterials.length === 0 ? (
                            <View style={s.emptyBox}>
                                <Text style={s.emptyTitle}>Sin materiales para los filtros actuales</Text>
                                <Text style={s.emptyText}>
                                    Registra una nueva tela o insumo para el catálogo del atelier, o ajusta los filtros activos.
                                </Text>
                                <TouchableOpacity
                                    style={s.primaryTopBtn}
                                    onPress={() => {
                                        setEditingMaterial(null);
                                        setMaterialModalOpen(true);
                                    }}
                                >
                                    <Text style={s.primaryTopBtnText}>+ Nuevo Material</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={s.flexGrid}>
                                {displayedMaterials.map((mat) => {
                                    const signedImg = mat.storage_path
                                        ? signedUrlMap[mat.storage_path]
                                        : null;
                                    const thumbUri = signedImg || mat.photo_url || null;
                                    const supplierLabel = mat.supplier?.name || mat.supplier_name;
                                    const stockQty = Number(mat.current_stock ?? 0);
                                    const hasHex = isValidHexColor(mat.color_code);
                                    const contrastColor = getSwatchContrastTextColor(mat.color_code);

                                    const copVal = Number(mat.unit_price ?? 0);
                                    const usdVal = Number(mat.unit_price_usd ?? 0);
                                    const approxEquiv =
                                        activeLiveUsdCop && activeLiveUsdCop > 0
                                            ? copVal > 0 && usdVal <= 0
                                                ? `≈ ${formatMaterialMoney(copVal / activeLiveUsdCop, 'USD')} ref.`
                                                : usdVal > 0 && copVal <= 0
                                                  ? `≈ ${formatMaterialMoney(usdVal * activeLiveUsdCop, 'COP')} ref.`
                                                  : null
                                            : null;

                                    return (
                                        <View
                                            key={mat.id}
                                            style={[
                                                s.editorialCard,
                                                { width: threeColCardWidth },
                                                !mat.is_active && { opacity: 0.72, borderStyle: 'dashed' },
                                            ]}
                                        >
                                            {/* Cabecera Visual a Sangre */}
                                            <TouchableOpacity
                                                activeOpacity={thumbUri ? 0.85 : 1}
                                                disabled={!thumbUri}
                                                onPress={() => {
                                                    if (thumbUri) {
                                                        setLightboxItem({
                                                            material: mat,
                                                            imageUri: thumbUri,
                                                        });
                                                    }
                                                }}
                                                style={[
                                                    s.swatchCover,
                                                    !thumbUri && {
                                                        backgroundColor: hasHex
                                                            ? mat.color_code!.trim()
                                                            : '#EFE8DC',
                                                    },
                                                ]}
                                            >
                                                {thumbUri ? (
                                                    <Image
                                                        source={{ uri: thumbUri }}
                                                        style={{ width: '100%', height: '100%' }}
                                                        resizeMode="cover"
                                                    />
                                                ) : (
                                                    <View style={{ alignItems: 'center', padding: 12 }}>
                                                        <Text
                                                            style={{
                                                                fontFamily: 'serif',
                                                                fontSize: 22,
                                                                fontWeight: '700',
                                                                color: hasHex ? contrastColor : '#8A6A4A',
                                                            }}
                                                        >
                                                            {hasHex ? mat.color_code!.toUpperCase() : '✦'}
                                                        </Text>
                                                        {mat.color_name ? (
                                                            <Text
                                                                style={{
                                                                    fontSize: 11,
                                                                    fontWeight: '600',
                                                                    color: hasHex
                                                                        ? contrastColor
                                                                        : colors.textSecondary,
                                                                    marginTop: 2,
                                                                }}
                                                            >
                                                                {mat.color_name}
                                                            </Text>
                                                        ) : null}
                                                    </View>
                                                )}

                                                {/* Badges superiores sobre la muestra */}
                                                <View style={s.coverTopRow}>
                                                    <View style={s.coverDarkBadge}>
                                                        <Text style={s.coverDarkBadgeText}>
                                                            {MATERIAL_CATEGORY_LABELS[mat.category]}
                                                        </Text>
                                                    </View>
                                                    <View
                                                        style={[
                                                            s.stockStatusBadge,
                                                            {
                                                                backgroundColor:
                                                                    stockQty > 0
                                                                        ? 'rgba(37, 92, 55, 0.92)'
                                                                        : 'rgba(23, 20, 17, 0.82)',
                                                            },
                                                        ]}
                                                    >
                                                        <Text style={s.stockStatusBadgeText}>
                                                            {stockQty > 0
                                                                ? `● ${stockQty} ${mat.unit}`
                                                                : `○ 0 ${mat.unit}`}
                                                        </Text>
                                                    </View>
                                                </View>

                                                {/* Badges inferiores sobre la muestra */}
                                                <View style={s.coverBottomRow}>
                                                    {mat.drape_profile ? (
                                                        <View style={s.coverLightBadge}>
                                                            <Text style={s.coverLightBadgeText}>
                                                                {MATERIAL_DRAPE_LABELS[mat.drape_profile]}
                                                            </Text>
                                                        </View>
                                                    ) : (
                                                        <View />
                                                    )}
                                                    {thumbUri ? (
                                                        <View style={s.coverDarkBadge}>
                                                            <Text style={s.coverDarkBadgeText}>🔍 Ampliar</Text>
                                                        </View>
                                                    ) : null}
                                                </View>
                                            </TouchableOpacity>

                                            {/* Cuerpo de la tarjeta */}
                                            <View style={{ padding: 15, flex: 1, justifyContent: 'space-between' }}>
                                                <View>
                                                    {!mat.is_active ? (
                                                        <View style={[s.badgeMuted, { alignSelf: 'flex-start', marginBottom: 6 }]}>
                                                            <Text style={s.badgeMutedText}>ARCHIVADO</Text>
                                                        </View>
                                                    ) : null}

                                                    <Text style={s.itemTitle}>{mat.name}</Text>

                                                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                                                        {hasHex ? (
                                                            <View
                                                                style={{
                                                                    width: 12,
                                                                    height: 12,
                                                                    borderRadius: 6,
                                                                    backgroundColor: mat.color_code!,
                                                                    borderWidth: 1,
                                                                    borderColor: 'rgba(23,20,17,0.25)',
                                                                }}
                                                            />
                                                        ) : null}
                                                        <Text style={s.itemMeta}>
                                                            {mat.sku_code ? `SKU ${mat.sku_code} · ` : ''}
                                                            {mat.composition || 'Alta costura'}
                                                            {mat.color_name ? ` · ${mat.color_name}` : ''}
                                                        </Text>
                                                    </View>

                                                    {supplierLabel ? (
                                                        <Text style={[s.itemMeta, { color: colors.bronze, fontWeight: '600' }]}>
                                                            Casa textil: {supplierLabel}
                                                            {mat.supplier_ref ? ` (${mat.supplier_ref})` : ''}
                                                        </Text>
                                                    ) : null}

                                                    {/* Banda de precios y mínimo */}
                                                    <View style={s.itemSpecStrip}>
                                                        <View style={{ flex: 1 }}>
                                                            <Text style={s.specLabel}>TARIFA UNITARIA ({mat.unit})</Text>
                                                            {copVal > 0 || usdVal <= 0 ? (
                                                                <Text style={s.specValue}>
                                                                    {formatMaterialMoney(copVal, 'COP')} / {mat.unit}
                                                                </Text>
                                                            ) : null}
                                                            {usdVal > 0 ? (
                                                                <Text style={copVal > 0 ? s.specSubValue : s.specValue}>
                                                                    {formatMaterialMoney(usdVal, 'USD')} / {mat.unit}
                                                                </Text>
                                                            ) : null}
                                                            {approxEquiv ? (
                                                                <Text style={{ fontSize: 10, color: colors.bronze, marginTop: 2 }}>
                                                                    {approxEquiv}
                                                                </Text>
                                                            ) : null}
                                                        </View>
                                                        <View style={{ alignItems: 'flex-end' }}>
                                                            <Text style={s.specLabel}>MÍN. COMPRA</Text>
                                                            <Text style={s.specValue}>
                                                                {mat.min_purchase_unit} {mat.unit}
                                                            </Text>
                                                        </View>
                                                    </View>

                                                    {mat.width_cm || mat.weight_gsm || mat.care_instructions ? (
                                                        <Text style={s.itemSubNote}>
                                                            {[
                                                                mat.width_cm ? `Ancho ${mat.width_cm} cm` : null,
                                                                mat.weight_gsm ? `${mat.weight_gsm} gr/m²` : null,
                                                                mat.care_instructions ? `Cuidados: ${mat.care_instructions}` : null,
                                                            ]
                                                                .filter(Boolean)
                                                                .join(' · ')}
                                                        </Text>
                                                    ) : null}

                                                    {mat.tags && mat.tags.length > 0 ? (
                                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                                                            {mat.tags.map((t) => (
                                                                <View key={t} style={s.tagPill}>
                                                                    <Text style={s.tagPillText}>#{t}</Text>
                                                                </View>
                                                            ))}
                                                        </View>
                                                    ) : null}
                                                </View>

                                                <View style={s.cardActionsRow}>
                                                    <TouchableOpacity
                                                        style={s.cardActionBtn}
                                                        onPress={() => {
                                                            setEditingMaterial(mat);
                                                            setMaterialModalOpen(true);
                                                        }}
                                                    >
                                                        <Text style={s.cardActionBtnText}>Editar</Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        style={[s.cardActionBtn, s.cardActionGold]}
                                                        onPress={() => {
                                                            setStockTargetMaterial(mat);
                                                            setStockModalOpen(true);
                                                        }}
                                                    >
                                                        <Text style={[s.cardActionBtnText, { color: colors.atelierBlack }]}>
                                                            Stock / Bitácora
                                                        </Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        style={s.cardActionBtn}
                                                        onPress={() => handleToggleMaterialArchive(mat)}
                                                    >
                                                        <Text style={s.cardActionBtnText}>
                                                            {mat.is_active ? 'Archivar' : 'Reactivar'}
                                                        </Text>
                                                    </TouchableOpacity>
                                                </View>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </View>
                )}

                {/* ============================================================== */}
                {/* TAB 2: PROVEEDORES                                             */}
                {/* ============================================================== */}
                {activeTab === 'suppliers' && (
                    <View>
                        <View style={s.filterCard}>
                            <View style={[s.searchRow, isMobile && { flexDirection: 'column' }]}>
                                <TextInput
                                    style={[s.searchInput, { flex: 1 }]}
                                    placeholder="Buscar por nombre, razón social, código, ciudad o contacto..."
                                    placeholderTextColor={colors.textMuted}
                                    value={supplierSearch}
                                    onChangeText={setSupplierSearch}
                                />
                                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                                    <TouchableOpacity
                                        style={[s.togglePill, onlyPreferredSuppliers && s.togglePillActive]}
                                        onPress={() => setOnlyPreferredSuppliers(!onlyPreferredSuppliers)}
                                    >
                                        <Text
                                            style={[
                                                s.togglePillText,
                                                onlyPreferredSuppliers && s.togglePillTextActive,
                                            ]}
                                        >
                                            ★ Solo Preferidos
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[s.togglePill, showArchivedSuppliers && s.togglePillActive]}
                                        onPress={() => setShowArchivedSuppliers(!showArchivedSuppliers)}
                                    >
                                        <Text
                                            style={[
                                                s.togglePillText,
                                                showArchivedSuppliers && s.togglePillTextActive,
                                            ]}
                                        >
                                            Incluir Archivados
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={s.chipsRow}
                            >
                                <TouchableOpacity
                                    style={[s.chip, supplierTypeFilter === 'all' && s.chipActive]}
                                    onPress={() => setSupplierTypeFilter('all')}
                                >
                                    <Text
                                        style={[
                                            s.chipText,
                                            supplierTypeFilter === 'all' && s.chipTextActive,
                                        ]}
                                    >
                                        Todos los Tipos
                                    </Text>
                                </TouchableOpacity>
                                {SUPPLIER_TYPE_OPTIONS.map((opt) => (
                                    <TouchableOpacity
                                        key={opt.id}
                                        style={[
                                            s.chip,
                                            supplierTypeFilter === opt.id && s.chipActive,
                                        ]}
                                        onPress={() => setSupplierTypeFilter(opt.id)}
                                    >
                                        <Text
                                            style={[
                                                s.chipText,
                                                supplierTypeFilter === opt.id && s.chipTextActive,
                                            ]}
                                        >
                                            {opt.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>

                            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', paddingTop: 6 }}>
                                {(['all', 'COP', 'USD', 'EUR'] as const).map((curr) => (
                                    <TouchableOpacity
                                        key={curr}
                                        style={[
                                            s.chipSub,
                                            supplierCurrencyFilter === curr && s.chipSubActive,
                                        ]}
                                        onPress={() => setSupplierCurrencyFilter(curr)}
                                    >
                                        <Text
                                            style={[
                                                s.chipSubText,
                                                supplierCurrencyFilter === curr && s.chipSubTextActive,
                                            ]}
                                        >
                                            {curr === 'all' ? 'Todas las Monedas' : curr}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>

                        {suppliersError ? (
                            <View style={s.errorBox}>
                                <Text style={s.errorText}>{suppliersError}</Text>
                            </View>
                        ) : null}

                        {suppliersLoading ? (
                            <View style={{ padding: 40, alignItems: 'center' }}>
                                <ActivityIndicator size="small" color={colors.champagneGold} />
                            </View>
                        ) : suppliers.length === 0 ? (
                            <View style={s.emptyBox}>
                                <Text style={s.emptyTitle}>Sin proveedores registrados</Text>
                                <Text style={s.emptyText}>
                                    Registra tus casas textiles, mercerías y talleres de bordado para vincularlos al catálogo de materiales.
                                </Text>
                                <TouchableOpacity
                                    style={s.primaryTopBtn}
                                    onPress={() => {
                                        setEditingSupplier(null);
                                        setSupplierModalOpen(true);
                                    }}
                                >
                                    <Text style={s.primaryTopBtnText}>+ Nuevo Proveedor</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={s.flexGrid}>
                                {suppliers.map((sup) => {
                                    const signedLogo = sup.storage_path
                                        ? signedUrlMap[sup.storage_path]
                                        : null;
                                    const matCount = supplierMaterialCounts.get(sup.id) || 0;
                                    const whatsappClean = (sup.whatsapp || '').replace(/[^0-9]/g, '');

                                    return (
                                        <View
                                            key={sup.id}
                                            style={[
                                                s.itemCard,
                                                { width: twoColCardWidth, justifyContent: 'space-between' },
                                                !sup.is_active && { opacity: 0.72, borderStyle: 'dashed' },
                                            ]}
                                        >
                                            <View>
                                                <View style={{ flexDirection: 'row', gap: 12 }}>
                                                    <View style={[s.thumbBox, { backgroundColor: colors.atelierBlack }]}>
                                                        {signedLogo ? (
                                                            <Image
                                                                source={{ uri: signedLogo }}
                                                                style={{ width: '100%', height: '100%' }}
                                                                resizeMode="cover"
                                                            />
                                                        ) : (
                                                            <Text style={{ fontFamily: 'serif', fontSize: 22, color: '#C5A880', fontWeight: '700' }}>
                                                                {sup.name.charAt(0).toUpperCase()}
                                                            </Text>
                                                        )}
                                                    </View>

                                                    <View style={{ flex: 1 }}>
                                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                                                            <View style={s.badgeGold}>
                                                                <Text style={s.badgeGoldText}>
                                                                    {SUPPLIER_TYPE_LABELS[sup.supplier_type]}
                                                                </Text>
                                                            </View>
                                                            <View style={s.badgeNeutral}>
                                                                <Text style={s.badgeNeutralText}>
                                                                    {sup.default_currency}
                                                                </Text>
                                                            </View>
                                                            {sup.is_preferred ? (
                                                                <View style={s.badgeSuccess}>
                                                                    <Text style={s.badgeSuccessText}>★ PREFERIDO</Text>
                                                                </View>
                                                            ) : null}
                                                            {!sup.is_active ? (
                                                                <View style={s.badgeMuted}>
                                                                    <Text style={s.badgeMutedText}>ARCHIVADO</Text>
                                                                </View>
                                                            ) : null}
                                                        </View>

                                                        <Text style={s.itemTitle}>{sup.name}</Text>
                                                        <Text style={s.itemMeta}>
                                                            {sup.code ? `Cód: ${sup.code} · ` : ''}
                                                            {[sup.city, sup.country].filter(Boolean).join(', ') || 'Ubicación sin especificar'}
                                                        </Text>
                                                        {sup.contact_name ? (
                                                            <Text style={s.itemMeta}>
                                                                Asesor: {sup.contact_name}
                                                                {sup.whatsapp || sup.phone ? ` · ${sup.whatsapp || sup.phone}` : ''}
                                                            </Text>
                                                        ) : null}
                                                    </View>
                                                </View>

                                                {/* Accesos directos de contacto */}
                                                {whatsappClean || sup.email || sup.website ? (
                                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                                                        {whatsappClean ? (
                                                            <TouchableOpacity
                                                                style={s.contactChip}
                                                                onPress={() => openExternalLink(`https://wa.me/${whatsappClean}`)}
                                                            >
                                                                <Text style={s.contactChipText}>WhatsApp ↗</Text>
                                                            </TouchableOpacity>
                                                        ) : null}
                                                        {sup.email ? (
                                                            <TouchableOpacity
                                                                style={s.contactChip}
                                                                onPress={() => openExternalLink(`mailto:${sup.email}`)}
                                                            >
                                                                <Text style={s.contactChipText}>✉ {sup.email}</Text>
                                                            </TouchableOpacity>
                                                        ) : null}
                                                        {sup.website ? (
                                                            <TouchableOpacity
                                                                style={s.contactChip}
                                                                onPress={() =>
                                                                    openExternalLink(
                                                                        /^https?:\/\//i.test(sup.website!)
                                                                            ? sup.website!
                                                                            : `https://${sup.website}`
                                                                    )
                                                                }
                                                            >
                                                                <Text style={s.contactChipText}>🌐 Web ↗</Text>
                                                            </TouchableOpacity>
                                                        ) : null}
                                                    </View>
                                                ) : null}

                                                {(sup.lead_time_days !== null && sup.lead_time_days !== undefined) ||
                                                sup.min_order_policy ||
                                                sup.payment_terms ? (
                                                    <View style={s.itemSpecStrip}>
                                                        <View style={{ flex: 1 }}>
                                                            {sup.lead_time_days !== null && sup.lead_time_days !== undefined ? (
                                                                <Text style={s.specSubValue}>
                                                                    ⏱ Tiempo entrega: {sup.lead_time_days} días
                                                                </Text>
                                                            ) : null}
                                                            {sup.min_order_policy ? (
                                                                <Text style={s.specSubValue}>
                                                                    📏 Mínimos: {sup.min_order_policy}
                                                                </Text>
                                                            ) : null}
                                                            {sup.payment_terms ? (
                                                                <Text style={s.specSubValue}>
                                                                    💳 Pago: {sup.payment_terms}
                                                                </Text>
                                                            ) : null}
                                                        </View>
                                                    </View>
                                                ) : null}

                                                {sup.specialty_tags && sup.specialty_tags.length > 0 ? (
                                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                                                        {sup.specialty_tags.map((t) => (
                                                            <View key={t} style={s.tagPill}>
                                                                <Text style={s.tagPillText}>{t}</Text>
                                                            </View>
                                                        ))}
                                                    </View>
                                                ) : null}
                                            </View>

                                            <View style={s.cardActionsRow}>
                                                <TouchableOpacity
                                                    style={s.cardActionBtn}
                                                    onPress={() => {
                                                        setEditingSupplier(sup);
                                                        setSupplierModalOpen(true);
                                                    }}
                                                >
                                                    <Text style={s.cardActionBtnText}>Editar</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={[s.cardActionBtn, s.cardActionGold]}
                                                    onPress={() => {
                                                        setFilterSupplierId(sup.id);
                                                        setActiveTab('catalog');
                                                    }}
                                                >
                                                    <Text style={[s.cardActionBtnText, { color: colors.atelierBlack }]}>
                                                        Ver Materiales ({matCount})
                                                    </Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={s.cardActionBtn}
                                                    onPress={() => handleToggleSupplierArchive(sup)}
                                                >
                                                    <Text style={s.cardActionBtnText}>
                                                        {sup.is_active ? 'Archivar' : 'Reactivar'}
                                                    </Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </View>
                )}

                {/* ============================================================== */}
                {/* TAB 3: BITÁCORA APPEND-ONLY DE STOCK (ALTAMENTE VISUAL)        */}
                {/* ============================================================== */}
                {activeTab === 'stock' && (
                    <View style={{ gap: 16 }}>
                        {/* Mini KPIs Visuales de Inventario */}
                        <View style={s.stockKpiRow}>
                            <View style={s.stockKpiCard}>
                                <Text style={s.stockKpiLabel}>CON EXISTENCIA</Text>
                                <Text style={[s.stockKpiValue, { color: colors.success }]}>
                                    {stockTabStats.inStock}
                                </Text>
                                <Text style={s.stockKpiSub}>Telas e insumos disponibles</Text>
                            </View>
                            <View style={s.stockKpiCard}>
                                <Text style={s.stockKpiLabel}>SIN STOCK (0)</Text>
                                <Text style={s.stockKpiValue}>{stockTabStats.outOfStock}</Text>
                                <Text style={s.stockKpiSub}>Requieren reposición o arqueo</Text>
                            </View>
                            <View style={s.stockKpiCard}>
                                <Text style={s.stockKpiLabel}>INGRESOS RECIENTES</Text>
                                <Text style={[s.stockKpiValue, { color: colors.bronze }]}>
                                    +{stockTabStats.entries}
                                </Text>
                                <Text style={s.stockKpiSub}>Compras, cargas y sobrantes</Text>
                            </View>
                            <View style={s.stockKpiCard}>
                                <Text style={s.stockKpiLabel}>SALIDAS TALLER</Text>
                                <Text style={[s.stockKpiValue, { color: colors.error }]}>
                                    {stockTabStats.outs}
                                </Text>
                                <Text style={s.stockKpiSub}>Cortes y entregas verificadas</Text>
                            </View>
                        </View>

                        {/* Grilla Visual de Inventario por Material (sin recortes horizontales) */}
                        <View style={s.sectionCard}>
                            <View style={{ flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', gap: 10 }}>
                                <View style={{ flex: 1 }}>
                                    <Text style={s.sectionCardTitle}>
                                        Inventario Visual por Material (Bitácora Append-Only)
                                    </Text>
                                    <Text style={s.sectionCardSub}>
                                        Selecciona cualquier material para simular y registrar compras, salidas de taller o conteos físicos inmutables.
                                    </Text>
                                </View>
                            </View>

                            {/* Filtros y buscador del inventario visual */}
                            <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 10, marginTop: 12, marginBottom: 14 }}>
                                <TextInput
                                    style={[s.searchInput, { flex: 1 }]}
                                    placeholder="Filtrar material por nombre, SKU o color..."
                                    placeholderTextColor={colors.textMuted}
                                    value={stockSearch}
                                    onChangeText={setStockSearch}
                                />
                                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                                    {(
                                        [
                                            { id: 'all', label: `Todos (${allActiveMaterials.length})` },
                                            { id: 'in_stock', label: `Con Stock (${stockTabStats.inStock})` },
                                            { id: 'empty', label: `Sin Stock (${stockTabStats.outOfStock})` },
                                        ] as { id: StockGridFilter; label: string }[]
                                    ).map((f) => (
                                        <TouchableOpacity
                                            key={f.id}
                                            style={[
                                                s.togglePill,
                                                stockGridFilter === f.id && s.togglePillActive,
                                            ]}
                                            onPress={() => setStockGridFilter(f.id)}
                                        >
                                            <Text
                                                style={[
                                                    s.togglePillText,
                                                    stockGridFilter === f.id && s.togglePillTextActive,
                                                ]}
                                            >
                                                {f.label}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>

                            {filteredStockMaterials.length === 0 ? (
                                <View style={s.emptyBox}>
                                    <Text style={s.emptyTitle}>Sin materiales coincidentes</Text>
                                    <Text style={s.emptyText}>
                                        Ajusta el filtro o registra primero un material en el Catálogo Textil.
                                    </Text>
                                </View>
                            ) : (
                                <View style={s.flexGrid}>
                                    {filteredStockMaterials.map((mat) => {
                                        const stockVal = Number(mat.current_stock ?? 0);
                                        const pct = Math.min(
                                            100,
                                            Math.max(stockVal > 0 ? 8 : 0, Math.round((stockVal / stockTabStats.maxStock) * 100))
                                        );
                                        const signedImg = mat.storage_path
                                            ? signedUrlMap[mat.storage_path]
                                            : null;
                                        const thumbUri = signedImg || mat.photo_url || null;
                                        const hasHex = isValidHexColor(mat.color_code);

                                        return (
                                            <View
                                                key={mat.id}
                                                style={[s.stockMaterialCard, { width: threeColCardWidth }]}
                                            >
                                                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                                                    <View
                                                        style={[
                                                            s.stockThumb,
                                                            !thumbUri && hasHex && {
                                                                backgroundColor: mat.color_code!.trim(),
                                                            },
                                                        ]}
                                                    >
                                                        {thumbUri ? (
                                                            <Image
                                                                source={{ uri: thumbUri }}
                                                                style={{ width: '100%', height: '100%' }}
                                                                resizeMode="cover"
                                                            />
                                                        ) : (
                                                            <Text
                                                                style={{
                                                                    fontSize: 16,
                                                                    color: getSwatchContrastTextColor(mat.color_code),
                                                                }}
                                                            >
                                                                ✦
                                                            </Text>
                                                        )}
                                                    </View>

                                                    <View style={{ flex: 1 }}>
                                                        <Text style={s.stockCardTitle} numberOfLines={2}>
                                                            {mat.name}
                                                        </Text>
                                                        <Text style={s.stockCardMeta} numberOfLines={1}>
                                                            {mat.sku_code ? `${mat.sku_code} · ` : ''}
                                                            {MATERIAL_CATEGORY_LABELS[mat.category]}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <View style={{ marginTop: 10 }}>
                                                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                                        <Text style={{ fontSize: 11, fontWeight: '700', color: stockVal > 0 ? colors.success : colors.textMuted }}>
                                                            {stockVal > 0 ? `● Disponible: ${stockVal} ${mat.unit}` : `○ Sin existencia (0 ${mat.unit})`}
                                                        </Text>
                                                        <Text style={{ fontSize: 10, color: colors.textMuted }}>
                                                            Mín: {mat.min_purchase_unit} {mat.unit}
                                                        </Text>
                                                    </View>
                                                    <View style={s.stockBarTrack}>
                                                        <View
                                                            style={[
                                                                s.stockBarFill,
                                                                {
                                                                    width: `${pct}%`,
                                                                    backgroundColor: stockVal > 0 ? '#255C37' : '#D6CBB8',
                                                                },
                                                            ]}
                                                        />
                                                    </View>
                                                </View>

                                                <TouchableOpacity
                                                    style={s.adjustStockBtn}
                                                    onPress={() => {
                                                        setStockTargetMaterial(mat);
                                                        setStockModalOpen(true);
                                                    }}
                                                >
                                                    <Text style={s.adjustStockBtnText}>± Ajustar Stock / Ver Kardex</Text>
                                                </TouchableOpacity>
                                            </View>
                                        );
                                    })}
                                </View>
                            )}
                        </View>

                        {/* Timeline Visual Cronológico Global */}
                        <View style={s.sectionCard}>
                            <View style={{ flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', gap: 10 }}>
                                <View>
                                    <Text style={s.sectionCardTitle}>
                                        Timeline de Movimientos de Inventario ({filteredAdjustments.length})
                                    </Text>
                                    <Text style={s.sectionCardSub}>
                                        Registro cronológico inmutable (sin edición ni eliminación permitidas).
                                    </Text>
                                </View>

                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                    {(
                                        [
                                            { id: 'all', label: 'Todos' },
                                            { id: 'entries', label: 'Ingresos / Compras' },
                                            { id: 'outs', label: 'Salidas Taller' },
                                            { id: 'counts', label: 'Arqueos' },
                                        ] as { id: LedgerTypeFilter; label: string }[]
                                    ).map((lf) => (
                                        <TouchableOpacity
                                            key={lf.id}
                                            style={[
                                                s.togglePill,
                                                ledgerFilter === lf.id && s.togglePillActive,
                                            ]}
                                            onPress={() => setLedgerFilter(lf.id)}
                                        >
                                            <Text
                                                style={[
                                                    s.togglePillText,
                                                    ledgerFilter === lf.id && s.togglePillTextActive,
                                                ]}
                                            >
                                                {lf.label}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>

                            {adjustmentsError ? (
                                <View style={[s.errorBox, { marginTop: 10 }]}>
                                    <Text style={s.errorText}>{adjustmentsError}</Text>
                                </View>
                            ) : null}

                            {adjustmentsLoading ? (
                                <View style={{ padding: 24, alignItems: 'center' }}>
                                    <ActivityIndicator size="small" color={colors.champagneGold} />
                                </View>
                            ) : filteredAdjustments.length === 0 ? (
                                <View style={[s.emptyBox, { marginTop: 12 }]}>
                                    <Text style={s.emptyTitle}>Sin movimientos para mostrar</Text>
                                    <Text style={s.emptyText}>
                                        Selecciona un material arriba y pulsa &ldquo;± Ajustar Stock&rdquo; para registrar compras, salidas o arqueos físicos.
                                    </Text>
                                </View>
                            ) : (
                                <View style={{ marginTop: 14, gap: 10 }}>
                                    {filteredAdjustments.map((adj) => {
                                        const isPositive = adj.quantity_delta >= 0;
                                        const badge = LEDGER_TYPE_BADGE[adj.adjustment_type];
                                        const linkedMat = materialsById.get(adj.material_id);
                                        const signedImg = linkedMat?.storage_path
                                            ? signedUrlMap[linkedMat.storage_path]
                                            : null;
                                        const thumbUri = signedImg || linkedMat?.photo_url || null;
                                        const hasHex = isValidHexColor(linkedMat?.color_code);

                                        return (
                                            <View
                                                key={adj.id}
                                                style={[
                                                    s.timelineGlobalCard,
                                                    { borderLeftColor: badge.border },
                                                ]}
                                            >
                                                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', flex: 1 }}>
                                                    <View
                                                        style={[
                                                            s.stockThumb,
                                                            !thumbUri && hasHex && {
                                                                backgroundColor: linkedMat!.color_code!.trim(),
                                                            },
                                                        ]}
                                                    >
                                                        {thumbUri ? (
                                                            <Image
                                                                source={{ uri: thumbUri }}
                                                                style={{ width: '100%', height: '100%' }}
                                                                resizeMode="cover"
                                                            />
                                                        ) : (
                                                            <Text
                                                                style={{
                                                                    fontSize: 15,
                                                                    color: getSwatchContrastTextColor(linkedMat?.color_code),
                                                                }}
                                                            >
                                                                ✦
                                                            </Text>
                                                        )}
                                                    </View>

                                                    <View style={{ flex: 1 }}>
                                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 3 }}>
                                                            <View style={{ backgroundColor: badge.bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
                                                                <Text style={{ fontSize: 10, fontWeight: '700', color: badge.fg }}>
                                                                    {badge.short}
                                                                </Text>
                                                            </View>
                                                            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.atelierBlack }}>
                                                                {adj.material_name_snapshot || linkedMat?.name || 'Material'}
                                                            </Text>
                                                        </View>
                                                        <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                                                            {STOCK_ADJUSTMENT_TYPE_LABELS[adj.adjustment_type]} · Existencia:{' '}
                                                            {adj.previous_stock ?? '—'} →{' '}
                                                            <Text style={{ fontWeight: '700', color: colors.atelierBlack }}>
                                                                {adj.new_stock ?? '—'} {adj.unit_snapshot || ''}
                                                            </Text>
                                                            {adj.reference_code ? ` · Ref: ${adj.reference_code}` : ''}
                                                        </Text>
                                                        {adj.notes ? (
                                                            <Text style={{ fontSize: 11, color: '#4A3E31', marginTop: 2 }}>
                                                                {adj.notes}
                                                            </Text>
                                                        ) : null}
                                                    </View>
                                                </View>

                                                <View style={{ alignItems: 'flex-end' }}>
                                                    <Text
                                                        style={{
                                                            fontSize: 16,
                                                            fontWeight: '800',
                                                            color: isPositive ? colors.success : colors.error,
                                                        }}
                                                    >
                                                        {isPositive ? `+${adj.quantity_delta}` : adj.quantity_delta}{' '}
                                                        {adj.unit_snapshot || ''}
                                                    </Text>
                                                    <Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 2 }}>
                                                        {formatShortDateEs(adj.created_at)}
                                                    </Text>
                                                </View>
                                            </View>
                                        );
                                    })}
                                </View>
                            )}
                        </View>
                    </View>
                )}

                {/* ============================================================== */}
                {/* TAB 4: TRM AUTOMÁTICA EN VIVO & DIVISAS                        */}
                {/* ============================================================== */}
                {activeTab === 'trm' && (
                    <ManualTrmPanel
                        initialLiveTrm={liveTrm}
                        onLiveTrmLoaded={setLiveTrm}
                        onRatesChanged={setActiveRates}
                    />
                )}
            </ScrollView>

            {/* Lightbox de muestra textil */}
            <Modal
                visible={lightboxItem !== null}
                transparent
                animationType="fade"
                onRequestClose={() => setLightboxItem(null)}
            >
                <View style={s.lightboxBackdrop}>
                    <View style={s.lightboxCard}>
                        <View style={s.lightboxHeader}>
                            <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 10, fontWeight: '700', color: '#C5A880', letterSpacing: 1 }}>
                                    MUESTRA TEXTIL · {lightboxItem ? MATERIAL_CATEGORY_LABELS[lightboxItem.material.category].toUpperCase() : ''}
                                </Text>
                                <Text style={{ fontFamily: 'serif', fontSize: 18, fontWeight: '700', color: '#F8F2E9', marginTop: 2 }}>
                                    {lightboxItem?.material.name}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={s.lightboxCloseBtn}
                                onPress={() => setLightboxItem(null)}
                            >
                                <Text style={{ color: '#F8F2E9', fontWeight: '700' }}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        {lightboxItem ? (
                            <View style={{ padding: 16, gap: 12 }}>
                                <View style={s.lightboxImageWrap}>
                                    <Image
                                        source={{ uri: lightboxItem.imageUri }}
                                        style={{ width: '100%', height: '100%' }}
                                        resizeMode="contain"
                                    />
                                </View>
                                <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                                    {[
                                        lightboxItem.material.sku_code ? `SKU ${lightboxItem.material.sku_code}` : null,
                                        lightboxItem.material.composition,
                                        lightboxItem.material.color_name,
                                        lightboxItem.material.color_code,
                                        lightboxItem.material.width_cm ? `Ancho ${lightboxItem.material.width_cm} cm` : null,
                                        lightboxItem.material.weight_gsm ? `${lightboxItem.material.weight_gsm} gr/m²` : null,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </Text>
                                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                                    <TouchableOpacity
                                        style={s.secondaryTopBtn}
                                        onPress={() => {
                                            const target = lightboxItem.material;
                                            setLightboxItem(null);
                                            setEditingMaterial(target);
                                            setMaterialModalOpen(true);
                                        }}
                                    >
                                        <Text style={s.secondaryTopBtnText}>Editar Ficha</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={s.primaryTopBtn}
                                        onPress={() => {
                                            const target = lightboxItem.material;
                                            setLightboxItem(null);
                                            setStockTargetMaterial(target);
                                            setStockModalOpen(true);
                                        }}
                                    >
                                        <Text style={s.primaryTopBtnText}>Ajustar Stock</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ) : null}
                    </View>
                </View>
            </Modal>

            {/* Modales operativos */}
            <MaterialFormModal
                visible={materialModalOpen}
                initialMaterial={editingMaterial}
                suppliers={allSuppliersForPickers}
                onClose={() => {
                    setMaterialModalOpen(false);
                    setEditingMaterial(null);
                }}
                onSaved={() => {
                    loadMaterialsData();
                }}
            />

            <SupplierFormModal
                visible={supplierModalOpen}
                initialSupplier={editingSupplier}
                onClose={() => {
                    setSupplierModalOpen(false);
                    setEditingSupplier(null);
                }}
                onSaved={() => {
                    loadSuppliersData();
                }}
            />

            <StockAdjustmentModal
                visible={stockModalOpen}
                material={stockTargetMaterial}
                suppliers={allSuppliersForPickers}
                onClose={() => {
                    setStockModalOpen(false);
                    setStockTargetMaterial(null);
                }}
                onAdjusted={() => {
                    loadMaterialsData();
                    loadStockAndRates();
                }}
            />

            {/* Confirmación explícita antes de archivar material o proveedor */}
            <Modal
                visible={pendingArchiveTarget !== null}
                transparent
                animationType="fade"
                onRequestClose={() => {
                    if (!archivingConfirming) setPendingArchiveTarget(null);
                }}
            >
                <View style={s.confirmBackdrop}>
                    <View style={s.confirmCard}>
                        <Text style={s.confirmTitle}>
                            {pendingArchiveTarget?.kind === 'material'
                                ? '¿Archivar material del catálogo?'
                                : '¿Archivar proveedor del directorio?'}
                        </Text>
                        <Text style={s.confirmBody}>
                            Se archivará &ldquo;{pendingArchiveTarget?.item.name}&rdquo;. Dejará de aparecer en las búsquedas activas, aunque podrás reactivarlo activando el filtro &ldquo;Incluir Archivados&rdquo; sin perder su trazabilidad histórica.
                        </Text>
                        <View style={s.confirmActions}>
                            <TouchableOpacity
                                style={s.confirmCancelBtn}
                                disabled={archivingConfirming}
                                onPress={() => setPendingArchiveTarget(null)}
                            >
                                <Text style={s.confirmCancelText}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[s.confirmPrimaryBtn, archivingConfirming && { opacity: 0.65 }]}
                                disabled={archivingConfirming}
                                onPress={handleConfirmArchive}
                            >
                                <Text style={s.confirmPrimaryText}>
                                    {archivingConfirming ? 'Archivando...' : 'Sí, archivar'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
};

const s = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: colors.background,
    },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        paddingVertical: 14,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        flexWrap: 'wrap',
        gap: 10,
    },
    backBtn: {
        paddingVertical: 6,
    },
    backBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    topActions: {
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        flexWrap: 'wrap',
    },
    secondaryTopBtn: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
    },
    secondaryTopBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    primaryTopBtn: {
        backgroundColor: colors.champagneGold,
        paddingHorizontal: 16,
        paddingVertical: 9,
        borderRadius: 8,
    },
    primaryTopBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    scrollContent: {
        padding: 24,
        paddingBottom: 56,
        maxWidth: 1340,
        width: '100%',
        alignSelf: 'center',
        gap: 18,
    },
    obsidianHero: {
        backgroundColor: '#171411',
        borderRadius: 18,
        padding: 22,
        borderWidth: 1,
        borderColor: 'rgba(167, 131, 80, 0.45)',
    },
    heroEyebrow: {
        fontSize: 11,
        fontWeight: '700',
        color: '#C5A880',
        letterSpacing: 1.3,
        marginBottom: 6,
    },
    heroTitle: {
        fontFamily: 'serif',
        fontSize: 27,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    heroSubtitle: {
        fontSize: 13,
        color: '#C9BEB0',
        marginTop: 6,
        lineHeight: 20,
        maxWidth: 880,
    },
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 18,
    },
    kpiBox: {
        flex: 1,
        minWidth: 155,
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.12)',
        borderRadius: 12,
        padding: 13,
    },
    kpiBoxMobile: {
        minWidth: '47%',
    },
    kpiValue: {
        fontFamily: 'serif',
        fontSize: 22,
        fontWeight: '700',
        color: '#F8F2E9',
    },
    kpiValueMobile: {
        fontSize: 19,
    },
    kpiLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#C5A880',
        letterSpacing: 0.7,
        marginTop: 3,
    },
    tabsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    tabBtn: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 999,
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    tabBtnMobile: {
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    tabBtnActive: {
        backgroundColor: colors.atelierBlack,
        borderColor: colors.atelierBlack,
    },
    tabBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    tabBtnTextActive: {
        color: '#FAF7F2',
    },
    filterCard: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 16,
        marginBottom: 16,
        gap: 10,
    },
    searchRow: {
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
    },
    searchInput: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 13,
        color: colors.atelierBlack,
    },
    activeSupplierBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#FFF8E7',
        borderColor: colors.sand,
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    togglePill: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    togglePillActive: {
        backgroundColor: '#171411',
        borderColor: '#171411',
    },
    togglePillText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    togglePillTextActive: {
        color: '#FAF7F2',
    },
    chipsRow: {
        gap: 8,
        paddingVertical: 2,
    },
    chip: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 999,
        paddingHorizontal: 13,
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
        color: '#FAF7F2',
    },
    chipSub: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E8DFD1',
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 5,
    },
    chipSubActive: {
        backgroundColor: '#FFF5E2',
        borderColor: colors.champagneGold,
    },
    chipSubText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textMuted,
    },
    chipSubTextActive: {
        color: colors.atelierBlack,
    },
    flexGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
        alignItems: 'stretch',
    },
    editorialCard: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.sand,
        overflow: 'hidden',
        shadowColor: '#171411',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
        elevation: 2,
    },
    swatchCover: {
        height: 155,
        backgroundColor: '#EFE8DC',
        position: 'relative',
        justifyContent: 'center',
        alignItems: 'center',
    },
    coverTopRow: {
        position: 'absolute',
        top: 10,
        left: 10,
        right: 10,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 6,
    },
    coverBottomRow: {
        position: 'absolute',
        bottom: 10,
        left: 10,
        right: 10,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 6,
    },
    coverDarkBadge: {
        backgroundColor: 'rgba(23, 20, 17, 0.85)',
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 6,
    },
    coverDarkBadgeText: {
        color: '#F8F2E9',
        fontSize: 10,
        fontWeight: '700',
    },
    coverLightBadge: {
        backgroundColor: 'rgba(248, 242, 233, 0.92)',
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 6,
    },
    coverLightBadgeText: {
        color: '#171411',
        fontSize: 10,
        fontWeight: '700',
    },
    stockStatusBadge: {
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 999,
    },
    stockStatusBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    itemCard: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 16,
    },
    thumbBox: {
        width: 68,
        height: 68,
        borderRadius: 12,
        backgroundColor: '#F3ECE1',
        borderWidth: 1,
        borderColor: colors.sand,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    badgeGold: {
        backgroundColor: '#F6ECD8',
        borderWidth: 1,
        borderColor: '#DEC497',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    badgeGoldText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#6E5025',
        textTransform: 'uppercase',
    },
    badgeNeutral: {
        backgroundColor: '#F4F1EB',
        borderWidth: 1,
        borderColor: '#E2D9CC',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    badgeNeutralText: {
        fontSize: 10,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    badgeSuccess: {
        backgroundColor: '#EBF5EE',
        borderWidth: 1,
        borderColor: '#B8DAC3',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    badgeSuccessText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#255C37',
    },
    badgeMuted: {
        backgroundColor: '#EFECE6',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    badgeMutedText: {
        fontSize: 10,
        fontWeight: '700',
        color: colors.textMuted,
    },
    itemTitle: {
        fontFamily: 'serif',
        fontSize: 16,
        fontWeight: '700',
        color: colors.atelierBlack,
        lineHeight: 21,
    },
    itemMeta: {
        fontSize: 12,
        color: colors.textSecondary,
        lineHeight: 17,
    },
    contactChip: {
        backgroundColor: '#FAF5EC',
        borderWidth: 1,
        borderColor: '#E2D2B5',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },
    contactChipText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.bronze,
    },
    itemSpecStrip: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        backgroundColor: '#FAF8F5',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#EFECE6',
        padding: 10,
        marginTop: 10,
        gap: 12,
    },
    specLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: colors.textMuted,
        letterSpacing: 0.6,
        marginBottom: 2,
    },
    specValue: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    specSubValue: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 2,
    },
    itemSubNote: {
        fontSize: 11,
        color: colors.textSecondary,
        marginTop: 8,
        lineHeight: 16,
    },
    tagPill: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    tagPillText: {
        fontSize: 10,
        color: colors.bronze,
        fontWeight: '600',
    },
    cardActionsRow: {
        flexDirection: 'row',
        gap: 8,
        justifyContent: 'flex-end',
        marginTop: 12,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#F3EFE8',
        flexWrap: 'wrap',
    },
    cardActionBtn: {
        borderWidth: 1,
        borderColor: '#DFD6C7',
        backgroundColor: '#FFFFFF',
        borderRadius: 8,
        paddingHorizontal: 11,
        paddingVertical: 7,
    },
    cardActionGold: {
        backgroundColor: '#F7ECD7',
        borderColor: colors.champagneGold,
    },
    cardActionBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    sectionCard: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 18,
    },
    sectionCardTitle: {
        fontFamily: 'serif',
        fontSize: 18,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    sectionCardSub: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 3,
    },
    stockKpiRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    stockKpiCard: {
        flex: 1,
        minWidth: 155,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: colors.sand,
        borderRadius: 12,
        padding: 14,
    },
    stockKpiLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: colors.bronze,
        letterSpacing: 0.7,
    },
    stockKpiValue: {
        fontFamily: 'serif',
        fontSize: 24,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginTop: 4,
    },
    stockKpiSub: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
    },
    stockMaterialCard: {
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#E6D9C8',
        borderRadius: 12,
        padding: 13,
        justifyContent: 'space-between',
    },
    stockThumb: {
        width: 46,
        height: 46,
        borderRadius: 10,
        backgroundColor: '#EDE5D7',
        borderWidth: 1,
        borderColor: colors.sand,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    stockCardTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    stockCardMeta: {
        fontSize: 11,
        color: colors.textSecondary,
        marginTop: 2,
    },
    stockBarTrack: {
        height: 6,
        backgroundColor: '#E7DFD2',
        borderRadius: 999,
        overflow: 'hidden',
    },
    stockBarFill: {
        height: '100%',
        borderRadius: 999,
    },
    adjustStockBtn: {
        marginTop: 10,
        backgroundColor: '#F7ECD7',
        borderWidth: 1,
        borderColor: colors.champagneGold,
        borderRadius: 8,
        paddingVertical: 7,
        alignItems: 'center',
    },
    adjustStockBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    timelineGlobalCard: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#FAF8F5',
        borderWidth: 1,
        borderColor: '#EAE1D5',
        borderLeftWidth: 4,
        borderRadius: 12,
        padding: 12,
    },
    errorBox: {
        backgroundColor: colors.errorBg,
        borderWidth: 1,
        borderColor: colors.errorBorder,
        borderRadius: 10,
        padding: 12,
    },
    errorText: {
        fontSize: 12,
        color: colors.error,
    },
    emptyBox: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: colors.sand,
        padding: 28,
        alignItems: 'center',
    },
    emptyTitle: {
        fontFamily: 'serif',
        fontSize: 16,
        fontWeight: '700',
        color: colors.atelierBlack,
        marginBottom: 6,
    },
    emptyText: {
        fontSize: 12,
        color: colors.textSecondary,
        textAlign: 'center',
        marginBottom: 14,
        maxWidth: 420,
    },
    lightboxBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(18, 15, 12, 0.78)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 18,
    },
    lightboxCard: {
        width: '100%',
        maxWidth: 720,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.sand,
    },
    lightboxHeader: {
        backgroundColor: '#171411',
        paddingHorizontal: 18,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    lightboxCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(248,242,233,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    lightboxImageWrap: {
        height: 360,
        backgroundColor: '#F5F0E7',
        borderRadius: 12,
        overflow: 'hidden',
    },
    confirmBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(23, 20, 17, 0.55)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    confirmCard: {
        width: '100%',
        maxWidth: 440,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.sand,
        padding: 20,
        gap: 12,
    },
    confirmTitle: {
        fontFamily: 'serif',
        fontSize: 18,
        fontWeight: '700',
        color: colors.atelierBlack,
    },
    confirmBody: {
        fontSize: 13,
        lineHeight: 19,
        color: colors.textSecondary,
    },
    confirmActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 6,
    },
    confirmCancelBtn: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#DFD6C7',
        backgroundColor: '#FFFFFF',
    },
    confirmCancelText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    confirmPrimaryBtn: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: colors.atelierBlack,
    },
    confirmPrimaryText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#FAF7F2',
    },
});
