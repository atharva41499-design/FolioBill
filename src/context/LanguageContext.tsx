import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  LANGUAGE_MAP,
  LANGUAGE_OPTIONS,
  loadSavedLanguage,
  saveLanguage,
  type AppLanguage,
  type LanguageOption,
} from '../i18n/languages';
import { TRANSLATIONS, type TranslationDict } from '../i18n/translations';

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  meta: LanguageOption;
  t: TranslationDict;
  options: LanguageOption[];
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() =>
    loadSavedLanguage()
  );

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    saveLanguage(lang);
  }, []);

  useEffect(() => {
    const meta = LANGUAGE_MAP[language] || LANGUAGE_MAP.en;
    document.documentElement.lang = meta.htmlLang;
  }, [language]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      meta: LANGUAGE_MAP[language] || LANGUAGE_MAP.en,
      t: TRANSLATIONS[language] || TRANSLATIONS.en,
      options: LANGUAGE_OPTIONS,
    }),
    [language, setLanguage]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: 'en',
      setLanguage: () => undefined,
      meta: LANGUAGE_MAP.en,
      t: TRANSLATIONS.en,
      options: LANGUAGE_OPTIONS,
    };
  }
  return ctx;
}
