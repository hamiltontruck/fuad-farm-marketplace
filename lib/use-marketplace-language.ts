"use client";
import { useSyncExternalStore } from "react";
import type { Language } from "./i18n";
const key = "fuad-marketplace-language-v1";
const eventName = "fuad-language-change";
let fallback: Language = "om";
function read(): Language {
  try { const value = window.localStorage.getItem(key); if (value === "en" || value === "am" || value === "om") return value; } catch { /* storage may be unavailable */ }
  return fallback;
}
function subscribe(notify: () => void) {
  window.addEventListener(eventName, notify);
  window.addEventListener("storage", notify);
  return () => { window.removeEventListener(eventName, notify); window.removeEventListener("storage", notify); };
}
export function useMarketplaceLanguage() {
  return useSyncExternalStore(subscribe, read, () => "om" as Language);
}
export function setMarketplaceLanguage(language: Language) {
  fallback = language;
  try { window.localStorage.setItem(key, language); } catch { /* keep the in-memory preference */ }
  window.dispatchEvent(new Event(eventName));
}
