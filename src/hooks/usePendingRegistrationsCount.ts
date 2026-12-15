// ==============================================================================
// ATELIER DIGITAL — HOOK: CONTADOR EN VIVO DE REGISTROS PENDIENTES (M09)
// Archivo: src/hooks/usePendingRegistrationsCount.ts
// ==============================================================================

import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { fetchRegistrationReviews } from '../services/registrationReviewService';

export function usePendingRegistrationsCount() {
    const { role } = useAuth();
    const isStaff = role === 'admin' || role === 'designer';
    const [pendingCount, setPendingCount] = useState<number>(0);
    const [loading, setLoading] = useState<boolean>(false);

    const refresh = useCallback(async () => {
        if (!isStaff) {
            setPendingCount(0);
            return;
        }
        setLoading(true);
        const res = await fetchRegistrationReviews();
        if (res.success) {
            setPendingCount(res.counts.pending);
        }
        setLoading(false);
    }, [isStaff]);

    useFocusEffect(
        useCallback(() => {
            let active = true;
            if (!isStaff) return () => {};
            fetchRegistrationReviews().then((res) => {
                if (!active) return;
                if (res.success) {
                    setPendingCount(res.counts.pending);
                }
            });
            return () => {
                active = false;
            };
        }, [isStaff])
    );

    return {
        pendingCount,
        setPendingCount,
        loading,
        refresh,
    };
}
