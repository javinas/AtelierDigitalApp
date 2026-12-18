// ==============================================================================
// ATELIER DIGITAL — UTILIDAD: IMPRESIÓN VECTORIAL A4 EN IFRAME AISLADO (WEB)
// Archivo: src/utils/editorialPrintA4.ts
// ==============================================================================
// Evita imprimir el modal recortado de la pantalla (con scrollbars, backdrop y
// barra de herramientas). Genera HTML5 editorial A4 puro dentro de un iframe
// oculto para que "Imprimir / Guardar PDF" produzca un documento vectorial limpio.
// ==============================================================================

import { Platform } from 'react-native';

export function escapePrintHtml(value: string | null | undefined): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizeSafeImageSrc(uri?: string | null): string | null {
    const clean = (uri || '').trim();
    if (!clean) return null;
    if (/^(https?:\/\/|data:image\/|blob:|\/)/i.test(clean)) {
        return clean;
    }
    return null;
}

/**
 * Imprime un documento HTML5 editorial en formato A4 mediante iframe aislado.
 * Retorna `true` si se lanzó el diálogo de impresión Web, `false` fuera de Web.
 */
export function printEditorialHtmlA4(html: string, documentTitle: string): boolean {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof window === 'undefined') {
        return false;
    }

    const previousTitle = document.title;
    const cleanTitle = (documentTitle || 'Documento Atelier Digital').trim();

    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    let printed = false;
    let cleanedUp = false;

    const cleanup = () => {
        if (cleanedUp) return;
        cleanedUp = true;
        document.title = previousTitle;
        if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
        }
    };

    const triggerPrint = () => {
        if (printed || cleanedUp) return;
        printed = true;
        try {
            const win = iframe.contentWindow;
            if (!win) {
                cleanup();
                return;
            }
            document.title = cleanTitle;
            win.addEventListener('afterprint', cleanup, { once: true });
            win.focus();
            win.print();
            setTimeout(cleanup, 4000);
        } catch {
            cleanup();
        }
    };

    try {
        const frameDoc = iframe.contentWindow?.document;
        if (!frameDoc) {
            cleanup();
            return false;
        }
        frameDoc.open();
        frameDoc.write(html);
        frameDoc.close();

        const images = Array.from(frameDoc.images || []);
        const pendingImages = images.filter((img) => !img.complete);

        if (pendingImages.length === 0) {
            setTimeout(triggerPrint, 80);
        } else {
            let remaining = pendingImages.length;
            const onImageSettled = () => {
                remaining -= 1;
                if (remaining <= 0) {
                    setTimeout(triggerPrint, 60);
                }
            };
            pendingImages.forEach((img) => {
                img.addEventListener('load', onImageSettled, { once: true });
                img.addEventListener('error', onImageSettled, { once: true });
            });
            // Timeout de seguridad por si un recurso externo tarda en responder
            setTimeout(triggerPrint, 1000);
        }
        return true;
    } catch {
        cleanup();
        return false;
    }
}

const SHARED_A4_BASE_CSS = `
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    html, body {
        margin: 0;
        padding: 0;
        background: #FFFFFF;
        color: #171411;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
    }
    .sheet {
        width: 100%;
        max-width: 182mm;
        margin: 0 auto;
        color: #171411;
    }
    .serif { font-family: Georgia, "Times New Roman", serif; }
    .header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
    }
    .brand-logo {
        width: 130px;
        height: 44px;
        object-fit: contain;
        margin-bottom: 6px;
        display: block;
    }
    .brand-title {
        font-family: Georgia, "Times New Roman", serif;
        font-size: 21px;
        font-weight: 700;
        letter-spacing: 2px;
        color: #171411;
        margin: 0;
    }
    .brand-sub {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 1.4px;
        color: #A78350;
        margin: 3px 0 0 0;
    }
    .brand-meta {
        font-size: 10.5px;
        color: #766B62;
        margin: 3px 0 0 0;
    }
    .code-box {
        border: 1px solid #C5A880;
        background: #FAF8F5;
        border-radius: 6px;
        padding: 10px 14px;
        min-width: 195px;
        text-align: right;
    }
    .code-label {
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 1px;
        color: #8A6A4A;
        margin: 0;
    }
    .code-value {
        font-family: Georgia, "Times New Roman", serif;
        font-size: 15px;
        font-weight: 700;
        color: #171411;
        margin: 3px 0 5px 0;
    }
    .code-date {
        font-size: 10.5px;
        color: #5C5248;
        margin: 2px 0 0 0;
    }
    .gold-divider {
        height: 2px;
        background: #C5A880;
        margin: 14px 0;
    }
    .info-grid {
        display: flex;
        gap: 12px;
        margin-bottom: 16px;
        page-break-inside: avoid;
    }
    .info-col {
        flex: 1;
        background: #FAF8F5;
        border: 1px solid #E6D9C8;
        border-radius: 6px;
        padding: 10px 12px;
    }
    .info-col-title {
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 0.9px;
        color: #A78350;
        margin: 0 0 4px 0;
    }
    .info-name {
        font-size: 13.5px;
        font-weight: 700;
        color: #171411;
        margin: 0;
    }
    .info-detail {
        font-size: 11px;
        color: #6B6156;
        margin: 3px 0 0 0;
    }
    .signatures-row {
        display: flex;
        gap: 34px;
        margin-top: 28px;
        page-break-inside: avoid;
    }
    .signature-col {
        flex: 1;
        text-align: center;
    }
    .signature-line {
        height: 1px;
        background: #B4A79A;
        margin: 28px 0 6px 0;
    }
    .signature-name {
        font-size: 12px;
        font-weight: 700;
        color: #171411;
        margin: 0;
    }
    .signature-role {
        font-size: 10.5px;
        color: #766B62;
        margin: 2px 0 0 0;
    }
    .doc-footer {
        margin-top: 22px;
        padding-top: 10px;
        border-top: 1px solid #E6D9C8;
        text-align: center;
        font-size: 10px;
        color: #8A7E72;
        page-break-inside: avoid;
    }
`;

