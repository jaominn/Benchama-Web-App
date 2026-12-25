import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { AppLanguage } from './benchamaTheme';

interface LanguageContextValue {
  lang: AppLanguage;
  t: (th: string, en: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'th',
  t: (th) => th,
});

export function LanguageProvider({
  lang,
  children,
}: {
  lang: AppLanguage;
  children: ReactNode;
}) {
  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      t: (th, en) => (lang === 'en' ? en : th),
    }),
    [lang]
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useAppLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
