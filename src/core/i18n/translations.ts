import { resolveLanguageOption } from "@/core/domain/regional";

export type SupportedLocaleKey = "en" | "de" | "es" | "fr" | "sv" | "ar";

export interface UlvenikUiDictionary {
  readonly navHome: string;
  readonly navDogs: string;
  readonly navTraining: string;
  readonly navTimeline: string;
  readonly navMore: string;
  readonly moreEyebrow: string;
  readonly moreTitle: string;
  readonly groupTools: string;
  readonly groupSettings: string;
  readonly groupSupport: string;
  readonly groupAboutLegal: string;
  readonly myProfileHelper: string;
  readonly saveChanges: string;
  readonly cancel: string;
  readonly back: string;
  readonly send: string;
  readonly resetDefaults: string;
  readonly clearSearch: string;
  readonly appearanceTitle: string;
  readonly regionalTitle: string;
  readonly notificationsTitle: string;
  readonly accountTitle: string;
  readonly securityTitle: string;
  readonly storageTitle: string;
  readonly subscriptionTitle: string;
  readonly rewardsTitle: string;
  readonly equipmentTitle: string;
  readonly documentsTitle: string;
  readonly helpSupportTitle: string;
  readonly featureRequestsTitle: string;
  readonly aboutTitle: string;
  readonly whatsNewTitle: string;
  readonly licencesTitle: string;
  readonly untranslatedNote: string;
}

