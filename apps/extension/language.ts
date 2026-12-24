import Dexie from 'dexie';

export type Language = 'en' | 'zh-Hans';

const db = new Dexie('lion-preferences');
db.version(1).stores({ preferences: '' });
const preferences = db.table<Language, string>('preferences');

export async function getLanguage(): Promise<Language> {
  const saved = await preferences.get('language').catch(() => null);
  return saved === 'zh-Hans' ? saved : 'en';
}

export function saveLanguage(language: Language) {
  return preferences.put(language, 'language');
}
