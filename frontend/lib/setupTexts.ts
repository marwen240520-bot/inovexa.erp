// lib/setupTexts.ts
// Textes de l'assistant « Configurez votre compte » (profil → société → secteur → modules) et des phrases de l'inscription qui y renvoient,
// en français, anglais et espagnol. Les libellés de champs communs (téléphone, société, ville…) et les messages d'erreur viennent
// de lib/saasTexts.ts et de components/auth/AuthShell.tsx : on ne les recopie pas ici.
// Module sans React (testé par tests/setup.test.ts : les trois langues portent les mêmes clés).

export interface SetupTexts {
  pageTitle: string;
  pageSubtitle: string;
  /** « Étape {n} sur {total} » */
  stepOf: string;
  stepNames: [string, string, string, string];
  profileTitle: string;
  profileLead: string;
  photoLabel: string;
  photoAdd: string;
  photoChange: string;
  photoRemove: string;
  photoHint: string;
  photoUploading: string;
  photoBadType: string;
  photoTooBig: string;
  photoFailed: string;
  fullName: string;
  languageLabel: string;
  languageHint: string;
  countryLabel: string;
  countryHint: string;
  currencyFixed: string;
  companyTitle: string;
  companyLead: string;
  companyMore: string;
  sectorTitle: string;
  sectorLead: string;
  /** Étape « Modules » : titre, phrase d'introduction, modules toujours ouverts. */
  modulesTitle: string;
  modulesLead: string;
  /** « Toujours ouverts : » suivi de la liste des modules de base. */
  coreLabel: string;
  coreModules: string;
  /** Raccourcis : modules conseillés pour le secteur ({sector}), tout, le strict minimum. */
  pickRecommended: string;
  pickAll: string;
  pickNone: string;
  /** « {n} modules sélectionnés sur {total} » */
  modulesCount: string;
  modulesNone: string;
  modulesLater: string;
  back: string;
  next: string;
  finish: string;
  finishing: string;
  alreadyDone: string;
  openErp: string;
  loadFailed: string;
  /** Sous le formulaire d'inscription : ce qui suit la création du compte. */
  registerNext: string;
  /** « Édition choisie : {name} » (lien « Créer mon compte » d'une édition). */
  registerEdition: string;
}

const FR: SetupTexts = {
  pageTitle: "Configurez votre compte",
  pageSubtitle: "Quelques informations pour personnaliser votre ERP. Vous pourrez tout modifier plus tard dans Paramètres.",
  stepOf: "Étape {n} sur {total}",
  stepNames: ["Profil", "Société", "Secteur", "Modules"],
  profileTitle: "Votre profil",
  profileLead: "Ces informations personnalisent votre espace et vos documents.",
  photoLabel: "Photo de profil",
  photoAdd: "Ajouter une photo",
  photoChange: "Changer la photo",
  photoRemove: "Retirer",
  photoHint: "Facultatif — JPEG, PNG, WebP ou GIF, 5 Mo au maximum.",
  photoUploading: "Envoi de la photo…",
  photoBadType: "Choisissez une image JPEG, PNG, WebP ou GIF.",
  photoTooBig: "L’image ne doit pas dépasser 5 Mo.",
  photoFailed: "La photo n’a pas pu être envoyée. Réessayez.",
  fullName: "Nom et prénom",
  languageLabel: "Langue de l’application",
  languageHint: "Elle s’applique tout de suite, ainsi qu’aux emails que vous recevez.",
  countryLabel: "Pays",
  countryHint: "Le pays de votre société : il fixe la devise, la fiscalité et le format des numéros de téléphone.",
  currencyFixed: "Les sociétés tunisiennes tiennent leurs comptes en dinars tunisiens.",
  companyTitle: "Votre société",
  companyLead: "Ces informations figurent sur vos factures et vos devis. Seul le nom est obligatoire.",
  companyMore: "Identité fiscale et adresse",
  sectorTitle: "Votre secteur d’activité",
  sectorLead: "Choisissez l’édition d’Inovexa ERP qui correspond à votre métier : elle met en avant les modules utiles à votre activité.",
  modulesTitle: "Choisissez vos modules",
  modulesLead: "Ouvrez uniquement ce dont vous avez besoin. Ceux que votre secteur conseille sont déjà cochés ; dépliez un groupe pour en voir le contenu.",
  coreLabel: "Toujours ouverts :",
  coreModules: "Tableau de bord, Profil, Paramètres",
  pickRecommended: "Modules conseillés pour {sector}",
  pickAll: "Tout sélectionner",
  pickNone: "Le strict minimum",
  modulesCount: "{n} modules sélectionnés sur {total}",
  modulesNone: "Aucun module sélectionné : seuls le tableau de bord, le profil et les paramètres seront ouverts.",
  modulesLater: "Vous pourrez en ouvrir ou en fermer à tout moment dans « Modules et secteur ».",
  back: "Retour",
  next: "Continuer",
  finish: "Terminer la configuration",
  finishing: "Configuration en cours…",
  alreadyDone: "Votre compte est déjà configuré.",
  openErp: "Ouvrir mon ERP",
  loadFailed: "La configuration n’a pas pu être chargée. Vérifiez votre connexion puis réessayez.",
  registerNext: "Ensuite, vous configurerez votre profil, votre société, votre secteur d’activité et vos modules.",
  registerEdition: "Édition choisie : {name}",
};

