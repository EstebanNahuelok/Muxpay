import { useState } from "react";
import { Chain, ChainError, type Signer } from "../lib/chain";
import { useI18n, type Translate } from "../lib/i18n";
import { WalletError, connectWallet, forgetTestAccount, hasTestAccount, testAccount } from "../lib/signer";
import { Address, Button, Notice } from "./ui";

/** Turns anything a signing or chain call can throw into a sentence for the user. */
export function describeFailure(t: Translate, error: unknown): string {
  if (error instanceof WalletError) {
    const key = { not_installed: "signer.notInstalled", rejected: "signer.rejected", wrong_network: "signer.wrongNetwork" } as const;
    return t(key[error.reason]);
  }
  if (error instanceof ChainError) {
    if (error.refusal === "refund_limit") return t("refund.overLimit");
    if (error.refusal === "not_authorized") return t("tx.failed", { reason: t("tx.notAuthorized") });
    if (error.refusal === "invalid_amount") return t("tx.failed", { reason: t("tx.invalidAmount") });
  }
  return t("tx.failed", { reason: error instanceof Error ? error.message : String(error) });
}

export interface SignerState {
  signer: Signer | null;
  busy: boolean;
  error: string | null;
  useWallet: () => void;
  useTest: () => void;
  disconnect: () => void;
}

/** The account that signs for this page. A test account is remembered across reloads. */
export function useSigner(chain: Chain, slot: "merchant" | "payer"): SignerState {
  const { t } = useI18n();
  const [signer, setSigner] = useState<Signer | null>(() => (hasTestAccount(slot) ? testAccount(slot) : null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect(get: () => Promise<Signer>) {
    setBusy(true);
    setError(null);
    try {
      setSigner(await get());
    } catch (reason) {
      setError(describeFailure(t, reason));
    } finally {
      setBusy(false);
    }
  }

  return {
    signer,
    busy,
    error,
    useWallet: () => connect(() => connectWallet(chain.networkPassphrase)),
    useTest: () =>
      connect(async () => {
        const account = testAccount(slot);
        await chain.fund(account.address);
        return account;
      }),
    disconnect: () => {
      if (signer?.kind === "test") forgetTestAccount(slot);
      setSigner(null);
    },
  };
}

function ConnectedAs({ state, explorerUrl }: { state: SignerState; explorerUrl: string }) {
  const { t } = useI18n();
  const { signer } = state;
  if (!signer) return null;
  return (
    <p className="signer-current">
      <span>
        {t("signer.as")} <strong>{t(signer.kind === "test" ? "signer.connectedTest" : "signer.connectedWallet")}</strong>
      </span>
      <Address value={signer.address} href={`${explorerUrl}/account/${signer.address}`} />
      <Button variant="quiet" onClick={state.disconnect}>
        {t("signer.disconnect")}
      </Button>
    </p>
  );
}

/** Compact account switcher for the panel header. */
export function SignerControl({ state, explorerUrl }: { state: SignerState; explorerUrl: string }) {
  const { t } = useI18n();
  return (
    <div className="signer">
      {state.signer ? (
        <ConnectedAs state={state} explorerUrl={explorerUrl} />
      ) : (
        <>
          <p className="signer-prompt">{t("signer.prompt")}</p>
          <div className="button-row">
            <Button onClick={state.useTest} busy={state.busy}>
              {state.busy ? t("signer.working") : t("signer.test")}
            </Button>
            <Button onClick={state.useWallet} busy={state.busy}>
              {t("signer.wallet")}
            </Button>
          </div>
        </>
      )}
      {state.error && <Notice tone="error">{state.error}</Notice>}
    </div>
  );
}

/** The two ways to sign, each explained, for someone choosing for the first time. */
export function SignerChoice({ state, explorerUrl }: { state: SignerState; explorerUrl: string }) {
  const { t } = useI18n();
  return (
    <div className="signer">
      {state.signer ? (
        <ConnectedAs state={state} explorerUrl={explorerUrl} />
      ) : (
        <div className="choices">
          <div className="choice" data-recommended="true">
            <div className="choice-title">
              <h3>{t("signer.testTitle")}</h3>
              <span className="choice-tag">{t("signer.recommended")}</span>
            </div>
            <p>{t("signer.testBody")}</p>
            <Button variant="primary" onClick={state.useTest} busy={state.busy}>
              {state.busy ? t("signer.working") : t("signer.test")}
            </Button>
          </div>
          <div className="choice">
            <h3>{t("signer.walletTitle")}</h3>
            <p>{t("signer.walletBody")}</p>
            <Button onClick={state.useWallet} busy={state.busy}>
              {t("signer.wallet")}
            </Button>
          </div>
        </div>
      )}
      {state.error && <Notice tone="error">{state.error}</Notice>}
    </div>
  );
}