export interface DeliveryCertificatePrintPayload {
    logoUrl?: string | null;
    commercialName: string;
    brandMetaLine: string;
    taxIdLine?: string | null;
    deliveredDate: string;
    roundLabel: string;
    clientName: string;
    clientContact: string;
    creationName: string;
    authorizedBy: string;
    directorTitle: string;
    verifiedItems: { key: string; label: string }[];
    deliveryNotes?: string | null;
}

export function buildDeliveryCertificateHtmlA4(
    p: DeliveryCertificatePrintPayload
): string {
    const safeLogo = sanitizeSafeImageSrc(p.logoUrl);
    const items =
        p.verifiedItems.length > 0
            ? p.verifiedItems
            : [
                  {
                      key: 'default',
                      label: 'Prenda verificada en calce, acabados y empaque, entregada a entera satisfacción.',
                  },
              ];

    return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>${escapePrintHtml(`Acta Entrega - ${p.creationName}`)}</title>
<style>
${SHARED_A4_BASE_CSS}
.table-box {
    border: 1px solid #E6D9C8;
    border-radius: 6px;
    overflow: hidden;
    margin-bottom: 14px;
}
.table-head {
    background: #171411;
    color: #F8F2E9;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.9px;
    padding: 9px 12px;
}
.check-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    border-bottom: 1px solid #F0ECE3;
    page-break-inside: avoid;
}
.check-row:last-child { border-bottom: none; }
.check-mark {
    color: #2E5A39;
    font-weight: 700;
    font-size: 13px;
}
.check-label {
    font-size: 12px;
    color: #2D2620;
    line-height: 1.45;
}
.notes-box {
    background: #FAF8F5;
    border: 1px solid #E6D9C8;
    border-radius: 6px;
    padding: 10px 12px;
    margin-bottom: 14px;
    page-break-inside: avoid;
}
.notes-title {
    font-size: 9.5px;
    font-weight: 700;
    color: #8A6A4A;
    margin: 0 0 4px 0;
}
.notes-body {
    font-size: 11.5px;
    color: #4A4036;
    line-height: 1.5;
    margin: 0;
}
.seal-box {
    border: 1px solid #C5A880;
    background: #FDFBF7;
    border-radius: 6px;
    padding: 12px 14px;
    margin-bottom: 14px;
    page-break-inside: avoid;
}
.seal-title {
    font-size: 11.5px;
    font-weight: 700;
    color: #8A6A4A;
    margin: 0 0 4px 0;
}
.seal-sub {
    font-size: 11px;
    color: #4A4036;
    line-height: 1.45;
    margin: 0;
}
</style>
</head>
<body>
<div class="sheet">
    <div class="header">
        <div>
            ${safeLogo ? `<img class="brand-logo" src="${escapePrintHtml(safeLogo)}" alt="Logo Atelier" />` : ''}
            <h1 class="brand-title">ATELIER DE AUTOR</h1>
            <p class="brand-sub">${escapePrintHtml(p.commercialName.toUpperCase())}</p>
            <p class="brand-meta">${escapePrintHtml(p.brandMetaLine)}</p>
            ${p.taxIdLine ? `<p class="brand-meta">${escapePrintHtml(p.taxIdLine)}</p>` : ''}
        </div>
        <div class="code-box">
            <p class="code-label">ACTA CEREMONIAL</p>
            <p class="code-value">ENTREGA FINAL</p>
            <p class="code-date">Fecha: ${escapePrintHtml(p.deliveredDate)}</p>
            <p class="code-date">Ronda: ${escapePrintHtml(p.roundLabel)}</p>
        </div>
    </div>

    <div class="gold-divider"></div>

    <div class="info-grid">
        <div class="info-col">
            <p class="info-col-title">CLIENTA / TITULAR</p>
            <p class="info-name">${escapePrintHtml(p.clientName)}</p>
            <p class="info-detail">${escapePrintHtml(p.clientContact)}</p>
        </div>
        <div class="info-col">
            <p class="info-col-title">PIEZA ENTREGADA</p>
            <p class="info-name">${escapePrintHtml(p.creationName)}</p>
            <p class="info-detail">Autorizado por: ${escapePrintHtml(p.authorizedBy)}</p>
        </div>
    </div>

    <div class="table-box">
        <div class="table-head">PUNTOS DE VERIFICACIÓN DE ENTREGA Y CALCE CONFORME</div>
        ${items
            .map(
                (item) =>
                    `<div class="check-row"><span class="check-mark">✓</span><span class="check-label">${escapePrintHtml(item.label)}</span></div>`
            )
            .join('')}
    </div>

    ${
        p.deliveryNotes
            ? `<div class="notes-box"><p class="notes-title">OBSERVACIONES DEL CEREMONIAL DE ENTREGA</p><p class="notes-body">${escapePrintHtml(p.deliveryNotes)}</p></div>`
            : ''
    }

    <div class="seal-box">
        <p class="seal-title">👑 SELLO INMUTABLE DE ENTREGA A SATISFACCIÓN</p>
        <p class="seal-sub">Con la firma de esta acta se certifica que la clienta ha probado y recibido su prenda conforme en terminaciones, silueta y aplomo.</p>
    </div>

    <div class="signatures-row">
        <div class="signature-col">
            <div class="signature-line"></div>
            <p class="signature-name">${escapePrintHtml(p.authorizedBy)}</p>
            <p class="signature-role">${escapePrintHtml(p.directorTitle)}</p>
        </div>
        <div class="signature-col">
            <div class="signature-line"></div>
            <p class="signature-name">${escapePrintHtml(p.clientName)}</p>
            <p class="signature-role">Recibido a Entera Satisfacción</p>
        </div>
    </div>

    <div class="doc-footer">
        ${escapePrintHtml(p.commercialName)} · Acta oficial generada mediante Atelier Digital App
    </div>
