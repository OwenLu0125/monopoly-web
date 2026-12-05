import { english } from './english'

export type Language = 'zh-Hant' | 'en'

type LocalizedText = { zh: string; en: string }
type Value = string | number | LocalizedText

export function translator(language: Language) {
  return (source: string, ...values: Value[]): string => {
    const template = language === 'en' && Object.hasOwn(english, source) ? english[source]! : source
    return template.replace(/%([0-9]+)/g, (placeholder, index: string) => {
      const value = values[Number(index)]
      if (value === undefined) return placeholder
      return typeof value === 'object' ? (language === 'en' ? value.en : value.zh) : String(value)
    })
  }
}

const chinese = translator('zh-Hant')
const englishText = translator('en')

export function localized(source: string, ...values: Value[]): LocalizedText {
  return { zh: chinese(source, ...values), en: englishText(source, ...values) }
}
