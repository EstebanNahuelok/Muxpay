import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const en = {
  "app.testnet": "Testnet",
  "app.language": "Language",
  "app.copy": "Copy",
  "app.copied": "Copied",
  "app.cancel": "Cancel",
  "app.openExplorer": "Open in explorer",
  "app.loading": "Loading…",
  "app.serverDown": "Can't reach the Muxpay server. Start it with `python backend/manage.py runserver`.",

  "signer.wallet": "Connect Varial",
  "signer.test": "Use a test account",
  "signer.testHint": "Testnet only. Creates a throwaway account in this browser, funded by friendbot.",
  "signer.connectedTest": "Test account",
  "signer.connectedWallet": "Varial",
  "signer.disconnect": "Disconnect",
  "signer.working": "Connecting…",
  "signer.notInstalled": "Varial is not installed in this browser. Install it from varialwallet.com, or use a test account.",
  "signer.rejected": "The wallet did not approve the request.",
  "signer.wrongNetwork": "The wallet is on another network. Switch it to Test Net and try again.",

  "key.title": "Connect to your Muxpay server",
  "key.body": "The panel reads invoices from your server, which asks for its API key. It is the MUXPAY_API_KEY value in backend/.env.",
  "key.label": "API key",
  "key.submit": "Connect",
  "key.rejected": "The server did not accept that key.",
  "key.forget": "Forget API key",

  "deploy.title": "Set up your vault",
  "deploy.body":
    "A vault is the contract that receives every payment. Each invoice gets its own deposit address on it, so payers never need a memo.",
  "deploy.stepSigner": "Choose the account that will own the vault",
  "deploy.stepRoles": "Decide who can move funds",
  "deploy.stepDeploy": "Deploy",
  "deploy.owner": "Owner",
  "deploy.ownerHint": "Can withdraw anywhere and change the other roles. This is the account you connected.",
  "deploy.operator": "Operator",
  "deploy.operatorHint": "Day-to-day key. Can only send funds to the treasury and refund within the daily limit.",
  "deploy.treasury": "Treasury",
  "deploy.treasuryHint": "Where the vault sends the money. The account must already exist.",
  "deploy.treasuryTest": "Use a new test treasury",
  "deploy.submit": "Deploy vault",
  "deploy.uploading": "Deploying the vault. This takes two or three transactions…",
  "deploy.registering": "Registering the vault with your server…",
  "deploy.badAddress": "Enter a Stellar account address (G…).",
  "deploy.treasuryMissing": "That treasury account does not exist on testnet yet.",
  "deploy.failed": "The vault was not deployed: {reason}",
  "deploy.existing": "Already have a vault?",
  "deploy.existingLabel": "Vault contract address",
  "deploy.existingSubmit": "Register vault",
  "deploy.existingRejected": "That address is not a Muxpay vault on this network.",

  "vault.title": "Vault",
  "vault.inVault": "In vault",
  "vault.treasury": "Treasury",
  "vault.operator": "Operator",
  "vault.owner": "Owner",
  "vault.you": "you",
  "vault.sweep": "Send to treasury",
  "vault.sweepAmount": "Amount to send",
  "vault.sweepConfirm": "Send",
  "vault.sweeping": "Sending…",
  "vault.swept": "Sent {amount} {asset} to the treasury.",
  "vault.sweepNeedsOperator": "Only the operator can send funds to the treasury. Connect the operator account to enable it.",
  "vault.nothingToSweep": "Nothing to send yet.",
  "vault.changeTreasury": "Change",
  "vault.newTreasury": "New treasury address",
  "vault.treasuryConfirm": "Save treasury",
  "vault.treasurySaving": "Saving…",
  "vault.treasuryChanged": "The treasury was changed.",
  "vault.treasuryNeedsOwner": "Only the owner can change the treasury. Connect the owner account to enable it.",
  "vault.refundsLeft": "Refunds left today",
  "vault.refundLimit": "of {limit} {asset} per day",
  "vault.refundsOff": "Refunds are off",
  "vault.changeLimit": "Change daily limit",
  "vault.limitLabel": "Daily refund limit",
  "vault.limitConfirm": "Set limit",
  "vault.limitSaving": "Setting limit…",
  "vault.limitSet": "Daily refund limit set to {amount} {asset}.",
  "vault.limitNeedsOwner": "Only the owner can change the limit.",
  "vault.synced": "Read up to ledger {ledger}",
  "vault.watcherOff": "The watcher is not running, so new payments won't show. Start it with `python backend/manage.py watch`.",
  "vault.badAmount": "Enter an amount with up to 7 decimals.",
  "vault.tooMuch": "That is more than the vault holds.",

  "invoices.title": "Invoices",
  "invoices.new": "New invoice",
  "invoices.empty": "No invoices yet. Create one to get a deposit address and a payment link.",
  "invoices.emptyFilter": "No invoices with this status.",
  "invoices.all": "All",
  "invoices.number": "No.",
  "invoices.description": "Description",
  "invoices.amount": "Amount",
  "invoices.received": "Received",
  "invoices.balance": "Balance due",
  "invoices.status": "Status",
  "invoices.address": "Deposit address",
  "invoices.link": "Payment link",
  "invoices.copyLink": "Copy payment link",
  "invoices.openLink": "Open payment page",
  "invoices.details": "Details for invoice {id}",
  "invoices.noDescription": "No description",
  "invoices.deposits": "Payments received",
  "invoices.noDeposits": "No payments yet.",
  "invoices.from": "From",
  "invoices.transaction": "Transaction",
  "invoices.refunded": "Refunded",
  "invoices.expires": "Expires",

  "new.amount": "Amount",
  "new.asset": "Asset",
  "new.description": "Description",
  "new.descriptionHint": "Shown to the payer. Optional.",
  "new.expires": "Expires",
  "new.never": "Never",
  "new.hour": "In 1 hour",
  "new.day": "In 24 hours",
  "new.week": "In 7 days",
  "new.submit": "Create invoice",
  "new.creating": "Creating…",
  "new.failed": "The invoice was not created. Check the amount and try again.",

  "refund.title": "Refund",
  "refund.amount": "Amount to refund",
  "refund.to": "Send to",
  "refund.submit": "Refund",
  "refund.working": "Refunding…",
  "refund.done": "Refunded {amount} {asset}.",
  "refund.needsOperator": "Only the operator can refund. Connect the operator account to enable it.",
  "refund.overLimit": "That is more than today's refund limit allows. The owner can raise the limit.",
  "refund.badRecipient": "Enter the address to refund (G…, M…, C… or W…).",

  "unmatched.title": "Payments that match no invoice",
  "unmatched.body": "These reached the vault but can't be tied to an invoice. The funds are in the vault.",
  "unmatched.reason": "Why",
  "unmatched.id": "Id sent",
  "unmatched.no_id": "Sent to the vault's plain address, with no id",
  "unmatched.unknown_id": "Sent to an id no invoice uses",
  "unmatched.wrong_token": "Paid in a different asset than the invoice",

  "status.pending": "Pending",
  "status.partial": "Partial",
  "status.paid": "Paid",
  "status.overpaid": "Overpaid",
  "status.refunded": "Refunded",
  "status.expired": "Expired",

  "tx.failed": "The transaction did not go through: {reason}",
  "tx.notAuthorized": "this account is not allowed to do that",
  "tx.invalidAmount": "the amount must be greater than zero",

  "pay.invoice": "Invoice {id}",
  "pay.due": "Amount due",
  "pay.total": "Invoice total",
  "pay.stillDue": "Still due, of {total} {asset}",
  "pay.instructions": "Send exactly this amount to the address below. No memo is needed: the address identifies your payment.",
  "pay.address": "Pay to",
  "pay.wallet": "Pay with Varial",
  "pay.test": "Pay with a test account",
  "pay.paying": "Sending payment…",
  "pay.sent": "Payment sent. Waiting for the merchant to see it, usually a few seconds.",
  "pay.paid": "Paid. Thank you. You can close this page.",
  "pay.overpaid": "Paid. You sent {extra} {asset} more than was due; the merchant can refund the difference.",
  "pay.refunded": "This invoice was refunded.",
  "pay.expired": "This invoice has expired. Ask the merchant for a new one before paying.",
  "pay.expires": "Expires {when}",
  "pay.notFound": "This payment link does not match any invoice.",
  "pay.unknownAsset": "token {token}",
  "pay.qr": "QR code of the payment address",
};

