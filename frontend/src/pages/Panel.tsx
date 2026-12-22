import { useEffect, useMemo, useState, type FormEvent } from "react";
import vaultWasmUrl from "../../../contracts/wasm/muxpay_vault.wasm?url";
import { SignerChoice, describeFailure, useSigner, type SignerState } from "../components/account";
import { Button, Field, Glossary, Notice, Rich, SetupProgress } from "../components/ui";
import { ApiError, merchantApi, type MerchantApi, type VaultInfo } from "../lib/api";
import { Chain, isAccountOrContract } from "../lib/chain";
import { useStored } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { newTestAddress } from "../lib/signer";
import { Book } from "./Book";

function ConnectServer({ onConnected }: { onConnected: (key: string) => void }) {
  const { t } = useI18n();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await merchantApi(key).invoices();
      onConnected(key);
    } catch (reason) {
      // 409 means the key is good and the server has no vault yet.
      if (reason instanceof ApiError && reason.status === 409) onConnected(key);
      else setError(reason instanceof ApiError ? t("key.rejected") : t("app.serverDown"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page narrow">
      <SetupProgress current={1} />
      <h1>{t("key.title")}</h1>
      <p className="lede">{t("key.body")}</p>
      <form className="stack" onSubmit={submit}>
        <p className="where">
          <Rich text={t("key.where")} />
        </p>
        <Field
          label={t("key.label")}
          hint={t("key.hint")}
          type="password"
          autoComplete="off"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          error={error}
          autoFocus
          required
        />
        <Button type="submit" variant="primary" busy={busy}>
          {t("key.submit")}
        </Button>
      </form>
    </main>
  );
}

interface DeployProps {
  api: MerchantApi;
  chain: Chain;
  signerState: SignerState;
  explorerUrl: string;
  onRegistered: () => void;
}

function DeployVault({ api, chain, signerState, explorerUrl, onRegistered }: DeployProps) {
  const { t } = useI18n();
  const { signer } = signerState;
  const [operator, setOperator] = useState("");
  const [treasury, setTreasury] = useState("");
  const [existing, setExisting] = useState("");
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOperator(signer?.address ?? "");
  }, [signer]);

  async function useTestTreasury() {
    setError(null);
    setProgress(t("signer.working"));
    try {
      const address = newTestAddress();
      await chain.fund(address);
      setTreasury(address);
    } catch (reason) {
      setError(describeFailure(t, reason));
    } finally {
      setProgress(null);
    }
  }

  async function deploy(event: FormEvent) {
    event.preventDefault();
    if (!signer) return;
    if (!isAccountOrContract(operator) || !isAccountOrContract(treasury)) return setError(t("deploy.badAddress"));
    setError(null);
    try {
      setProgress(t("deploy.uploading"));
      if (treasury.startsWith("G") && !(await chain.accountExists(treasury))) {
        return setError(t("deploy.treasuryMissing"));
      }
      const wasm = new Uint8Array(await (await fetch(vaultWasmUrl)).arrayBuffer());
      const contractId = await chain.deployVault(signer, wasm, operator, treasury);
      setProgress(t("deploy.registering"));
      await api.registerVault(contractId);
      onRegistered();
    } catch (reason) {
      setError(t("deploy.failed", { reason: describeFailure(t, reason) }));
    } finally {
      setProgress(null);
    }
  }

  async function registerExisting(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api.registerVault(existing.trim());
      onRegistered();
    } catch (reason) {
      setError(reason instanceof ApiError ? t("deploy.existingRejected") : t("app.serverDown"));
    }
  }

  const busy = progress !== null;
  const rolesReady = isAccountOrContract(operator) && isAccountOrContract(treasury);
  const stepState = (done: boolean, open: boolean) => (done ? "done" : open ? "current" : "locked");
  return (
    <main className="page narrow">
      <SetupProgress current={2} />
      <h1>{t("deploy.title")}</h1>
      <p className="lede">{t("deploy.body")}</p>

      <ol className="steps">
        <li data-state={stepState(signer !== null, true)}>
          <h2>{t("deploy.stepSigner")}</h2>
          <p className="step-body">{t("deploy.signerBody")}</p>
          <SignerChoice state={signerState} explorerUrl={explorerUrl} />
        </li>
        <li data-state={stepState(signer !== null && rolesReady, signer !== null)} aria-disabled={!signer}>
          <h2>{t("deploy.stepRoles")}</h2>
          <p className="step-body">{signer ? t("deploy.rolesBody") : t("deploy.needsSigner")}</p>
          <form className="stack" id="deploy-form" onSubmit={deploy} hidden={!signer}>
            <Field label={t("deploy.owner")} hint={t("deploy.ownerHint")} value={signer?.address ?? ""} readOnly disabled={!signer} />
            <Field
              label={t("deploy.operator")}
              hint={t("deploy.operatorHint")}
              value={operator}
              onChange={(event) => setOperator(event.target.value.trim())}
              disabled={!signer || busy}
              spellCheck={false}
              required
            />
            <Field
              label={t("deploy.treasury")}
              hint={t("deploy.treasuryHint")}
              value={treasury}
              onChange={(event) => setTreasury(event.target.value.trim())}
              disabled={!signer || busy}
              spellCheck={false}
              required
              suffix={
                <Button onClick={useTestTreasury} disabled={!signer || busy}>
                  {t("deploy.treasuryTest")}
                </Button>
              }
            />
          </form>
        </li>
        <li data-state={stepState(false, signer !== null && rolesReady)} aria-disabled={!signer}>
          <h2>{t("deploy.stepDeploy")}</h2>
          <p className="step-body">{t("deploy.deployBody")}</p>
          <Button type="submit" form="deploy-form" variant="primary" disabled={!signer} busy={busy}>
            {t("deploy.submit")}
          </Button>
          {progress && <Notice tone="info">{progress}</Notice>}
          {error && <Notice tone="error">{error}</Notice>}
        </li>
      </ol>

      <details className="disclosure">
        <summary>{t("deploy.existing")}</summary>
        <form className="stack" onSubmit={registerExisting}>
          <Field
            label={t("deploy.existingLabel")}
            hint={t("deploy.existingHint")}
            value={existing}
            onChange={(event) => setExisting(event.target.value)}
            spellCheck={false}
            required
          />
          <Button type="submit">{t("deploy.existingSubmit")}</Button>
        </form>
      </details>
      <Glossary />
    </main>
  );
}

function Workspace({ apiKey, vault, refreshVault, forgetKey }: PanelProps & { apiKey: string; forgetKey: () => void }) {
  const api = useMemo(() => merchantApi(apiKey), [apiKey]);
  const chain = useMemo(() => new Chain(vault.rpc_url, vault.network_passphrase), [vault.rpc_url, vault.network_passphrase]);
  const signerState = useSigner(chain, "merchant");

  if (!vault.contract_id) {
    return (
      <DeployVault api={api} chain={chain} signerState={signerState} explorerUrl={vault.explorer_url} onRegistered={refreshVault} />
    );
  }
  return (
    <Book api={api} chain={chain} vault={vault} vaultId={vault.contract_id} signerState={signerState} forgetKey={forgetKey} />
  );
}

interface PanelProps {
  vault: VaultInfo;
  refreshVault: () => void;
}

export function Panel(props: PanelProps) {
  const [apiKey, setApiKey] = useStored("muxpay.apiKey");
  if (!apiKey) return <ConnectServer onConnected={setApiKey} />;
  return <Workspace {...props} apiKey={apiKey} forgetKey={() => setApiKey(null)} />;
}
