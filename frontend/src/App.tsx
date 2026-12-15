import { ApiError, publicApi } from "./lib/api";
import { usePolling } from "./lib/hooks";
import { useI18n, type Language } from "./lib/i18n";
import { Notice, Rich } from "./components/ui";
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
        <button key={code} type="button" lang={code} aria-pressed={language === code} onClick={() => setLanguage(code)}>
          {name}
        </button>
      ))}
    </div>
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
          Muxpay
        </a>
        <span className="network-tag">{t("app.testnet")}</span>
        <div className="topbar-end" />
        <LanguageSwitch />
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
