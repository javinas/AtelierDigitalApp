import { expect, test } from '@playwright/test';
import {
    addDaysToLocalIso,
    buildAnonymizedClientBriefContext,
    buildWorkshopNoteWithClientSummary,
    formatDeltaMmLabel,
    mergeUniqueTags,
    parseQuickColombianAmount,
} from '../../src/utils/atelierAiCopilotHelpers';

test.describe('Atelier AI Copilot — Fase 1 Pure Helpers (M06 · M03 · M14)', () => {
    test('formats fitting adjustment deltas cleanly in mm and cm', () => {
        expect(formatDeltaMmLabel(null)).toBe('Sin medida');
        expect(formatDeltaMmLabel(0)).toBe('0 mm');
        expect(formatDeltaMmLabel(10)).toBe('+10 mm (+1 cm)');
        expect(formatDeltaMmLabel(-15)).toBe('-15 mm (-1.5 cm)');
    });

    test('parses Colombian colloquial monetary expressions accurately', () => {
        expect(parseQuickColombianAmount('Gasté 85 mil en supermercado')).toBe(85000);
        expect(parseQuickColombianAmount('Pago de 1.2 millones por arriendo')).toBe(1200000);
        expect(parseQuickColombianAmount('Café de 12k con Nequi')).toBe(12000);
        expect(parseQuickColombianAmount('Recibo por $ 145.500 COP')).toBe(145500);
        expect(parseQuickColombianAmount('Sin monto claro aquí')).toBeNull();
    });

    test('computes suggested target dates and combines workshop + client summaries safely', () => {
        const base = new Date(2026, 11, 1); // 2026-12-01 local
        expect(addDaysToLocalIso(30, base)).toBe('2026-12-31');
        expect(buildWorkshopNoteWithClientSummary('Soltar 1 cm costado', 'Ajuste sutil para mayor comodidad')).toContain(
            'Resumen amable para clienta:',
        );
        expect(buildWorkshopNoteWithClientSummary('Solo taller', '')).toBe('Solo taller');
        expect(buildWorkshopNoteWithClientSummary('', '')).toBe('');
    });

    test('merges AI-suggested tags without duplicates (case-insensitive)', () => {
        expect(mergeUniqueTags('Seda, Marfil', ['marfil', 'Gala', 'seda', 'Runway 7'])).toBe(
            'Seda, Marfil, Gala, Runway 7',
        );
        expect(mergeUniqueTags('', ['Bordado', 'Organza'])).toBe('Bordado, Organza');
    });

    test('strips emails and phone numbers from anonymized M01 clienteling brief context', () => {
        const ctx = buildAnonymizedClientBriefContext({
            isInstitutional: false,
            personsCount: 0,
            sessionsTotal: 3,
            sessionsCompleted: 2,
            garmentTypes: ['evening_gown', 'evening_gown', 'corset'],
            occasions: ['Gala', 'Boda'],
            creationStatuses: ['active'],
            styleNotes: 'Prefiere seda marfil. Escribir a ana@ejemplo.com o +57 300 123 4567.',
        });
        expect(ctx.client_kind).toBe('individual_vip');
        expect(ctx.garment_types).toEqual(['evening_gown', 'corset']);
        expect(String(ctx.style_notes_excerpt)).not.toContain('ana@ejemplo.com');
        expect(String(ctx.style_notes_excerpt)).not.toContain('300 123 4567');
        expect(String(ctx.style_notes_excerpt)).toContain('[correo]');
        expect(String(ctx.style_notes_excerpt)).toContain('[tel]');
    });
});
