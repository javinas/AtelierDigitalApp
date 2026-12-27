import { expect, test } from '@playwright/test';
import {
    addDaysToLocalIso,
    buildWorkshopNoteWithClientSummary,
    formatDeltaMmLabel,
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
});