</div>
</body>
</html>`;
}

export interface QuotePrintMaterialLine {
    label: string;
}

export interface QuotePrintPayload {
    logoUrl?: string | null;
    commercialName: string;
    brandMetaLine: string;
    taxIdLine?: string | null;
    quoteNumber: string;
    createdDate: string;
    validUntilDate: string;
    estimatedDeliveryDays?: number | null;
    clientName: string;
    creationName: string;
    currency: string;
    displayMode: 'detailed' | 'consolidated';
    materialsLines: QuotePrintMaterialLine[];
    materialsAmountFormatted: string;
    laborAmountFormatted: string;
    discountLabel?: string | null;
    discountAmountFormatted?: string | null;
    taxLabel?: string | null;
    taxAmountFormatted?: string | null;
    hasAdvance: boolean;
    advancePercentage: number;
    advanceAmountFormatted: string;
    balancePercentage: number;
    balanceAmountFormatted: string;
    totalAmountFormatted: string;
    currencyFullLabel: string;
    paymentInstructions?: string | null;
    termsAndConditions?: string | null;
    directorName: string;
    directorTitle: string;
}

export function buildQuoteHtmlA4(p: QuotePrintPayload): string {
    const safeLogo = sanitizeSafeImageSrc(p.logoUrl);

    const materialsListHtml =
        p.materialsLines.length > 0
            ? `<ul class="mat-list">${p.materialsLines
                  .map((m) => `<li>${escapePrintHtml(m.label)}</li>`)
                  .join('')}</ul>`
            : '';

    const conceptRowsHtml =
        p.displayMode === 'consolidated'
            ? `
            <tr>
                <td>
                    <div class="c-title">1. Telas Principales, Forros &amp; Avíos de Costura</div>
                    <div class="c-sub">Materiales según catálogo textil y metraje técnico facturable</div>
                    ${materialsListHtml}
                </td>
                <td class="right muted-col">Incluido</td>
            </tr>
            <tr>
                <td>
                    <div class="c-title">2. Modelado Anatómico, Patronaje CAD &amp; Confección</div>
                    <div class="c-sub">Trazado paramétrico, corte sastre y sesiones de fitting de prueba</div>
                </td>
                <td class="right price-col">${escapePrintHtml(p.totalAmountFormatted)}</td>
            </tr>`
            : `
            <tr>
                <td>
                    <div class="c-title">1. Telas Principales, Forros &amp; Avíos de Costura</div>
                    <div class="c-sub">Materiales según catálogo textil y metraje técnico facturable</div>
                    ${materialsListHtml}
                </td>
                <td class="right price-col">${escapePrintHtml(p.materialsAmountFormatted)}</td>
            </tr>
            <tr>
                <td>
                    <div class="c-title">2. Modelado Anatómico, Patronaje CAD &amp; Confección</div>
                    <div class="c-sub">Trazado paramétrico, corte sastre y sesiones de fitting de prueba</div>
                </td>
                <td class="right price-col">${escapePrintHtml(p.laborAmountFormatted)}</td>
            </tr>
            ${
                p.discountLabel && p.discountAmountFormatted
                    ? `<tr><td class="green-text">${escapePrintHtml(p.discountLabel)}</td><td class="right price-col green-text">${escapePrintHtml(p.discountAmountFormatted)}</td></tr>`
                    : ''
            }
            ${
                p.taxLabel && p.taxAmountFormatted
                    ? `<tr><td>${escapePrintHtml(p.taxLabel)}</td><td class="right price-col">${escapePrintHtml(p.taxAmountFormatted)}</td></tr>`
                    : ''
            }`;

    return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>${escapePrintHtml(`Cotizacion ${p.quoteNumber} - ${p.creationName}`)}</title>
<style>
${SHARED_A4_BASE_CSS}
table.quote-table {
    width: 100%;
    border-collapse: collapse;
    border: 1px solid #E6D9C8;
    border-radius: 6px;
    overflow: hidden;
    margin-bottom: 16px;
}
table.quote-table thead th {
    background: #171411;
    color: #F8F2E9;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.9px;
    padding: 9px 12px;
    text-align: left;
}
table.quote-table thead th.right { text-align: right; }
table.quote-table tbody td {
    padding: 10px 12px;
    border-bottom: 1px solid #F0ECE3;
    vertical-align: top;
    font-size: 11.5px;
    color: #2D2620;
}
table.quote-table tbody tr:last-child td { border-bottom: none; }
.right { text-align: right; }
.c-title { font-size: 12.5px; font-weight: 700; color: #171411; }
.c-sub { font-size: 10.5px; color: #6B6156; margin-top: 2px; }
.mat-list { margin: 5px 0 0 0; padding-left: 14px; font-size: 10px; color: #5C5248; }
.mat-list li { margin-bottom: 2px; }
.price-col { font-size: 12.5px; font-weight: 700; color: #171411; white-space: nowrap; }
.muted-col { font-size: 11px; color: #8A7E72; white-space: nowrap; }
.green-text { color: #3D6346; font-weight: 700; }
.totals-row {
    display: flex;
    gap: 14px;
    align-items: stretch;
    margin-bottom: 16px;
    page-break-inside: avoid;
}
.payment-box {
    flex: 1.35;
    background: #FAF8F5;
    border: 1px solid #E6D9C8;
    border-radius: 6px;
    padding: 12px;
}
.payment-title {
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 0.9px;
    color: #A78350;
    margin: 0 0 8px 0;
}
.pay-line {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: 11.5px;
    margin-bottom: 2px;
}
.pay-sub {
    font-size: 10px;
    color: #766B62;
    margin: 0 0 7px 10px;
}
.total-box {
    flex: 1;
    background: #171411;
    border-radius: 6px;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-end;
    text-align: right;
}
.total-label {
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 1px;
    color: #C5A880;
    margin: 0;
}
.total-val {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 22px;
    font-weight: 700;
    color: #F8F2E9;
    margin: 4px 0 2px 0;
}
.total-curr {
    font-size: 9px;
    font-weight: 600;
    color: #A79B8E;
    margin: 0;
}
.terms-box {
    background: #FAF8F5;
    border: 1px solid #EBE4D8;
    border-radius: 6px;
    padding: 10px 12px;
    margin-bottom: 12px;
    page-break-inside: avoid;
}
.terms-title {
    font-size: 9.5px;
    font-weight: 700;
    color: #8A6A4A;
    margin: 0 0 4px 0;
}
.terms-body {
    font-size: 10.5px;
    color: #5C5248;
    line-height: 1.45;
    white-space: pre-line;
    margin: 0;
}
</style>
</head>
<body>
<div class="sheet">
    <div class="header">
        <div>
            ${safeLogo ? `<img class="brand-logo" src="${escapePrintHtml(safeLogo)}" alt="Logo Atelier" />` : ''}
            <h1 class="brand-title">ATELIER DE AUTOR</h1>
            <p class="brand-sub">${escapePrintHtml(p.commercialName.toUpperCase())}</p>
            <p class="brand-meta">${escapePrintHtml(p.brandMetaLine)}</p>
            ${p.taxIdLine ? `<p class="brand-meta">${escapePrintHtml(p.taxIdLine)}</p>` : ''}
        </div>
        <div class="code-box">
            <p class="code-label">COTIZACIÓN FORMAL</p>
            <p class="code-value">${escapePrintHtml(p.quoteNumber)}</p>
            <p class="code-date">Fecha: ${escapePrintHtml(p.createdDate)}</p>
            <p class="code-date">Válida hasta: ${escapePrintHtml(p.validUntilDate)}</p>
            ${
                p.estimatedDeliveryDays
                    ? `<p class="code-date">Entrega estimada: ${escapePrintHtml(String(p.estimatedDeliveryDays))} días</p>`
                    : ''
            }
        </div>
    </div>

    <div class="gold-divider"></div>

    <div class="info-grid">
        <div class="info-col">
            <p class="info-col-title">DESTINATARIA / CLIENTA</p>
            <p class="info-name">${escapePrintHtml(p.clientName)}</p>
            <p class="info-detail">Encargo Privado de Atelier</p>
        </div>
        <div class="info-col">
            <p class="info-col-title">PIEZA DE ALTA COSTURA</p>
            <p class="info-name">${escapePrintHtml(p.creationName)}</p>
            <p class="info-detail">Trazado CAD 1:1 · Medidas Exclusivas</p>
        </div>
    </div>

    <table class="quote-table">
        <thead>
            <tr>
                <th>DESCRIPCIÓN DEL CONCEPTO</th>
                <th class="right">VALOR (${escapePrintHtml(p.currency)})</th>
            </tr>
        </thead>
        <tbody>
            ${conceptRowsHtml}
        </tbody>
    </table>

    <div class="totals-row">
        <div class="payment-box">
            <p class="payment-title">PROGRAMA DE PAGOS DE ALTA COSTURA</p>
            ${
                p.hasAdvance
                    ? `
                    <div class="pay-line">
                        <span>• Anticipo Inicial (${p.advancePercentage}%):</span>
                        <strong>${escapePrintHtml(p.advanceAmountFormatted)}</strong>
                    </div>
                    <p class="pay-sub">Requerido para aprovisionamiento de telas y trazado de patronaje CAD.</p>
                    <div class="pay-line">
                        <span>• Saldo Contra Entrega (${p.balancePercentage}%):</span>
                        <strong>${escapePrintHtml(p.balanceAmountFormatted)}</strong>
                    </div>
                    <p class="pay-sub">Pagadero tras la prueba final y entrega conforme de la prenda.</p>`
                    : `
                    <div class="pay-line">
                        <span>• Anticipo Inicial (0%):</span>
                        <strong>Sin anticipo</strong>
                    </div>
                    <div class="pay-line" style="margin-top: 4px;">
                        <span>• Pago Contra Entrega (100%):</span>
                        <strong>${escapePrintHtml(p.balanceAmountFormatted)}</strong>
                    </div>
                    <p class="pay-sub">Pagadero tras la prueba final y entrega conforme de la prenda.</p>`
            }
        </div>

        <div class="total-box">
            <p class="total-label">TOTAL PROPUESTA</p>
            <p class="total-val">${escapePrintHtml(p.totalAmountFormatted)}</p>
            <p class="total-curr">${escapePrintHtml(p.currencyFullLabel)}</p>
        </div>
    </div>

    ${
        p.paymentInstructions
            ? `<div class="terms-box"><p class="terms-title">INSTRUCCIONES DE PAGO</p><p class="terms-body">${escapePrintHtml(p.paymentInstructions)}</p></div>`
            : ''
    }

    ${
        p.termsAndConditions
            ? `<div class="terms-box"><p class="terms-title">TÉRMINOS Y CONDICIONES DEL ATELIER</p><p class="terms-body">${escapePrintHtml(p.termsAndConditions)}</p></div>`
            : ''
    }

    <div class="signatures-row">
        <div class="signature-col">
            <div class="signature-line"></div>
            <p class="signature-name">${escapePrintHtml(p.directorName)}</p>
            <p class="signature-role">${escapePrintHtml(p.directorTitle)}</p>
        </div>
        <div class="signature-col">
            <div class="signature-line"></div>
            <p class="signature-name">${escapePrintHtml(p.clientName)}</p>
            <p class="signature-role">Aceptación de Términos y Oferta</p>
        </div>
    </div>

    <div class="doc-footer">
        ${escapePrintHtml(p.commercialName)} · Documento confidencial generado mediante Atelier Digital App
    </div>
</div>
</body>
</html>`;
}

