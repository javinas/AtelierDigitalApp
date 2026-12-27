// ==============================================================================
// DICCIONARIO DE INTERNACIONALIZACIÓN DE LA LANDING PÁGINA PÚBLICA
// Atelier Digital · By Katherine Carroll (Barranquilla, Colombia)
// Soporte bilingüe estricto: Español (ES, predeterminado) e Inglés (EN)
// ==============================================================================

export type SupportedLandingLanguage = 'es' | 'en';

export interface LandingTranslations {
    seo: {
        title: string;
        description: string;
        lang: string;
    };
    nav: {
        brandSubtitle: string;
        design: string;
        creation: string;
        exclusivity: string;
        journal: string;
        services: string;
        contact: string;
    };
    hero: {
        headline: string;
        description: string;
        journalKicker: string;
        journalTitle: string;
        journalCta: string;
        specialty1: string;
        specialty2: string;
        specialty3: string;
        locationBar: string;
    };
    accessCard: {
        welcomeTitle: string;
        welcomeSubtitle: string;
        connecting: string;
        sessionActive: string;
        adminRole: string;
        designerRole: string;
        clientRole: string;
        continueAdmin: string;
        continueDesigner: string;
        continueClient: string;
        logout: string;
        login: string;
        register: string;
        ageNotice: string;
        termsLink: string;
        privacyLink: string;
        aiTransparencyLink: string;
    };
    editorialIntro: {
        overline: string;
        headline: string;
        leadText: string;
    };
    pillars: {
        pillar1Title: string;
        pillar1Text: string;
        pillar1Link: string;
        pillar2Title: string;
        pillar2Text: string;
        pillar2Link: string;
        pillar3Title: string;
        pillar3Text: string;
        pillar3Link: string;
    };
    authorAtelier: {
        overline: string;
        headline: string;
        paragraph1: string;
        paragraph2: string;
        portraitBadge: string;
        portraitName: string;
        portraitRole: string;
        workspaceBadge: string;
        workspaceTitle: string;
        workspaceAiNote: string;
        fact1Value: string;
        fact1Label: string;
        fact2Value: string;
        fact2Label: string;
        fact3Value: string;
        fact3Label: string;
        primaryCta: string;
        secondaryCta: string;
        runwayProfileLink: string;
    };
    bespokeJourney: {
        overline: string;
        title: string;
        subtitle: string;
        act1Num: string;
        act1Badge: string;
        act1Title: string;
        act1Desc: string;
        act1Tag1: string;
        act1Tag2: string;
        act2Num: string;
        act2Badge: string;
        act2Title: string;
        act2Desc: string;
        act2Tag1: string;
        act2Tag2: string;
        act3Num: string;
        act3Badge: string;
        act3Title: string;
        act3Desc: string;
        act3Tag1: string;
        act3Tag2: string;
        act4Num: string;
        act4Badge: string;
        act4Title: string;
        act4Desc: string;
        act4Tag1: string;
        act4Tag2: string;
        modalityPresencialTitle: string;
        modalityPresencialDesc: string;
        modalityVirtualTitle: string;
        modalityVirtualDesc: string;
        exclusivityNote: string;
        primaryCta: string;
        secondaryCta: string;
    };
    featuredServices: {
        overline: string;
        title: string;
        subtitle: string;
        service1Title: string;
        service1Subtitle: string;
        service1Desc: string;
        service2Title: string;
        service2Subtitle: string;
        service2Desc: string;
        service3Title: string;
        service3Subtitle: string;
        service3Desc: string;
        service4Title: string;
        service4Subtitle: string;
        service4Desc: string;
        ctaCard: string;
        viewAllBtn: string;
    };
    trustGovernance: {
        overline: string;
        sectionTitle: string;
        sectionSubtitle: string;
        aiPhotoCaption: string;
        card1Eyebrow: string;
        card1Title: string;
        card1Text: string;
        card1PrivacyLink: string;
        card1NoticeLink: string;
        card2Eyebrow: string;
        card2Title: string;
        card2Text: string;
        card2AiPolicyLink: string;
        card2TermsLink: string;
    };
    contactBanner: {
        title: string;
        description: string;
        cta: string;
    };
    footer: {
        motto: string;
        brandDesc: string;
        col1Title: string;
        home: string;
        design: string;
        creation: string;
        exclusivity: string;
        services: string;
        contact: string;
        col2Title: string;
        line1: string;
        line2: string;
        line3: string;
        line4: string;
        line5: string;
        line6: string;
        col3Title: string;
        terms: string;
        privacyPolicy: string;
        privacyNotice: string;
        cookiePolicy: string;
        aiTransparency: string;
        col4Title: string;
        login: string;
        register: string;
        quoteArco: string;
        socialTitle: string;
        copyright: string;
        location: string;
    };
}

