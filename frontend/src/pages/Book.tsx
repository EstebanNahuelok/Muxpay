import { Address as StellarAddress } from "@stellar/stellar-sdk";
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Address, Amount, Button, CopyButton, DepositAddress, Field, Glossary, Icon, Notice, Rich, Select, StatusBadge } from "../components/ui";
import type { Invoice, InvoiceStatus, MerchantApi, Token, UnmatchedDeposit, VaultInfo } from "../lib/api";
import { formatAmount, fromStroops, isAmount, toStroops, typedAmount } from "../lib/amounts";
import { isAccountOrContract, type Chain, type Signer, type VaultRoles } from "../lib/chain";
import { createdOn, filterInvoices } from "../lib/invoices";
import { payPath } from "../lib/routes";
import { usePolling, useStored } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { SignerControl, describeFailure, type SignerState } from "../components/account";

const STATUSES: InvoiceStatus[] = ["pending", "partial", "paid", "overpaid", "refunded", "expired"];
const WATCHER_STALE_MS = 30_000;
const PAGE_SIZE = 20;

interface Outcome {
  tone: "success" | "error";
  text: string;
  txHash?: string;
}

function OutcomeNotice({ outcome, explorerUrl }: { outcome: Outcome | null; explorerUrl: string }) {
  if (!outcome) return null;
  return (
    <Notice tone={outcome.tone}>
      {outcome.text} {outcome.txHash && <Address value={outcome.txHash} href={`${explorerUrl}/tx/${outcome.txHash}`} />}
    </Notice>
  );
}

interface Holding {
  token: Token;
  balance: bigint;
  limit: bigint;
  available: bigint;
}

interface TreasuryFormProps {
  chain: Chain;
  vaultId: string;
  signer: Signer;
  onDone: (outcome: Outcome) => void;
  onCancel: () => void;
}

