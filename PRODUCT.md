# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated: React, Vite and TypeScript, with plain CSS. Chosen because the owner works in
React and the approved plan named it. The interface ships in English and Spanish with a
language selector.

## Users

Two audiences use the same merchant panel, equally:

- Operations or finance staff at a merchant, exchange or ramp. They check which invoices
  were paid, chase the ones that were not, deal with payments that match no invoice, and
  move funds to the treasury.
- Developers integrating the API. They use the panel to test and debug, so transaction
  hashes, addresses and ids must be at hand and copyable.

A third audience uses only the checkout page: a payer who received a payment link and
wants to pay and see it confirmed.

## Product Purpose

Muxpay lets a business that holds funds in a Stellar contract account tell deposits apart
without memos. Each invoice gets its own `W...` deposit address on a single vault
contract; Muxpay reads the chain and reports what was paid. Success is an invoice marked
paid, short, over or unmatched with no human reading a block explorer.

## Positioning

Deposits are identified by the address itself (muxed contract addresses, CAP-84, Stellar
Protocol 30), so there is no memo to forget and no contract per customer. The server never
holds keys: sweeps can only go to the treasury, and refunds are capped per day by the owner.

## Operating Context

- Testnet today. Amounts are XLM or other Stellar assets with 7 decimals.
- The merchant signs with a wallet extension (Varial, formerly Freighter) or, on testnet,
  with a throwaway account created in the browser.
- A vault has three roles: owner, operator, treasury.
- Invoice states: pending, partial, paid, overpaid, refunded, expired. Deposits can also be
  unmatched: no id, unknown id, wrong asset.
- Built for the Stellar Hacks: Full Orbit hackathon. Judges clone the repository and run
  it, so the first visit must explain the product and reach a paid invoice without a wallet.

## Capabilities and Constraints

- One server holds many vaults. Each vault has its own book, opened by an access key the
  server returns once when the vault is registered.
- The backend API is the source of invoice state; the frontend reads the chain only for
  vault balances and configuration, and to submit signed transactions.
- The panel needs the vault's access key, which it keeps in the browser; the landing and
  the checkout page are public.
- The contract is unaudited and testnet only.

## Brand Commitments

The name is "Muxpay". The owner chose the look: a dark violet space with vivid gradients
(see DESIGN.md). No logo exists beyond the "M" roundel.

## Evidence on Hand

Real testnet transactions and a deployed vault (see README). No customers, testimonials or
usage figures exist; none may be invented.

## Product Principles

- Show what the chain says. Every status traces to a transaction the user can open.
- Say plainly what is unfinished or unverified.
- The safest action is the easy one: funds leave only to the treasury unless the owner signs.
- Operations language first; technical detail one step away, never hidden.
