// ==============================================================================
// ATELIER DIGITAL — PANEL DE RESPALDOS LOCALES DE BASE DE DATOS (ADMIN)
// Archivo: src/components/admin/AdminBackupCenterPanel.tsx
// ==============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import {
    AdminBackupLogItem,
    downloadDatabaseBackupArchive,
    downloadDatabaseBackupExcel,
    fetchAdminBackupLogs,
} from '../../services/adminBackupService';
import { typography } from '../../theme/typography';
import {
    ADMIN_BACKUP_MODULES,
    formatBytesCompact,
} from '../../utils/adminBackupHelpers';

export interface AdminBackupCenterPanelProps {
    onLogsUpdated?: (logs: AdminBackupLogItem[]) => void;
}

export const AdminBackupCenterPanel: React.FC<AdminBackupCenterPanelProps> = ({
    onLogsUpdated,
}) => {
    const { width } = useWindowDimensions();
    const isMobile = width < 680;

    const [selectedModules, setSelectedModules] = useState<string[]>(() =>
        ADMIN_BACKUP_MODULES.filter((m) => m.defaultSelected).map((m) => m.key),
    );
    const [logs, setLogs] = useState<AdminBackupLogItem[]>([]);
    const [daysSinceLastBackup, setDaysSinceLastBackup] = useState<number | null>(null);
    const [loadingLogs, setLoadingLogs] = useState(true);
    const [busyFormat, setBusyFormat] = useState<'zip' | 'excel' | null>(null);
    const [banner, setBanner] = useState<{
        text: string;
        tone: 'ok' | 'warn' | 'err';
    } | null>(null);

    const computeDaysSince = (rows: AdminBackupLogItem[]): number | null => {
        if (!rows.length) return null;
        const diffMs = Date.now() - Date.parse(rows[0].created_at);
        return Math.max(0, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
    };

    const loadLogs = useCallback(async () => {
        setLoadingLogs(true);
        const rows = await fetchAdminBackupLogs();
        setLogs(rows);
        setDaysSinceLastBackup(computeDaysSince(rows));
        onLogsUpdated?.(rows);
        setLoadingLogs(false);
    }, [onLogsUpdated]);

    useEffect(() => {
        let active = true;
        fetchAdminBackupLogs().then((rows) => {
            if (!active) return;
            setLogs(rows);
            setDaysSinceLastBackup(computeDaysSince(rows));
            onLogsUpdated?.(rows);
            setLoadingLogs(false);
        });
        return () => {
            active = false;
        };
    }, [onLogsUpdated]);

    const toggleModule = (key: string) => {
        setSelectedModules((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
        );
    };

    const handleDownloadZip = async () => {
        if (selectedModules.length === 0) {
            setBanner({ text: 'Selecciona al menos un módulo para respaldar.', tone: 'err' });
            return;
        }
        setBusyFormat('zip');
        setBanner(null);
        const res = await downloadDatabaseBackupArchive(selectedModules);
        setBusyFormat(null);
        if (!res.ok) {
            setBanner({ text: res.error || 'No se pudo generar el respaldo.', tone: 'err' });
            return;
        }
        const modeLabel =
            res.source === 'edge_function'
                ? 'vía .ZIP + SQL (servidor seguro)'
                : 'vía .JSON + SQL (modo local alternativo)';
        const auditText = res.auditLogged
            ? 'Registrado en la bitácora.'
            : `No quedó registrado en la bitácora${res.auditWarning ? `: ${res.auditWarning}` : '.'}`;
        setBanner({
            text: `${res.auditLogged ? '✓' : '⚠'} Respaldo descargado ${modeLabel}: ${res.fileName} (${res.totalTables} tablas · ${res.totalRows} registros · ${formatBytesCompact(res.fileSizeBytes || 0)}). ${auditText}`,
            tone: res.auditLogged && res.source === 'edge_function' ? 'ok' : 'warn',
        });
        await loadLogs();
    };

    const handleDownloadExcel = async () => {
        if (selectedModules.length === 0) {
            setBanner({ text: 'Selecciona al menos un módulo para exportar.', tone: 'err' });
            return;
        }
        setBusyFormat('excel');
        setBanner(null);
        const res = await downloadDatabaseBackupExcel(selectedModules);
        setBusyFormat(null);
        if (!res.ok) {
            setBanner({ text: res.error || 'No se pudo generar el Excel.', tone: 'err' });
            return;
        }
        const modeLabel =
            res.source === 'edge_function'
                ? 'vía servidor seguro'
                : 'en modo local alternativo';
        const auditText = res.auditLogged
            ? 'Registrado en la bitácora.'
            : `No quedó registrado en la bitácora${res.auditWarning ? `: ${res.auditWarning}` : '.'}`;
        setBanner({
            text: `${res.auditLogged ? '✓' : '⚠'} Auditoría Excel (.xlsx) descargada ${modeLabel}: ${res.fileName} (${res.totalTables} tablas · ${res.totalRows} registros). ${auditText}`,
            tone: res.auditLogged && res.source === 'edge_function' ? 'ok' : 'warn',
        });
        await loadLogs();
    };

    return (
        <View style={s.wrap}>
            {/* CABECERA DE ESTADO Y ALERTA DE 7 DÍAS */}
            <View style={s.heroCard}>
                <View style={s.heroTop}>
                    <View style={{ flex: 1 }}>
                        <Text style={s.eyebrow}>✦ CENTRO DE RESPALDOS LOCALES · GOBIERNO BD</Text>
                        <Text style={s.title}>Copia de Seguridad en Disco Local</Text>
                        <Text style={s.sub}>
                            Descarga las tablas de negocio del Atelier en formato .ZIP (JSON +
                            SQL restaurable + huella SHA-256) o Excel (.xlsx) sin exponer secretos
                            ni contraseñas de Vault.
                        </Text>
                    </View>
                    <View
                        style={[
                            s.healthPill,
                            (daysSinceLastBackup === null || daysSinceLastBackup > 7) &&
                                s.healthPillWarn,
                        ]}
                    >
                        <Text style={s.healthPillText}>
                            {daysSinceLastBackup === null
                                ? '⚠ Sin respaldos registrados'
                                : daysSinceLastBackup === 0
                                ? '✓ Respaldado hoy'
                                : daysSinceLastBackup <= 7
                                ? `✓ Hace ${daysSinceLastBackup} día(s)`
                                : `⚠ Hace ${daysSinceLastBackup} días`}
                        </Text>
                    </View>
                </View>

                <View style={[s.actionsRow, isMobile && { flexDirection: 'column' }]}>
                    <TouchableOpacity
                        style={s.primaryBtn}
                        disabled={busyFormat !== null}
                        onPress={handleDownloadZip}
                        activeOpacity={0.85}
                    >
                        {busyFormat === 'zip' ? (
                            <ActivityIndicator size="small" color="#171411" />
                        ) : (
                            <Text style={s.primaryBtnText}>
                                📦 Descargar Backup Completo (.ZIP + SQL)
                            </Text>
                        )}
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={s.secondaryBtn}
                        disabled={busyFormat !== null}
                        onPress={handleDownloadExcel}
                        activeOpacity={0.85}
                    >
                        {busyFormat === 'excel' ? (
                            <ActivityIndicator size="small" color="#F5E7CE" />
                        ) : (
                            <Text style={s.secondaryBtnText}>
                                📊 Descargar Auditoría Excel (.xlsx)
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>
            </View>

            {banner ? (
                <View
                    style={[
                        s.banner,
                        banner.tone === 'warn' && s.bannerWarn,
                        banner.tone === 'err' && s.bannerErr,
                    ]}
                >
                    <Text
                        style={[
                            s.bannerText,
                            banner.tone === 'warn' && s.bannerWarnText,
                            banner.tone === 'err' && s.bannerErrText,
                        ]}
                    >
                        {banner.text}
                    </Text>
                </View>
            ) : null}

            {/* SELECTOR DE MÓDULOS A INCLUIR */}
            <View style={s.card}>
                <View style={s.cardHeader}>
                    <View style={{ flex: 1 }}>
                        <Text style={s.cardTitle}>
                            1. Módulos incluidos en el respaldo ({selectedModules.length} de{' '}
                            {ADMIN_BACKUP_MODULES.length})
                        </Text>
                        <Text style={s.cardSub}>
                            Los secretos (API Keys, contraseñas SMTP y Vault) siempre se excluyen automáticamente.
                        </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                        <TouchableOpacity
                            style={s.miniBtn}
                            onPress={() =>
                                setSelectedModules(
                                    ADMIN_BACKUP_MODULES.filter((m) => !m.isSensitivePersonal).map(
                                        (m) => m.key,
                                    ),
                                )
                            }
                        >
                            <Text style={s.miniBtnText}>Atelier estándar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={s.miniBtn}
                            onPress={() =>
                                setSelectedModules(ADMIN_BACKUP_MODULES.map((m) => m.key))
                            }
                        >
                            <Text style={s.miniBtnText}>Todos</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <View style={s.modGrid}>
                    {ADMIN_BACKUP_MODULES.map((mod) => {
                        const checked = selectedModules.includes(mod.key);
                        return (
                            <TouchableOpacity
                                key={mod.key}
                                style={[
                                    s.modTile,
                                    isMobile && { width: '100%' },
                                    checked && s.modTileChecked,
                                    mod.isSensitivePersonal && s.modTilePersonal,
                                ]}
                                onPress={() => toggleModule(mod.key)}
                                activeOpacity={0.82}
                            >
                                <View style={s.modTop}>
                                    <Text style={s.modCode}>
                                        {checked ? '✓ ' : '○ '}
                                        {mod.code}
                                    </Text>
                                    <Text style={s.modTablesCount}>{mod.tables.length} tabla(s)</Text>
                                </View>
                                <Text style={s.modLabel}>{mod.label}</Text>
                                <Text style={s.modDesc}>{mod.description}</Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </View>

            {/* NIVEL 2: SCRIPT NATIVO pg_dump / SUPABASE CLI */}
            <View style={s.card}>
                <Text style={s.cardTitle}>
                    2. Recuperación Total ante Desastres (Esquema RLS + Triggers + Datos · pg_dump)
                </Text>
                <Text style={s.cardSub}>
                    Para guardar también las políticas RLS, funciones SQL, triggers y roles de PostgreSQL en tu disco local, ejecuta en PowerShell desde la carpeta del proyecto:
                </Text>
                <View style={s.codeBox}>
                    <Text style={s.codeText} selectable>
                        .\scripts\backup-supabase-local.ps1
                    </Text>
                </View>
                <Text style={s.cardHint}>
                    Genera automáticamente 01_roles.sql, 02_schema.sql, 03_data.sql y un archivo .zip fechado dentro de .\backups\.
                </Text>
            </View>

            {/* BITÁCORA HISTÓRICA */}
            <View style={s.card}>
                <View style={s.cardHeader}>
                    <Text style={s.cardTitle}>3. Bitácora de Respaldos Recientes</Text>
                    <TouchableOpacity style={s.miniBtn} onPress={() => void loadLogs()}>
                        <Text style={s.miniBtnText}>↻ Actualizar</Text>
                    </TouchableOpacity>
                </View>

                {loadingLogs ? (
                    <ActivityIndicator size="small" color="#8A6A4A" />
                ) : logs.length === 0 ? (
                    <Text style={s.cardSub}>
                        Aún no hay respaldos registrados en la bitácora. Descarga tu primer backup arriba.
                    </Text>
                ) : (
                    logs.map((lg) => (
                        <View key={lg.id} style={s.logRow}>
                            <View style={{ flex: 1, gap: 2 }}>
                                <Text style={s.logFile} numberOfLines={1}>
                                    {lg.file_name}
                                </Text>
                                <Text style={s.logMeta}>
                                    {new Date(lg.created_at).toLocaleString('es-CO')} ·{' '}
                                    {lg.created_by_email || 'Admin'} · {lg.total_tables} tablas ·{' '}
                                    {lg.total_rows} filas · {formatBytesCompact(lg.file_size_bytes)}
                                </Text>
                            </View>
                            <View style={s.logBadge}>
                                <Text style={s.logBadgeText}>
                                    {lg.format === 'excel_xlsx' ? 'EXCEL' : 'ZIP/SQL'}
                                </Text>
                            </View>
                        </View>
                    ))
                )}
            </View>
        </View>
    );
};

const s = StyleSheet.create({
    wrap: { gap: 14 },
    heroCard: {
        backgroundColor: '#171411',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(200, 168, 112, 0.45)',
        padding: 18,
        gap: 14,
    },
    heroTop: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
    eyebrow: { color: '#DFBD83', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 },
    title: { color: '#FAF6EE', fontSize: 20, fontWeight: '700', fontFamily: typography.serif, marginTop: 2 },
    sub: { color: '#C7BBA9', fontSize: 12.5, lineHeight: 18, marginTop: 4, maxWidth: 680 },
    healthPill: {
        alignSelf: 'flex-start',
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(91, 117, 98, 0.24)',
        borderWidth: 1,
        borderColor: '#5B7562',
    },
    healthPillWarn: {
        backgroundColor: 'rgba(223, 189, 131, 0.16)',
        borderColor: '#DFBD83',
    },
    healthPillText: { color: '#F5E7CE', fontSize: 11.5, fontWeight: '700' },
    actionsRow: { flexDirection: 'row', gap: 10 },
    primaryBtn: {
        flex: 1,
        backgroundColor: '#DFBD83',
        borderRadius: 10,
        paddingVertical: 12,
        paddingHorizontal: 14,
        alignItems: 'center',
    },
    primaryBtnText: { color: '#171411', fontSize: 12.5, fontWeight: '800' },
    secondaryBtn: {
        flex: 1,
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderWidth: 1,
        borderColor: '#C8A870',
        borderRadius: 10,
        paddingVertical: 12,
        paddingHorizontal: 14,
        alignItems: 'center',
    },
    secondaryBtnText: { color: '#F5E7CE', fontSize: 12.5, fontWeight: '800' },
    banner: {
        backgroundColor: '#EDF6F0',
        borderWidth: 1,
        borderColor: '#B8DEC5',
        borderRadius: 10,
        padding: 12,
    },
    bannerErr: { backgroundColor: '#FDEEEE', borderColor: '#E8B2B2' },
    bannerWarn: { backgroundColor: '#FFF8E6', borderColor: '#E5C57B' },
    bannerText: { color: '#1F6A45', fontSize: 12.5, fontWeight: '700', lineHeight: 18 },
    bannerWarnText: { color: '#8A5B0E' },
    bannerErrText: { color: '#9C1C28' },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E6D9C8',
        padding: 16,
        gap: 10,
    },
    cardHeader: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    cardTitle: { fontSize: 15, fontWeight: '700', color: '#171411', fontFamily: typography.serif },
    cardSub: { fontSize: 12, color: '#6E6359', lineHeight: 17 },
    cardHint: { fontSize: 11.5, color: '#7A6E61' },
    miniBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#FAF5EE',
        borderWidth: 1,
        borderColor: '#D9C8AE',
    },
    miniBtnText: { fontSize: 11.5, fontWeight: '700', color: '#171411' },
    modGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    modTile: {
        width: '48.8%',
        padding: 11,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E5DAC8',
        backgroundColor: '#FAF7F2',
        gap: 3,
    },
    modTileChecked: { backgroundColor: '#FBF5E8', borderColor: '#C8A870' },
    modTilePersonal: { borderStyle: 'dashed', borderColor: '#B89E7A' },
    modTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    modCode: { fontSize: 10.5, fontWeight: '800', color: '#8A6A4A' },
    modTablesCount: { fontSize: 10.5, color: '#7A6E61' },
    modLabel: { fontSize: 12.5, fontWeight: '700', color: '#171411' },
    modDesc: { fontSize: 11, color: '#6E6359', lineHeight: 15 },
    codeBox: {
        backgroundColor: '#171411',
        borderRadius: 9,
        padding: 12,
        borderWidth: 1,
        borderColor: '#3B3228',
    },
    codeText: { color: '#DFBD83', fontSize: 12.5, fontWeight: '700' },
    logRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#F3ECE1',
    },
    logFile: { fontSize: 12.5, fontWeight: '700', color: '#171411' },
    logMeta: { fontSize: 11.5, color: '#6E6359' },
    logBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: '#F3ECE0',
        borderWidth: 1,
        borderColor: '#D9C8AE',
    },
    logBadgeText: { fontSize: 10, fontWeight: '800', color: '#4A4036' },
});