function TreasuryForm({ chain, vaultId, signer, onDone, onCancel }: TreasuryFormProps) {
  const { t } = useI18n();
  const [treasury, setTreasury] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!isAccountOrContract(treasury)) return setFieldError(t("deploy.badAddress"));
    setBusy(true);
    setFieldError(null);
    try {
      if (treasury.startsWith("G") && !(await chain.accountExists(treasury))) {
        return setFieldError(t("deploy.treasuryMissing"));
      }
      const txHash = await chain.setTreasury(signer, vaultId, treasury);
      onDone({ tone: "success", text: t("vault.treasuryChanged"), txHash });
    } catch (reason) {
      onDone({ tone: "error", text: describeFailure(t, reason) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="inline-form" onSubmit={submit}>
      <Field
        label={t("vault.newTreasury")}
        hint={t("vault.newTreasuryHint")}
        value={treasury}
        onChange={(event) => setTreasury(event.target.value.trim())}
        error={fieldError}
        disabled={busy}
        spellCheck={false}
        autoFocus
        required
      />
      <Button type="submit" variant="primary" busy={busy}>
        {busy ? t("vault.treasurySaving") : t("vault.treasuryConfirm")}
      </Button>
      <Button variant="quiet" onClick={onCancel} disabled={busy}>
        {t("app.cancel")}
      </Button>
    </form>
  );
}

interface VaultSectionProps {
  chain: Chain;
  vault: VaultInfo;
  vaultId: string;
  roles: VaultRoles | undefined;
  onRolesChanged: () => void;
  signer: Signer | null;
  onSwept: () => void;
}

const short = (value: string) => `${value.slice(0, 4)}…${value.slice(-4)}`;

function VaultSection({ chain, vault, vaultId, roles, onRolesChanged, signer, onSwept }: VaultSectionProps) {
  const { t, locale } = useI18n();
  const explorer = vault.explorer_url;
  const holdings = usePolling<(Holding | null)[]>(
    () =>
      Promise.all(
        vault.tokens.map(async (token) => {
          try {
            const [balance, limit, available] = await Promise.all([
              chain.balance(token.contract, vaultId),
              chain.refundLimit(vaultId, token.contract),
              chain.refundAvailable(vaultId, token.contract),
            ]);
            return { token, balance, limit, available };
          } catch {
            return null; // A listed asset may not exist on this network.
          }
        }),
      ),
    8000,
  );
  const [action, setAction] = useState<{ kind: "sweep" | "limit"; holding: Holding } | null>(null);
  const [amount, setAmount] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [editingTreasury, setEditingTreasury] = useState(false);

  const isOperator = signer !== null && signer.address === roles?.operator;
  const isOwner = signer !== null && signer.address === roles?.owner;
  const isTreasury = signer !== null && signer.address === roles?.treasury;

  function start(kind: "sweep" | "limit", holding: Holding) {
    setAction({ kind, holding });
    setAmount(fromStroops(kind === "sweep" ? holding.balance : holding.limit));
    setFieldError(null);
    setOutcome(null);
    setEditingTreasury(false);
  }

  function editTreasury() {
    setEditingTreasury(true);
    setAction(null);
    setOutcome(null);
  }

  function treasuryDone(result: Outcome) {
    setOutcome(result);
    if (result.tone === "error") return;
    setEditingTreasury(false);
    onRolesChanged();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!action || !signer) return;
    const { kind, holding } = action;
    if (!isAmount(amount)) return setFieldError(t("vault.badAmount"));
    const stroops = toStroops(amount);
    if (kind === "sweep" && stroops > holding.balance) return setFieldError(t("vault.tooMuch"));
    if (kind === "sweep" && stroops === 0n) return setFieldError(t("vault.badAmount"));

    setBusy(true);
    setFieldError(null);
    try {
      const values = { amount: formatAmount(fromStroops(stroops), locale), asset: holding.token.code };
      const txHash =
        kind === "sweep"
          ? await chain.sweep(signer, vaultId, holding.token.contract, stroops)
          : await chain.setRefundLimit(signer, vaultId, holding.token.contract, stroops);
      setOutcome({ tone: "success", text: t(kind === "sweep" ? "vault.swept" : "vault.limitSet", values), txHash });
      setAction(null);
      holdings.refresh();
      if (kind === "sweep") onSwept();
    } catch (reason) {
      setOutcome({ tone: "error", text: describeFailure(t, reason) });
    } finally {
      setBusy(false);
    }
  }

  const role = (name: "owner" | "operator" | "treasury") =>
    roles && (
      <div>
        <dt>
          {t(`vault.${name}`)} <span className="role-note">{t(`vault.${name}Role`)}</span>
        </dt>
        <dd>
          <Address value={roles[name]} href={`${explorer}/${roles[name].startsWith("C") ? "contract" : "account"}/${roles[name]}`} />
          {signer?.address === roles[name] && <span className="you">{t("vault.you")}</span>}
          {name === "treasury" && (
            <Button variant="quiet" onClick={editTreasury} disabled={!isOwner} title={!isOwner ? t("vault.treasuryNeedsOwner") : undefined}>
              {t("vault.changeTreasury")}
            </Button>
          )}
        </dd>
      </div>
    );

  return (
    <section className="section" aria-labelledby="vault-title">
      <div className="section-head">
        <h2 id="vault-title">{t("vault.title")}</h2>
        <span className="labelled">
          <span className="meta">{t("vault.address")}</span>
          <Address value={vaultId} href={`${explorer}/contract/${vaultId}`} />
        </span>
      </div>
      <p className="section-lede">{t("vault.body")}</p>

      <dl className="roles">
        {role("owner")}
        {role("operator")}
        {role("treasury")}
      </dl>

      {roles && !signer && <Notice tone="info">{t("vault.viewOnly")}</Notice>}
      {roles && signer && !isOperator && !isOwner && !isTreasury && <Notice tone="info">{t("vault.noRole")}</Notice>}

      {editingTreasury && isOwner && (
        <TreasuryForm chain={chain} vaultId={vaultId} signer={signer} onDone={treasuryDone} onCancel={() => setEditingTreasury(false)} />
      )}

      <div className="table-scroll">
        <table className="ledger striped">
          <thead>
            <tr>
              <th scope="col">{t("new.asset")}</th>
              <th scope="col" className="numeric">
                {t("vault.inVault")}
              </th>
              <th scope="col" className="numeric">
                {t("vault.refundsLeft")}
              </th>
              <th scope="col" />
            </tr>
          </thead>
          <tbody>
            {(holdings.data ?? []).map(
              (holding) =>
                holding && (
                  <tr key={holding.token.contract}>
                    <th scope="row">{holding.token.code}</th>
                    <td className="numeric">
                      <Amount value={fromStroops(holding.balance)} />
                    </td>
                    <td className="numeric">
                      {holding.limit === 0n ? (
                        <span className="muted">{t("vault.refundsOff")}</span>
                      ) : (
                        <>
                          <Amount value={fromStroops(holding.available)} />{" "}
                          <span className="muted">
                            {t("vault.refundLimit", { limit: fromStroops(holding.limit), asset: holding.token.code })}
                          </span>
                        </>
                      )}
                    </td>
                    <td className="actions">
                      <Button
                        onClick={() => start("sweep", holding)}
                        disabled={!isOperator || holding.balance === 0n}
                        title={!isOperator ? t("vault.sweepNeedsOperator") : holding.balance === 0n ? t("vault.nothingToSweep") : undefined}
                      >
                        {t("vault.sweep")}
                      </Button>
                      <Button
                        variant="quiet"
                        onClick={() => start("limit", holding)}
                        disabled={!isOwner}
                        title={!isOwner ? t("vault.limitNeedsOwner") : undefined}
                      >
                        {t("vault.changeLimit")}
                      </Button>
                    </td>
                  </tr>
                ),
            )}
            {!holdings.data && (
              <tr>
                <td colSpan={4} className="muted">
                  {t("app.loading")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {action && (
        <form className="inline-form" onSubmit={submit}>
          <Field
            label={`${t(action.kind === "sweep" ? "vault.sweepAmount" : "vault.limitLabel")} (${action.holding.token.code})`}
            hint={
              action.kind === "limit"
                ? t("vault.limitHint")
                : roles
                  ? t("vault.sweepHint", { treasury: short(roles.treasury) })
                  : undefined
            }
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(typedAmount(event.target.value, amount))}
            error={fieldError}
            autoFocus
          />
          <Button type="submit" variant="primary" busy={busy}>
            {busy
              ? t(action.kind === "sweep" ? "vault.sweeping" : "vault.limitSaving")
              : t(action.kind === "sweep" ? "vault.sweepConfirm" : "vault.limitConfirm")}
          </Button>
          <Button variant="quiet" onClick={() => setAction(null)} disabled={busy}>
            {t("app.cancel")}
          </Button>
        </form>
      )}
      <OutcomeNotice outcome={outcome} explorerUrl={explorer} />
    </section>
  );
}

const EXPIRY_MS: Record<string, number | null> = { never: null, hour: 3_600_000, day: 86_400_000, week: 604_800_000 };

function NewInvoiceForm({ api, tokens, onCreated, onCancel }: { api: MerchantApi; tokens: Token[]; onCreated: (invoice: Invoice) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [amount, setAmount] = useState("");
  const [asset, setAsset] = useState(tokens[0]?.code ?? "XLM");
  const [description, setDescription] = useState("");
  const [expiry, setExpiry] = useState("never");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!isAmount(amount) || toStroops(amount) === 0n) return setError(t("vault.badAmount"));
    setBusy(true);
    setError(null);
    try {
      const lifetime = EXPIRY_MS[expiry];
      const expires_at = lifetime === null ? null : new Date(Date.now() + lifetime).toISOString();
      onCreated(await api.createInvoice({ amount: amount.trim(), asset, description: description.trim(), expires_at }));
    } catch {
      setError(t("new.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="inline-form" onSubmit={submit}>
      <Field label={t("new.amount")} hint={t("new.amountHint")} inputMode="decimal" value={amount} onChange={(event) => setAmount(typedAmount(event.target.value, amount))} error={error} autoFocus required />
      <Select label={t("new.asset")} hint={t("new.assetHint")} value={asset} onChange={setAsset} options={tokens.map((token) => ({ value: token.code, label: token.code }))} />
      <Field label={t("new.description")} hint={t("new.descriptionHint")} maxLength={200} value={description} onChange={(event) => setDescription(event.target.value)} />
      <Select
        label={t("new.expires")}
        hint={t("new.expiresHint")}
        value={expiry}
        onChange={setExpiry}
        options={(["never", "hour", "day", "week"] as const).map((value) => ({ value, label: t(`new.${value}`) }))}
      />
      <Button type="submit" variant="primary" busy={busy}>
        {busy ? t("new.creating") : t("new.submit")}
      </Button>
      <Button variant="quiet" onClick={onCancel} disabled={busy}>
        {t("app.cancel")}
      </Button>
    </form>
  );
}

function isAddress(value: string): boolean {
  try {
    new StellarAddress(value);
    return true;
  } catch {
    return false;
  }
}

interface DetailProps {
  invoice: Invoice;
  chain: Chain;
  vaultId: string;
  explorerUrl: string;
  signer: Signer | null;
  isOperator: boolean;
}

function InvoiceDetail({ invoice, chain, vaultId, explorerUrl, signer, isOperator }: DetailProps) {
  const { t, locale } = useI18n();
  const asset = invoice.asset ?? "";
  const net = toStroops(invoice.received) - toStroops(invoice.refunded);
  const excess = -toStroops(invoice.balance_due);
  const [amount, setAmount] = useState(fromStroops(excess > 0n ? excess : net));
  const [to, setTo] = useState(invoice.deposits.at(-1)?.sender ?? "");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const link = `${window.location.origin}${payPath(invoice.vault, invoice.id)}`;
  const refundedSome = toStroops(invoice.refunded) > 0n;
  const helpKey = invoice.status === "partial" && refundedSome ? "statusHelp.partialRefunded" : (`statusHelp.${invoice.status}` as const);
  const help = t(helpKey, {
    due: formatAmount(invoice.balance_due, locale),
    extra: formatAmount(fromStroops(excess > 0n ? excess : 0n), locale),
    asset,
  });
  const helpTone = ({ paid: "success", overpaid: "success", partial: "warn", expired: "warn", pending: "info", refunded: "info" } as const)[invoice.status];

  async function refund(event: FormEvent) {
    event.preventDefault();
    if (!signer) return;
    if (!isAmount(amount) || toStroops(amount) === 0n) return setFieldError(t("vault.badAmount"));
    if (!isAddress(to)) return setFieldError(t("refund.badRecipient"));
    setBusy(true);
    setFieldError(null);
    try {
      const txHash = await chain.refund(signer, vaultId, { token: invoice.token, to, amount: toStroops(amount), refId: BigInt(invoice.id) });
      setOutcome({ tone: "success", text: t("refund.done", { amount: formatAmount(fromStroops(toStroops(amount)), locale), asset }), txHash });
    } catch (reason) {
      setOutcome({ tone: "error", text: describeFailure(t, reason) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="detail">
      <div className="detail-status">
        <Notice tone={helpTone}>{help}</Notice>
      </div>
      <div>
        <h3>{t("invoices.deposits")}</h3>
        {invoice.deposits.length === 0 ? (
          <p className="muted">{t("invoices.noDeposits")}</p>
        ) : (
          <table className="plain">
            <thead>
              <tr>
                <th scope="col" className="numeric">
                  {t("invoices.amount")}
                </th>
                <th scope="col">{t("invoices.from")}</th>
                <th scope="col">{t("invoices.transaction")}</th>
              </tr>
            </thead>
            <tbody>
              {invoice.deposits.map((deposit) => (
                <tr key={deposit.tx_hash}>
                  <td className="numeric">
                    <Amount value={deposit.amount} asset={asset} />
                  </td>
                  <td>{deposit.sender ? <Address value={deposit.sender} href={`${explorerUrl}/account/${deposit.sender}`} /> : "—"}</td>
                  <td>
                    <Address value={deposit.tx_hash} href={`${explorerUrl}/tx/${deposit.tx_hash}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <dl className="facts">
          <div>
            <dt>{t("invoices.link")}</dt>
            <dd>
              <span className="address" data-full="true">
                <a href={link} target="_blank" rel="noreferrer">
                  {link}
                </a>
                <CopyButton value={link} label={t("invoices.copyLink")} />
              </span>
              <p className="field-hint">{t("invoices.linkHint")}</p>
            </dd>
          </div>
          <div>
            <dt>{t("invoices.address")}</dt>
            <dd>
              <DepositAddress value={invoice.deposit_address} full />
              <p className="field-hint">{t("invoices.addressHint")}</p>
            </dd>
          </div>
          {refundedSome && (
            <div>
              <dt>{t("invoices.refunded")}</dt>
              <dd>
                <Amount value={invoice.refunded} asset={asset} />
              </dd>
            </div>
          )}
          {invoice.expires_at && (
            <div>
              <dt>{t("invoices.expires")}</dt>
              <dd>{new Date(invoice.expires_at).toLocaleString(locale)}</dd>
            </div>
          )}
        </dl>
      </div>

      {net > 0n && (
        <form className="stack" onSubmit={refund}>
          <h3>{t("refund.title")}</h3>
          <p className="step-body">{t("refund.body")}</p>
          {!isOperator && <Notice tone="info">{t("refund.needsOperator")}</Notice>}
          <Field
            label={`${t("refund.amount")} (${asset})`}
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(typedAmount(event.target.value, amount))}
            disabled={!isOperator || busy}
          />
          <Field
            label={t("refund.to")}
            value={to}
            onChange={(event) => setTo(event.target.value.trim())}
            disabled={!isOperator || busy}
            spellCheck={false}
            error={fieldError}
          />
          <Button type="submit" disabled={!isOperator} busy={busy}>
            {busy ? t("refund.working") : t("refund.submit")}
          </Button>
          <OutcomeNotice outcome={outcome} explorerUrl={explorerUrl} />
        </form>
      )}
    </div>
  );
}

/** Ids of invoices whose status changed in the latest poll, held briefly so the row can show it. */
function useStatusChanges(invoices: Invoice[] | undefined): Set<number> {
  const previous = useRef<Map<number, InvoiceStatus> | null>(null);
  const [changed, setChanged] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!invoices) return;
    const before = previous.current;
    previous.current = new Map(invoices.map((invoice) => [invoice.id, invoice.status]));
    if (!before) return;
    const ids = invoices.filter((invoice) => before.has(invoice.id) && before.get(invoice.id) !== invoice.status).map((invoice) => invoice.id);
    if (ids.length === 0) return;
    setChanged(new Set(ids));
    const timer = window.setTimeout(() => setChanged(new Set()), 2400);
    return () => window.clearTimeout(timer);
  }, [invoices]);

  return changed;
}

interface InvoicesProps {
  api: MerchantApi;
  chain: Chain;
  vault: VaultInfo;
  vaultId: string;
  signer: Signer | null;
  isOperator: boolean;
  invoices: Invoice[] | undefined;
  refresh: () => void;
  creating: boolean;
  setCreating: (creating: boolean) => void;
  /** The getting started guide is showing, with its own "New invoice" button. */
  guided: boolean;
}

function InvoicesSection({ api, chain, vault, vaultId, signer, isOperator, invoices, refresh, creating, setCreating, guided }: InvoicesProps) {
  const { t, locale } = useI18n();
  const [filter, setFilter] = useState<InvoiceStatus | "all">("all");
  const [open, setOpen] = useState<number | null>(null);
  const changed = useStatusChanges(invoices);

  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);

  const all = invoices ?? [];
  const matching = filterInvoices(all, { status: filter, words: search, from, to }, locale);
  const narrow = (set: (value: string) => void) => (value: string) => {
    set(value);
    setLimit(PAGE_SIZE);
  };
  const shown = matching.slice(0, limit);
  const count = (status: InvoiceStatus) => all.filter((invoice) => invoice.status === status).length;
  const tabs: (InvoiceStatus | "all")[] = ["all", ...STATUSES.filter((status) => count(status) > 0)];

  let body: ReactNode;
  if (!invoices) body = <p className="muted">{t("app.loading")}</p>;
  else if (all.length === 0)
    body = creating ? null : (
      <div className="empty">
        <p className="empty-title">{t("invoices.empty")}</p>
        <ol className="empty-steps">
          <li>{t("invoices.emptyStep1")}</li>
          <li>{t("invoices.emptyStep2")}</li>
          <li>{t("invoices.emptyStep3")}</li>
        </ol>
      </div>
    );
  else if (shown.length === 0) body = <p className="empty">{t("invoices.emptyFilter")}</p>;
  else
    body = (
      <div className="table-scroll">
        <table className="ledger">
          <thead>
            <tr>
              <th scope="col">{t("invoices.number")}</th>
              <th scope="col">{t("invoices.date")}</th>
              <th scope="col">{t("invoices.description")}</th>
              <th scope="col" className="numeric">
                {t("invoices.amount")}
              </th>
              <th scope="col" className="numeric">
                {t("invoices.received")}
              </th>
              <th scope="col" className="numeric">
                {t("invoices.balance")}
              </th>
              <th scope="col">{t("invoices.status")}</th>
              <th scope="col">{t("invoices.address")}</th>
              <th scope="col">{t("invoices.link")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((invoice, index) => {
              const expanded = open === invoice.id;
              const owes = invoice.status === "partial" || invoice.status === "expired";
              return (
                <Fragment key={invoice.id}>
                  <tr data-band={index % 2 === 1} data-changed={changed.has(invoice.id)} data-open={expanded}>
                    <th scope="row">
                      <button
                        type="button"
                        className="row-toggle"
                        aria-expanded={expanded}
                        aria-label={t("invoices.details", { id: invoice.id })}
                        onClick={() => setOpen(expanded ? null : invoice.id)}
                      >
                        <Icon name="chevron" />
                        {invoice.id}
                      </button>
                    </th>
                    <td className="date">{createdOn(invoice, locale)}</td>
                    <td className="description">{invoice.description || <span className="muted">{t("invoices.noDescription")}</span>}</td>
                    <td className="numeric">
                      <Amount value={invoice.amount} asset={invoice.asset} />
                    </td>
                    <td className="numeric">
                      <Amount value={invoice.received} tone={invoice.received === "0" ? "muted" : undefined} />
                    </td>
                    <td className="numeric">
                      <Amount value={invoice.balance_due} tone={owes ? "due" : invoice.balance_due === "0" ? "muted" : undefined} />
                    </td>
                    <td>
                      <StatusBadge status={invoice.status} />
                    </td>
                    <td>
                      <DepositAddress value={invoice.deposit_address} />
                    </td>
                    <td className="actions">
                      <CopyButton value={`${window.location.origin}${payPath(invoice.vault, invoice.id)}`} label={t("invoices.copyLink")} />
                      <a className="icon-button" href={payPath(invoice.vault, invoice.id)} target="_blank" rel="noreferrer" title={t("invoices.openLink")}>
                        <Icon name="link" />
                        <span className="visually-hidden">{t("invoices.openLink")}</span>
                      </a>
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="detail-row">
                      <td colSpan={9}>
                        <InvoiceDetail
                          invoice={invoice}
                          chain={chain}
                          vaultId={vaultId}
                          explorerUrl={vault.explorer_url}
                          signer={signer}
                          isOperator={isOperator}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    );

  return (
    <section className="section" aria-labelledby="invoices-title">
      <div className="section-head">
        <h2 id="invoices-title">{t("invoices.title")}</h2>
        {all.length > 0 && (
          <div className="segmented" role="group" aria-label={t("invoices.status")}>
            {tabs.map((tab) => (
              <button key={tab} type="button" aria-pressed={filter === tab} onClick={() => setFilter(tab)}>
                {tab === "all" ? t("invoices.all") : t(`status.${tab}`)} <span className="count">{tab === "all" ? all.length : count(tab)}</span>
              </button>
            ))}
          </div>
        )}
        <div className="section-head-end">
          {!creating && !(guided && all.length === 0) && (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Icon name="plus" />
              {t("invoices.new")}
            </Button>
          )}
        </div>
      </div>
      <p className="section-lede">{t("invoices.body")}</p>
      {creating && (
        <NewInvoiceForm
          api={api}
          tokens={vault.tokens}
          onCancel={() => setCreating(false)}
          onCreated={(invoice) => {
            setCreating(false);
            setFilter("all");
            setOpen(invoice.id);
            refresh();
          }}
        />
      )}
      {all.length > 0 && (
        <div className="list-search">
          <Field
            label={t("invoices.search")}
            type="search"
            placeholder={t("invoices.searchHint")}
            value={search}
            onChange={(event) => narrow(setSearch)(event.target.value)}
          />
          <Field label={t("invoices.dateFrom")} type="date" value={from} max={to || undefined} onChange={(event) => narrow(setFrom)(event.target.value)} />
          <Field label={t("invoices.dateTo")} type="date" value={to} min={from || undefined} onChange={(event) => narrow(setTo)(event.target.value)} />
        </div>
      )}
      {body}
      {matching.length > shown.length && (
        <div className="list-more">
          <Button onClick={() => setLimit(limit + PAGE_SIZE)}>{t("invoices.more", { count: matching.length - shown.length })}</Button>
        </div>
      )}
    </section>
  );
}

interface StrayRefundProps {
  deposit: UnmatchedDeposit;
  chain: Chain;
  vaultId: string;
  signer: Signer;
  /** Called with the result of a refund that went through. */
  onDone: (outcome: Outcome) => void;
  onCancel: () => void;
}

/** Sends a payment that matched no invoice back to whoever sent it. */
function StrayRefundForm({ deposit, chain, vaultId, signer, onDone, onCancel }: StrayRefundProps) {
  const { t, locale } = useI18n();
  const [amount, setAmount] = useState(deposit.remaining);
  const [to, setTo] = useState(deposit.sender ?? "");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const asset = deposit.asset ?? "";

  async function refund(event: FormEvent) {
    event.preventDefault();
    if (!isAmount(amount) || toStroops(amount) === 0n) return setFieldError(t("vault.badAmount"));
    if (toStroops(amount) > toStroops(deposit.remaining)) return setFieldError(t("unmatched.tooMuch"));
    if (!isAddress(to)) return setFieldError(t("refund.badRecipient"));
    setBusy(true);
    setFieldError(null);
    try {
      const refId = BigInt(deposit.refund_ref);
      const txHash = await chain.refund(signer, vaultId, { token: deposit.token, to, amount: toStroops(amount), refId });
      onDone({ tone: "success", text: t("refund.done", { amount: formatAmount(fromStroops(toStroops(amount)), locale), asset }), txHash });
    } catch (reason) {
      setFieldError(describeFailure(t, reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="inline-form" onSubmit={refund}>
      <Field
        label={`${t("refund.amount")} (${asset})`}
        inputMode="decimal"
        value={amount}
        onChange={(event) => setAmount(typedAmount(event.target.value, amount))}
        disabled={busy}
        autoFocus
      />
      <Field label={t("refund.to")} value={to} onChange={(event) => setTo(event.target.value.trim())} disabled={busy} spellCheck={false} error={fieldError} />
      <Button type="submit" variant="primary" busy={busy}>
        {busy ? t("refund.working") : t("refund.submit")}
      </Button>
      <Button variant="quiet" onClick={onCancel} disabled={busy}>
        {t("app.cancel")}
      </Button>
    </form>
  );
}

interface UnmatchedProps {
  deposits: UnmatchedDeposit[];
  explorerUrl: string;
  chain: Chain;
  vaultId: string;
  signer: Signer | null;
  isOperator: boolean;
  refresh: () => void;
}

function UnmatchedSection({ deposits, explorerUrl, chain, vaultId, signer, isOperator, refresh }: UnmatchedProps) {
  const { t } = useI18n();
  const [refunding, setRefunding] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  function start(txHash: string) {
    setRefunding(txHash);
    setOutcome(null);
  }

  function done(result: Outcome) {
    setOutcome(result);
    setRefunding(null);
    refresh();
  }

  return (
    <section className="section" aria-labelledby="unmatched-title">
      <div className="section-head">
        <h2 id="unmatched-title">{t("unmatched.title")}</h2>
      </div>
      <p className="section-lede">{t("unmatched.body")}</p>
      {!isOperator && <p className="meta">{t("refund.needsOperator")}</p>}
      <div className="table-scroll">
        <table className="ledger striped">
          <thead>
            <tr>
              <th scope="col" className="numeric">
                {t("invoices.amount")}
              </th>
              <th scope="col" className="numeric">
                {t("invoices.refunded")}
              </th>
              <th scope="col">{t("invoices.from")}</th>
              <th scope="col">{t("unmatched.id")}</th>
              <th scope="col">{t("unmatched.reason")}</th>
              <th scope="col">{t("invoices.transaction")}</th>
              <th scope="col" />
            </tr>
          </thead>
          <tbody>
            {deposits.map((deposit) => {
              const settled = toStroops(deposit.remaining) === 0n;
              return (
                <Fragment key={deposit.tx_hash}>
                  <tr>
                    <td className="numeric">
                      <Amount value={deposit.amount} asset={deposit.asset} />
                    </td>
                    <td className="numeric">
                      <Amount value={deposit.refunded} tone={deposit.refunded === "0" ? "muted" : undefined} />
                    </td>
                    <td>{deposit.sender ? <Address value={deposit.sender} href={`${explorerUrl}/account/${deposit.sender}`} /> : "—"}</td>
                    <td className="mono">{deposit.muxed_id ?? "—"}</td>
                    <td className="reason">{t(`unmatched.${deposit.reason}`)}</td>
                    <td>
                      <Address value={deposit.tx_hash} href={`${explorerUrl}/tx/${deposit.tx_hash}`} />
                    </td>
                    <td className="actions">
                      {settled ? (
                        <span className="status" data-status="refunded">
                          {t("invoices.refunded")}
                        </span>
                      ) : deposit.asset === null ? (
                        <span className="muted">{t("unmatched.unknownAsset")}</span>
                      ) : (
                        <Button onClick={() => start(deposit.tx_hash)} disabled={!isOperator || refunding === deposit.tx_hash}>
                          {t("refund.submit")}
                        </Button>
                      )}
                    </td>
                  </tr>
                  {refunding === deposit.tx_hash && signer && !settled && (
                    <tr className="detail-row">
                      <td colSpan={7}>
                        <StrayRefundForm
                          deposit={deposit}
                          chain={chain}
                          vaultId={vaultId}
                          signer={signer}
                          onDone={done}
                          onCancel={() => setRefunding(null)}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <OutcomeNotice outcome={outcome} explorerUrl={explorerUrl} />
    </section>
  );
}

type GuideStep = "vault" | "invoice" | "pay" | "sweep";

interface GuideProps {
  invoices: Invoice[];
  swept: boolean;
  onNewInvoice: () => void;
  onHide: () => void;
}

/** First-run checklist: what is done, and the one thing to do next. */
function Guide({ invoices, swept, onNewInvoice, onHide }: GuideProps) {
  const { t } = useI18n();
  const latest = invoices.reduce<Invoice | null>((last, invoice) => (!last || invoice.id > last.id ? invoice : last), null);
  const done: Record<GuideStep, boolean> = {
    vault: true,
    invoice: invoices.length > 0,
    pay: invoices.some((invoice) => toStroops(invoice.received) > 0n),
    sweep: swept,
  };
  const steps: GuideStep[] = ["vault", "invoice", "pay", "sweep"];
  const current = steps.find((step) => !done[step]);

  let action: ReactNode = null;
  if (current === "invoice")
    action = (
      <Button variant="primary" onClick={onNewInvoice}>
        <Icon name="plus" />
        {t("invoices.new")}
      </Button>
    );
  else if (current === "pay" && latest)
    action = (
      <a className="explorer-link" href={payPath(latest.vault, latest.id)} target="_blank" rel="noreferrer">
        {t("guide.payOpen", { id: latest.id })}
        <Icon name="external" />
      </a>
    );

  return (
    <section className="guide" aria-labelledby="guide-title">
      <div className="guide-head">
        <h2 id="guide-title">{t("guide.title")}</h2>
        <Button variant="quiet" onClick={onHide}>
          {t("guide.hide")}
        </Button>
      </div>
      {current ? (
        <ol className="steps compact">
          {steps.map((step) => (
            <li key={step} data-state={done[step] ? "done" : step === current ? "current" : "locked"} aria-current={step === current ? "step" : undefined}>
              <h3>
                {t(`guide.${step}`)}
                {done[step] && <span className="visually-hidden"> ({t("guide.doneLabel")})</span>}
              </h3>
              {step === current && step !== "vault" && (
                <>
                  <p className="step-body">{t(`guide.${step}Body`)}</p>
                  {action}
                </>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <Notice tone="success">{t("guide.done")}</Notice>
      )}
    </section>
  );
}

interface BookProps {
  api: MerchantApi;
  chain: Chain;
  vault: VaultInfo;
  vaultId: string;
  signerState: SignerState;
  accessKey: string;
  forgetKey: () => void;
}

export function Book({ api, chain, vault, vaultId, signerState, accessKey, forgetKey }: BookProps) {
  const { t } = useI18n();
  const roles = usePolling(() => chain.roles(vaultId), 30_000);
  const unmatched = usePolling(api.unmatched, 5000);
  const invoices = usePolling(api.invoices, 3000);
  const [creating, setCreating] = useState(false);
  const [guideHidden, setGuideHidden] = useStored("muxpay.guide.hidden");
  const [swept, setSwept] = useStored(`muxpay.guide.swept.${vaultId}`);
  const { signer } = signerState;
  const isOperator = signer !== null && signer.address === roles.data?.operator;
  const stale = !vault.synced_at || Date.now() - Date.parse(vault.synced_at) > WATCHER_STALE_MS;

  return (
    <>
      <header className="board">
        <div className="page-head">
          <div className="page-head-text">
            <h1>{t("book.title")}</h1>
            <p className="lede">{t("book.body")}</p>
            {!stale && <p className="meta sync">{t("vault.synced", { ledger: vault.synced_ledger ?? "" })}</p>}
            <nav className="jump" aria-label={t("book.jump")}>
              <a href="#invoices-title">{t("invoices.title")}</a>
              <a href="#vault-title">{t("vault.title")}</a>
            </nav>
          </div>
          <div className="page-head-account">
            <SignerControl state={signerState} explorerUrl={vault.explorer_url} />
          </div>
        </div>
      </header>
      <main className="page on-board">
        {stale && (
          <Notice tone="warn">
            <Rich text={t("vault.watcherOff")} />
          </Notice>
        )}

        {!guideHidden && invoices.data && (
          <Guide invoices={invoices.data} swept={swept !== null} onNewInvoice={() => setCreating(true)} onHide={() => setGuideHidden("1")} />
        )}

        <InvoicesSection
          api={api}
          chain={chain}
          vault={vault}
          vaultId={vaultId}
          signer={signer}
          isOperator={isOperator}
          invoices={invoices.data}
          refresh={invoices.refresh}
          creating={creating}
          setCreating={setCreating}
          guided={!guideHidden}
        />
        <VaultSection
          chain={chain}
          vault={vault}
          vaultId={vaultId}
          roles={roles.data}
          onRolesChanged={roles.refresh}
          signer={signer}
          onSwept={() => setSwept("1")}
        />
        {unmatched.data && unmatched.data.length > 0 && (
          <UnmatchedSection
            deposits={unmatched.data}
            explorerUrl={vault.explorer_url}
            chain={chain}
            vaultId={vaultId}
            signer={signer}
            isOperator={isOperator}
            refresh={unmatched.refresh}
          />
        )}
        <Glossary />
        <footer className="page-foot">
          {guideHidden && (
            <Button variant="quiet" onClick={() => setGuideHidden(null)}>
              {t("book.showGuide")}
            </Button>
          )}
          <span className="access-key">
            {t("key.label")}
            <CopyButton value={accessKey} label={t("key.copy")} />
          </span>
          <Button variant="quiet" onClick={forgetKey}>
            {t("key.forget")}
          </Button>
          <p className="page-foot-note">{t("key.note")}</p>
        </footer>
      </main>
    </>
  );
}
