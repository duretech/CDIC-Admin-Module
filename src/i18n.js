import i18n from "i18next";
import { initReactI18next } from "react-i18next";

const TRANSLATIONS_STORAGE_KEY = "translations";
const LOCALE_STORAGE_KEY = "locale";

export function getSavedLocale() {
  try {
    return (
      localStorage.getItem(LOCALE_STORAGE_KEY) ||
      localStorage.getItem("cdic_selected_language") ||
      "en"
    );
  } catch (error) {
    return "en";
  }
}

function readStoredTranslations() {
  try {
    const raw =
      localStorage.getItem(TRANSLATIONS_STORAGE_KEY) ||
      localStorage.getItem("cdic_app_translations");
    return raw ? JSON.parse(raw) : {};
  } catch (error) {
    return {};
  }
}

function resourcesFromPayload(data) {
  const resources = {};
  if (!data || typeof data !== "object" || Array.isArray(data)) return resources;

  Object.keys(data).forEach((locale) => {
    const bundle = data[locale]?.translation;
    if (bundle && typeof bundle === "object") {
      resources[locale] = { translation: bundle };
    }
  });

  return resources;
}

export function applyTranslations(data) {
  const resources = resourcesFromPayload(data);
  const locales = Object.keys(resources);
  if (!locales.length) return;

  try {
    localStorage.setItem(TRANSLATIONS_STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error("Failed to store translations", error);
  }

  locales.forEach((locale) => {
    i18n.addResourceBundle(
      locale,
      "translation",
      resources[locale].translation,
      true,
      true
    );
  });

  const savedLocale = getSavedLocale();
  if (i18n.language !== savedLocale) {
    i18n.changeLanguage(savedLocale);
  }
}

i18n.use(initReactI18next).init({
  lng: getSavedLocale(),
  fallbackLng: "en",
  resources: resourcesFromPayload(readStoredTranslations()),
  keySeparator: false,
  nsSeparator: false,
  interpolation: {
    escapeValue: false,
  },
});

i18n.on("languageChanged", (lng) => {
  if (!lng) return;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, lng);
  } catch (error) {
    console.error("Failed to store selected language", error);
  }
});

export default i18n;
