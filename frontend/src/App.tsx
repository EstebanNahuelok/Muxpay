import { useEffect, useState } from "react";
import { ApiError, publicApi } from "./lib/api";
import { usePolling, useStored } from "./lib/hooks";
import { useI18n, type Language } from "./lib/i18n";
import { Icon, Notice, Rich } from "./components/ui";
import { Checkout } from "./pages/Checkout";
import { Panel } from "./pages/Panel";

const LANGUAGES: { code: Language; name: string }[] = [
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
];

function LanguageSwitch() {
  const { language, setLanguage, t } = useI18n();
  return (
    <div className="segmented" role="group" aria-label={t("app.language")}>
      {LANGUAGES.map(({ code, name }) => (
        <button key={code} type="button" lang={code} aria-pressed={language === code} aria-label={name} onClick={() => setLanguage(code)}>
          <span className="lang-name">{name}</span>
          <span className="lang-code">{code.toUpperCase()}</span>
        </button>
      ))}
    </div>
  );
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Light or dark: the system's choice until the user picks one, which is remembered. */
function ThemeSwitch() {
  const { t } = useI18n();
  const [saved, setSaved] = useStored("muxpay.theme");
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(DARK_QUERY).matches);
  const theme = saved === "light" || saved === "dark" ? saved : systemDark ? "dark" : "light";

  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY);
    const follow = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const label = t(theme === "dark" ? "app.themeLight" : "app.themeDark");
  return (
    <button type="button" className="theme-switch" onClick={() => setSaved(theme === "dark" ? "light" : "dark")} aria-label={label} title={label}>
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}

export function App() {
  const { t } = useI18n();
  const vault = usePolling(publicApi.vault, 5000);
  const payMatch = window.location.pathname.match(/^\/pay\/(\d+)\/?$/);
  const unreachable = vault.error !== null && !(vault.error instanceof ApiError);

  return (
    <>
      <header className="topbar">
        <a className="wordmark" href="/">
          <span className="roundel" aria-hidden="true">
            M
          </span>
          Muxpay
        </a>
        <span className="network-tag">
          {t("app.testnet")}
          <span className="network-note"> · {t("app.testnetNote")}</span>
        </span>
        <div className="topbar-end" />
        <LanguageSwitch />
        <ThemeSwitch />
      </header>
      {unreachable && (
        <div className="page">
          <Notice tone="error">
            <Rich text={t("app.serverDown")} />
          </Notice>
        </div>
      )}
      {!vault.data ? (
        !unreachable && <p className="page loading">{t("app.loading")}</p>
      ) : payMatch ? (
        <Checkout invoiceId={Number(payMatch[1])} vault={vault.data} />
      ) : (
        <Panel vault={vault.data} refreshVault={vault.refresh} />
      )}
    </>
  );
}