type Key = keyof typeof en;

const es: Record<Key, string> = {
  "app.testnet": "Testnet",
  "app.language": "Idioma",
  "app.copy": "Copiar",
  "app.copied": "Copiado",
  "app.cancel": "Cancelar",
  "app.openExplorer": "Abrir en el explorador",
  "app.loading": "Cargando…",
  "app.serverDown": "No se puede conectar con el servidor de Muxpay. Inicialo con `python backend/manage.py runserver`.",

  "signer.wallet": "Conectar Varial",
  "signer.test": "Usar una cuenta de prueba",
  "signer.testHint": "Solo testnet. Crea una cuenta descartable en este navegador, fondeada por friendbot.",
  "signer.connectedTest": "Cuenta de prueba",
  "signer.connectedWallet": "Varial",
  "signer.disconnect": "Desconectar",
  "signer.working": "Conectando…",
  "signer.notInstalled":
    "Varial no está instalada en este navegador. Instalala desde varialwallet.com o usá una cuenta de prueba.",
  "signer.rejected": "La wallet no aprobó el pedido.",
  "signer.wrongNetwork": "La wallet está en otra red. Cambiala a Test Net y probá de nuevo.",

  "key.title": "Conectá con tu servidor de Muxpay",
  "key.body":
    "El panel lee las facturas de tu servidor, que pide su API key. Es el valor MUXPAY_API_KEY de backend/.env.",
  "key.label": "API key",
  "key.submit": "Conectar",
  "key.rejected": "El servidor no aceptó esa clave.",
  "key.forget": "Olvidar API key",

  "deploy.title": "Configurá tu bóveda",
  "deploy.body":
    "La bóveda es el contrato que recibe todos los pagos. Cada factura tiene su propia dirección de depósito en ella, así quien paga nunca necesita un memo.",
  "deploy.stepSigner": "Elegí la cuenta que será dueña de la bóveda",
  "deploy.stepRoles": "Definí quién puede mover fondos",
  "deploy.stepDeploy": "Desplegá",
  "deploy.owner": "Dueño",
  "deploy.ownerHint": "Puede retirar a cualquier lado y cambiar los otros roles. Es la cuenta que conectaste.",
  "deploy.operator": "Operador",
  "deploy.operatorHint":
    "Clave del día a día. Solo puede enviar fondos a la tesorería y reembolsar dentro del tope diario.",
  "deploy.treasury": "Tesorería",
  "deploy.treasuryHint": "A dónde envía la bóveda la plata. La cuenta ya tiene que existir.",
  "deploy.treasuryTest": "Usar una tesorería de prueba nueva",
  "deploy.submit": "Desplegar bóveda",
  "deploy.uploading": "Desplegando la bóveda. Son dos o tres transacciones…",
  "deploy.registering": "Registrando la bóveda en tu servidor…",
  "deploy.badAddress": "Ingresá una dirección de cuenta Stellar (G…).",
  "deploy.treasuryMissing": "Esa cuenta de tesorería todavía no existe en testnet.",
  "deploy.failed": "La bóveda no se desplegó: {reason}",
  "deploy.existing": "¿Ya tenés una bóveda?",
  "deploy.existingLabel": "Dirección del contrato de la bóveda",
  "deploy.existingSubmit": "Registrar bóveda",
  "deploy.existingRejected": "Esa dirección no es una bóveda de Muxpay en esta red.",

  "vault.title": "Bóveda",
  "vault.inVault": "En la bóveda",
  "vault.treasury": "Tesorería",
  "vault.operator": "Operador",
  "vault.owner": "Dueño",
  "vault.you": "vos",
  "vault.sweep": "Enviar a tesorería",
  "vault.sweepAmount": "Monto a enviar",
  "vault.sweepConfirm": "Enviar",
  "vault.sweeping": "Enviando…",
  "vault.swept": "Se enviaron {amount} {asset} a la tesorería.",
  "vault.sweepNeedsOperator": "Solo el operador puede enviar a la tesorería. Conectá la cuenta del operador para habilitarlo.",
  "vault.nothingToSweep": "Todavía no hay nada para enviar.",
  "vault.changeTreasury": "Cambiar",
  "vault.newTreasury": "Nueva dirección de tesorería",
  "vault.treasuryConfirm": "Guardar tesorería",
  "vault.treasurySaving": "Guardando…",
  "vault.treasuryChanged": "Se cambió la tesorería.",
  "vault.treasuryNeedsOwner": "Solo el dueño puede cambiar la tesorería. Conectá la cuenta del dueño para habilitarlo.",
  "vault.refundsLeft": "Reembolsos disponibles hoy",
  "vault.refundLimit": "de {limit} {asset} por día",
  "vault.refundsOff": "Los reembolsos están desactivados",
  "vault.changeLimit": "Cambiar tope diario",
  "vault.limitLabel": "Tope diario de reembolsos",
  "vault.limitConfirm": "Fijar tope",
  "vault.limitSaving": "Fijando tope…",
  "vault.limitSet": "El tope diario de reembolsos quedó en {amount} {asset}.",
  "vault.limitNeedsOwner": "Solo el dueño puede cambiar el tope.",
  "vault.synced": "Leído hasta el ledger {ledger}",
  "vault.watcherOff":
    "El watcher no está corriendo, así que los pagos nuevos no van a aparecer. Inicialo con `python backend/manage.py watch`.",
  "vault.badAmount": "Ingresá un monto con hasta 7 decimales.",
  "vault.tooMuch": "Eso es más de lo que tiene la bóveda.",

  "invoices.title": "Facturas",
  "invoices.new": "Nueva factura",
  "invoices.empty": "Todavía no hay facturas. Creá una para obtener una dirección de depósito y un link de pago.",
  "invoices.emptyFilter": "No hay facturas con este estado.",
  "invoices.all": "Todas",
  "invoices.number": "N.º",
  "invoices.description": "Descripción",
  "invoices.amount": "Monto",
  "invoices.received": "Recibido",
  "invoices.balance": "Saldo",
  "invoices.status": "Estado",
  "invoices.address": "Dirección de depósito",
  "invoices.link": "Link de pago",
  "invoices.copyLink": "Copiar link de pago",
  "invoices.openLink": "Abrir página de pago",
  "invoices.details": "Detalle de la factura {id}",
  "invoices.noDescription": "Sin descripción",
  "invoices.deposits": "Pagos recibidos",
  "invoices.noDeposits": "Todavía no hay pagos.",
  "invoices.from": "De",
  "invoices.transaction": "Transacción",
  "invoices.refunded": "Reembolsado",
  "invoices.expires": "Vence",

  "new.amount": "Monto",
  "new.asset": "Activo",
  "new.description": "Descripción",
  "new.descriptionHint": "La ve quien paga. Opcional.",
  "new.expires": "Vence",
  "new.never": "Nunca",
  "new.hour": "En 1 hora",
  "new.day": "En 24 horas",
  "new.week": "En 7 días",
  "new.submit": "Crear factura",
  "new.creating": "Creando…",
  "new.failed": "La factura no se creó. Revisá el monto y probá de nuevo.",

  "refund.title": "Reembolso",
  "refund.amount": "Monto a reembolsar",
  "refund.to": "Enviar a",
  "refund.submit": "Reembolsar",
  "refund.working": "Reembolsando…",
  "refund.done": "Se reembolsaron {amount} {asset}.",
  "refund.needsOperator": "Solo el operador puede reembolsar. Conectá la cuenta del operador para habilitarlo.",
  "refund.overLimit": "Eso supera lo que permite el tope de reembolsos de hoy. El dueño puede subir el tope.",
  "refund.badRecipient": "Ingresá la dirección a reembolsar (G…, M…, C… o W…).",

  "unmatched.title": "Pagos que no coinciden con ninguna factura",
  "unmatched.body": "Llegaron a la bóveda pero no se pueden asociar a una factura. Los fondos están en la bóveda.",
  "unmatched.reason": "Motivo",
  "unmatched.id": "Id enviado",
  "unmatched.no_id": "Enviado a la dirección simple de la bóveda, sin id",
  "unmatched.unknown_id": "Enviado a un id que ninguna factura usa",
  "unmatched.wrong_token": "Pagado en un activo distinto al de la factura",

  "status.pending": "Pendiente",
  "status.partial": "Parcial",
  "status.paid": "Pagada",
  "status.overpaid": "Pagada de más",
  "status.refunded": "Reembolsada",
  "status.expired": "Vencida",

  "tx.failed": "La transacción no salió: {reason}",
  "tx.notAuthorized": "esta cuenta no tiene permiso para hacer eso",
  "tx.invalidAmount": "el monto tiene que ser mayor que cero",

  "pay.invoice": "Factura {id}",
  "pay.due": "Monto a pagar",
  "pay.total": "Total de la factura",
  "pay.stillDue": "Falta pagar, de {total} {asset}",
  "pay.instructions":
    "Enviá exactamente este monto a la dirección de abajo. No hace falta memo: la dirección identifica tu pago.",
  "pay.address": "Pagar a",
  "pay.wallet": "Pagar con Varial",
  "pay.test": "Pagar con una cuenta de prueba",
  "pay.paying": "Enviando el pago…",
  "pay.sent": "Pago enviado. Esperando que el comercio lo vea, suele tardar unos segundos.",
  "pay.paid": "Pagada. Gracias. Ya podés cerrar esta página.",
  "pay.overpaid": "Pagada. Enviaste {extra} {asset} de más; el comercio puede reembolsar la diferencia.",
  "pay.refunded": "Esta factura fue reembolsada.",
  "pay.expired": "Esta factura venció. Pedile una nueva al comercio antes de pagar.",
  "pay.expires": "Vence {when}",
  "pay.notFound": "Este link de pago no corresponde a ninguna factura.",
  "pay.unknownAsset": "token {token}",
  "pay.qr": "Código QR de la dirección de pago",
};

export type Language = "en" | "es";
const dictionaries: Record<Language, Record<Key, string>> = { en, es };
const STORAGE_KEY = "muxpay.language";

export type Translate = (key: Key, values?: Record<string, string | number>) => string;

interface I18n {
  language: Language;
  /** BCP 47 tag for number and date formatting. */
  locale: string;
  setLanguage: (language: Language) => void;
  t: Translate;
}

const I18nContext = createContext<I18n | null>(null);

function initialLanguage(): Language {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === "en" || saved === "es") return saved;
  return navigator.language.toLowerCase().startsWith("es") ? "es" : "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    localStorage.setItem(STORAGE_KEY, next);
    setLanguageState(next);
  }, []);

  const value = useMemo<I18n>(() => {
    const t: Translate = (key, values = {}) =>
      dictionaries[language][key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
    return { language, locale: language === "es" ? "es-AR" : "en-US", setLanguage, t };
  }, [language, setLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n needs an I18nProvider above it");
  return value;
}
