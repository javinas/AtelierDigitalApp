// ==============================================================================
// ATELIER DIGITAL — VALORES PREDETERMINADOS Y ACTIVOS DE LANDING (A–F)
// Archivo: src/data/landingDefaults.ts
// ==============================================================================
// Fuente central parametrizable de la portada pública. Todos los textos,
// imágenes, tarjetas e interruptores pueden personalizarse desde la tabla
// public.landing_showcase_config o editarse en Configuración del Atelier.
// ==============================================================================

import { ImageSourcePropType } from 'react-native';
import { LOCAL_EDITORIAL_ASSETS } from './editorialDefaults';
import { LandingShowcaseConfig } from '../types/landingConfig';

export const LOCAL_LANDING_ASSETS: Record<string, number> = {
    ...LOCAL_EDITORIAL_ASSETS,
    'local:editorial/katherine-portrait': require('../../assets/editorial/katherine_carroll_portrait.jpg'),
    'local:editorial/atelier-workspace': require('../../assets/editorial/legal_atelier_workspace.jpg'),
    'local:editorial/portal-salon-hero': require('../../assets/editorial/portal_salon_hero.jpg'),
    'local:editorial/ai-craftsmanship': require('../../assets/editorial/legal_ai_craftsmanship.jpg'),
    'local:garments/corset': require('../../assets/garments/corset.jpg'),
    'local:garments/draped-asymmetric': require('../../assets/garments/draped_asymmetric_dress.jpg'),
    'local:garments/bridal-gown': require('../../assets/garments/bridal_gown.jpg'),
    'local:garments/evening-gown': require('../../assets/garments/evening_gown.jpg'),
    'local:cards/card-fabrics': require('../../assets/cards/card_fabrics.jpg'),
};

export const LOCAL_LANDING_ASSET_OPTIONS: readonly { key: string; label: string }[] = [
    { key: 'local:editorial/katherine-portrait', label: 'Retrato Oficial · Katherine Carroll' },
    { key: 'local:editorial/atelier-workspace', label: 'Espacio Creativo del Atelier' },
    { key: 'local:editorial/portal-salon-hero', label: 'Salón Privado de Diseño de Autor (M09)' },
    { key: 'local:garments/corset', label: 'Corsetería & Estructura de Autor' },
    { key: 'local:garments/draped-asymmetric', label: 'Drapeado Asimétrico sobre Maniquí' },
    { key: 'local:garments/evening-gown', label: 'Vestido de Gala & Pedrería' },
    { key: 'local:garments/bridal-gown', label: 'Diseño de Autor Nupcial' },
    { key: 'local:cards/card-fabrics', label: 'Curaduría Textil & Sedas' },
    { key: 'local:runway7/save-the-date-atelier-lace', label: 'Runway 7 · Vestido Blanco & Encaje Negro' },
    { key: 'local:runway7/buy-tickets-silver-gala', label: 'Runway 7 · Vestido de Gala Pedrería Plata' },
];

