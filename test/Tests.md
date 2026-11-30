# XHASH Test Plan

## Contract initialization

- Should initialize the contract correctly
- Should have correct constants
- Should revert when owner is address(0)

---

### register

#### Functionality

- Should register the next sequential number for the name and emit `Registered`
- Should allocate sequential numbers per name (`alice#1`, `alice#2`, `bob#1`)
- Should register single-character (`x#1`) and hyphenated (`alice-bob#1`) names
- Should burn via DETH (credited to caller), credit owner fees, and refund excess
- Should register for owned contracts via `owner()` and `getOwner()` fallback
- Should register via recipient EIP-712 authorization (including ERC-1271 wallets)
- Should batch register via recipient EIP-712 authorizations (skip already-registered recipients and charge only successes)
- Should assign `MAX_NUMBER` (`type(uint64).max`) for a name and then reject further registrations of that name (`number space exhausted`), while leaving other names registrable; `nextNumberOf` stays at `MAX_NUMBER` when exhausted

#### Reverts

- Should revert for insufficient payment
- Should revert when address is already registered
- Should revert for an invalid name
- Should revert when recipient is not a contract
- Should revert when caller is not authorized for recipient contract ownership
- Should revert for expired, invalid, or reused authorization signatures
- Should revert batch calls for empty/length-mismatched arrays
- Should revert when excess refund fails

---

### Registry views

- Should return zero / false / empty for unregistered lookups
- Should return `recordOf` after registration

---

### Name validation

- Should accept valid names
- Should reject invalid names (`Alice`, `-alice`, `alice-`, `alice--bob`, `alice.bob`, empty, 21 characters)
- Should revert `nextNumberOf` for an invalid name
- Should return false from `registrationOpen` for an invalid name

---

### Formatting and parsing

- Should format canonical XHASH identifiers
- Should parse canonical XHASH identifiers
- Should return `xhashOf` for registered addresses
- Should revert `xhashOf` for unregistered addresses
- Should revert format helpers for invalid names or numbers
- Should revert parse for malformed identifiers
- Should return `nameKeyOf` for valid names

---

### Fees

- Should claim fees to a recipient and to self
- Should revert `claimFees` for zero recipient or empty balance
- Should revert when fee transfer fails

---

### Ownership transfer

- Should transfer ownership via two-step process
- Should keep accrued fees with the old owner and credit new fees to the new owner
- Should revert when non-owner transfers or non-pending owner accepts
- Should revert when renouncing ownership

---

### Contract self-registration

- Should register via `SelfRegisteringContract` constructor
- Should register `MockERC20A` in constructor and `MockERC20B` via `register()`
