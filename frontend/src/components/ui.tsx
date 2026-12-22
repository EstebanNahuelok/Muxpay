import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import type { InvoiceStatus } from "../lib/api";
import { formatAmount } from "../lib/amounts";
import { useI18n } from "../lib/i18n";

const ICONS = {
  copy: "M5.5 5.5V3.25A.75.75 0 0 1 6.25 2.5h6.5a.75.75 0 0 1 .75.75v6.5a.75.75 0 0 1-.75.75H10.5M3.25 5.5h6.5a.75.75 0 0 1 .75.75v6.5a.75.75 0 0 1-.75.75h-6.5a.75.75 0 0 1-.75-.75v-6.5a.75.75 0 0 1 .75-.75Z",
  check: "m3 8.5 3.25 3.25L13 5",
  external: "M9 3h4v4M13 3 7.5 8.5M11 9.5v3.25a.75.75 0 0 1-.75.75h-7a.75.75 0 0 1-.75-.75v-7A.75.75 0 0 1 3.25 5H6.5",
  plus: "M8 3v10M3 8h10",
  chevron: "m6 4 4 4-4 4",
  done: "m3.5 8.25 2.75 2.75L12.5 4.75",
  moon: "M13.25 9.6A5.5 5.5 0 0 1 6.4 2.75a5.5 5.5 0 1 0 6.85 6.85Z",
  sun: "M8 5.25a2.75 2.75 0 1 1 0 5.5 2.75 2.75 0 0 1 0-5.5ZM8 1.5v1.25M8 13.25v1.25M1.5 8h1.25M13.25 8h1.25M3.4 3.4l.9.9M11.7 11.7l.9.9M3.4 12.6l.9-.9M11.7 4.3l.9-.9",
  link: "M6.75 9.25a2.5 2.5 0 0 0 3.54 0l2-2a2.5 2.5 0 0 0-3.54-3.54l-.75.75M9.25 6.75a2.5 2.5 0 0 0-3.54 0l-2 2a2.5 2.5 0 0 0 3.54 3.54l.75-.75",
} as const;

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** Renders `code spans` in a translated sentence. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("`").map((part, index) => (index % 2 ? <code key={index}>{part}</code> : part))}
    </>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "quiet";
  busy?: boolean;
}

export function Button({ variant = "secondary", busy = false, disabled, children, ...rest }: ButtonProps) {
  return (
    <button type="button" className="button" data-variant={variant} disabled={disabled || busy} aria-busy={busy} {...rest}>
      {children}
    </button>
  );
}

export function CopyButton({ value, label }: { value: string; label?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1500);
  }

  const name = copied ? t("app.copied") : (label ?? t("app.copy"));
  return (
    <button type="button" className="icon-button" onClick={copy} aria-label={name} title={name} data-done={copied}>
      <Icon name={copied ? "check" : "copy"} />
    </button>
  );
}

export function ExplorerLink({ href, children }: { href: string; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <a className={children ? "explorer-link" : "icon-button"} href={href} target="_blank" rel="noreferrer" title={t("app.openExplorer")}>
      {children}
      <Icon name="external" />
      {!children && <span className="visually-hidden">{t("app.openExplorer")}</span>}
    </a>
  );
}

const shorten = (value: string, head = 4, tail = 4) =>
  value.length <= head + tail + 1 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;

/** A Stellar address or transaction hash: shortened, copyable, optionally linked to the explorer. */
export function Address({ value, href }: { value: string; href?: string }) {
  return (
    <span className="address">
      <span className="mono" title={value}>
        {shorten(value)}
      </span>
      <CopyButton value={value} />
      {href && <ExplorerLink href={href} />}
    </span>
  );
}

/**
 * A `W...` deposit address. Every invoice of a vault shares the same start; the id lives in
 * the tail, so the tail is what tells two addresses apart and gets the emphasis.
 */
export function DepositAddress({ value, full = false }: { value: string; full?: boolean }) {
  // The id and checksum fill the last 16 characters; the last 8 tell apart any ids a merchant will issue.
  const tailLength = full ? 16 : 8;
  const tail = value.slice(-tailLength);
  const head = value.slice(0, -tailLength);
  return (
    <span className="address" data-full={full}>
      <span className="mono" title={value}>
        <span className="address-head">{full ? head : `${head.slice(0, 5)}…`}</span>
        <span className="address-tail">{tail}</span>
      </span>
      <CopyButton value={value} />
    </span>
  );
}

export function Amount({ value, asset, tone }: { value: string; asset?: string | null; tone?: "due" | "muted" }) {
  const { locale } = useI18n();
  return (
    <span className="amount" data-tone={tone}>
      {formatAmount(value, locale)}
      {asset && <span className="amount-asset"> {asset}</span>}
    </span>
  );
}

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  const { t } = useI18n();
  return (
    <span className="status" data-status={status} title={t(`statusHint.${status}`)}>
      {t(`status.${status}`)}
    </span>
  );
}

export function Notice({ tone, children }: { tone: "info" | "warn" | "error" | "success"; children: ReactNode }) {
  return (
    <p className="notice" data-tone={tone} role={tone === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string | null;
  suffix?: ReactNode;
}

export function Field({ label, hint, error, suffix, ...input }: FieldProps) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-control">
        <input id={id} aria-describedby={described} aria-invalid={error ? true : undefined} {...input} />
        {suffix}
      </div>
      {hint && !error && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

interface SelectProps {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}

export function Select({ label, hint, value, onChange, options }: SelectProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-control">
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)} aria-describedby={hint ? `${id}-hint` : undefined}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {hint && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}

const GLOSSARY = ["vault", "address", "treasury", "account", "transaction", "ledger", "testnet"] as const;

/** Plain-language meanings of the words the panel cannot avoid. */
export function Glossary() {
  const { t } = useI18n();
  return (
    <details className="disclosure glossary">
      <summary>{t("glossary.title")}</summary>
      <dl>
        {GLOSSARY.map((term) => (
          <div key={term}>
            <dt>{t(`glossary.${term}`)}</dt>
            <dd>{t(`glossary.${term}Body`)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** Where the merchant is in the first-run setup: server, vault, then charging. */
export function SetupProgress({ current }: { current: 1 | 2 }) {
  const { t } = useI18n();
  const steps = ["setup.server", "setup.vault", "setup.charge"] as const;
  return (
    <ol className="setup-progress" aria-label={t("setup.label")}>
      {steps.map((key, index) => {
        const state = index + 1 < current ? "done" : index + 1 === current ? "current" : "next";
        return (
          <li key={key} data-state={state} aria-current={state === "current" ? "step" : undefined}>
            <span className="setup-mark">{state === "done" ? <Icon name="done" /> : index + 1}</span>
            {t(key)}
          </li>
        );
      })}
    </ol>
  );
}
