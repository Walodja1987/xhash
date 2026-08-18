# Test cases

The following test cases are implemented in [XHASH.test.ts](./XHASH.test.ts).

## XHASH

### Contract initialization

#### Functionality

- Should initialize the contract correctly
  - Owner is the constructor argument
  - `pendingOwner` is zero
  - `nextNumberOf("alice")` starts at 1
  - `registrationOpen("alice")` is true
- Should have correct constants
  - `REGISTRATION_FEE` = 0.001 ETH
  - `BURN_AMOUNT` = 0.0004 ETH
  - `OWNER_FEE` = 0.0006 ETH
  - `MIN_NAME_LENGTH` = 1
  - `MAX_NAME_LENGTH` = 20
  - `MAX_NUMBER` = 9_999_999_999_999_999
  - `DETH` = canonical DETH address

#### Reverts

- Should revert when owner is `address(0)`

---

### register

#### Functionality

- Should register the next sequential number for the name and emit `Registered`
- Should allow anyone to register any nonzero address
- Should allocate sequential numbers per name (`alice#1`, `alice#2`, `bob#1`)
- Should register single-character (`x#1`) and hyphenated (`alice-bob#1`) names
- Should burn via DETH (credited to registrar), credit owner fees, and refund excess
- Should credit DETH to the registrar, not the target
- Should assign `MAX_NUMBER` for a name and then reject further registrations of that name (`number space exhausted`), while leaving other names registrable

#### Reverts

- Should revert for zero target
- Should revert for insufficient payment
- Should revert when address is already registered
- Should revert for an invalid name
- Should revert when excess refund fails

---

### Registry views

- Should return zero / false / empty for unregistered lookups (`addressOf`, `resolve`, `numberOf`, `nameOf`, `recordOf`, `isRegistered`)
- Should return `recordOf` and `resolve("alice#1")` after registration

---

### Name validation

#### Functionality

- Should accept valid names (`x`, `alice`, `alice-bob`, `bob007`, 20-character names)
- Should reject invalid names (`Alice`, `-alice`, `alice-`, `alice--bob`, `alice.bob`, empty, 21 characters)
- Should return false from `registrationOpen` for an invalid name

#### Reverts

- Should revert `nextNumberOf` for an invalid name

---

### Formatting and parsing

#### Functionality

- Should format canonical identifiers
  - `format("alice", 1) == "alice#1"`
  - `format("x", 2) == "x#2"`
  - `format("alice-bob", 1) == "alice-bob#1"`
  - `format("alice", 10) == "alice#10"`
- Should parse canonical identifiers (`alice#1`, `x#2`, `alice-bob#1`)
- Should return `xhashOf` for registered addresses
- Should return `nameKeyOf` for valid names

#### Reverts

- Should revert `xhashOf` for unregistered addresses
- Should revert format helpers for invalid names or numbers (0 and `MAX_NUMBER + 1`)
- Should revert `parse` for malformed identifiers (`alice`, `alice#`, `#1`, `alice#01`, `Alice#1`)

---

### Fees

#### Functionality

- Should claim fees to a recipient (`claimFees`) and to self (`claimFeesToSelf`)
- Should emit `FeesClaimed`

#### Reverts

- Should revert for zero recipient
- Should revert when there are no fees to claim
- Should revert when fee transfer fails

---

### Ownership transfer

#### Functionality

- Should transfer ownership via two-step process
- Should keep accrued fees with the old owner and credit new fees to the new owner

#### Reverts

- Should revert when non-owner transfers
- Should revert when non-pending owner accepts
- Should revert when renouncing ownership

---

### Contract self-registration

- Should register via `SelfRegisteringContract` constructor
- Should register `MockERC20A` in constructor and `MockERC20B` via `register()`