export const ULVENIK_DICTIONARIES: Record<SupportedLocaleKey, UlvenikUiDictionary> = {
  en: {
    navHome: "Home",
    navDogs: "Dogs",
    navTraining: "Training",
    navTimeline: "Timeline",
    navMore: "More",
    moreEyebrow: "Workspace Hub",
    moreTitle: "More",
    groupTools: "Your Tools",
    groupSettings: "Settings",
    groupSupport: "Support",
    groupAboutLegal: "About & Legal",
    myProfileHelper: "Edit name and photo",
    saveChanges: "Save Changes",
    cancel: "Cancel",
    back: "Back",
    send: "Send",
    resetDefaults: "Reset to Defaults",
    clearSearch: "Clear Search",
    appearanceTitle: "Appearance",
    regionalTitle: "Regional Preferences",
    notificationsTitle: "Notification Settings",
    accountTitle: "Account Settings",
    securityTitle: "Privacy & Security",
    storageTitle: "Storage & Sync",
    subscriptionTitle: "Subscription",
    rewardsTitle: "Rewards",
    equipmentTitle: "Equipment",
    documentsTitle: "Certificates & Documents",
    helpSupportTitle: "Help & Support",
    featureRequestsTitle: "Feature Requests",
    aboutTitle: "About Ulvenik",
    whatsNewTitle: "What's New",
    licencesTitle: "Open Source Licences",
    untranslatedNote: "Your notes and user-recorded entries won't be translated.",
  },
  de: {
    navHome: "Start",
    navDogs: "Hunde",
    navTraining: "Training",
    navTimeline: "Verlauf",
    navMore: "Mehr",
    moreEyebrow: "Arbeitsbereich",
    moreTitle: "Mehr",
    groupTools: "Werkzeuge",
    groupSettings: "Einstellungen",
    groupSupport: "Support",
    groupAboutLegal: "Über & Rechtliches",
    myProfileHelper: "Namen und Foto bearbeiten",
    saveChanges: "Änderungen speichern",
    cancel: "Abbrechen",
    back: "Zurück",
    send: "Senden",
    resetDefaults: "Zurücksetzen",
    clearSearch: "Suche löschen",
    appearanceTitle: "Darstellung",
    regionalTitle: "Regionale Einstellungen",
    notificationsTitle: "Benachrichtigungen",
    accountTitle: "Kontoeinstellungen",
    securityTitle: "Datenschutz & Sicherheit",
    storageTitle: "Speicher & Synchronisierung",
    subscriptionTitle: "Abonnement",
    rewardsTitle: "Belohnungen",
    equipmentTitle: "Ausrüstung",
    documentsTitle: "Zertifikate & Dokumente",
    helpSupportTitle: "Hilfe & Support",
    featureRequestsTitle: "Funktionswünsche",
    aboutTitle: "Über Ulvenik",
    whatsNewTitle: "Neuigkeiten",
    licencesTitle: "Open-Source-Lizenzen",
    untranslatedNote: "Deine eigenen Notizen und Einträge werden nicht übersetzt.",
  },
  es: {
    navHome: "Inicio",
    navDogs: "Perros",
    navTraining: "Entreno",
    navTimeline: "Historial",
    navMore: "Más",
    moreEyebrow: "Centro",
    moreTitle: "Más",
    groupTools: "Tus herramientas",
    groupSettings: "Ajustes",
    groupSupport: "Soporte",
    groupAboutLegal: "Acerca de y legal",
    myProfileHelper: "Editar nombre y foto",
    saveChanges: "Guardar cambios",
    cancel: "Cancelar",
    back: "Atrás",
    send: "Enviar",
    resetDefaults: "Restablecer valores",
    clearSearch: "Borrar búsqueda",
    appearanceTitle: "Apariencia",
    regionalTitle: "Preferencias regionales",
    notificationsTitle: "Ajustes de notificaciones",
    accountTitle: "Ajustes de cuenta",
    securityTitle: "Privacidad y seguridad",
    storageTitle: "Almacenamiento y sincronización",
    subscriptionTitle: "Suscripción",
    rewardsTitle: "Premios",
    equipmentTitle: "Equipamiento",
    documentsTitle: "Certificados y documentos",
    helpSupportTitle: "Ayuda y soporte",
    featureRequestsTitle: "Sugerencias",
    aboutTitle: "Acerca de Ulvenik",
    whatsNewTitle: "Novedades",
    licencesTitle: "Licencias de código abierto",
    untranslatedNote: "Tus notas y registros propios no se traducirán.",
  },
  fr: {
    navHome: "Accueil",
    navDogs: "Chiens",
    navTraining: "Séances",
    navTimeline: "Journal",
    navMore: "Plus",
    moreEyebrow: "Espace",
    moreTitle: "Plus",
    groupTools: "Vos outils",
    groupSettings: "Paramètres",
    groupSupport: "Assistance",
    groupAboutLegal: "À propos et mentions",
    myProfileHelper: "Modifier nom et photo",
    saveChanges: "Enregistrer",
    cancel: "Annuler",
    back: "Retour",
    send: "Envoyer",
    resetDefaults: "Réinitialiser",
    clearSearch: "Effacer la recherche",
    appearanceTitle: "Apparence",
    regionalTitle: "Préférences régionales",
    notificationsTitle: "Paramètres de notification",
    accountTitle: "Paramètres du compte",
    securityTitle: "Confidentialité et sécurité",
    storageTitle: "Stockage et synchronisation",
    subscriptionTitle: "Abonnement",
    rewardsTitle: "Récompenses",
    equipmentTitle: "Équipement",
    documentsTitle: "Certificats et documents",
    helpSupportTitle: "Aide et assistance",
    featureRequestsTitle: "Idées de fonctionnalités",
    aboutTitle: "À propos d'Ulvenik",
    whatsNewTitle: "Nouveautés",
    licencesTitle: "Licences open source",
    untranslatedNote: "Vos notes et entrées personnelles ne sont pas traduites.",
  },
  sv: {
    navHome: "Hem",
    navDogs: "Hundar",
    navTraining: "Träning",
    navTimeline: "Tidslinje",
    navMore: "Mer",
    moreEyebrow: "Arbetsyta",
    moreTitle: "Mer",
    groupTools: "Dina verktyg",
    groupSettings: "Inställningar",
    groupSupport: "Support",
    groupAboutLegal: "Om & Juridik",
    myProfileHelper: "Redigera namn och foto",
    saveChanges: "Spara ändringar",
    cancel: "Avbryt",
    back: "Tillbaka",
    send: "Skicka",
    resetDefaults: "Återställ standardvärden",
    clearSearch: "Rensa sökning",
    appearanceTitle: "Utseende",
    regionalTitle: "Regionala inställningar",
    notificationsTitle: "Aviseringsinställningar",
    accountTitle: "Kontoinställningar",
    securityTitle: "Integritet & säkerhet",
    storageTitle: "Lagring & synkronisering",
    subscriptionTitle: "Prenumeration",
    rewardsTitle: "Belöningar",
    equipmentTitle: "Utrustning",
    documentsTitle: "Certifikat & dokument",
    helpSupportTitle: "Hjälp & support",
    featureRequestsTitle: "Funktionsförslag",
    aboutTitle: "Om Ulvenik",
    whatsNewTitle: "Nyheter",
    licencesTitle: "Öppen källkodslicenser",
    untranslatedNote: "Dina egna anteckningar och poster översätts inte.",
  },
  ar: {
    navHome: "الرئيسية",
    navDogs: "الكلاب",
    navTraining: "التدريب",
    navTimeline: "السجل",
    navMore: "المزيد",
    moreEyebrow: "مساحة العمل",
    moreTitle: "المزيد",
    groupTools: "أدواتك",
    groupSettings: "الإعدادات",
    groupSupport: "الدعم",
    groupAboutLegal: "حول والقانونية",
    myProfileHelper: "تعديل الاسم والصورة",
    saveChanges: "حفظ التغييرات",
    cancel: "إلغاء",
    back: "رجوع",
    send: "إرسال",
    resetDefaults: "استعادة الافتراضي",
    clearSearch: "مسح البحث",
    appearanceTitle: "المظهر",
    regionalTitle: "الإعدادات الإقليمية",
    notificationsTitle: "إعدادات الإشعارات",
    accountTitle: "إعدادات الحساب",
    securityTitle: "الخصوصية والأمان",
    storageTitle: "التخزين والمزامنة",
    subscriptionTitle: "الاشتراك",
    rewardsTitle: "المكافآت",
    equipmentTitle: "المعدات",
    documentsTitle: "الشهادات والمستندات",
    helpSupportTitle: "المساعدة والدعم",
    featureRequestsTitle: "طلبات الميزات",
    aboutTitle: "حول Ulvenik",
    whatsNewTitle: "ما الجديد",
    licencesTitle: "تراخيص المصادر المفتوحة",
    untranslatedNote: "لن تتم ترجمة ملاحظاتك وسجلاتك الشخصية.",
  },
};

export function getTranslationsForLanguage(languageCode?: string | null): {
  readonly localeKey: SupportedLocaleKey;
  readonly isRtl: boolean;
  readonly dict: UlvenikUiDictionary;
} {
  const opt = resolveLanguageOption(languageCode);
  return {
    localeKey: opt.translationKey,
    isRtl: opt.isRtl,
    dict: ULVENIK_DICTIONARIES[opt.translationKey],
  };
}