export function isSafeLandingUrl(value?: string | null): boolean {
    if (!value || typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (trimmed.startsWith('local:')) {
        return Boolean(LOCAL_LANDING_ASSETS[trimmed]);
    }
    return /^https:\/\/[^\s]+$/i.test(trimmed);
}

export function resolveLandingImageSource(
    pathOrUrl?: string | null,
    fallbackKey: string = 'local:editorial/atelier-workspace',
): ImageSourcePropType {
    const candidate = (pathOrUrl || '').trim();
    if (candidate.startsWith('local:') && LOCAL_LANDING_ASSETS[candidate]) {
        return LOCAL_LANDING_ASSETS[candidate];
    }
    if (/^https:\/\/[^\s]+$/i.test(candidate)) {
        return { uri: candidate };
    }
    return LOCAL_LANDING_ASSETS[fallbackKey] || LOCAL_LANDING_ASSETS['local:editorial/atelier-workspace'];
}

export const DEFAULT_LANDING_CONFIG: LandingShowcaseConfig = {
    version: 2,
    sections: {
        showAuthorAtelier: true,
        showBespokeJourney: true,
        showMaterialCraft: true,
        showPortalPreview: true,
        showAtelierVoices: true,
        showFaqSection: true,
        showConciergeFab: true,
        showBrandArchive: true,
    },
    authorAtelier: {
        syncIdentityFromAtelierSettings: true,
        overline_es: 'LA AUTORA & EL ATELIER · BARRANQUILLA, COLOMBIA',
        overline_en: 'THE DESIGNER & ATELIER · BARRANQUILLA, COLOMBIA',
        headline_es: 'Katherine Carroll · Más de 15 años en Diseño de Autor',
        headline_en: 'Katherine Carroll · Over 15 Years in Couture',
        paragraph1_es:
            'Diseñadora de modas colombiana con más de 15 años de experiencia en diseño de autor. Desde su atelier en Villa Carolina, Barranquilla, concibe piezas a medida que equilibran siluetas sofisticadas, fibras naturales y detalles elaborados a mano.',
        paragraph1_en:
            'Colombian fashion designer with over 15 years of experience in couture. From her atelier in Villa Carolina, Barranquilla, she creates bespoke pieces uniting sophisticated silhouettes, natural fabrics, and handcrafted details.',
        paragraph2_es:
            'Su colección Fall/Winter 2027 «Barranquilla: Alma del Caribe», seleccionada para el showcase especial Made in Colombia de Runway 7 (New York Fashion Week), celebra la herencia caribeña a través del resortwear de lujo y la confección de autor.',
        paragraph2_en:
            'Her Fall/Winter 2027 collection "Barranquilla: Alma del Caribe," featured in Runway 7’s Made in Colombia showcase during New York Fashion Week, celebrates Caribbean heritage through luxury resortwear and signature tailoring.',
        portrait_image_path: 'local:editorial/katherine-portrait',
        portrait_badge_es: '15+ AÑOS EN DISEÑO DE AUTOR',
        portrait_badge_en: '15+ YEARS IN COUTURE',
        portrait_name_fallback: 'Katherine Carroll',
        portrait_role_es: 'Diseñadora Colombiana · Ready to Wear & Diseño de Autor',
        portrait_role_en: 'Colombian Fashion Designer · Ready to Wear & Couture',
        workspace_image_path: 'local:editorial/atelier-workspace',
        workspace_badge_es: 'EL ESPACIO CREATIVO · BARRANQUILLA',
        workspace_badge_en: 'THE CREATIVE ATELIER · BARRANQUILLA',
        workspace_title_es: 'Oficio artesanal, patronaje propio y curaduría textil',
        workspace_title_en: 'Artisanal craftsmanship, bespoke patternmaking & textile curation',
        workspace_ai_note_es: '✦ Escena editorial ilustrativa del taller asistida con IA',
        workspace_ai_note_en: '✦ Illustrative editorial atelier scene assisted by AI',
        workspace_is_ai_assisted: true,
        primary_cta_es: 'EXPLORAR EN THE JOURNAL →',
        primary_cta_en: 'EXPLORE IN THE JOURNAL →',
        secondary_cta_es: 'SOLICITAR CITA PREVIA',
        secondary_cta_en: 'REQUEST PRIVATE APPOINTMENT',
        runway_profile_url: 'https://runway7fashion.com/katherine-carroll/',
        runway_profile_label_es: 'Ver ficha oficial en Runway 7 ↗',
        runway_profile_label_en: 'View official Runway 7 profile ↗',
        facts: [
            {
                id: 'fact-experience',
                value_es: '+15 Años',
                value_en: '15+ Years',
                label_es: 'Experiencia en diseño de autor y confección a medida',
                label_en: 'Verified experience in bespoke design & custom tailoring',
                visible: true,
            },
            {
                id: 'fact-runway7',
                value_es: 'Runway 7 NYFW',
                value_en: 'Runway 7 NYFW',
                label_es: '10 feb 2027 · 7:00 PM ET · Made in Colombia',
                label_en: 'Feb 10, 2027 · 7:00 PM ET · Made in Colombia',
                visible: true,
            },
            {
                id: 'fact-collection',
                value_es: 'Alma del Caribe',
                value_en: 'Alma del Caribe',
                label_es: 'Fibras naturales, siluetas sofisticadas y detalle a mano',
                label_en: 'Natural fabrics, sophisticated silhouettes & handwork',
                visible: true,
            },
        ],
    },
    bespokeJourney: {
        overline_es: 'EL VIAJE BESPOKE · PROCESO DE DISEÑO DE AUTOR',
        overline_en: 'THE BESPOKE JOURNEY · BESPOKE DESIGN PROCESS',
        title_es: 'Tu pieza en cuatro actos',
        title_en: 'Your bespoke piece in four acts',
        subtitle_es:
            'No trabajamos con moldes masivos. Cada proyecto avanza bajo un cronograma acordado según el diseño, sus textiles y la fecha de tu ocasión.',
        subtitle_en:
            'We never rely on mass-produced molds. Every commission follows a tailored schedule aligned with design complexity, textiles, and your event date.',
        exclusivity_note_es:
            'Cupos cuidados por temporada para dedicar el tiempo artesanal que cada prenda merece.',
        exclusivity_note_en:
            'Seasonal capacity is carefully paced to protect the artisanal attention every garment requires.',
        primary_cta_es: 'AGENDAR CONSULTA INICIAL →',
        primary_cta_en: 'BOOK INITIAL CONSULTATION →',
        secondary_cta_es: 'VER PROCESO DE EXCLUSIVIDAD',
        secondary_cta_en: 'EXPLORE EXCLUSIVITY PROCESS',
        acts: [
            {
                id: 'act-1',
                code_es: 'ACTO I',
                code_en: 'ACT I',
                badge_es: 'CONSULTA PRIVADA',
                badge_en: 'PRIVATE CONSULTATION',
                title_es: 'Conversación & Visión',
                title_en: 'Dialogue & Vision',
                desc_es:
                    'Escuchamos tu idea, el contexto del evento y tus preferencias de estilo para trazar el punto de partida ideal.',
                desc_en:
                    'We listen to your inspiration, occasion context, and personal silhouette preferences to establish your creative direction.',
                tags_es: ['Presencial o Virtual', 'Asesoría Directa'],
                tags_en: ['In-Atelier or Virtual', 'Personal Guidance'],
                progress_pct: 25,
                visible: true,
            },
            {
                id: 'act-2',
                code_es: 'ACTO II',
                code_en: 'ACT II',
                badge_es: 'DISEÑO & CURADURÍA',
                badge_en: 'DESIGN & CURATION',
                title_es: 'Propuesta & Textiles',
                title_en: 'Concept & Textiles',
                desc_es:
                    'Definimos silueta, paleta de colores, bocetos y selección de sedas, linos, encajes o aplicaciones ornamentales.',
                desc_en:
                    'We define silhouette architecture, color palette, sketches, and curated natural fabrics, lace, or hand embellishments.',
                tags_es: ['Moodboard & Paleta', 'Curaduría Textil'],
                tags_en: ['Moodboard & Palette', 'Textile Selection'],
                progress_pct: 50,
                visible: true,
            },
            {
                id: 'act-3',
                code_es: 'ACTO III',
                code_en: 'ACT III',
                badge_es: 'PATRONAJE & CALCE',
                badge_en: 'PATTERNING & FIT',
                title_es: 'Corte, Armado & Pruebas',
                title_en: 'Cutting, Craft & Fittings',
                desc_es:
                    'Tomamos tus medidas, construimos patronaje propio y realizamos sesiones de prueba (fitting) para afinar cada caída.',
                desc_en:
                    'We record precise measurements, draft custom patterns, and guide dedicated fitting sessions until every drape feels effortless.',
                tags_es: ['Patronaje a Medida', 'Pruebas en Probador'],
                tags_en: ['Bespoke Patternmaking', 'Dedicated Fittings'],
                progress_pct: 75,
                visible: true,
            },
            {
                id: 'act-4',
                code_es: 'ACTO IV',
                code_en: 'ACT IV',
                badge_es: 'ACABADOS & ENTREGA',
                badge_en: 'FINISHING & HANDOVER',
                title_es: 'Detalles & Entrega Final',
                title_en: 'Handwork & Final Delivery',
                desc_es:
                    'Ejecutamos costuras finas, bordados o pedrería y coordinamos la entrega oficial de tu prenda lista para estrenar.',
                desc_en:
                    'We complete couture hand-finishing and beadwork before coordinating the official handover of your finished garment.',
                tags_es: ['Acabados a Mano', 'Entrega Ceremonial'],
                tags_en: ['Hand-Finished Craft', 'Official Handover'],
                progress_pct: 100,
                visible: true,
            },
        ],
        modalities: [
            {
                id: 'modality-atelier',
                eyebrow_es: 'ATELIER · BARRANQUILLA',
                eyebrow_en: 'ATELIER · BARRANQUILLA',
                title_es: 'Atelier Privado · Villa Carolina, Barranquilla',
                title_en: 'Private Atelier · Villa Carolina, Barranquilla',
                desc_es:
                    'Atención previa cita en nuestro salón principal para selección de telas, toma de medidas y sesiones de fitting.',
                desc_en:
                    'By-appointment sessions in our primary fitting salon for fabric curation, measurement capture, and fittings.',
                visible: true,
            },
            {
                id: 'modality-virtual',
                eyebrow_es: 'DIGITAL & GLOBAL',
                eyebrow_en: 'DIGITAL & GLOBAL',
                title_es: 'Asesoría Virtual & Coordinación a Distancia',
                title_en: 'Virtual Consultation & Remote Coordination',
                desc_es:
                    'Primer encuentro por videoconsulta para clientas en otras ciudades o el exterior que desean iniciar su diseño a medida.',
                desc_en:
                    'Initial video consultation for clients traveling or abroad wishing to begin a custom couture commission.',
                visible: true,
            },
        ],
    },
    materialCraft: {
        overline_es: 'VERDAD MATERIAL & EL OFICIO · SAVOIR-FAIRE',
        overline_en: 'MATERIAL TRUTH & CRAFTSMANSHIP · SAVOIR-FAIRE',
        title_es: 'Texturas nobles y arquitectura hecha a mano',
        title_en: 'Noble textiles and handcrafted garment architecture',
        subtitle_es:
            'Explora de cerca las técnicas constructivas, sedas naturales y terminaciones minuciosas que definen cada pieza del atelier.',
        subtitle_en:
            'Inspect the structural couture techniques, natural fabrics, and meticulous handwork defining every piece created in our studio.',
        cta_es: 'DESCUBRIR LÍNEAS DE CREACIÓN →',
        cta_en: 'EXPLORE CREATION LINES →',
        items: [
            {
                id: 'craft-corsetry',
                code: '01',
                category_es: 'ESTRUCTURA INTERNA',
                category_en: 'INTERNAL ARCHITECTURE',
                title_es: 'Corsetería & Patronaje Anatómico',
                title_en: 'Couture Corsetry & Anatomical Patterning',
                detail_es:
                    'Entretelas de precisión, ballenas estructuradas y escotes esculpidos a tus medidas exactas para sostén cómodo y postura estilizada.',
                detail_en:
                    'Precision interlinings, contoured boning, and necklines sculpted to your exact measurements for effortless support and poise.',
                badge_es: 'Calce de Autor',
                badge_en: 'Signature Fit',
                image_path: 'local:garments/corset',
                is_ai_assisted_photo: true,
                visible: true,
            },
            {
                id: 'craft-draping',
                code: '02',
                category_es: 'MODELADO EN MANIQUÍ',
                category_en: 'MANNEQUIN DRAPING',
                title_es: 'Drapeados Asimétricos & Caída Fluida',
                title_en: 'Asymmetric Draping & Fluid Movement',
                detail_es:
                    'Pliegues trabajados directamente sobre el maniquí respetando el hilo del tejido para lograr siluetas esculturales con movimiento natural.',
                detail_en:
                    'Hand-pinned folds sculpted directly on the dress form along the grainline for fluid, architectural silhouettes.',
                badge_es: 'Técnica de Taller',
                badge_en: 'Atelier Technique',
                image_path: 'local:garments/draped-asymmetric',
                is_ai_assisted_photo: true,
                visible: true,
            },
            {
                id: 'craft-textiles',
                code: '03',
                category_es: 'CURADURÍA TEXTIL',
                category_en: 'TEXTILE CURATION',
                title_es: 'Sedas, Linos Naturales & Encajes Finos',
                title_en: 'Silks, Natural Linens & Fine Laces',
                detail_es:
                    'Selección cuidadosa de mikados, crepés, gasas y fibras naturales pensadas para el clima caribeño y galas de noche.',
                detail_en:
                    'Thoughtful curation of mikados, crepes, chiffons, and breathable natural fibers tailored to Caribbean light and evening galas.',
                badge_es: 'Fibras Seleccionadas',
                badge_en: 'Curated Fabrics',
                image_path: 'local:cards/card-fabrics',
                is_ai_assisted_photo: true,
                visible: true,
            },
            {
                id: 'craft-beadwork',
                code: '04',
                category_es: 'DISEÑO DE AUTOR & ACABADOS',
                category_en: 'COUTURE FINISHING',
                title_es: 'Bordado Artesanal, Pedrería & Costura Fina',
                title_en: 'Hand Embroidery, Beadwork & Fine Finishes',
                detail_es:
                    'Apliques florales, terminaciones invisibles, forros suaves y detalles festivos o de gala elaborados puntada a puntada.',
                detail_en:
                    'Floral appliqués, invisible hems, silk linings, and hand-stitched embellishments crafted stitch by stitch.',
                badge_es: 'Hecho a Mano',
                badge_en: 'Hand-Finished',
                image_path: 'local:garments/evening-gown',
                is_ai_assisted_photo: true,
                visible: true,
            },
        ],
    },
    portalPreview: {
        overline_es: 'EXPERIENCIA DIGITAL EXCLUSIVA · MÓDULO M09',
        overline_en: 'EXCLUSIVE DIGITAL EXPERIENCE · SALON PORTAL',
        title_es: 'Tu Salón Privado dentro de Atelier Digital',
        title_en: 'Your Private Couture Salon inside Atelier Digital',
        subtitle_es:
            'Cada clienta con ingreso habilitado disfruta un espacio confidencial para acompañar en vivo la evolución de su prenda, aprobar propuestas y acceder a privilegios de la casa.',
        subtitle_en:
            'Each approved client gains access to a confidential private salon to follow garment progress in real time, review proposals, and unlock exclusive atelier privileges.',
        hero_image_path: 'local:editorial/portal-salon-hero',
        hero_badge_es: 'SALÓN PRIVADO M09 · ACCESO POR INVITACIÓN',
        hero_badge_en: 'PRIVATE SALON M09 · BY INVITATION',
        hero_ai_note_es: '✦ Escena editorial ilustrativa del Salón Privado asistida con IA',
        hero_ai_note_en: '✦ Illustrative editorial Private Salon scene assisted by AI',
        hero_is_ai_assisted: true,
        privacy_note_es:
            'Acceso verificado por aprobación de Katherine Carroll · Protección Zero Trust y Ley 1581 de 2012.',
        privacy_note_en:
            'Access verified upon Katherine Carroll’s approval · Zero-Trust privacy and statutory data protection.',
        cta_register_es: 'SOLICITAR ACCESO AL SALÓN (+18) →',
        cta_register_en: 'REQUEST SALON ACCESS (18+) →',
        cta_login_es: 'YA TENGO CREDENCIALES',
        cta_login_en: 'SIGN IN TO MY SALON',
        cta_client_portal_es: 'ENTRAR A MI SALÓN PRIVADO →',
        cta_client_portal_en: 'ENTER MY PRIVATE SALON →',
        benefits: [
            {
                id: 'benefit-stages',
                code: '01',
                title_es: 'Seguimiento en 8 Etapas',
                title_en: '8-Stage Craft Tracking',
                desc_es:
                    'Visualiza el avance real de tu prenda desde Planificación, Corte y Armado hasta las Pruebas y Entrega Final.',
                desc_en:
                    'Track your garment live from Planning, Cutting, and Assembly through Fittings and Final Handover.',
                visible: true,
            },
            {
                id: 'benefit-moodboard',
                code: '02',
                title_es: 'Moodboard & Paleta Privada',
                title_en: 'Private Moodboard & Palette',
                desc_es:
                    'Consulta la arquitectura de tu silueta, galería de bocetos de autor y muestras textiles autorizadas por Katherine.',
                desc_en:
                    'Review silhouette architecture, curated designer sketches, and authorized textile swatches.',
                visible: true,
            },
            {
                id: 'benefit-fittings',
                code: '03',
                title_es: 'Agenda, Medidas & Pruebas',
                title_en: 'Appointments, Measurements & Fittings',
                desc_es:
                    'Accede a tu historial de sesiones antropométricas certificadas, fechas de citas en probador y visto bueno de calce.',
                desc_en:
                    'View certified anthropometric session history, scheduled atelier fittings, and fit approvals.',
                visible: true,
            },
            {
                id: 'benefit-vip',
                code: '04',
                title_es: 'Concierge & Privilegios VIP',
                title_en: 'Concierge & VIP Privileges',
                desc_es:
                    'Canal directo con el atelier, respaldo de cotizaciones en PDF A4 y beneficios exclusivos de The Journal para clientas.',
                desc_en:
                    'Direct atelier concierge, printable A4 quotes, and private Journal VIP previews and privileges.',
                visible: true,
            },
        ],
    },
    atelierVoices: {
        overline_es: 'VOCES DEL ATELIER · EXPERIENCIA DE CALCE',
        overline_en: 'VOICES OF THE ATELIER · BESPOKE FIT EXPERIENCE',
        title_es: 'Lo que viven nuestras clientas en cada prueba',
        title_en: 'What our clients experience at every fitting',
        subtitle_es:
            'Más que una prenda terminada, cada encargo es un acompañamiento cercano desde la primera conversación hasta el gran día.',
        subtitle_en:
            'Beyond the finished garment, every commission is an intimate journey from initial dialogue to celebration day.',
        press_strip_es:
            'PROYECCIÓN INTERNACIONAL · RUNWAY 7 NYFW · MADE IN COLOMBIA · ATELIER BARRANQUILLA',
        press_strip_en:
            'INTERNATIONAL SHOWCASE · RUNWAY 7 NYFW · MADE IN COLOMBIA · BARRANQUILLA ATELIER',
        items: [
            {
                id: 'voice-gala',
                code: '01',
                quote_es:
                    '«Desde la selección de la seda hasta la última prueba en el probador, sentí que el diseño fue esculpido pensando en mi postura y comodidad durante toda la noche.»',
                quote_en:
                    '“From the first silk swatch to the final fitting, the gown felt sculpted specifically for my posture and effortless comfort all evening.”',
                author_es: 'Clienta de Diseño de Autor',
                author_en: 'Bespoke Design Client',
                occasion_es: 'Gala de Noche · Barranquilla',
                occasion_en: 'Evening Gala · Barranquilla',
                visible: true,
            },
            {
                id: 'voice-ceremony',
                code: '02',
                quote_es:
                    '«Poder seguir cada etapa y revisar las pruebas con Katherine nos dio tranquilidad absoluta. Los acabados a mano en el encaje marcaron toda la diferencia.»',
                quote_en:
                    '“Following every stage and reviewing the fitting rounds with Katherine gave us complete peace of mind. The hand-finished lace made all the difference.”',
                author_es: 'Clienta Ceremonial',
                author_en: 'Ceremonial Couture Client',
                occasion_es: 'Celebración Familiar · Confección a Medida',
                occasion_en: 'Family Milestone · Bespoke Tailoring',
                visible: true,
            },
            {
                id: 'voice-remote',
                code: '03',
                quote_es:
                    '«Iniciamos la asesoría por videollamada desde fuera de la ciudad y al llegar a Barranquilla para la prueba final el calce ya estaba prácticamente perfecto.»',
                quote_en:
                    '“We began our consultation by video call from out of town, and when I arrived in Barranquilla for the final fitting, the fit was already remarkably accurate.”',
                author_es: 'Clienta Internacional',
                author_en: 'International Client',
                occasion_es: 'Asesoría Virtual & Fitting Presencial',
                occasion_en: 'Virtual Consultation & In-Atelier Fitting',
                visible: true,
            },
        ],
    },
    faqSection: {
        overline_es: 'PREGUNTAS FRECUENTES · ATENCIÓN BESPOKE',
        overline_en: 'FREQUENTLY ASKED QUESTIONS · BESPOKE CARE',
        title_es: 'Todo lo que necesitas saber antes de tu cita',
        title_en: 'Everything to know before your private consultation',
        subtitle_es:
            'Respuestas claras sobre el proceso a medida, atención presencial o virtual, líneas de trabajo y resguardo confidencial de tus datos.',
        subtitle_en:
            'Clear guidance on bespoke commissioning, in-person or virtual appointments, service lines, and strict measurement privacy.',
        cta_es: 'HACER UNA CONSULTA PERSONALIZADA →',
        cta_en: 'ASK A PERSONALIZED QUESTION →',
        items: [
            {
                id: 'faq-appointment',
                question_es: '¿Cómo agendo una cita presencial o virtual con Katherine Carroll?',
                question_en: 'How do I book an in-atelier or virtual consultation with Katherine Carroll?',
                answer_es:
                    'Puedes solicitar tu cita directamente desde el formulario de Contacto o por nuestro Concierge de WhatsApp. La atención en nuestro salón de Villa Carolina, Barranquilla es previa cita, y también realizamos videoconsultas para clientas en otras ciudades o el exterior.',
                answer_en:
                    'You may request an appointment through our Contact form or WhatsApp Concierge. Visits to our Villa Carolina salon in Barranquilla are strictly by appointment, and we also host video consultations for out-of-town and international clients.',
                visible: true,
            },
            {
                id: 'faq-leadtime',
                question_es: '¿Con cuánta anticipación debo encargar un diseño a medida?',
                question_en: 'How far in advance should I commission a bespoke garment?',
                answer_es:
                    'El tiempo se acuerda en la consulta inicial según la complejidad del patronaje, los bordados o pedrería y la disponibilidad de telas. Para vestidos de gala o ceremonia recomendamos escribir tan pronto definas la fecha de tu evento para reservar tu cupo de taller.',
                answer_en:
                    'Timelines are tailored during your initial consultation based on pattern complexity, hand beadwork, and fabric sourcing. For evening gowns or ceremonies, we encourage reaching out as soon as your date is set to reserve studio capacity.',
                visible: true,
            },
            {
                id: 'faq-lines',
                question_es: '¿Solo realizan vestidos de diseño de autor o también otras líneas?',
                question_en: 'Do you craft only evening couture or additional lines as well?',
                answer_es:
                    'Además de diseño de autor para mujer y niña, nuestro atelier desarrolla piezas de Primera Comunión y pajecitos, vestuario y tocados de Carnaval, disfraces y comparsas, carteras y accesorios de fiesta, lencería fina para el hogar y uniformes ejecutivos o dotaciones empresariales.',
                answer_en:
                    'Beyond couture gowns for women and girls, our atelier crafts First Communion and pageantry attire, Barranquilla Carnival headpieces and embellished garments, performance costumes, evening accessories, bespoke home linens, and corporate uniforms.',
                visible: true,
            },
            {
                id: 'faq-portal',
                question_es: '¿Cómo funciona el acceso al Salón Privado (Módulo M09)?',
                question_en: 'How does access to the Private Couture Salon (M09) work?',
                answer_es:
                    'Al registrarte en la plataforma o recibir invitación del atelier, tu solicitud es revisada y aprobada personalmente por Katherine Carroll. Una vez habilitada, accedes a tu dossier privado con seguimiento de las 8 etapas de confección, moodboard, pruebas, cotizaciones y privilegios VIP.',
                answer_en:
                    'Once you register or receive an atelier invitation, your request is personally reviewed and approved by Katherine Carroll. Once active, you unlock your confidential dossier with 8-stage garment tracking, moodboards, fittings, formal quotes, and VIP privileges.',
                visible: true,
            },
            {
                id: 'faq-privacy',
                question_es: '¿Cómo protegen mis medidas antropométricas y fotografías de prueba?',
                question_en: 'How are my anthropometric measurements and fitting photos protected?',
                answer_es:
                    'Trabajamos bajo arquitectura Zero Trust y cumplimiento de la Ley 1581 de 2012. Tus medidas, fichas y registros están protegidos con políticas Row Level Security (RLS), nunca se publican ni se usan para entrenar modelos externos de IA.',
                answer_en:
                    'We operate under Zero-Trust security and strict personal data protection. Your measurements, records, and fitting files are isolated with Row Level Security (RLS) and are never published or used to train external AI models.',
                visible: true,
            },
        ],
    },
    concierge: {
        fab_label_es: 'Concierge WhatsApp',
        fab_label_en: 'WhatsApp Concierge',
        banner_whatsapp_cta_es: 'CONCIERGE POR WHATSAPP',
        banner_whatsapp_cta_en: 'WHATSAPP CONCIERGE',
        whatsapp_prefill_es:
            'Hola Atelier By Katherine Carroll ✨ Visité su página web y me gustaría recibir asesoría personalizada sobre un diseño a medida.',
        whatsapp_prefill_en:
            'Hello Atelier By Katherine Carroll ✨ I visited your website and would like to inquire about a bespoke consultation.',
    },
    brandArchive: {
        filter_mode: 'mode_a',
        landing_limit: 6,
        legado_page_size: 12,
        sort_dir: 'desc',
        include_videos: true,
        show_period_filters: true,
        show_search_bar: true,
        show_year: true,
        show_collection: true,
        show_category: true,
        show_palette: true,
        show_description: true,
        show_inquiry_cta: true,
        overline_es: 'ARCHIVO HISTÓRICO & LEGADO · PIEZAS VALIDADAS',
        overline_en: 'BRAND ARCHIVE & HERITAGE · VALIDATED PIECES',
        title_es: 'La Memoria de la Casa',
        title_en: 'The Heritage of the House',
        subtitle_es:
            'Una selección curada de siluetas, pasarelas y creaciones a medida que narran la evolución de By Katherine Carroll.',
        subtitle_en:
            'A curated selection of silhouettes, runway moments, and bespoke creations chronicling the evolution of By Katherine Carroll.',
        cta_explore_es: 'EXPLORAR ARCHIVO COMPLETO →',
        cta_explore_en: 'EXPLORE FULL ARCHIVE →',
        modal_inquiry_cta_es: 'Consultar pieza inspirada en este diseño →',
        modal_inquiry_cta_en: 'Inquire about a piece inspired by this design →',
        empty_note_es:
            'Próximamente exhibiremos piezas validadas del archivo histórico de la casa.',
        empty_note_en:
            'Validated heritage pieces from the house archive will be showcased here shortly.',
        legado_seo_title_es: 'Legado & Archivo Histórico | By Katherine Carroll',
        legado_seo_title_en: 'Brand Archive & Heritage | By Katherine Carroll',
    },
};

export function cloneDefaultLandingConfig(): LandingShowcaseConfig {
    return JSON.parse(JSON.stringify(DEFAULT_LANDING_CONFIG)) as LandingShowcaseConfig;
}

export function mergeLandingConfigWithDefaults(
    raw?: Partial<LandingShowcaseConfig> | null,
): LandingShowcaseConfig {
    const base = cloneDefaultLandingConfig();
    if (!raw || typeof raw !== 'object') {
        return base;
    }

    return {
        version: typeof raw.version === 'number' ? raw.version : base.version,
        sections: {
            ...base.sections,
            ...(raw.sections || {}),
        },
        authorAtelier: {
            ...base.authorAtelier,
            ...(raw.authorAtelier || {}),
            facts:
                Array.isArray(raw.authorAtelier?.facts) && raw.authorAtelier.facts.length > 0
                    ? raw.authorAtelier.facts
                    : base.authorAtelier.facts,
        },
        bespokeJourney: {
            ...base.bespokeJourney,
            ...(raw.bespokeJourney || {}),
            acts:
                Array.isArray(raw.bespokeJourney?.acts) && raw.bespokeJourney.acts.length > 0
                    ? raw.bespokeJourney.acts
                    : base.bespokeJourney.acts,
            modalities:
                Array.isArray(raw.bespokeJourney?.modalities) &&
                raw.bespokeJourney.modalities.length > 0
                    ? raw.bespokeJourney.modalities
                    : base.bespokeJourney.modalities,
        },
        materialCraft: {
            ...base.materialCraft,
            ...(raw.materialCraft || {}),
            items:
                Array.isArray(raw.materialCraft?.items) && raw.materialCraft.items.length > 0
                    ? raw.materialCraft.items
                    : base.materialCraft.items,
        },
        portalPreview: {
            ...base.portalPreview,
            ...(raw.portalPreview || {}),
            benefits:
                Array.isArray(raw.portalPreview?.benefits) &&
                raw.portalPreview.benefits.length > 0
                    ? raw.portalPreview.benefits
                    : base.portalPreview.benefits,
        },
        atelierVoices: {
            ...base.atelierVoices,
            ...(raw.atelierVoices || {}),
            items:
                Array.isArray(raw.atelierVoices?.items) && raw.atelierVoices.items.length > 0
                    ? raw.atelierVoices.items
                    : base.atelierVoices.items,
        },
        faqSection: {
            ...base.faqSection,
            ...(raw.faqSection || {}),
            items:
                Array.isArray(raw.faqSection?.items) && raw.faqSection.items.length > 0
                    ? raw.faqSection.items
                    : base.faqSection.items,
        },
        concierge: {
            ...base.concierge,
            ...(raw.concierge || {}),
        },
        brandArchive: {
            ...base.brandArchive,
            ...(raw.brandArchive || {}),
        },
    };
}
