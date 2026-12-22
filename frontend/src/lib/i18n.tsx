import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const en = {
  "app.testnet": "Testnet",
  "app.testnetNote": "practice money, not real",
  "app.language": "Language",
  "app.themeDark": "Switch to the dark theme",
  "app.themeLight": "Switch to the light theme",
  "app.copy": "Copy",
  "app.copied": "Copied",
  "app.cancel": "Cancel",
  "app.openExplorer": "Open in explorer",
  "app.loading": "Loading…",
  "app.serverDown": "Can't reach the Muxpay server. Start it with `python backend/manage.py runserver`.",

  "setup.label": "Setup",
  "setup.server": "Connect your server",
  "setup.vault": "Create your vault",
  "setup.charge": "Start charging",

  "signer.wallet": "Connect Varial",
  "signer.walletTitle": "Varial wallet",
  "signer.walletBody": "If you already use the Varial browser extension. It will ask you to approve each step.",
  "signer.test": "Use a test account",
  "signer.testTitle": "Test account",
  "signer.testBody":
    "Best for trying Muxpay. Created in this browser in a few seconds, with free practice money. Testnet only.",
  "signer.recommended": "Recommended to try it",
  "signer.as": "Approving as",
  "signer.prompt": "Connect an account to send money or make refunds. You can see everything without one.",
  "signer.connectedTest": "test account",
  "signer.connectedWallet": "Varial",
  "signer.disconnect": "Disconnect",
  "signer.working": "Connecting…",
  "signer.notInstalled": "Varial is not installed in this browser. Install it from varialwallet.com, or use a test account.",
  "signer.rejected": "The wallet did not approve the request.",
  "signer.wrongNetwork": "The wallet is on another network. Switch it to Test Net and try again.",

  "key.title": "Connect the panel to your server",
  "key.body":
    "Muxpay runs on your own server, which keeps your invoices and watches for payments. The panel needs the server's password, called an API key.",
  "key.where": "It is the `MUXPAY_API_KEY` value in `backend/.env`. If you copied `.env.example` unchanged, it is `change-me`.",
  "key.label": "API key",
  "key.hint": "Kept only in this browser.",
  "key.submit": "Connect",
  "key.rejected": "The server did not accept that key. Check it against backend/.env.",
  "key.forget": "Forget API key",

  "deploy.title": "Create your vault",
  "deploy.body":
    "The vault is where your customers' payments arrive. Every invoice gets its own address in the vault, so Muxpay knows who paid what without asking the payer for a reference.",
  "deploy.stepSigner": "Connect the account that will own the vault",
  "deploy.signerBody":
    "On Stellar, anything that moves money must be approved (signed) by an account. Muxpay never stores your keys: it asks this account to approve each step.",
  "deploy.stepRoles": "Decide who can move the money",
  "deploy.rolesBody": "To try it out, keep your account as operator and use a test treasury.",
  "deploy.stepDeploy": "Create the vault",
  "deploy.deployBody":
    "This publishes the vault on the test network and links it to your server. You approve two or three transactions; it takes under a minute and costs nothing on testnet.",
  "deploy.needsSigner": "Connect an account in step 1 to continue.",
  "deploy.owner": "Owner",
  "deploy.ownerHint": "Like the business owner: changes the settings and is the only one who can withdraw to any address. It is the account you connected.",
  "deploy.operator": "Operator",
  "deploy.operatorHint":
    "Like a cashier: can only send money to the treasury and give refunds up to a daily limit. Filled in with your account; you can name another one.",
  "deploy.treasury": "Treasury",
  "deploy.treasuryHint":
    "Like your bank account: where money goes when it leaves the vault. It must be an existing Stellar account (starts with G). “Use a new test treasury” creates one.",
  "deploy.treasuryTest": "Use a new test treasury",
  "deploy.submit": "Create vault",
  "deploy.uploading": "Creating the vault on the network. Approve each transaction if your wallet asks…",
  "deploy.registering": "Linking the vault to your server…",
  "deploy.badAddress": "That is not a Stellar address. It starts with G (or C for a contract) and has 56 characters.",
  "deploy.treasuryMissing": "That treasury account does not exist on testnet yet.",
  "deploy.failed": "The vault was not created: {reason}",
  "deploy.existing": "Already created a vault? Link it instead",
  "deploy.existingLabel": "Vault contract address",
  "deploy.existingHint": "Starts with C. Shown in the vault section of the panel.",
  "deploy.existingSubmit": "Link vault",
  "deploy.existingRejected": "That address is not a Muxpay vault on this network.",

  "book.title": "Payments",
  "book.body":
    "Create an invoice, send its payment link to your customer, and watch it get paid. The money collects in your vault until you send it to your treasury.",
  "book.showGuide": "Show the getting started guide",

  "guide.title": "Getting started",
  "guide.hide": "Hide guide",
  "guide.vault": "Create your vault",
  "guide.invoice": "Create an invoice",
  "guide.invoiceBody": "Enter the amount to charge. Muxpay gives the invoice its own payment link and deposit address.",
  "guide.pay": "Get it paid",
  "guide.payBody":
    "Send the payment link to your customer. To try it yourself, open the link and choose “Pay with a test account”. The invoice turns Paid by itself, usually within seconds.",
  "guide.payOpen": "Open the payment page of invoice {id}",
  "guide.sweep": "Send the money to your treasury",
  "guide.sweepBody":
    "Payments wait in the vault. In “Money in the vault” below, choose “Send to treasury”. It needs the operator account connected.",
  "guide.done": "All set: you created an invoice, got it paid and moved the money to your treasury.",
  "guide.doneLabel": "done",

  "vault.title": "Money in the vault",
  "vault.body":
    "Payments collect here. Send them to your treasury whenever you want; the vault cannot send money anywhere else unless the owner approves.",
  "vault.address": "Vault",
  "vault.inVault": "In vault",
  "vault.treasury": "Treasury",
  "vault.operator": "Operator",
  "vault.owner": "Owner",
  "vault.ownerRole": "Changes settings",
  "vault.operatorRole": "Sends to treasury, refunds",
  "vault.treasuryRole": "Receives the money sent",
  "vault.you": "you",
  "vault.viewOnly": "You are only viewing. To send money or refund, connect the operator account at the top of the page.",
  "vault.noRole":
    "The connected account has no role in this vault, so its buttons stay off. Connect the operator account (or the owner, for settings).",
  "vault.sweep": "Send to treasury",
  "vault.sweepAmount": "Amount to send",
  "vault.sweepHint": "It can only go to the treasury, {treasury}.",
  "vault.sweepConfirm": "Send",
  "vault.sweeping": "Sending…",
  "vault.swept": "Sent {amount} {asset} to the treasury.",
  "vault.sweepNeedsOperator": "Only the operator can send funds to the treasury. Connect the operator account to enable it.",
  "vault.nothingToSweep": "Nothing to send yet.",
  "vault.changeTreasury": "Change",
  "vault.newTreasury": "New treasury address",
  "vault.newTreasuryHint": "From now on, “Send to treasury” sends money here. It must be an existing account.",
  "vault.treasuryConfirm": "Save treasury",
  "vault.treasurySaving": "Saving…",
  "vault.treasuryChanged": "The treasury was changed.",
  "vault.treasuryNeedsOwner": "Only the owner can change the treasury. Connect the owner account to enable it.",
  "vault.refundsLeft": "Refunds left today",
  "vault.refundLimit": "of {limit} {asset} per day",
  "vault.refundsOff": "Refunds are off",
  "vault.changeLimit": "Change daily limit",
  "vault.limitLabel": "Daily refund limit",
  "vault.limitHint": "The most the operator can refund per day. Enter 0 to turn refunds off.",
  "vault.limitConfirm": "Set limit",
  "vault.limitSaving": "Setting limit…",
  "vault.limitSet": "Daily refund limit set to {amount} {asset}.",
  "vault.limitNeedsOwner": "Only the owner can change the limit.",
  "vault.synced": "Payments up to date (ledger {ledger})",
  "vault.watcherOff": "The watcher is not running, so new payments won't show. Start it with `python backend/manage.py watch`.",
  "vault.badAmount": "Enter an amount with up to 7 decimals.",
  "vault.tooMuch": "That is more than the vault holds.",

  "invoices.title": "Invoices",
  "invoices.body": "Each invoice has its own payment link. Its status changes by itself when a payment arrives.",
  "invoices.new": "New invoice",
  "invoices.empty": "No invoices yet.",
  "invoices.emptyStep1": "Create an invoice with the amount to charge.",
  "invoices.emptyStep2": "Send its payment link to your customer.",
  "invoices.emptyStep3": "When the money arrives, the status changes to Paid by itself.",
  "invoices.emptyFilter": "No invoices with this status.",
  "invoices.all": "All",
  "invoices.number": "No.",
  "invoices.description": "Description",
  "invoices.amount": "Amount",
  "invoices.received": "Received",
  "invoices.balance": "Balance due",
  "invoices.status": "Status",
  "invoices.address": "Deposit address",
  "invoices.addressHint": "For wallets and developers: any payment to this address counts for this invoice. No memo needed.",
  "invoices.link": "Payment link",
  "invoices.linkHint": "Send this to your customer. It shows the amount, the address and a QR code.",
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
  "new.amountHint": "What the customer must pay.",
  "new.asset": "Asset",
  "new.assetHint": "The currency they pay in. XLM is Stellar's own.",
  "new.description": "Description",
  "new.descriptionHint": "Shown to the payer. Optional.",
  "new.expires": "Expires",
  "new.expiresHint": "After this, an unpaid invoice shows as Expired.",
  "new.never": "Never",
  "new.hour": "In 1 hour",
  "new.day": "In 24 hours",
  "new.week": "In 7 days",
  "new.submit": "Create invoice",
  "new.creating": "Creating…",
  "new.failed": "The invoice was not created. Check the amount and try again.",

  "refund.title": "Refund",
  "refund.body": "Sends money back from the vault. Filled in with what was paid over the total (or everything received) and the address that paid.",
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

  "statusHint.pending": "Waiting for payment",
  "statusHint.partial": "Paid less than the total",
  "statusHint.paid": "Paid in full",
  "statusHint.overpaid": "Paid more than the total",
  "statusHint.refunded": "Money returned to the payer",
  "statusHint.expired": "Expired before it was paid in full",

  "statusHelp.pending": "Waiting for payment. Send the payment link to your customer; this updates by itself when the money arrives.",
  "statusHelp.partial": "The customer paid less than the total. {due} {asset} is still owed; they can pay the rest with the same link.",
  "statusHelp.partialRefunded": "Part of the payment was refunded, so {due} {asset} is left unpaid on this invoice.",
  "statusHelp.paid": "Paid in full. The money is in your vault.",
  "statusHelp.overpaid": "The customer paid {extra} {asset} more than the total. You can refund the difference below.",
  "statusHelp.refunded": "The money received was returned to the payer.",
  "statusHelp.expired": "It expired before being paid in full. Create a new invoice if you still need to charge.",

  "glossary.title": "What do these words mean?",
  "glossary.vault": "Vault",
  "glossary.vaultBody": "The contract on Stellar that receives your customers' payments and holds them until you send them to the treasury.",
  "glossary.address": "Deposit address",
  "glossary.addressBody": "A long code starting with W that belongs to one invoice. Money sent to it lands in the vault, tagged with that invoice.",
  "glossary.treasury": "Treasury",
  "glossary.treasuryBody": "The account where you keep the money once it leaves the vault, like a bank account.",
  "glossary.account": "Account and approval",
  "glossary.accountBody":
    "A Stellar account has an address starting with G. Approving (signing) a transaction proves the account agreed to it. Muxpay never holds your keys.",
  "glossary.transaction": "Transaction",
  "glossary.transactionBody": "A record on the Stellar network of something that happened, such as a payment. Each has a code (hash) you can open in the explorer.",
  "glossary.ledger": "Ledger",
  "glossary.ledgerBody": "A block of transactions. Stellar closes one every few seconds and the server reads them in order.",
  "glossary.testnet": "Testnet",
  "glossary.testnetBody": "Stellar's practice network. Accounts get free test money and nothing here has real value.",

  "tx.failed": "The transaction did not go through: {reason}",
  "tx.notAuthorized": "this account is not allowed to do that",
  "tx.invalidAmount": "the amount must be greater than zero",

  "pay.invoice": "Invoice {id}",
  "pay.due": "Amount due",
  "pay.total": "Invoice total",
  "pay.stillDue": "Still due, of {total} {asset}",
  "pay.howTo": "How to pay",
  "pay.step1": "Open your Stellar wallet, for example Varial.",
  "pay.step2": "Send exactly {amount} {asset} to the address below, or scan the QR code.",
  "pay.step3": "Keep this page open: it confirms your payment by itself, usually within seconds.",
  "pay.noMemo": "No memo or reference needed: this address belongs to this invoice only.",
  "pay.partialHelp": "Part of the payment arrived. Send the rest to the same address.",
  "pay.address": "Pay to",
  "pay.waiting": "Waiting for your payment",
  "pay.wallet": "Pay with Varial",
  "pay.test": "Pay with a test account",
  "pay.testHint": "No wallet? On testnet you can pay with free practice money from a throwaway account.",
  "pay.paying": "Sending payment…",
  "pay.sent": "Payment sent. Confirming it, usually a few seconds…",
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
  "app.testnetNote": "dinero de práctica, no real",
  "app.language": "Idioma",
  "app.themeDark": "Cambiar al tema oscuro",
  "app.themeLight": "Cambiar al tema claro",
  "app.copy": "Copiar",
  "app.copied": "Copiado",
  "app.cancel": "Cancelar",
  "app.openExplorer": "Abrir en el explorador",
  "app.loading": "Cargando…",
  "app.serverDown": "No se puede conectar con el servidor de Muxpay. Inicialo con `python backend/manage.py runserver`.",

  "setup.label": "Configuración",
  "setup.server": "Conectá tu servidor",
  "setup.vault": "Creá tu bóveda",
  "setup.charge": "Empezá a cobrar",

  "signer.wallet": "Conectar Varial",
  "signer.walletTitle": "Wallet Varial",
  "signer.walletBody": "Si ya usás la extensión Varial en el navegador. Te va a pedir que apruebes cada paso.",
  "signer.test": "Usar una cuenta de prueba",
  "signer.testTitle": "Cuenta de prueba",
  "signer.testBody":
    "Lo mejor para probar Muxpay. Se crea en este navegador en unos segundos, con dinero de práctica gratis. Solo testnet.",
  "signer.recommended": "Recomendado para probar",
  "signer.as": "Aprobando como",
  "signer.prompt": "Conectá una cuenta para enviar dinero o hacer reembolsos. Sin una podés ver todo igual.",
  "signer.connectedTest": "cuenta de prueba",
  "signer.connectedWallet": "Varial",
  "signer.disconnect": "Desconectar",
  "signer.working": "Conectando…",
  "signer.notInstalled":
    "Varial no está instalada en este navegador. Instalala desde varialwallet.com o usá una cuenta de prueba.",
  "signer.rejected": "La wallet no aprobó el pedido.",
  "signer.wrongNetwork": "La wallet está en otra red. Cambiala a Test Net y probá de nuevo.",

  "key.title": "Conectá el panel con tu servidor",
  "key.body":
    "Muxpay corre en tu propio servidor, que guarda tus facturas y vigila los pagos. El panel necesita la contraseña del servidor, llamada API key.",
  "key.where": "Es el valor `MUXPAY_API_KEY` de `backend/.env`. Si copiaste `.env.example` sin cambios, es `change-me`.",
  "key.label": "API key",
  "key.hint": "Se guarda solo en este navegador.",
  "key.submit": "Conectar",
  "key.rejected": "El servidor no aceptó esa clave. Comparala con backend/.env.",
  "key.forget": "Olvidar API key",

  "deploy.title": "Creá tu bóveda",
  "deploy.body":
    "La bóveda es donde llegan los pagos de tus clientes. Cada factura tiene su propia dirección en la bóveda, así Muxpay sabe quién pagó qué sin pedirle una referencia a quien paga.",
  "deploy.stepSigner": "Conectá la cuenta que va a ser dueña de la bóveda",
  "deploy.signerBody":
    "En Stellar, todo lo que mueve dinero tiene que aprobarlo (firmarlo) una cuenta. Muxpay nunca guarda tus claves: le pide a esta cuenta que apruebe cada paso.",
  "deploy.stepRoles": "Definí quién puede mover el dinero",
  "deploy.rolesBody": "Para probar, dejá tu cuenta como operador y usá una tesorería de prueba.",
  "deploy.stepDeploy": "Creá la bóveda",
  "deploy.deployBody":
    "Esto publica la bóveda en la red de prueba y la vincula con tu servidor. Aprobás dos o tres transacciones; tarda menos de un minuto y en testnet no cuesta nada.",
  "deploy.needsSigner": "Conectá una cuenta en el paso 1 para seguir.",
  "deploy.owner": "Dueño",
  "deploy.ownerHint":
    "Como el dueño del negocio: cambia la configuración y es el único que puede retirar a cualquier dirección. Es la cuenta que conectaste.",
  "deploy.operator": "Operador",
  "deploy.operatorHint":
    "Como un cajero: solo puede enviar dinero a la tesorería y hacer reembolsos hasta un tope diario. Viene con tu cuenta; podés poner otra.",
  "deploy.treasury": "Tesorería",
  "deploy.treasuryHint":
    "Como tu cuenta bancaria: a dónde va el dinero cuando sale de la bóveda. Tiene que ser una cuenta de Stellar que ya exista (empieza con G). “Usar una tesorería de prueba nueva” crea una.",
  "deploy.treasuryTest": "Usar una tesorería de prueba nueva",
  "deploy.submit": "Crear bóveda",
  "deploy.uploading": "Creando la bóveda en la red. Aprobá cada transacción si tu wallet lo pide…",
  "deploy.registering": "Vinculando la bóveda con tu servidor…",
  "deploy.badAddress": "Eso no es una dirección de Stellar. Empieza con G (o C si es un contrato) y tiene 56 caracteres.",
  "deploy.treasuryMissing": "Esa cuenta de tesorería todavía no existe en testnet.",
  "deploy.failed": "La bóveda no se creó: {reason}",
  "deploy.existing": "¿Ya creaste una bóveda? Vinculala",
  "deploy.existingLabel": "Dirección del contrato de la bóveda",
  "deploy.existingHint": "Empieza con C. Aparece en la sección de la bóveda del panel.",
  "deploy.existingSubmit": "Vincular bóveda",
  "deploy.existingRejected": "Esa dirección no es una bóveda de Muxpay en esta red.",

  "book.title": "Cobros",
  "book.body":
    "Creá una factura, mandale el link de pago a tu cliente y mirá cómo se paga. El dinero se junta en tu bóveda hasta que lo envíes a tu tesorería.",
  "book.showGuide": "Mostrar la guía de primeros pasos",

  "guide.title": "Primeros pasos",
  "guide.hide": "Ocultar guía",
  "guide.vault": "Creá tu bóveda",
  "guide.invoice": "Creá una factura",
  "guide.invoiceBody": "Ingresá el monto a cobrar. Muxpay le da a la factura su propio link de pago y dirección de depósito.",
  "guide.pay": "Cobrala",
  "guide.payBody":
    "Mandale el link de pago a tu cliente. Para probarlo vos, abrí el link y elegí “Pagar con una cuenta de prueba”. La factura pasa a Pagada sola, en general en segundos.",
  "guide.payOpen": "Abrir la página de pago de la factura {id}",
  "guide.sweep": "Enviá el dinero a tu tesorería",
  "guide.sweepBody":
    "Los pagos esperan en la bóveda. En “Dinero en la bóveda”, más abajo, elegí “Enviar a tesorería”. Hace falta tener conectada la cuenta del operador.",
  "guide.done": "Listo: creaste una factura, la cobraste y moviste el dinero a tu tesorería.",
  "guide.doneLabel": "hecho",

  "vault.title": "Dinero en la bóveda",
  "vault.body":
    "Los pagos se juntan acá. Envialos a tu tesorería cuando quieras; la bóveda no puede mandar dinero a otro lado salvo que el dueño lo apruebe.",
  "vault.address": "Bóveda",
  "vault.inVault": "En la bóveda",
  "vault.treasury": "Tesorería",
  "vault.operator": "Operador",
  "vault.owner": "Dueño",
  "vault.ownerRole": "Cambia la configuración",
  "vault.operatorRole": "Envía a tesorería, reembolsa",
  "vault.treasuryRole": "Recibe el dinero enviado",
  "vault.you": "vos",
  "vault.viewOnly": "Estás solo mirando. Para enviar dinero o reembolsar, conectá la cuenta del operador arriba de todo.",
  "vault.noRole":
    "La cuenta conectada no tiene ningún rol en esta bóveda, por eso sus botones están apagados. Conectá la cuenta del operador (o la del dueño, para la configuración).",
  "vault.sweep": "Enviar a tesorería",
  "vault.sweepAmount": "Monto a enviar",
  "vault.sweepHint": "Solo puede ir a la tesorería, {treasury}.",
  "vault.sweepConfirm": "Enviar",
  "vault.sweeping": "Enviando…",
  "vault.swept": "Se enviaron {amount} {asset} a la tesorería.",
  "vault.sweepNeedsOperator": "Solo el operador puede enviar a la tesorería. Conectá la cuenta del operador para habilitarlo.",
  "vault.nothingToSweep": "Todavía no hay nada para enviar.",
  "vault.changeTreasury": "Cambiar",
  "vault.newTreasury": "Nueva dirección de tesorería",
  "vault.newTreasuryHint": "Desde ahora, “Enviar a tesorería” manda el dinero acá. Tiene que ser una cuenta que ya exista.",
  "vault.treasuryConfirm": "Guardar tesorería",
  "vault.treasurySaving": "Guardando…",
  "vault.treasuryChanged": "Se cambió la tesorería.",
  "vault.treasuryNeedsOwner": "Solo el dueño puede cambiar la tesorería. Conectá la cuenta del dueño para habilitarlo.",
  "vault.refundsLeft": "Reembolsos disponibles hoy",
  "vault.refundLimit": "de {limit} {asset} por día",
  "vault.refundsOff": "Los reembolsos están desactivados",
  "vault.changeLimit": "Cambiar tope diario",
  "vault.limitLabel": "Tope diario de reembolsos",
  "vault.limitHint": "Lo máximo que el operador puede reembolsar por día. Poné 0 para desactivar los reembolsos.",
  "vault.limitConfirm": "Fijar tope",
  "vault.limitSaving": "Fijando tope…",
  "vault.limitSet": "El tope diario de reembolsos quedó en {amount} {asset}.",
  "vault.limitNeedsOwner": "Solo el dueño puede cambiar el tope.",
  "vault.synced": "Pagos al día (ledger {ledger})",
  "vault.watcherOff":
    "El watcher no está corriendo, así que los pagos nuevos no van a aparecer. Inicialo con `python backend/manage.py watch`.",
  "vault.badAmount": "Ingresá un monto con hasta 7 decimales.",
  "vault.tooMuch": "Eso es más de lo que tiene la bóveda.",

  "invoices.title": "Facturas",
  "invoices.body": "Cada factura tiene su propio link de pago. Su estado cambia solo cuando llega un pago.",
  "invoices.new": "Nueva factura",
  "invoices.empty": "Todavía no hay facturas.",
  "invoices.emptyStep1": "Creá una factura con el monto a cobrar.",
  "invoices.emptyStep2": "Mandale su link de pago a tu cliente.",
  "invoices.emptyStep3": "Cuando llega el dinero, el estado pasa a Pagada solo.",
  "invoices.emptyFilter": "No hay facturas con este estado.",
  "invoices.all": "Todas",
  "invoices.number": "N.º",
  "invoices.description": "Descripción",
  "invoices.amount": "Monto",
  "invoices.received": "Recibido",
  "invoices.balance": "Saldo",
  "invoices.status": "Estado",
  "invoices.address": "Dirección de depósito",
  "invoices.addressHint":
    "Para wallets y desarrolladores: cualquier pago a esta dirección cuenta para esta factura. No hace falta memo.",
  "invoices.link": "Link de pago",
  "invoices.linkHint": "Mandáselo a tu cliente. Muestra el monto, la dirección y un código QR.",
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
  "new.amountHint": "Lo que tiene que pagar el cliente.",
  "new.asset": "Activo",
  "new.assetHint": "La moneda en la que paga. XLM es la de Stellar.",
  "new.description": "Descripción",
  "new.descriptionHint": "La ve quien paga. Opcional.",
  "new.expires": "Vence",
  "new.expiresHint": "Después de esto, si no se pagó, figura como Vencida.",
  "new.never": "Nunca",
  "new.hour": "En 1 hora",
  "new.day": "En 24 horas",
  "new.week": "En 7 días",
  "new.submit": "Crear factura",
  "new.creating": "Creando…",
  "new.failed": "La factura no se creó. Revisá el monto y probá de nuevo.",

  "refund.title": "Reembolso",
  "refund.body":
    "Devuelve dinero desde la bóveda. Viene completado con lo pagado de más (o todo lo recibido) y la dirección que pagó.",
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

  "statusHint.pending": "Esperando el pago",
  "statusHint.partial": "Se pagó menos que el total",
  "statusHint.paid": "Pagada completa",
  "statusHint.overpaid": "Se pagó más que el total",
  "statusHint.refunded": "Se le devolvió el dinero a quien pagó",
  "statusHint.expired": "Venció antes de pagarse completa",

  "statusHelp.pending": "Esperando el pago. Mandale el link de pago a tu cliente; esto se actualiza solo cuando llega el dinero.",
  "statusHelp.partial":
    "El cliente pagó menos que el total. Faltan {due} {asset}; puede pagar el resto con el mismo link.",
  "statusHelp.partialRefunded": "Se reembolsó parte del pago, así que quedan {due} {asset} sin pagar en esta factura.",
  "statusHelp.paid": "Pagada completa. El dinero está en tu bóveda.",
  "statusHelp.overpaid": "El cliente pagó {extra} {asset} más que el total. Podés reembolsar la diferencia acá abajo.",
  "statusHelp.refunded": "El dinero recibido se le devolvió a quien pagó.",
  "statusHelp.expired": "Venció antes de pagarse completa. Creá una factura nueva si todavía tenés que cobrar.",

  "glossary.title": "¿Qué significan estas palabras?",
  "glossary.vault": "Bóveda",
  "glossary.vaultBody": "El contrato en Stellar que recibe los pagos de tus clientes y los guarda hasta que los envíes a la tesorería.",
  "glossary.address": "Dirección de depósito",
  "glossary.addressBody":
    "Un código largo que empieza con W y pertenece a una factura. El dinero enviado ahí llega a la bóveda, marcado con esa factura.",
  "glossary.treasury": "Tesorería",
  "glossary.treasuryBody": "La cuenta donde guardás el dinero cuando sale de la bóveda, como una cuenta bancaria.",
  "glossary.account": "Cuenta y aprobación",
  "glossary.accountBody":
    "Una cuenta de Stellar tiene una dirección que empieza con G. Aprobar (firmar) una transacción prueba que la cuenta estuvo de acuerdo. Muxpay nunca guarda tus claves.",
  "glossary.transaction": "Transacción",
  "glossary.transactionBody":
    "Un registro en la red de Stellar de algo que pasó, como un pago. Cada una tiene un código (hash) que podés abrir en el explorador.",
  "glossary.ledger": "Ledger",
  "glossary.ledgerBody": "Un bloque de transacciones. Stellar cierra uno cada pocos segundos y el servidor los lee en orden.",
  "glossary.testnet": "Testnet",
  "glossary.testnetBody": "La red de práctica de Stellar. Las cuentas reciben dinero de prueba gratis y nada acá tiene valor real.",

  "tx.failed": "La transacción no salió: {reason}",
  "tx.notAuthorized": "esta cuenta no tiene permiso para hacer eso",
  "tx.invalidAmount": "el monto tiene que ser mayor que cero",

  "pay.invoice": "Factura {id}",
  "pay.due": "Monto a pagar",
  "pay.total": "Total de la factura",
  "pay.stillDue": "Falta pagar, de {total} {asset}",
  "pay.howTo": "Cómo pagar",
  "pay.step1": "Abrí tu wallet de Stellar, por ejemplo Varial.",
  "pay.step2": "Enviá exactamente {amount} {asset} a la dirección de abajo, o escaneá el código QR.",
  "pay.step3": "Dejá esta página abierta: confirma tu pago sola, en general en segundos.",
  "pay.noMemo": "No hace falta memo ni referencia: esta dirección es solo de esta factura.",
  "pay.partialHelp": "Llegó una parte del pago. Enviá el resto a la misma dirección.",
  "pay.address": "Pagar a",
  "pay.waiting": "Esperando tu pago",
  "pay.wallet": "Pagar con Varial",
  "pay.test": "Pagar con una cuenta de prueba",
  "pay.testHint": "¿No tenés wallet? En testnet podés pagar con dinero de práctica gratis desde una cuenta descartable.",
  "pay.paying": "Enviando el pago…",
  "pay.sent": "Pago enviado. Confirmándolo, suele tardar unos segundos…",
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
