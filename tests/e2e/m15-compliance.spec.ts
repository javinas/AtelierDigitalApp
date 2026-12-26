import { expect, test } from '@playwright/test';
import {
    appendCampaignUtm,
    computeCampaignRates,
    evaluateLey2300Window,
    isContactEligibleForCampaign,
    isSafeCampaignClickUrl,
} from '../../src/utils/marketingCompliance';

const SUPABASE_FUNCTIONS_BASE =
    `${(process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://trgoqqvsprknswobvniu.supabase.co').replace(/\/+$/, '')}/functions/v1`;

test.describe('M15 · Campañas & Boletines — Motor Ley 2300, Anti-Spam y Seguridad', () => {
    test('Ley 2300/2023 Colombia: valida franjas horarias hábiles, sábados, domingos y festivos', () => {
        // Miércoles 23 dic 2026 10:00 Colombia (15:00 UTC) -> PERMITIDO
        const wedOk = evaluateLey2300Window(new Date('2026-12-23T15:00:00.000Z'));
        expect(wedOk.allowed).toBe(true);
        expect(wedOk.bogotaDateIso).toBe('2026-12-23');

        // Miércoles 23 dic 2026 06:30 Colombia (11:30 UTC) -> BLOQUEADO (antes de 7am)
        const wedEarly = evaluateLey2300Window(new Date('2026-12-23T11:30:00.000Z'));
        expect(wedEarly.allowed).toBe(false);
        expect(wedEarly.nextAllowedIso).toBe('2026-12-23T14:00:00.000Z'); // 09:00 Colombia

        // Miércoles 23 dic 2026 20:00 Colombia (24 dic 01:00 UTC) -> BLOQUEADO (después de 7pm)
        const wedLate = evaluateLey2300Window(new Date('2026-12-24T01:00:00.000Z'));
        expect(wedLate.allowed).toBe(false);
        expect(wedLate.nextAllowedIso).toBe('2026-12-24T14:00:00.000Z'); // Jueves 09:00 Colombia

        // Viernes 25 dic 2026 11:00 Colombia (Navidad, festivo nacional) -> BLOQUEADO
        const christmas = evaluateLey2300Window(new Date('2026-12-25T16:00:00.000Z'));
        expect(christmas.allowed).toBe(false);
        expect(christmas.reason).toContain('festivo');
        expect(christmas.nextAllowedIso).toBe('2026-12-26T14:00:00.000Z'); // Sábado 09:00 Colombia

        // Sábado 26 dic 2026 10:00 Colombia -> PERMITIDO
        const satOk = evaluateLey2300Window(new Date('2026-12-26T15:00:00.000Z'));
        expect(satOk.allowed).toBe(true);

        // Sábado 26 dic 2026 16:00 Colombia -> BLOQUEADO, salta domingo hasta lunes 28 09:00
        const satLate = evaluateLey2300Window(new Date('2026-12-26T21:00:00.000Z'));
        expect(satLate.allowed).toBe(false);
        expect(satLate.nextAllowedIso).toBe('2026-12-28T14:00:00.000Z');

        // Domingo 27 dic 2026 11:00 Colombia -> BLOQUEADO
        const sun = evaluateLey2300Window(new Date('2026-12-27T16:00:00.000Z'));
        expect(sun.allowed).toBe(false);
        expect(sun.reason).toContain('domingos');
    });

    test('Elegibilidad estricta Ley 1581: bloquea no autorizados, bajas, rebotes y quejas', () => {
        const base = {
            emailNormalized: 'clienta@ejemplo.com',
            audienceType: 'client' as const,
            allowEventsNews: true,
            allowPromotions: true,
        };

        expect(isContactEligibleForCampaign({ ...base, status: 'unconfirmed' }, ['client'], false)).toBe(false);
        expect(isContactEligibleForCampaign({ ...base, status: 'unsubscribed' }, ['client'], false)).toBe(false);
        expect(isContactEligibleForCampaign({ ...base, status: 'bounced' }, ['client'], false)).toBe(false);
        expect(isContactEligibleForCampaign({ ...base, status: 'complained' }, ['client'], false)).toBe(false);

        // Suscrita pero en otro segmento
        expect(isContactEligibleForCampaign({ ...base, status: 'subscribed' }, ['lead'], false)).toBe(false);

        // Suscrita solo editorial: pasa boletín editorial, pero NO promoción/e-commerce
        const editorialOnly = { ...base, status: 'subscribed' as const, allowPromotions: false };
        expect(isContactEligibleForCampaign(editorialOnly, ['client'], false)).toBe(true);
        expect(isContactEligibleForCampaign(editorialOnly, ['client'], true)).toBe(false);

        // Suscrita completa: pasa ambos
        expect(isContactEligibleForCampaign({ ...base, status: 'subscribed' }, ['client'], true)).toBe(true);

        // Selección individual manual: solo incluye correos marcados Y suscritos (doble candado Ley 1581)
        expect(
            isContactEligibleForCampaign(
                { ...base, status: 'subscribed' },
                ['lead'],
                false,
                ['clienta@ejemplo.com'],
            ),
        ).toBe(true);
        expect(
            isContactEligibleForCampaign(
                { ...base, status: 'subscribed' },
                ['client'],
                false,
                ['otra@ejemplo.com'],
            ),
        ).toBe(false);
        expect(
            isContactEligibleForCampaign(
                { ...base, status: 'unsubscribed' },
                ['client'],
                false,
                ['clienta@ejemplo.com'],
            ),
        ).toBe(false);
    });

    test('Seguridad de enlaces CTA (anti Open-Redirect) y etiquetado UTM para M13 GA4', () => {
        expect(isSafeCampaignClickUrl('https://www.bykatherinecarroll.com/journal')).toBe(true);
        expect(isSafeCampaignClickUrl('http://www.bykatherinecarroll.com/journal')).toBe(false);
        expect(isSafeCampaignClickUrl('javascript:alert(1)')).toBe(false);
        expect(isSafeCampaignClickUrl('https://localhost:8081/admin')).toBe(false);
        expect(isSafeCampaignClickUrl('https://127.0.0.1/secret')).toBe(false);
        expect(isSafeCampaignClickUrl('https://192.168.1.10/router')).toBe(false);

        const utmUrl = appendCampaignUtm(
            'https://www.bykatherinecarroll.com/legado',
            'camp-1234567890-abcdef',
            'event',
        );
        expect(utmUrl).toContain('utm_source=email_atelier');
        expect(utmUrl).toContain('utm_medium=campaign');
        expect(utmUrl).toContain('utm_campaign=event_camp-1234567');
    });

    test('Cálculo de métricas de efectividad sin divisiones por cero', () => {
        expect(
            computeCampaignRates({
                sent_count: 0,
                delivered_count: 0,
                opened_count: 0,
                clicked_count: 0,
                bounced_count: 0,
                unsubscribed_count: 0,
            }),
        ).toEqual({ deliveryRate: 0, openRate: 0, clickRate: 0, bounceRate: 0 });

        expect(
            computeCampaignRates({
                sent_count: 100,
                delivered_count: 96,
                opened_count: 48,
                clicked_count: 12,
                bounced_count: 4,
                unsubscribed_count: 1,
            }),
        ).toEqual({ deliveryRate: 96, openRate: 50, clickRate: 12.5, bounceRate: 4 });
    });

    test('Smoke tests en vivo sobre Edge Functions desplegadas en producción', async ({ request }) => {
        // 1. Consulta demo de preferencias (pública)
        const prefRes = await request.get(`${SUPABASE_FUNCTIONS_BASE}/marketing-email-track?action=pref_info&t=demo`);
        expect(prefRes.status()).toBe(200);
        const prefJson = await prefRes.json();
        expect(prefJson.ok).toBe(true);
        expect(prefJson.demo).toBe(true);

        // 2. Pixel de apertura 1x1 GIF (público)
        const pixelRes = await request.get(`${SUPABASE_FUNCTIONS_BASE}/marketing-email-track?action=open&t=demo`);
        expect(pixelRes.status()).toBe(200);
        expect(pixelRes.headers()['content-type']).toContain('image/gif');

        // 3. Motor de campañas protegido: debe rechazar peticiones sin JWT (401)
        const engineRes = await request.post(`${SUPABASE_FUNCTIONS_BASE}/marketing-campaigns-engine`, {
            data: { action: 'process_scheduled' },
        });
        expect(engineRes.status()).toBe(401);

        // 4. Webhook Resend/Brevo protegido: rechaza secreto inválido o sin configurar
        const whRes = await request.post(`${SUPABASE_FUNCTIONS_BASE}/marketing-email-webhook?provider=resend&secret=wrong_secret_test`, {
            data: { type: 'email.delivered' },
        });
        expect([401, 403]).toContain(whRes.status());
    });
});
