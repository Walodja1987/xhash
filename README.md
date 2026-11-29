# XHASH – Human-Readable Identifiers for Ethereum

```
///////////////////////////////////
// __   ___  _  __    __  _  _   // 
// \ \_/ / || |/  \ /' _/| || |  //
// > , <| >< | /\ |`._`.| >< |   //
// _/_ \_\_||_|_||_||___/|_||_|  //
//                               //
///////////////////////////////////
```

## Table of Contents

1. [Overview](#1-overview)
2. [XHASH Format](#2-xhash-format)
3. [Core Principles](#3-core-principles)
4. [How It Works](#4-how-it-works) \
   4.1 [Registration](#41-registration) \
   4.2 [Resolution](#42-resolution) \
   4.3 [Counter Space](#43-counter-space)
5. [Name Rules](#5-name-rules)
6. [Registration Fee](#6-registration-fee)
7. [Integration Guide](#7-integration-guide)
8. [Contract Ownership](#8-contract-ownership)
9. [API](#9-api)
10. [Deployments](#10-deployments)
11. [License and Deployment Policy](#11-license-and-deployment-policy)

## 1. Overview

Ethereum addresses are technically robust but difficult for humans to read, verify and communicate.

XHASH assigns permanent `name#number` identifiers to Ethereum addresses.

Instead of sending funds to hexadecimal addresses such as

```
0x8ba1f109551bD432803012645Ac136ddd64DBA72
```

users can send funds to a simple identifier such as

```
alice#1
```

Once an XHASH is assigned to an Ethereum address, it can never be reassigned, transferred, modified or deleted.

Registering `alice` assigns `alice#1`. The next registration of `alice` assigns `alice#2`. Registrants choose the name but cannot choose the counter.

XHASH does not replace or interfere with existing naming or numbering systems such as XNS, ENS, WNS, GNS or XBAN. Those protocols provide namespaced names or banking-style account numbers; XHASH provides collision-tolerant `name#counter` identifiers. An Ethereum address can have more than one of these, and applications can display whichever identifier fits the context.

## 2. XHASH Format

Every XHASH has the form `name#number`:

```
alice#1
x#2
alice-bob#1
```

The identifier consists of three components:

| Component | Description |
|-----------|-------------|
| `name` | Chosen identifier (`a-z`, `0-9`, `-`) |
| `#` | Fixed separator |
| `number` | Sequential decimal counter for that name, starting at 1 |

The counter is unpadded. `alice#1` and `alice#10` are both canonical.

## 3. Core Principles

XHASH was designed around the following set of principles.

- **Human-readable** — names such as `alice` and `x` instead of hex addresses.
- **Sequential** — counters are allocated per name in registration order; users cannot choose or auction them.
- **Immutable** — mappings never expire and cannot be changed.
- **Permissionless** — any address or smart contract may register itself by calling `register`.
- **Simple** — mappings are 1:1, making lookups straightforward.
- **Decentralized** — no governance.

## 4. How It Works

XHASH assigns a permanent name and sequential counter to Ethereum addresses. Each address can receive at most one XHASH. Once assigned, the mapping cannot be changed.

### 4.1 Registration

To register an XHASH for your own address, call `register` with a name and pay the one-time fee of **0.001 ETH**:

```
register("alice")
```

The next unused counter for that name is assigned permanently. Counters cannot be chosen.

Smart contracts may register themselves by calling `register` from their own code. The caller always receives the XHASH — there is no sponsored registration for another address.

Externally owned accounts can also register an XHASH for a contract they control via `registerNameForOwnedContract(recipient, name)`. Authorization checks `recipient.owner()`, or falls back to `recipient.getOwner()` if `owner()` reverts or is unavailable.

Sponsored registrations are available via `registerNameWithAuthorization(auth, signature)`. The recipient signs an EIP-712 authorization (EOA or ERC-1271 wallet), and any caller may pay the fee to register that recipient.

For bulk operations, `batchRegisterNameWithAuthorization(auths, signatures)` processes many authorizations in one transaction. Entries whose recipients are already registered are skipped and not charged.

### 4.2 Resolution

An XHASH resolves to exactly one Ethereum address via a registry lookup.

```
alice#1
   │
   ▼
name = alice, number = 1
   │
   ▼
XHASH Registry Contract
   │
   ▼
0x1234...ab07
```

Typical application flow:

1. Parse the identifier with `parse("alice#1")`, or split on `#` locally.
2. Validate the name (see [Name Rules](#5-name-rules)).
3. Resolve with `addressOf(name, number)` or `resolve("alice#1")`:

```solidity
address target = xhash.resolve("alice#1");
// or
address target = xhash.addressOf("alice", 1);
```

If the result is `address(0)`, the XHASH is unregistered or invalid. **Applications must not act on that result to prevent loss of funds.**

To look up the XHASH for a known address:

```solidity
string memory id = xhash.xhashOf(target);   // e.g. "alice#1"; reverts if unregistered
string memory name = xhash.nameOf(target);  // empty if unregistered
uint64 number = xhash.numberOf(target);     // 0 if unregistered
bool ok = xhash.isRegistered(target);
```

### 4.3 Counter Space

Each name has an independent counter space of up to **999,999** registrations.

Counters are unpadded decimal digits (1–6 characters after `#`). A canonical XHASH is at most **27 characters** (20-character name + `#` + `999999`), shorter than a 42-character Ethereum address.

The first registration of a name receives counter 1.

The final possible registration of that name receives counter 999,999.

If a name's counter space is exhausted, further registrations of that name permanently stop. Other names remain registrable.

Existing XHASHes continue to function indefinitely.

## 5. Name Rules

Names follow the same charset and hyphen rules as XNS labels:

- Must be 1–20 characters long
- Must consist only of `[a-z0-9-]` (lowercase letters, digits, and hyphens)
- Cannot start or end with `-`
- Cannot contain consecutive hyphens (`--`)

Valid examples: `x`, `alice`, `alice-bob`, `bob007`

Invalid examples: `Alice`, `-alice`, `alice-`, `alice--bob`

Names are not case-normalized. `Alice` is rejected rather than converted to `alice`.

Frontends can check a name with `isValidName(string)`.

## 6. Registration Fee

Registering an XHASH requires a one-time registration fee of **0.001 ETH**.

The fee serves several purposes:

- discourages large-scale spam registrations;
- provides sustainable funding for protocol development and ecosystem integrations;
- permanently reserves an XHASH identifier for an Ethereum address.

The registration fee is distributed as follows:

| Recipient | Amount |
|-----------|--------|
| Burned through [DETH](https://github.com/Walodja1987/deth) | 0.0004 ETH / 40% |
| XHASH protocol owner | 0.0006 ETH / 60% |

The burned portion is sent to the DETH contract, permanently removing the corresponding ETH from circulation while crediting the payer with DETH according to the DETH protocol.

The protocol fee is credited to the current XHASH contract owner and can be withdrawn at any time using the pull-payment mechanism.

Ownership transfers do not migrate previously accrued fees. Any fees accumulated before an ownership transfer remain claimable by the address to which they were originally credited.

## 7. Integration Guide

XHASH needs only two lookups:
* `resolve` / `addressOf` (XHASH → address)
* `xhashOf` / `recordOf` (address → XHASH)

See [Resolution](#42-resolution) for the flow and [API](#9-api) for the full surface.

**Display and input:** Use the canonical form (`alice#1`). Reject leading zeros in the counter (`alice#01` is invalid). Counters are at most six digits (`999999`).

## 8. Contract Ownership

Ownership exists solely for receiving future protocol fees.

The owner cannot edit or reassign existing XHASHes in any way.

Ownership transfers follow OpenZeppelin's standard two-step process.

The current owner initiates a transfer:

```solidity
transferOwnership(newOwner)
```

The pending owner then accepts ownership:

```solidity
acceptOwnership()
```

Only after acceptance does the ownership transfer become effective.

This mechanism prevents accidental transfers to incorrect or inaccessible addresses.

`renounceOwnership()` is disabled. Renouncing would permanently strand future protocol fees at `address(0)`.

## 9. API

| Function | Description |
|----------|-------------|
| `register(string)` | Registers the next available XHASH for a name to `msg.sender`. |
| `registerNameForOwnedContract(address, string)` | Registers a name for a smart contract controlled by the caller. |
| `registerNameWithAuthorization((address,string,uint256), bytes)` | Registers a name for an authorized recipient using an EIP-712 signature. |
| `batchRegisterNameWithAuthorization((address,string,uint256)[], bytes[])` | Batch authorized registration; skips already-registered recipients and charges only successful entries. |
| `addressOf(string, uint64)` | Resolves a name and counter to an Ethereum address. |
| `resolve(string)` | Resolves a canonical identifier such as `alice#1`. |
| `nameOf(address)` | Returns the name assigned to an address. |
| `numberOf(address)` | Returns the counter assigned to an address. |
| `recordOf(address)` | Returns the name and counter assigned to an address. |
| `isRegistered(address)` | Returns whether an address has an XHASH. |
| `xhashOf(address)` | Returns the canonical XHASH assigned to an address. |
| `format(string, uint64)` | Formats a name and counter as `name#number`. |
| `parse(string)` | Splits a canonical XHASH into name and counter. |
| `isValidName(string)` | Returns whether a name can be registered. |
| `nextNumberOf(string)` | Returns the next counter for a name. |
| `registrationOpen(string)` | Returns whether a name can still be registered. |
| `claimFees(address)` | Claims accrued protocol fees. |
| `claimFeesToSelf()` | Claims fees to the caller. |
| `getPendingFees(address)` | Returns claimable protocol fees. |

See [docs/API.md](docs/API.md) for the full NatSpec documentation.

## 10. Deployments

| Network | Address |
|---------|---------|
| Ethereum Mainnet | Not yet deployed |
| Sepolia | Not yet deployed |

## 11. License and Deployment Policy

The XHASH smart contract is released under the Business Source License 1.1 (BUSL-1.1).

The canonical XHASH registry will be the Ethereum Mainnet deployment listed under [Deployments](#10-deployments).

Applications should integrate the canonical deployment to ensure globally consistent identifier resolution.
