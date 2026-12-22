import { Amount, StatusBadge } from "../components/ui";
import type { InvoiceStatus } from "../lib/api";
import { useI18n } from "../lib/i18n";

const REPOSITORY = "https://github.com/EstebanNahuelok/Muxpay";

/**
 * Four invoices of one real testnet vault. The addresses share everything but the tail,
 * which carries the invoice number; that tail is what the picture is about.
 */
const ADDRESS_HEAD = "WCPRTZ7H…";
const EXAMPLES: { who: "land.who1" | "land.who2" | "land.who3" | "land.who4"; tail: string; amount: string; payer: string; status: InvoiceStatus }[] = [
  { who: "land.who1", tail: "AAAAAAAAAAAAHJJI", amount: "10", payer: "GA6J…X5LQ", status: "paid" },
  { who: "land.who2", tail: "AAAAAAAAAAAAKY2I", amount: "25", payer: "GBT2…9KQ1", status: "paid" },
  { who: "land.who3", tail: "AAAAAAAAAAAAOILI", amount: "10", payer: "GDQ7…M3VA", status: "partial" },
  { who: "land.who4", tail: "AAAAAAAAAAAAR34I", amount: "40", payer: "GCN4…ZP6E", status: "pending" },
];
const WIRE_COLORS = ["#a47bff", "#ff7ad9", "#5fd4ff", "#7df0c0"];

function Fan() {
  const { t } = useI18n();
  return (
    <figure className="fan" aria-label={t("land.fanLabel")}>
      <ul className="fan-list">
        {EXAMPLES.map((example) => (
          <li className="fan-item" key={example.tail}>
            <span className="fan-who">
              {t(example.who)}
              <span className="fan-amount">
                <Amount value={example.amount} asset="XLM" />
              </span>
            </span>
            <span className="fan-address">
              <span className="fan-head">{ADDRESS_HEAD}</span>
              <b>{example.tail.slice(-8)}</b>
            </span>
          </li>
        ))}
      </ul>
      <svg className="fan-wires" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {WIRE_COLORS.map((color, index) => {
          const y = 12.5 + index * 25;
          return <path key={color} d={`M0 ${y} C 55 ${y}, 45 50, 100 50`} stroke={color} />;
        })}
      </svg>
      <div className="fan-vault">
        <strong>{t("land.vault")}</strong>
        <span>{t("land.vaultNote")}</span>
      </div>
    </figure>
  );
}

export function Landing({ hasVault }: { hasVault: boolean }) {
  const { t } = useI18n();
  const enter = (
    <a className="button" data-variant="primary" data-size="large" href="/app">
      {t(hasVault ? "land.open" : "land.try")}
    </a>
  );

  return (
    <main className="landing">
      <section className="hero">
        <div>
          <h1>{t("land.title")}</h1>
          <p className="hero-lede">{t("land.lede")}</p>
          <div className="hero-actions">
            {enter}
            <a className="button" data-size="large" href={REPOSITORY} target="_blank" rel="noreferrer">
              {t("land.code")}
            </a>
          </div>
          <p className="hero-note">{t("land.tryNote")}</p>
        </div>
        <Fan />
      </section>

      <section className="land-section">
        <h2>{t("land.problemTitle")}</h2>
        <p className="land-lede">{t("land.problemBody")}</p>
        <div className="compare">
          <div className="compare-side" data-side="without">
            <h3>{t("land.withoutTitle")}</h3>
            <p className="compare-note">{t("land.withoutNote")}</p>
            <ul className="compare-rows">
              {EXAMPLES.filter((example) => example.status !== "pending").map((example) => (
                <li key={example.tail}>
                  <span>
                    {t("land.received", { amount: example.status === "partial" ? "4" : example.amount })} <span className="mono">{example.payer}</span>
                  </span>
                  <span className="compare-unknown">{t("land.unknown")}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="compare-side" data-side="with">
            <h3>{t("land.withTitle")}</h3>
            <p className="compare-note">{t("land.withNote")}</p>
            <ul className="compare-rows">
              {EXAMPLES.map((example) => (
                <li key={example.tail}>
                  <span>
                    <strong>{t(example.who)}</strong> <Amount value={example.amount} asset="XLM" tone="muted" />
                  </span>
                  <StatusBadge status={example.status} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="land-section">
        <h2>{t("land.howTitle")}</h2>
        <p className="land-lede">{t("land.howBody")}</p>
        <ol className="how">
          {([1, 2, 3] as const).map((step) => (
            <li key={step}>
              <h3>{t(`land.how${step}Title`)}</h3>
              <p>{t(`land.how${step}Body`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="land-section">
        <h2>{t("land.safeTitle")}</h2>
        <p className="land-lede">{t("land.safeBody")}</p>
        <dl className="custody">
          {([1, 2, 3] as const).map((rule) => (
            <div key={rule}>
              <dt>{t(`land.safe${rule}Title`)}</dt>
              <dd>{t(`land.safe${rule}Body`)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="land-end">
        <h2>{t("land.endTitle")}</h2>
        {enter}
      </section>
      <p className="land-foot">{t("land.foot")}</p>
    </main>
  );
}