export interface ClearancePrintPaymentRow {
    date: string;
    concept: string;
    methodAndRef: string;
    amountFormatted: string;
}

export interface ClearancePrintPayload {
    logoUrl?: string | null;
    commercialName: string;
    brandMetaLine: string;
    taxIdLine?: string | null;
    clientName: string;
    clientEmail?: string | null;
    creationName: string;
    quoteNumber?: string | null;
    clearanceDateFormatted: string;
    currency: string;
    quotedTotalFormatted: string;
    totalPaidFormatted: string;
    pendingBalanceFormatted: string;
    payments: ClearancePrintPaymentRow[];
}

export function buildClearanceCertificateHtmlA4(
    p: ClearancePrintPayload
): string {
    const safeLogo = sanitizeSafeImageSrc(p.logoUrl);

    const rowsHtml =
        p.payments.length === 0
            ? `<tr><td colspan="4" style="text-align:center;color:#766B62;padding:14px;">Sin abonos registrados.</td></tr>`
            : p.payments
                  .map(
                      (row) => `
                <tr>
                    <td>${escapePrintHtml(row.date)}</td>
                    <td><strong>${escapePrintHtml(row.concept)}</strong></td>
                    <td>${escapePrintHtml(row.methodAndRef)}</td>
                    <td class="right"><strong>${escapePrintHtml(row.amountFormatted)}</strong></td>
                </tr>`
                  )
                  .join('');

    return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>${escapePrintHtml(`Paz y Salvo - ${p.creationName}`)}</title>
<style>
${SHARED_A4_BASE_CSS}
.clearance-badge {
    background: #F1F7F2;
    border: 1px solid #B7D9BF;
    border-radius: 6px;
    padding: 8px 14px;
    text-align: center;
}
.clearance-badge-title { font-size: 13px; font-weight: 700; color: #2F5C3A; margin: 0; }
.clearance-badge-sub { font-size: 9.5px; font-weight: 700; color: #3D6346; letter-spacing: 0.7px; margin: 2px 0 0 0; }
.doc-title {
    font-family: Georgia, "Times New Roman", serif;
    font-size: 16px;
    font-weight: 700;
    color: #171411;
    margin: 0 0 4px 0;
}
.doc-sub { font-size: 11.5px; color: #5C5248; line-height: 1.5; margin: 0 0 14px 0; }
.kpi-row {
    display: flex;
    gap: 12px;
    margin-bottom: 16px;
    page-break-inside: avoid;
}
.kpi-box {
    flex: 1;
    background: #FAF8F5;
    border: 1px solid #E6D9C8;
    border-radius: 6px;
    padding: 10px 12px;
}
.kpi-box.cleared { background: #F1F7F2; border-color: #B7D9BF; }
.kpi-lbl { font-size: 9px; font-weight: 700; color: #8A6A4A; margin: 0; }
.kpi-val { font-family: Georgia, "Times New Roman", serif; font-size: 15px; font-weight: 700; color: #171411; margin: 4px 0 0 0; }
.section-lbl { font-size: 10px; font-weight: 700; letter-spacing: 0.8px; color: #8A6A4A; margin: 0 0 8px 0; }
table.pay-table {
    width: 100%;
    border-collapse: collapse;
    border: 1px solid #E6D9C8;
    border-radius: 6px;
    overflow: hidden;
}
table.pay-table thead th {
    background: #171411;
    color: #F8F2E9;
    font-size: 9.5px;
    font-weight: 700;
    padding: 8px 10px;
    text-align: left;
}
table.pay-table thead th.right { text-align: right; }
table.pay-table tbody td {
    padding: 8px 10px;
    border-bottom: 1px solid #F0ECE3;
    font-size: 11px;
    color: #2D2620;
}
table.pay-table tbody tr:last-child td { border-bottom: none; }
.right { text-align: right; }
.single-sign {
    width: 260px;
    margin: 34px auto 0 auto;
    text-align: center;
    page-break-inside: avoid;
}
</style>
</head>
<body>
<div class="sheet">
    <div class="header">
        <div>
            ${safeLogo ? `<img class="brand-logo" src="${escapePrintHtml(safeLogo)}" alt="Logo Atelier" />` : ''}
            <h1 class="brand-title">${escapePrintHtml(p.commercialName.toUpperCase())}</h1>
            <p class="brand-meta">${escapePrintHtml(p.brandMetaLine)}</p>
            ${p.taxIdLine ? `<p class="brand-meta">${escapePrintHtml(p.taxIdLine)}</p>` : ''}
        </div>
        <div class="clearance-badge">
            <p class="clearance-badge-title">PAZ Y SALVO</p>
            <p class="clearance-badge-sub">100% CUBIERTO</p>
        </div>
    </div>

    <div class="gold-divider"></div>

    <h2 class="doc-title">CONSTANCIA DE PAZ Y SALVO FINANCIERO</h2>
    <p class="doc-sub">
        El Atelier By Katherine Carroll certifica que el encargo descrito a continuación ha sido cubierto en su totalidad conforme a la cotización formal aprobada.
    </p>

    <div class="info-grid">
        <div class="info-col">
            <p class="info-col-title">CLIENTA TITULAR</p>
            <p class="info-name">${escapePrintHtml(p.clientName)}</p>
            ${p.clientEmail ? `<p class="info-detail">${escapePrintHtml(p.clientEmail)}</p>` : ''}
        </div>
        <div class="info-col">
            <p class="info-col-title">CREACIÓN / PIEZA</p>
            <p class="info-name">${escapePrintHtml(p.creationName)}</p>
            ${p.quoteNumber ? `<p class="info-detail">Cotización: ${escapePrintHtml(p.quoteNumber)}</p>` : ''}
        </div>
        <div class="info-col">
            <p class="info-col-title">FECHA DE LIQUIDACIÓN</p>
            <p class="info-name">${escapePrintHtml(p.clearanceDateFormatted)}</p>
            <p class="info-detail">Moneda: ${escapePrintHtml(p.currency)}</p>
        </div>
    </div>

    <div class="kpi-row">
        <div class="kpi-box">
            <p class="kpi-lbl">TOTAL ACORDADO</p>
            <p class="kpi-val">${escapePrintHtml(p.quotedTotalFormatted)}</p>
        </div>
        <div class="kpi-box">
            <p class="kpi-lbl">TOTAL ABONADO</p>
            <p class="kpi-val" style="color:#3D6346;">${escapePrintHtml(p.totalPaidFormatted)}</p>
        </div>
        <div class="kpi-box cleared">
            <p class="kpi-lbl">SALDO PENDIENTE</p>
            <p class="kpi-val" style="color:#3D6346;">${escapePrintHtml(p.pendingBalanceFormatted)}</p>
        </div>
    </div>

    <p class="section-lbl">HISTORIAL DE PAGOS RECIBIDOS</p>
    <table class="pay-table">
        <thead>
            <tr>
                <th>FECHA</th>
                <th>CONCEPTO</th>
                <th>MEDIO / REFERENCIA</th>
                <th class="right">MONTO</th>
            </tr>
        </thead>
        <tbody>
            ${rowsHtml}
        </tbody>
    </table>

    <div class="single-sign">
        <div class="signature-line"></div>
        <p class="signature-name">By Katherine Carroll</p>
        <p class="signature-role">Dirección de Atelier · Alta Costura</p>
    </div>

    <div class="doc-footer">
        ${escapePrintHtml(p.commercialName)} · Constancia generada mediante Atelier Digital App
    </div>
</div>
</body>
</html>`;
}

export interface PortalFinancialStatementA4Params {
    commercialName: string;
    creationName: string;
    quoteNumber?: string | null;
    quoteStatusLabel?: string | null;
    currencyLabel: string;
    quotedTotalFormatted: string;
    paidTotalFormatted: string;
    pendingBalanceFormatted: string;
    validUntilFormatted?: string | null;
    scheduleSummary?: string | null;
    termsText?: string | null;
    paymentRows: {
        dateFormatted: string;
        typeLabel: string;
        methodLabel: string;
        reference: string;
        amountFormatted: string;
    }[];
}

export function buildPortalFinancialStatementHtmlA4(
    p: PortalFinancialStatementA4Params,
): string {
    const rowsHtml =
        p.paymentRows.length > 0
            ? p.paymentRows
                  .map(
                      (r) => `
            <tr>
                <td>${escapePrintHtml(r.dateFormatted)}</td>
                <td>${escapePrintHtml(r.typeLabel)}</td>
                <td>${escapePrintHtml(r.methodLabel)}${r.reference ? ` · Ref: ${escapePrintHtml(r.reference)}` : ''}</td>
                <td class="right">${escapePrintHtml(r.amountFormatted)}</td>
            </tr>`,
                  )
                  .join('')
            : `<tr><td colspan="4" style="text-align:center;color:#766B62;padding:14px;">Sin abonos registrados hasta la fecha.</td></tr>`;

    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Estado de Cuenta · ${escapePrintHtml(p.creationName)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #171411; background: #FFFFFF; }
  .sheet { max-width: 760px; margin: 0 auto; padding: 12px 4px; }
  .top-band { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #DFBD83; padding-bottom: 14px; margin-bottom: 18px; }
  .brand-eyebrow { font-size: 10px; font-weight: 700; letter-spacing: 1.8px; color: #A78350; margin: 0 0 4px 0; text-transform: uppercase; }
  .brand-title { font-family: Georgia, serif; font-size: 24px; margin: 0; color: #171411; }
  .doc-pill { background: #171411; color: #DFBD83; font-size: 10px; font-weight: 700; letter-spacing: 1.1px; padding: 6px 12px; border-radius: 999px; }
  .info-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; background: #F8F2E9; border: 1px solid #E6D9C8; border-radius: 10px; padding: 14px; margin-bottom: 18px; }
  .info-lbl { font-size: 10px; font-weight: 700; color: #8A6A4A; letter-spacing: 0.7px; margin: 0 0 3px 0; text-transform: uppercase; }
  .info-val { font-size: 13px; font-weight: 700; color: #171411; margin: 0; }
  .kpi-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
  .kpi-box { border: 1px solid #E6D9C8; border-radius: 10px; padding: 12px 14px; background: #FAF5EE; }
  .kpi-lbl { font-size: 10px; font-weight: 700; color: #766B62; letter-spacing: 0.6px; margin: 0 0 4px 0; }
  .kpi-val { font-family: Georgia, serif; font-size: 18px; font-weight: 700; color: #171411; margin: 0; }
  .section-lbl { font-size: 11px; font-weight: 700; letter-spacing: 1.1px; color: #8A6A4A; margin: 0 0 8px 0; text-transform: uppercase; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 12px; }
  th { text-align: left; padding: 9px 10px; background: #171411; color: #F8F2E9; font-size: 10px; letter-spacing: 0.8px; }
  td { padding: 9px 10px; border-bottom: 1px solid #E6D9C8; color: #2B241E; }
  .right { text-align: right; font-weight: 700; }
  .notes-box { background: #F8F2E9; border: 1px solid #E6D9C8; border-radius: 8px; padding: 12px 14px; font-size: 11px; color: #4C423A; line-height: 1.5; margin-bottom: 18px; }
  .footer { font-size: 10px; color: #766B62; border-top: 1px solid #E6D9C8; padding-top: 10px; text-align: center; }
</style>
</head>
<body>
<div class="sheet">
  <div class="top-band">
    <div>
      <p class="brand-eyebrow">${escapePrintHtml(p.commercialName)} · SALÓN PRIVADO DE CLIENTA</p>
      <h1 class="brand-title">${escapePrintHtml(p.creationName)}</h1>
    </div>
    <div class="doc-pill">${escapePrintHtml(p.quoteStatusLabel || 'ESTADO DE CUENTA')}</div>
  </div>
  <div class="info-grid">
    <div><p class="info-lbl">Referencia</p><p class="info-val">${escapePrintHtml(p.quoteNumber || 'Dossier Privado')}</p></div>
    <div><p class="info-lbl">Moneda</p><p class="info-val">${escapePrintHtml(p.currencyLabel)}</p></div>
    <div><p class="info-lbl">Vigencia</p><p class="info-val">${escapePrintHtml(p.validUntilFormatted || 'Vigente en dossier')}</p></div>
  </div>
  <div class="kpi-row">
    <div class="kpi-box"><p class="kpi-lbl">VALOR ACORDADO</p><p class="kpi-val">${escapePrintHtml(p.quotedTotalFormatted)}</p></div>
    <div class="kpi-box"><p class="kpi-lbl">ABONOS REGISTRADOS</p><p class="kpi-val">${escapePrintHtml(p.paidTotalFormatted)}</p></div>
    <div class="kpi-box"><p class="kpi-lbl">SALDO PENDIENTE</p><p class="kpi-val">${escapePrintHtml(p.pendingBalanceFormatted)}</p></div>
  </div>
  <p class="section-lbl">Historial de Pagos y Abonos</p>
  <table>
    <thead><tr><th>Fecha</th><th>Concepto</th><th>Medio / Referencia</th><th class="right">Monto</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  ${
      p.scheduleSummary || p.termsText
          ? `<div class="notes-box">${p.scheduleSummary ? `<strong>Plan de pagos:</strong> ${escapePrintHtml(p.scheduleSummary)}<br/>` : ''}${p.termsText ? `<strong>Condiciones:</strong> ${escapePrintHtml(p.termsText)}` : ''}</div>`
          : ''
  }
  <div class="footer">${escapePrintHtml(p.commercialName)} · Documento consultivo emitido desde tu Salón Privado M09</div>
</div>
</body>
</html>`;
}
