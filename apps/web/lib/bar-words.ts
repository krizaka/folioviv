import type { BarWords } from "@/components/account/BarSession";
import { type Locale, translator } from "@/lib/i18n";

/** The words of the bar's session entry, said by the server so the catalogues stay out of the browser. */
export function barWords(locale: Locale): BarWords {
  const t = translator(locale);
  return {
    signIn: t("chrome.signIn"),
    tryIt: t("chrome.tryIt"),
    openApp: t("chrome.openApp"),
    account: t("chrome.account"),
    settings: t("chrome.settings"),
    subscription: t("chrome.subscription"),
    language: t("chrome.languageLabel"),
    theme: t("chrome.themeToggle"),
    signOut: t("chrome.signOut"),
  };
}