export const LANDING_TRANSLATIONS: Record<SupportedLandingLanguage, LandingTranslations> = {
    es: {
        seo: {
            title: 'By Katherine Carroll · Atelier Digital de Diseño de Autor',
            description: 'Atelier de diseño de autor, confección a medida y soluciones textiles en Barranquilla, Colombia. Moda de autor con excelencia artesanal.',
            lang: 'es',
        },
        nav: {
            brandSubtitle: 'ATELIER DIGITAL',
            design: 'Diseño',
            creation: 'Creación',
            exclusivity: 'Exclusividad',
            journal: 'Journal',
            services: 'Servicios',
            contact: 'Contacto',
        },
        hero: {
            headline: 'La creatividad\ndetrás de cada creación.',
            description: 'Un espacio digital para diseñar, crear y acompañar cada prenda con la esencia y el sello de By Katherine Carroll.',
            journalKicker: 'EL JOURNAL · RUNWAY 7 NYFW FEB 2027',
            journalTitle: 'Barranquilla llega a Nueva York — Crónica, pasarela y prensa',
            journalCta: 'EXPLORAR →',
            specialty1: 'Diseño de Autor y\nVestidos de Ocasión',
            specialty2: 'Diseño Exclusivo\nMujer y Niña',
            specialty3: 'Detalles de Autor &\nTextiles Finos',
            locationBar: 'BARRANQUILLA  ·  COLOMBIA      |      @CARROLLKATHERINE',
        },
        accessCard: {
            welcomeTitle: 'Bienvenida a\nnuestro Atelier Digital',
            welcomeSubtitle: 'Un espacio exclusivo donde la moda, el diseño y la creatividad se encuentran para hacer realidad tus ideas.',
            connecting: 'Conectando con el atelier...',
            sessionActive: 'SESIÓN ACTIVA',
            adminRole: 'ADMINISTRADOR',
            designerRole: 'DISEÑADORA',
            clientRole: 'CLIENTA',
            continueAdmin: 'CONTINUAR A ADMINISTRACIÓN',
            continueDesigner: 'CONTINUAR AL ATELIER',
            continueClient: 'IR A MI ESPACIO DE CLIENTA',
            logout: 'Cerrar sesión activa',
            login: 'INICIAR SESIÓN',
            register: 'CREAR CUENTA',
            ageNotice: 'Acceso +18 años · ',
            termsLink: 'Términos',
            privacyLink: 'Privacidad',
            aiTransparencyLink: 'Transparencia IA',
        },
        editorialIntro: {
            overline: 'ATELIER DE AUTOR · BARRANQUILLA, COLOMBIA',
            headline: 'Moda, confección y soluciones textiles a medida',
            leadText: 'En By Katherine Carroll, el diseño no se limita a vestidos de gala: abarca un universo creativo que acompaña momentos de vida, celebraciones familiares, la magia del Carnaval, la identidad corporativa de empresas y la calidez del hogar.',
        },
        pillars: {
            pillar1Title: 'Diseño',
            pillar1Text: 'Creatividad, asesoría personalizada y propuestas adaptadas a cada silueta y necesidad particular, dando forma a piezas llenas de identidad.',
            pillar1Link: 'Descubrir Diseño →',
            pillar2Title: 'Creación',
            pillar2Text: 'Confección y elaboración minuciosa de prendas, accesorios y productos textiles con técnicas artesanales y estrictos controles de calidad.',
            pillar2Link: 'Descubrir Creación →',
            pillar3Title: 'Exclusividad',
            pillar3Text: 'Atención al detalle, selección rigurosa de materiales y propuestas para distintas ocasiones con un proceso creativo guiado de principio a fin.',
            pillar3Link: 'Descubrir Exclusividad →',
        },
        authorAtelier: {
            overline: 'LA AUTORA & EL ATELIER · BARRANQUILLA, COLOMBIA',
            headline: 'Katherine Carroll · Más de 15 años en Diseño de Autor',
            paragraph1: 'Diseñadora de modas colombiana con más de 15 años de experiencia en diseño de autor. Desde su atelier en Villa Carolina, Barranquilla, concibe piezas a medida que equilibran siluetas sofisticadas, fibras naturales y detalles elaborados a mano.',
            paragraph2: 'Su colección Fall/Winter 2027 «Barranquilla: Alma del Caribe», seleccionada para el showcase especial Made in Colombia de Runway 7 (New York Fashion Week), celebra la herencia caribeña a través del resortwear de lujo y la confección de autor.',
            portraitBadge: '15+ AÑOS EN DISEÑO DE AUTOR',
            portraitName: 'Katherine Carroll',
            portraitRole: 'Diseñadora Colombiana · Ready to Wear & Diseño de Autor',
            workspaceBadge: 'EL ESPACIO CREATIVO · BARRANQUILLA',
            workspaceTitle: 'Oficio artesanal, patronaje propio y curaduría textil',
            workspaceAiNote: '✦ Escena editorial ilustrativa del taller asistida con IA',
            fact1Value: '+15 Años',
            fact1Label: 'Experiencia en diseño de autor y confección a medida',
            fact2Value: 'Runway 7 NYFW',
            fact2Label: '10 feb 2027 · 7:00 PM ET · Made in Colombia',
            fact3Value: 'Alma del Caribe',
            fact3Label: 'Fibras naturales, siluetas sofisticadas y detalle a mano',
            primaryCta: 'EXPLORAR EN THE JOURNAL →',
            secondaryCta: 'SOLICITAR CITA PREVIA',
            runwayProfileLink: 'Ver ficha oficial en Runway 7 ↗',
        },
        bespokeJourney: {
            overline: 'EL VIAJE BESPOKE · PROCESO DE DISEÑO DE AUTOR',
            title: 'Tu pieza en cuatro actos',
            subtitle: 'No trabajamos con moldes masivos. Cada proyecto avanza bajo un cronograma acordado según el diseño, sus textiles y la fecha de tu ocasión.',
            act1Num: 'ACTO I',
            act1Badge: 'CONSULTA PRIVADA',
            act1Title: 'Conversación & Visión',
            act1Desc: 'Escuchamos tu idea, el contexto del evento y tus preferencias de estilo para trazar el punto de partida ideal.',
            act1Tag1: 'Presencial o Virtual',
            act1Tag2: 'Asesoría Directa',
            act2Num: 'ACTO II',
            act2Badge: 'DISEÑO & CURADURÍA',
            act2Title: 'Propuesta & Textiles',
            act2Desc: 'Definimos silueta, paleta de colores, bocetos y selección de sedas, linos, encajes o aplicaciones ornamentales.',
            act2Tag1: 'Moodboard & Paleta',
            act2Tag2: 'Curaduría Textil',
            act3Num: 'ACTO III',
            act3Badge: 'PATRONAJE & CALCE',
            act3Title: 'Corte, Armado & Pruebas',
            act3Desc: 'Tomamos tus medidas, construimos patronaje propio y realizamos sesiones de prueba (fitting) para afinar cada caída.',
            act3Tag1: 'Patronaje a Medida',
            act3Tag2: 'Pruebas en Probador',
            act4Num: 'ACTO IV',
            act4Badge: 'ACABADOS & ENTREGA',
            act4Title: 'Detalles & Entrega Final',
            act4Desc: 'Ejecutamos costuras finas, bordados o pedrería y coordinamos la entrega oficial de tu prenda lista para estrenar.',
            act4Tag1: 'Acabados a Mano',
            act4Tag2: 'Entrega Ceremonial',
            modalityPresencialTitle: 'Atelier Privado · Villa Carolina, Barranquilla',
            modalityPresencialDesc: 'Atención previa cita en nuestro salón principal para selección de telas, toma de medidas y sesiones de fitting.',
            modalityVirtualTitle: 'Asesoría Virtual & Coordinación a Distancia',
            modalityVirtualDesc: 'Primer encuentro por videoconsulta para clientas en otras ciudades o el exterior que desean iniciar su diseño a medida.',
            exclusivityNote: 'Cupos cuidados por temporada para dedicar el tiempo artesanal que cada prenda merece.',
            primaryCta: 'AGENDAR CONSULTA INICIAL →',
            secondaryCta: 'VER PROCESO DE EXCLUSIVIDAD',
        },
        featuredServices: {
            overline: 'PROPUESTAS DESTACADAS',
            title: 'Conoce nuestras líneas de trabajo',
            subtitle: 'Desde piezas de diseño de autor y tradición cultural hasta confección empresarial y textiles para el hogar.',
            service1Title: 'Diseño de Autor y Vestidos para Toda Ocasión',
            service1Subtitle: 'Mujer y Niña',
            service1Desc: 'Diseños y confección a medida para mujer y niña, orientados a ocasiones especiales, galas y celebraciones familiares.',
            service2Title: 'Carnaval: Tocados, Apliques, Zapatos y Camisetas',
            service2Subtitle: 'Tradición y Brillo Cultural de Barranquilla',
            service2Desc: 'Tocados elaborados, apliques bordados, calzado decorado y camisetas personalizadas con el espíritu festivo del Carnaval.',
            service3Title: 'Uniformes para Empresas y Negocios',
            service3Subtitle: 'Imagen Corporativa y Elegancia Profesional',
            service3Desc: 'Diseño y confección de uniformes ejecutivos, comerciales y administrativos que proyectan la identidad y distinción de cada negocio.',
            service4Title: 'Textiles para el Hogar',
            service4Subtitle: 'Ropa de Cama, Toallas y Salidas de Baño',
            service4Desc: 'Lencería fina para el hogar, juegos de sábanas bordadas, toallas de alta absorción y salidas de baño personalizadas.',
            ctaCard: 'CONSULTAR ESTE SERVICIO',
            viewAllBtn: 'EXPLORAR TODOS LOS SERVICIOS (8 LÍNEAS)',
        },
        trustGovernance: {
            overline: 'ÉTICA DE ATELIER · LEY 1581 DE 2012 & TRANSPARENCIA TECNOLÓGICA',
            sectionTitle: 'Confidencialidad artesanal e innovación responsable',
            sectionSubtitle: 'Cada prenda nace de una relación de confianza. Protegemos rigurosamente sus datos personales y medidas antropométricas, integrando tecnología bajo la supervisión artística directa de Katherine Carroll.',
            aiPhotoCaption: '✦ Fotografía editorial ilustrativa asistida con IA · Atelier By Katherine Carroll',
            card1Eyebrow: 'PROTECCIÓN DE DATOS PERSONALES · COLOMBIA',
            card1Title: 'Custodia Reservada de su Expediente y Medidas',
            card1Text: 'Las fichas antropométricas, fotografías técnicas de fitting y datos de contacto se resguardan bajo control de acceso por roles y políticas Row Level Security (RLS). El registro de cuentas es exclusivo para mayores de 18 años, garantizando en todo momento sus derechos de conocer, actualizar, rectificar y suprimir su información.',
            card1PrivacyLink: 'Política de Privacidad →',
            card1NoticeLink: 'Aviso de Privacidad →',
            card2Eyebrow: 'DIRECCIÓN HUMANA & GOBERNANZA IA',
            card2Title: 'El Oficio de Autor Apoyado por Tecnología',
            card2Text: 'Declaramos con total transparencia el uso de recursos visuales ilustrativos asistidos por IA y de nuestro copiloto local de validación geométrica. Ninguna decisión creativa o de calce es automatizada, ni compartimos fotografías o medidas de clientas para entrenar modelos externos.',
            card2AiPolicyLink: 'Política de Transparencia IA →',
            card2TermsLink: 'Términos y Condiciones →',
        },
        contactBanner: {
            title: '¿Planeas un evento o requieres confección a medida?',
            description: 'Conversa directamente con el atelier para estructurar tu idea, conocer opciones de telas y recibir una asesoría personalizada.',
            cta: 'CONTACTAR AL ATELIER',
        },
        footer: {
            motto: '«La creatividad detrás de cada creación»',
            brandDesc: 'Atelier de diseño de autor, confección a medida y soluciones textiles en Barranquilla, Colombia. Propuestas concebidas con atención al detalle, telas seleccionadas y dedicación artesanal.',
            col1Title: 'EXPLORAR',
            home: 'Inicio',
            design: 'Diseño',
            creation: 'Creación',
            exclusivity: 'Exclusividad',
            services: 'Servicios',
            contact: 'Contacto',
            col2Title: 'LÍNEAS',
            line1: 'Diseño de Autor & Gala',
            line2: 'Primera Comunión & Pajecitos',
            line3: 'Disfraces & Comparsas',
            line4: 'Carnaval de Barranquilla',
            line5: 'Uniformes & Dotaciones',
            line6: 'Textiles para el Hogar',
            col3Title: 'LEGAL & TRANSPARENCIA',
            terms: 'Términos y Condiciones',
            privacyPolicy: 'Política de Privacidad',
            privacyNotice: 'Aviso de Privacidad',
            cookiePolicy: 'Política de Cookies',
            aiTransparency: 'Transparencia en IA',
            col4Title: 'ATELIER DIGITAL',
            login: 'Iniciar Sesión',
            register: 'Registro de Clientas (+18)',
            quoteArco: 'Solicitar Cotización / ARCO',
            socialTitle: 'REDES OFICIALES',
            copyright: '© 2026 By Katherine Carroll · Atelier de Autor. Todos los derechos reservados.',
            location: 'BARRANQUILLA · COLOMBIA',
        },
    },
    en: {
        seo: {
            title: 'By Katherine Carroll · Digital Bespoke Design Atelier',
            description: 'Bespoke fashion atelier, custom tailoring, and fine textile craft in Barranquilla, Colombia. Designer garments crafted with artisanal excellence.',
            lang: 'en',
        },
        nav: {
            brandSubtitle: 'DIGITAL ATELIER',
            design: 'Design',
            creation: 'Creation',
            exclusivity: 'Exclusivity',
            journal: 'Journal',
            services: 'Services',
            contact: 'Contact',
        },
        hero: {
            headline: 'The creativity\nbehind each creation.',
            description: 'A curated digital space to design, craft, and celebrate every garment with the essence and signature of By Katherine Carroll.',
            journalKicker: 'THE JOURNAL · RUNWAY 7 NYFW FEB 2027',
            journalTitle: 'Barranquilla Arrives in New York — Runway, Editorial & Press',
            journalCta: 'EXPLORE →',
            specialty1: 'Bespoke Design &\nOccasion Gowns',
            specialty2: 'Bespoke Design for\nWomen & Girls',
            specialty3: 'Signature Craft &\nFine Textiles',
            locationBar: 'BARRANQUILLA  ·  COLOMBIA      |      @CARROLLKATHERINE',
        },
        accessCard: {
            welcomeTitle: 'Welcome to our\nDigital Atelier',
            welcomeSubtitle: 'An exclusive sanctuary where couture, design, and bespoke craftsmanship unite to bring your vision to life.',
            connecting: 'Connecting to atelier...',
            sessionActive: 'ACTIVE SESSION',
            adminRole: 'ADMINISTRATOR',
            designerRole: 'DESIGNER',
            clientRole: 'CLIENT',
            continueAdmin: 'CONTINUE TO ADMIN PANEL',
            continueDesigner: 'CONTINUE TO ATELIER',
            continueClient: 'GO TO MY CLIENT SUITE',
            logout: 'Sign out active session',
            login: 'SIGN IN',
            register: 'CREATE ACCOUNT',
            ageNotice: 'Ages 18+ only · ',
            termsLink: 'Terms',
            privacyLink: 'Privacy',
            aiTransparencyLink: 'AI Transparency',
        },
        editorialIntro: {
            overline: 'SIGNATURE ATELIER · BARRANQUILLA, COLOMBIA',
            headline: 'Couture, tailoring, and bespoke textile solutions',
            leadText: 'At By Katherine Carroll, design extends far beyond formal evening gowns: it embraces a vibrant creative world accompanying personal milestones, family celebrations, the splendor of Carnival, corporate identity, and refined home living.',
        },
        pillars: {
            pillar1Title: 'Design',
            pillar1Text: 'Pure creativity, personal silhouette consultations, and bespoke propositions tailored to each client, giving life to pieces rich with identity.',
            pillar1Link: 'Discover Design →',
            pillar2Title: 'Creation',
            pillar2Text: 'Meticulous dressmaking and artisanal garment construction with couture handwork, premium textiles, and uncompromising quality standards.',
            pillar2Link: 'Discover Creation →',
            pillar3Title: 'Exclusivity',
            pillar3Text: 'Unwavering attention to detail, rigorous material curation, and guided couture journeys from initial sketch to final fitting.',
            pillar3Link: 'Discover Exclusivity →',
        },
        authorAtelier: {
            overline: 'THE DESIGNER & ATELIER · BARRANQUILLA, COLOMBIA',
            headline: 'Katherine Carroll · Over 15 Years in Couture',
            paragraph1: 'Colombian fashion designer with over 15 years of experience in couture. From her atelier in Villa Carolina, Barranquilla, she creates bespoke pieces uniting sophisticated silhouettes, natural fabrics, and handcrafted details.',
            paragraph2: 'Her Fall/Winter 2027 collection "Barranquilla: Alma del Caribe," featured in Runway 7’s Made in Colombia showcase during New York Fashion Week, celebrates Caribbean heritage through luxury resortwear and signature tailoring.',
            portraitBadge: '15+ YEARS IN COUTURE',
            portraitName: 'Katherine Carroll',
            portraitRole: 'Colombian Fashion Designer · Ready to Wear & Couture',
            workspaceBadge: 'THE CREATIVE ATELIER · BARRANQUILLA',
            workspaceTitle: 'Artisanal craftsmanship, bespoke patternmaking & textile curation',
            workspaceAiNote: '✦ Illustrative editorial atelier scene assisted by AI',
            fact1Value: '15+ Years',
            fact1Label: 'Verified experience in bespoke design & custom tailoring',
            fact2Value: 'Runway 7 NYFW',
            fact2Label: 'Feb 10, 2027 · 7:00 PM ET · Made in Colombia',
            fact3Value: 'Alma del Caribe',
            fact3Label: 'Natural fabrics, sophisticated silhouettes & handwork',
            primaryCta: 'EXPLORE IN THE JOURNAL →',
            secondaryCta: 'REQUEST PRIVATE APPOINTMENT',
            runwayProfileLink: 'View official Runway 7 profile ↗',
        },
        bespokeJourney: {
            overline: 'THE BESPOKE JOURNEY · BESPOKE DESIGN PROCESS',
            title: 'Your bespoke piece in four acts',
            subtitle: 'We never rely on mass-produced molds. Every commission follows a tailored schedule aligned with design complexity, textiles, and your event date.',
            act1Num: 'ACT I',
            act1Badge: 'PRIVATE CONSULTATION',
            act1Title: 'Dialogue & Vision',
            act1Desc: 'We listen to your inspiration, occasion context, and personal silhouette preferences to establish your creative direction.',
            act1Tag1: 'In-Atelier or Virtual',
            act1Tag2: 'Personal Guidance',
            act2Num: 'ACT II',
            act2Badge: 'DESIGN & CURATION',
            act2Title: 'Concept & Textiles',
            act2Desc: 'We define silhouette architecture, color palette, sketches, and curated natural fabrics, lace, or hand embellishments.',
            act2Tag1: 'Moodboard & Palette',
            act2Tag2: 'Textile Selection',
            act3Num: 'ACT III',
            act3Badge: 'PATTERNING & FIT',
            act3Title: 'Cutting, Craft & Fittings',
            act3Desc: 'We record precise measurements, draft custom patterns, and guide dedicated fitting sessions until every drape feels effortless.',
            act3Tag1: 'Bespoke Patternmaking',
            act3Tag2: 'Dedicated Fittings',
            act4Num: 'ACT IV',
            act4Badge: 'FINISHING & HANDOVER',
            act4Title: 'Handwork & Final Delivery',
            act4Desc: 'We complete couture hand-finishing and beadwork before coordinating the official handover of your finished garment.',
            act4Tag1: 'Hand-Finished Craft',
            act4Tag2: 'Official Handover',
            modalityPresencialTitle: 'Private Atelier · Villa Carolina, Barranquilla',
            modalityPresencialDesc: 'By-appointment sessions in our primary fitting salon for fabric curation, measurement capture, and fittings.',
            modalityVirtualTitle: 'Virtual Consultation & Remote Coordination',
            modalityVirtualDesc: 'Initial video consultation for clients traveling or abroad wishing to begin a custom couture commission.',
            exclusivityNote: 'Seasonal capacity is carefully paced to protect the artisanal attention every garment requires.',
            primaryCta: 'BOOK INITIAL CONSULTATION →',
            secondaryCta: 'EXPLORE EXCLUSIVITY PROCESS',
        },
        featuredServices: {
            overline: 'FEATURED COUTURE COLLECTIONS',
            title: 'Explore our lines of craft',
            subtitle: 'From bespoke evening gowns and cultural heritage to corporate executive apparel and bespoke home textiles.',
            service1Title: 'Bespoke Design & Evening Gowns',
            service1Subtitle: 'Women & Girls',
            service1Desc: 'Custom-tailored gowns for women and girls, crafted for galas, red carpet events, weddings, and memorable milestones.',
            service2Title: 'Carnival: Headpieces, Appliqués, Footwear & Tops',
            service2Subtitle: 'Barranquilla Cultural Heritage & Festive Glamour',
            service2Desc: 'Elaborate feather crowns, sequined appliqués, embellished shoes, and festive couture infused with authentic Carnival spirit.',
            service3Title: 'Corporate Uniforms & Executive Apparel',
            service3Subtitle: 'Distinguished Business Identity & Elegance',
            service3Desc: 'Tailored executive and commercial uniforms projecting prestige, comfort, and cohesive corporate sophistication.',
            service4Title: 'Bespoke Home Textiles',
            service4Subtitle: 'Fine Bed Linens, Towels & Bath Wraps',
            service4Desc: 'High-thread-count embroidered bedding, luxury absorbent bath linen, and monogrammed loungewear for refined living.',
            ctaCard: 'INQUIRE ABOUT THIS SERVICE',
            viewAllBtn: 'EXPLORE ALL BESPOKE SERVICES (8 LINES)',
        },
        trustGovernance: {
            overline: 'ATELIER ETHICS · COLOMBIAN LAW 1581 & AI GOVERNANCE',
            sectionTitle: 'Artisanal confidentiality and responsible innovation',
            sectionSubtitle: 'Every bespoke garment begins with mutual trust. We rigorously safeguard your personal and anthropometric measurement data, integrating modern tools under Katherine Carroll’s direct artistic supervision.',
            aiPhotoCaption: '✦ Illustrative editorial photography assisted by AI · Atelier By Katherine Carroll',
            card1Eyebrow: 'PERSONAL DATA PROTECTION · COLOMBIA',
            card1Title: 'Confidential Custody of Records & Measurements',
            card1Text: 'Anthropometric files, technical fitting photos, and contact profiles are strictly guarded under Role-Based Access Control and Row Level Security (RLS). Registration is strictly 18+, guaranteeing your full statutory rights to access, update, rectify, and delete personal data at any time.',
            card1PrivacyLink: 'Privacy Policy →',
            card1NoticeLink: 'Privacy Notice →',
            card2Eyebrow: 'HUMAN MASTERY & AI ETHICS',
            card2Title: 'Bespoke Craft Empowered by Technology',
            card2Text: 'We maintain total transparency in utilizing AI-assisted mood visuals and localized geometric validation copilots. No aesthetic, cut, or fit decisions are automated, nor are client measurements or likenesses ever shared to train external AI models.',
            card2AiPolicyLink: 'AI Transparency Policy →',
            card2TermsLink: 'Terms of Service →',
        },
        contactBanner: {
            title: 'Planning an event or seeking bespoke couture?',
            description: 'Connect directly with the atelier to discuss your vision, review fabric options, and schedule a private consultation.',
            cta: 'CONTACT THE ATELIER',
        },
        footer: {
            motto: '«The creativity behind each creation»',
            brandDesc: 'Bespoke design atelier, custom tailoring, and fine textile craft in Barranquilla, Colombia. Pieces created with precision, handpicked fabrics, and artisanal devotion.',
            col1Title: 'EXPLORE',
            home: 'Home',
            design: 'Design',
            creation: 'Creation',
            exclusivity: 'Exclusivity',
            services: 'Services',
            contact: 'Contact',
            col2Title: 'COLLECTIONS',
            line1: 'Bespoke Design & Evening',
            line2: 'First Communion & Pageantry',
            line3: 'Costumes & Troupes',
            line4: 'Barranquilla Carnival',
            line5: 'Corporate Uniforms',
            line6: 'Bespoke Home Textiles',
            col3Title: 'LEGAL & ETHICS',
            terms: 'Terms and Conditions',
            privacyPolicy: 'Privacy Policy',
            privacyNotice: 'Privacy Notice',
            cookiePolicy: 'Cookie Policy',
            aiTransparency: 'AI Transparency',
            col4Title: 'DIGITAL ATELIER',
            login: 'Sign In',
            register: 'Client Registration (18+)',
            quoteArco: 'Request Quote / ARCO Rights',
            socialTitle: 'OFFICIAL CHANNELS',
            copyright: '© 2026 By Katherine Carroll · Signature Atelier. All rights reserved.',
            location: 'BARRANQUILLA · COLOMBIA',
        },
    },
};

