import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import vaultWasmUrl from "../../../contracts/wasm/muxpay_vault.wasm?url";
import { SignerChoice, describeFailure, useSigner, type SignerState } from "../components/account";
import { Button, Field, Glossary, Notice, SetupProgress } from "../components/ui";
import { ApiError, merchantApi, publicApi, type Network, type VaultInfo } from "../lib/api";
import { Chain, isAccountOrContract } from "../lib/chain";
import { usePolling, useStored } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import { newTestAddress } from "../lib/signer";
import { Book } from "./Book";

interface DeployProps {
  chain: Chain;
  signerState: SignerState;
  explorerUrl: string;
  /** Called with the access key of the vault that was created or opened. */
  onOpened: (key: string) => void;
}

function DeployVault({ chain, signerState, explorerUrl, onOpened }: DeployProps) {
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
      onOpened((await publicApi.registerVault(contractId)).api_key);
    } catch (reason) {
      setError(t("deploy.failed", { reason: describeFailure(t, reason) }));
    } finally {
      setProgress(null);
    }
  }

  async function openExisting(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await merchantApi(existing.trim()).vault();
      onOpened(existing.trim());
    } catch (reason) {
      setError(reason instanceof ApiError ? t("deploy.existingRejected") : t("app.serverDown"));
    }
  }

  const busy = progress !== null;
  const rolesReady = isAccountOrContract(operator) && isAccountOrContract(treasury);
  const stepState = (done: boolean, open: boolean) => (done ? "done" : open ? "current" : "locked");
  return (
    <main className="page narrow">
      <SetupProgress current={1} />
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
        <form className="stack" onSubmit={openExisting}>
          <Field
            label={t("deploy.existingLabel")}
            hint={t("deploy.existingHint")}
            type="password"
            autoComplete="off"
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

interface WorkspaceProps {
  network: Network;
  chain: Chain;
  signerState: SignerState;
  accessKey: string;
  forgetKey: () => void;
}

function Workspace({ network, chain, signerState, accessKey, forgetKey }: WorkspaceProps) {
  const { t } = useI18n();
  const api = useMemo(() => merchantApi(accessKey), [accessKey]);
  const status = usePolling(api.vault, 5000);
  const rejected = status.error instanceof ApiError && status.error.status === 403;

  useEffect(() => {
    // The server no longer knows this key, so the panel has nothing to open.
    if (rejected) forgetKey();
  }, [rejected, forgetKey]);

  if (!status.data) return <p className="page loading">{t("app.loading")}</p>;
  const vault: VaultInfo = { ...network, ...status.data };
  return (
    <Book
      api={api}
      chain={chain}
      vault={vault}
      vaultId={vault.contract_id}
      signerState={signerState}
      accessKey={accessKey}
      forgetKey={forgetKey}
    />
  );
}

export function Panel({ network }: { network: Network }) {
  const [accessKey, setAccessKey] = useStored("muxpay.vaultKey");
  const chain = useMemo(() => new Chain(network.rpc_url, network.network_passphrase), [network.rpc_url, network.network_passphrase]);
  const signerState = useSigner(chain, "merchant");
  const forgetKey = useCallback(() => setAccessKey(null), [setAccessKey]);

  if (!accessKey) {
    return <DeployVault chain={chain} signerState={signerState} explorerUrl={network.explorer_url} onOpened={setAccessKey} />;
  }
  return <Workspace network={network} chain={chain} signerState={signerState} accessKey={accessKey} forgetKey={forgetKey} />;
}
