import { QRCodeSVG } from "qrcode.react";
import { useMemo, useState } from "react";
import { describeFailure } from "../components/account";
import { Address, Amount, Button, DepositAddress, Notice, StatusBadge } from "../components/ui";
import { ApiError, publicApi, type PublicInvoice, type VaultInfo } from "../lib/api";
import { fromStroops, toStroops } from "../lib/amounts";
import { Chain, type Signer } from "../lib/chain";
import { usePolling } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { connectWallet, testAccount } from "../lib/signer";

const OPEN = new Set<PublicInvoice["status"]>(["pending", "partial"]);

export function Checkout({ invoiceId, vault }: { invoiceId: number; vault: VaultInfo }) {
  const { t, locale } = useI18n();
  const chain = useMemo(() => new Chain(vault.rpc_url, vault.network_passphrase), [vault.rpc_url, vault.network_passphrase]);
  const polled = usePolling(() => publicApi.invoice(invoiceId), 3000);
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
        {invoice.status === "overpaid" && <Notice tone="success">{t("pay.overpaid", { extra: fromStroops(-due), asset })}</Notice>}
        {invoice.status === "refunded" && <Notice tone="info">{t("pay.refunded")}</Notice>}
        {invoice.status === "expired" && <Notice tone="warn">{t("pay.expired")}</Notice>}

        {open && (
          <>
            <p className="slip-instructions">{t("pay.instructions")}</p>
            <div className="slip-payto">
              <div>
                <p className="slip-label">{t("pay.address")}</p>
                <DepositAddress value={invoice.deposit_address} full />
              </div>
              <QRCodeSVG className="slip-qr" value={invoice.deposit_address} size={132} marginSize={0} bgColor="transparent" fgColor="currentColor" title={t("pay.qr")} />
            </div>

            {sentTx ? (
              <Notice tone="info">
                {t("pay.sent")} <Address value={sentTx} href={`${vault.explorer_url}/tx/${sentTx}`} />
              </Notice>
            ) : (
              <div className="slip-actions">
                <Button variant="primary" busy={paying} onClick={() => pay(() => connectWallet(vault.network_passphrase))}>
                  {paying ? t("pay.paying") : t("pay.wallet")}
                </Button>
                <Button busy={paying} onClick={payWithTestAccount}>
                  {t("pay.test")}
                </Button>
                <p className="field-hint">{t("signer.testHint")}</p>
              </div>
            )}
            {error && <Notice tone="error">{error}</Notice>}
          </>
        )}

        {invoice.expires_at && open && (
          <p className="slip-foot">{t("pay.expires", { when: new Date(invoice.expires_at).toLocaleString(locale) })}</p>
        )}
      </article>
    </main>
  );
}
