import { invoke } from '@tauri-apps/api/core';
import { defaultLanguageSettings, type LanguageSettings } from '../domain/language';

const previewKey = 'civildesk.preview.language.v1';
const isTauri = () => '__TAURI_INTERNALS__' in window;
export async function loadLanguageSettings(): Promise<LanguageSettings> {
  if (isTauri()) return invoke<LanguageSettings>('load_language_settings');
  const raw = localStorage.getItem(previewKey);
  if (!raw) return { ...defaultLanguageSettings };
  try { return JSON.parse(raw) as LanguageSettings; } catch { throw new Error('Language preferences could not be read.'); }
}
export async function saveLanguageSettings(settings: LanguageSettings): Promise<void> {
  if (isTauri()) return invoke('save_language_settings', { settings });
  localStorage.setItem(previewKey, JSON.stringify(settings));
}
