import { QRCodeSVG } from "qrcode.react";
import { useMemo, useState } from "react";
import { describeFailure } from "../components/account";
import { Address, Amount, Button, DepositAddress, Notice, StatusBadge } from "../components/ui";
import { ApiError, publicApi, type Network, type PublicInvoice } from "../lib/api";
import { formatAmount, fromStroops, toStroops } from "../lib/amounts";
import { Chain, type Signer } from "../lib/chain";
import { usePolling } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { connectWallet, testAccount } from "../lib/signer";

const OPEN = new Set<PublicInvoice["status"]>(["pending", "partial"]);

export function Checkout({ vaultId, invoiceId, network }: { vaultId: string; invoiceId: number; network: Network }) {
  const { t, locale } = useI18n();
  const chain = useMemo(() => new Chain(network.rpc_url, network.network_passphrase), [network.rpc_url, network.network_passphrase]);
  const polled = usePolling(() => publicApi.invoice(vaultId, invoiceId), 3000);
  const [paying, setPaying] = useState(false);
  const [sentTx, setSentTx] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const invoice = polled.data;
  if (!invoice) {
    const missing = polled.error instanceof ApiError;
    return <main className="page slip-page">{missing ? <Notice tone="error">{t("pay.notFound")}</Notice> : <p className="loading">{t("app.loading")}</p>}</main>;
  }

  const asset = invoice.asset ?? t("pay.unknownAsset", { token: `${invoice.token.slice(0, 4)}…${invoice.token.slice(-4)}` });
  const due = toStroops(invoice.balance_due);
  const open = OPEN.has(invoice.status);

  async function pay(getSigner: () => Promise<Signer>) {
    if (!invoice) return;
    setPaying(true);
    setError(null);
    try {
      const signer = await getSigner();
      setSentTx(await chain.pay(signer, invoice.token, invoice.deposit_address, toStroops(invoice.balance_due)));
      polled.refresh();
    } catch (reason) {
      setError(describeFailure(t, reason));
    } finally {
      setPaying(false);
    }
  }

  const payWithTestAccount = () =>
    pay(async () => {
      const account = testAccount("payer");
      await chain.fund(account.address);
      return account;
    });

  return (
    <main className="page slip-page">
      <article className="slip" data-status={invoice.status}>
        <header className="slip-head">
          <p className="slip-id">{t("pay.invoice", { id: invoice.id })}</p>
          <StatusBadge status={invoice.status} />
        </header>

        {invoice.description && <h1 className="slip-title">{invoice.description}</h1>}

        <p className="slip-label">{invoice.status === "partial" ? t("pay.stillDue", { total: invoice.amount, asset }) : t(open ? "pay.due" : "pay.total")}</p>
        <p className="slip-amount">
          <Amount value={open ? invoice.balance_due : invoice.amount} asset={asset} />
        </p>

        {invoice.status === "paid" && <Notice tone="success">{t("pay.paid")}</Notice>}
        {invoice.status === "overpaid" && <Notice tone="success">{t("pay.overpaid", { extra: formatAmount(fromStroops(-due), locale), asset })}</Notice>}
        {invoice.status === "refunded" && <Notice tone="info">{t("pay.refunded")}</Notice>}
        {invoice.status === "expired" && <Notice tone="warn">{t("pay.expired")}</Notice>}
        {!open && sentTx && (
          <p className="slip-sent">
            {t("invoices.transaction")} <Address value={sentTx} href={`${network.explorer_url}/tx/${sentTx}`} />
          </p>
        )}

        {open && (
          <>
            {invoice.status === "partial" && <Notice tone="warn">{t("pay.partialHelp")}</Notice>}
            <section className="slip-howto" aria-labelledby="howto-title">
              <h2 id="howto-title" className="slip-label">
                {t("pay.howTo")}
              </h2>
              <ol className="pay-steps">
                <li>{t("pay.step1")}</li>
                <li>{t("pay.step2", { amount: formatAmount(invoice.balance_due, locale), asset })}</li>
                <li>{t("pay.step3")}</li>
              </ol>
            </section>
            <div className="slip-payto">
              <div>
                <p className="slip-label">{t("pay.address")}</p>
                <DepositAddress value={invoice.deposit_address} full />
                <p className="field-hint">{t("pay.noMemo")}</p>
              </div>
              <div className="slip-qr">
                {/* Dark modules on white in both themes: inverted codes scan badly. */}
                <QRCodeSVG value={invoice.deposit_address} size={132} marginSize={0} bgColor="#ffffff" fgColor="#0f1b2d" title={t("pay.qr")} />
              </div>
            </div>

            {sentTx ? (
              <p className="slip-sent">
                {t("invoices.transaction")} <Address value={sentTx} href={`${network.explorer_url}/tx/${sentTx}`} />
              </p>
            ) : (
              <div className="slip-actions">
                <Button variant="primary" busy={paying} onClick={() => pay(() => connectWallet(network.network_passphrase))}>
                  {paying ? t("pay.paying") : t("pay.wallet")}
                </Button>
                <Button busy={paying} onClick={payWithTestAccount}>
                  {t("pay.test")}
                </Button>
                <p className="field-hint">{t("pay.testHint")}</p>
              </div>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            <p className="waiting" role="status">
              <span className="pulse" aria-hidden="true" />
              {sentTx ? t("pay.sent") : t("pay.waiting")}
            </p>
          </>
        )}

        {invoice.expires_at && open && (
          <p className="slip-foot">{t("pay.expires", { when: new Date(invoice.expires_at).toLocaleString(locale) })}</p>
        )}
      </article>
    </main>
  );
}
