export type AppLanguage =
  | 'en'
  | 'hi'
  | 'mr'
  | 'bn'
  | 'kn'
  | 'ta'
  | 'te'
  | 'ml'
  | 'or'
  | 'gu'
  | 'mwr';

export interface LanguageOption {
  code: AppLanguage;
  nativeName: string;
  englishName: string;
  shortLabel: string;
  htmlLang: string;
  regionHint: string;
}

export const LANGUAGE_STORAGE_KEY = 'settled.language.v1';

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    shortLabel: 'EN',
    htmlLang: 'en',
    regionHint: 'All India',
  },
  {
    code: 'hi',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    shortLabel: 'हिं',
    htmlLang: 'hi',
    regionHint: 'North & Central India',
  },
  {
    code: 'mr',
    nativeName: 'मराठी',
    englishName: 'Marathi',
    shortLabel: 'मरा',
    htmlLang: 'mr',
    regionHint: 'Maharashtra',
  },
  {
    code: 'bn',
    nativeName: 'বাংলা',
    englishName: 'Bengali',
    shortLabel: 'বাং',
    htmlLang: 'bn',
    regionHint: 'West Bengal & East',
  },
  {
    code: 'kn',
    nativeName: 'ಕನ್ನಡ',
    englishName: 'Kannada',
    shortLabel: 'ಕನ್ನ',
    htmlLang: 'kn',
    regionHint: 'Karnataka',
  },
  {
    code: 'ta',
    nativeName: 'தமிழ்',
    englishName: 'Tamil',
    shortLabel: 'தமி',
    htmlLang: 'ta',
    regionHint: 'Tamil Nadu',
  },
  {
    code: 'te',
    nativeName: 'తెలుగు',
    englishName: 'Telugu',
    shortLabel: 'తెలు',
    htmlLang: 'te',
    regionHint: 'Andhra & Telangana',
  },
  {
    code: 'ml',
    nativeName: 'മലയാളം',
    englishName: 'Malayalam',
    shortLabel: 'മല',
    htmlLang: 'ml',
    regionHint: 'Kerala',
  },
  {
    code: 'or',
    nativeName: 'ଓଡ଼ିଆ',
    englishName: 'Odia',
    shortLabel: 'ଓଡ଼ି',
    htmlLang: 'or',
    regionHint: 'Odisha',
  },
  {
    code: 'gu',
    nativeName: 'ગુજરાતી',
    englishName: 'Gujarati',
    shortLabel: 'ગુજ',
    htmlLang: 'gu',
    regionHint: 'Gujarat',
  },
  {
    code: 'mwr',
    nativeName: 'मारवाड़ी',
    englishName: 'Marwari',
    shortLabel: 'मार',
    htmlLang: 'mwr',
    regionHint: 'Rajasthan',
  },
];

export const LANGUAGE_MAP: Record<AppLanguage, LanguageOption> =
  Object.fromEntries(LANGUAGE_OPTIONS.map((opt) => [opt.code, opt])) as Record<
    AppLanguage,
    LanguageOption
  >;

export function isValidAppLanguage(value: unknown): value is AppLanguage {
  return (
    typeof value === 'string' &&
    LANGUAGE_OPTIONS.some((opt) => opt.code === value)
  );
}

export function loadSavedLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isValidAppLanguage(raw)) return raw;
  } catch {
    // ignore storage access issues
  }
  return 'en';
}

export function saveLanguage(lang: AppLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // ignore storage access issues
  }
}
