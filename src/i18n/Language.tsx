import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { translator, type Language } from './translate'

const KEY = 'classic-monopoly-language'
const LanguageContext = createContext({
  language: 'zh-Hant' as Language,
  t: translator('zh-Hant'),
  setLanguage: (_language: Language) => {},
})

function readLanguage(): Language {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'zh-Hant'
  } catch {
    return 'zh-Hant'
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(readLanguage)
  const t = translator(language)

  useEffect(() => {
    document.documentElement.lang = language
    document.title = translator(language)('經典大富翁')
    try {
      localStorage.setItem(KEY, language)
    } catch {
      // Language switching still works when storage is unavailable.
    }
  }, [language])

  return <LanguageContext.Provider value={{ language, t, setLanguage }}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  return useContext(LanguageContext)
}

export function LanguageButton() {
  const { language, setLanguage } = useLanguage()
  const next = language === 'en' ? 'zh-Hant' : 'en'
  return <button type="button" className="btn ghost" lang={next} onClick={() => setLanguage(next)}>
    {next === 'en' ? 'English' : '繁體中文'}
  </button>
}
