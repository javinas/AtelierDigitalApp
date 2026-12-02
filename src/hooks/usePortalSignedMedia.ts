// ==============================================================================
// ATELIER DIGITAL — HOOK M09 P2: FIRMA EFÍMERA Y RENOVACIÓN DE MEDIOS PRIVADOS
// Archivo: src/hooks/usePortalSignedMedia.ts
// ==============================================================================
// Resuelve bajo demanda URLs temporales emitidas exclusivamente por la Edge
// Function portal-media-signer:
// - Jamás lee o persiste rutas de Storage ni URLs de 365 días.
// - Cachea temporalmente en memoria únicamente hasta expiresAt (TTL <= 600 s).
// - Renueva automáticamente si la URL expiró o si el visor detecta error de carga.
// - Invalida toda caché de forma reactiva si cambia creationId o se revoca enabled.
// ==============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { requestPortalSignedMediaUrl } from '../services/portalService';
import { PortalMediaSignerKind, PortalSignedMediaResult } from '../types/portal';
import { isSignedMediaExpiredOrExpiringSoon } from '../utils/portalSketchesAndFabrics';

export interface PortalMediaSlotState {
    loading: boolean;
    signedUrl: string | null;
    expiresAt: string | null;
    status: PortalSignedMediaResult['status'] | 'idle';
    errorMessage: string | null;
    retriedAfterError: boolean;
}

interface ScopedSlotsState {
    scopeKey: string;
    map: Record<string, PortalMediaSlotState>;
}

export function buildPortalMediaSlotKey(
    mediaKind: PortalMediaSignerKind,
    entityId: string
): string {
    return `${mediaKind}:${entityId.trim().toLowerCase()}`;
}

export function usePortalSignedMedia(params: {
    creationId: string;
    enabled: boolean;
}) {
    const { creationId, enabled } = params;
    const scopeKey = `${enabled ? '1' : '0'}:${creationId.trim().toLowerCase()}`;

    const [scopedState, setScopedState] = useState<ScopedSlotsState>({
        scopeKey,
        map: {},
    });

    const activeSlots = useMemo(
        () => (scopedState.scopeKey === scopeKey ? scopedState.map : {}),
        [scopedState, scopeKey]
    );
    const inFlightRef = useRef<Set<string>>(new Set());
    const slotsRef = useRef<Record<string, PortalMediaSlotState>>({});
    const scopeKeyRef = useRef<string>(scopeKey);

    useEffect(() => {
        slotsRef.current = activeSlots;
    }, [activeSlots]);

    useEffect(() => {
        scopeKeyRef.current = scopeKey;
        inFlightRef.current.clear();
    }, [scopeKey]);

    const requestMediaUrl = useCallback(
        async (
            mediaKind: PortalMediaSignerKind,
            entityId: string,
            opts?: { forceRefresh?: boolean; markRetry?: boolean }
        ) => {
            if (!enabled || !creationId || !entityId) {
                return;
            }
            const reqScopeKey = `${enabled ? '1' : '0'}:${creationId.trim().toLowerCase()}`;
            const key = buildPortalMediaSlotKey(mediaKind, entityId);
            const current =
                scopeKeyRef.current === reqScopeKey ? slotsRef.current[key] : undefined;

            if (!opts?.forceRefresh) {
                if (
                    current?.status === 'ok' &&
                    current.signedUrl &&
                    !isSignedMediaExpiredOrExpiringSoon(current.expiresAt)
                ) {
                    return;
                }
                if (current?.status === 'forbidden' || current?.status === 'unauthorized') {
                    return;
                }
            }

            const flightKey = `${reqScopeKey}::${key}`;
            if (inFlightRef.current.has(flightKey)) {
                return;
            }

            inFlightRef.current.add(flightKey);
            setScopedState((prev) => {
                const baseMap = prev.scopeKey === reqScopeKey ? prev.map : {};
                return {
                    scopeKey: reqScopeKey,
                    map: {
                        ...baseMap,
                        [key]: {
                            loading: true,
                            signedUrl: baseMap[key]?.signedUrl ?? null,
                            expiresAt: baseMap[key]?.expiresAt ?? null,
                            status: baseMap[key]?.status ?? 'idle',
                            errorMessage: null,
                            retriedAfterError: opts?.markRetry
                                ? true
                                : opts?.forceRefresh
                                  ? false
                                  : Boolean(baseMap[key]?.retriedAfterError),
                        },
                    },
                };
            });

            try {
                const res = await requestPortalSignedMediaUrl({
                    creationId,
                    mediaKind,
                    entityId,
                });

                setScopedState((prev) => {
                    if (scopeKeyRef.current !== reqScopeKey) {
                        return prev;
                    }
                    const baseMap = prev.scopeKey === reqScopeKey ? prev.map : {};
                    return {
                        scopeKey: reqScopeKey,
                        map: {
                            ...baseMap,
                            [key]: {
                                loading: false,
                                signedUrl: res.ok ? res.signedUrl : null,
                                expiresAt: res.ok ? res.expiresAt : null,
                                status: res.status,
                                errorMessage: res.errorMessage ?? null,
                                retriedAfterError: opts?.markRetry
                                    ? true
                                    : res.ok || opts?.forceRefresh
                                      ? false
                                      : Boolean(baseMap[key]?.retriedAfterError),
                            },
                        },
                    };
                });
            } finally {
                inFlightRef.current.delete(flightKey);
            }
        },
        [creationId, enabled]
    );

    const handleImageLoadError = useCallback(
        (mediaKind: PortalMediaSignerKind, entityId: string) => {
            if (!enabled) return;
            const reqScopeKey = `${enabled ? '1' : '0'}:${creationId.trim().toLowerCase()}`;
            const key = buildPortalMediaSlotKey(mediaKind, entityId);
            const current =
                scopeKeyRef.current === reqScopeKey ? slotsRef.current[key] : undefined;

            if (!current || current.retriedAfterError) {
                setScopedState((prev) => {
                    const baseMap = prev.scopeKey === reqScopeKey ? prev.map : {};
                    return {
                        scopeKey: reqScopeKey,
                        map: {
                            ...baseMap,
                            [key]: {
                                loading: false,
                                signedUrl: null,
                                expiresAt: null,
                                status: 'error',
                                errorMessage: 'No fue posible mostrar la imagen temporalmente.',
                                retriedAfterError: true,
                            },
                        },
                    };
                });
                return;
            }
            void requestMediaUrl(mediaKind, entityId, {
                forceRefresh: true,
                markRetry: true,
            });
        },
        [creationId, enabled, requestMediaUrl]
    );

    const getMediaSlot = useCallback(
        (mediaKind: PortalMediaSignerKind, entityId: string): PortalMediaSlotState | null => {
            return activeSlots[buildPortalMediaSlotKey(mediaKind, entityId)] ?? null;
        },
        [activeSlots]
    );

    return {
        requestMediaUrl,
        handleImageLoadError,
        getMediaSlot,
    };
}
