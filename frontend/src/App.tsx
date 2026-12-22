import { ApiError, publicApi } from "./lib/api";
import { usePolling } from "./lib/hooks";
import { useI18n, type Language } from "./lib/i18n";
import { Notice, Rich } from "./components/ui";
import { Checkout } from "./pages/Checkout";
import { Landing } from "./pages/Landing";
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

type Route = { page: "landing" } | { page: "panel" } | { page: "pay"; vaultId: string; invoiceId: number };

function currentRoute(): Route {
  const path = window.location.pathname;
  const pay = path.match(/^\/pay\/(C[A-Z2-7]{55})\/(\d+)\/?$/);
  if (pay) return { page: "pay", vaultId: pay[1], invoiceId: Number(pay[2]) };
  return /^\/app\/?$/.test(path) ? { page: "panel" } : { page: "landing" };
}

export function App() {
  const { t } = useI18n();
  const route = currentRoute();
  // Asked on every page, the landing included, so a sleeping server is awake by the time it is needed.
  const network = usePolling(publicApi.network, 60_000);
  const unreachable = network.error !== null && !(network.error instanceof ApiError);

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
        {route.page === "landing" && (
          <a className="topbar-link" href="/app">
            {t("land.panel")}
          </a>
        )}
        <LanguageSwitch />
      </header>
      {route.page === "landing" ? (
        <Landing hasVault={localStorage.getItem("muxpay.vaultKey") !== null} />
      ) : !network.data ? (
        <div className="page">
          {unreachable ? (
            <Notice tone="error">
              <Rich text={t("app.serverDown")} />
            </Notice>
          ) : (
            <p className="loading">{t("app.waking")}</p>
          )}
        </div>
      ) : route.page === "pay" ? (
        <Checkout vaultId={route.vaultId} invoiceId={route.invoiceId} network={network.data} />
      ) : (
        <Panel network={network.data} />
      )}
    </>
  );
}