const EN: SetupTexts = {
  pageTitle: "Set up your account",
  pageSubtitle: "A few details to tailor your ERP. You can change everything later in Settings.",
  stepOf: "Step {n} of {total}",
  stepNames: ["Profile", "Company", "Sector", "Modules"],
  profileTitle: "Your profile",
  profileLead: "These details personalise your workspace and your documents.",
  photoLabel: "Profile photo",
  photoAdd: "Add a photo",
  photoChange: "Change photo",
  photoRemove: "Remove",
  photoHint: "Optional — JPEG, PNG, WebP or GIF, 5 MB at most.",
  photoUploading: "Uploading the photo…",
  photoBadType: "Choose a JPEG, PNG, WebP or GIF image.",
  photoTooBig: "The image must not exceed 5 MB.",
  photoFailed: "The photo could not be uploaded. Try again.",
  fullName: "First and last name",
  languageLabel: "Application language",
  languageHint: "It applies right away, and to the emails you receive.",
  countryLabel: "Country",
  countryHint: "Your company’s country: it sets the currency, the tax rules and the phone number format.",
  currencyFixed: "Tunisian companies keep their books in Tunisian dinars.",
  companyTitle: "Your company",
  companyLead: "These details appear on your invoices and quotes. Only the name is required.",
  companyMore: "Tax identity and address",
  sectorTitle: "Your business sector",
  sectorLead: "Choose the Inovexa ERP edition that fits your trade: it puts forward the modules your business needs.",
  modulesTitle: "Choose your modules",
  modulesLead: "Open only what you need. The ones your sector recommends are already ticked; open a group to see what it contains.",
  coreLabel: "Always open:",
  coreModules: "Dashboard, Profile, Settings",
  pickRecommended: "Recommended for {sector}",
  pickAll: "Select all",
  pickNone: "Bare minimum",
  modulesCount: "{n} of {total} modules selected",
  modulesNone: "No module selected: only the dashboard, the profile and the settings will be open.",
  modulesLater: "You can open or close modules at any time in “Modules and sector”.",
  back: "Back",
  next: "Continue",
  finish: "Finish setup",
  finishing: "Setting up…",
  alreadyDone: "Your account is already set up.",
  openErp: "Open my ERP",
  loadFailed: "The setup could not be loaded. Check your connection and try again.",
  registerNext: "Next, you will set up your profile, your company, your business sector and your modules.",
  registerEdition: "Chosen edition: {name}",
};

const ES: SetupTexts = {
  pageTitle: "Configure su cuenta",
  pageSubtitle: "Unos datos para personalizar su ERP. Podrá modificarlo todo más tarde en Ajustes.",
  stepOf: "Paso {n} de {total}",
  stepNames: ["Perfil", "Empresa", "Sector", "Módulos"],
  profileTitle: "Su perfil",
  profileLead: "Estos datos personalizan su espacio y sus documentos.",
  photoLabel: "Foto de perfil",
  photoAdd: "Añadir una foto",
  photoChange: "Cambiar la foto",
  photoRemove: "Quitar",
  photoHint: "Opcional — JPEG, PNG, WebP o GIF, 5 MB como máximo.",
  photoUploading: "Enviando la foto…",
  photoBadType: "Elija una imagen JPEG, PNG, WebP o GIF.",
  photoTooBig: "La imagen no debe superar los 5 MB.",
  photoFailed: "No se ha podido enviar la foto. Inténtelo de nuevo.",
  fullName: "Nombre y apellidos",
  languageLabel: "Idioma de la aplicación",
  languageHint: "Se aplica de inmediato, y también a los correos que reciba.",
  countryLabel: "País",
  countryHint: "El país de su empresa: determina la moneda, los impuestos y el formato de los teléfonos.",
  currencyFixed: "Las empresas tunecinas llevan su contabilidad en dinares tunecinos.",
  companyTitle: "Su empresa",
  companyLead: "Estos datos aparecen en sus facturas y presupuestos. Solo el nombre es obligatorio.",
  companyMore: "Identidad fiscal y dirección",
  sectorTitle: "Su sector de actividad",
  sectorLead: "Elija la edición de Inovexa ERP que corresponde a su oficio: destaca los módulos útiles para su actividad.",
  modulesTitle: "Elija sus módulos",
  modulesLead: "Abra solo lo que necesita. Los que recomienda su sector ya están marcados; abra un grupo para ver su contenido.",
  coreLabel: "Siempre abiertos:",
  coreModules: "Panel de control, Perfil, Ajustes",
  pickRecommended: "Recomendados para {sector}",
  pickAll: "Seleccionar todo",
  pickNone: "Lo mínimo",
  modulesCount: "{n} de {total} módulos seleccionados",
  modulesNone: "Ningún módulo seleccionado: solo estarán abiertos el panel de control, el perfil y los ajustes.",
  modulesLater: "Podrá abrir o cerrar módulos en cualquier momento en «Módulos y sector».",
  back: "Atrás",
  next: "Continuar",
  finish: "Terminar la configuración",
  finishing: "Configurando…",
  alreadyDone: "Su cuenta ya está configurada.",
  openErp: "Abrir mi ERP",
  loadFailed: "No se ha podido cargar la configuración. Compruebe su conexión e inténtelo de nuevo.",
  registerNext: "A continuación, configurará su perfil, su empresa, su sector de actividad y sus módulos.",
  registerEdition: "Edición elegida: {name}",
};

export const SETUP_TEXTS: Record<"fr" | "en" | "es", SetupTexts> = { fr: FR, en: EN, es: ES };

/** Textes de l'assistant dans la langue de l'écran (français par défaut). */
export const setupTextsFor = (language: string): SetupTexts => SETUP_TEXTS[language === "en" || language === "es" ? language : "fr"];
