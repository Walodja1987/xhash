# XHASH Contract Documentation

This is an automatically generated documentation (using `solidity-docgen` package) for the XHASH contract based on the NatSpec comments in the code.

## XHASH


Assigns permanent, human-readable identifiers to Ethereum addresses.

Canonical format:

    name#number

Components:
- `name`: chosen identifier (`a-z`, `0-9`, `-`)
- `#`: fixed separator
- `number`: sequential decimal counter for that name, starting at 1

Examples:

    alice#1
    x#2
    alice-bob#1

Registering `alice` assigns `alice#1`. The next registration of `alice`
assigns `alice#2`, and so on. Registrants choose the name but cannot
choose the counter.

Name rules (same charset and hyphen rules as XNS labels):
- Must be 1–20 characters long
- Must consist only of `[a-z0-9-]` (lowercase letters, digits, and hyphens)
- Cannot start or end with `-`
- Cannot contain consecutive hyphens (`--`)

Core properties:
- Every valid XHASH maps to exactly one nonzero Ethereum address.
- Every address can receive at most one XHASH.
- Callers may register for themselves, or for owned smart contracts.
- Registrations are permanent, immutable, and non-transferable.
- Counters are allocated sequentially per name, starting at 1.
- Registrants cannot select their counter.
- The zero address is unassignable because it is the unregistered-address sentinel.
- The owner controls only the receipt of future protocol fees.
- Ownership transfers use OpenZeppelin's two-step process.
- Renouncing ownership is disabled so future fees cannot be permanently
  stranded at address(0).

Of each registration fee (`REGISTRATION_FEE`), `BURN_AMOUNT` is burned via
DETH (credited to the payer); the remainder is credited to the contract
owner at registration time and stays claimable by that address.
Ownership transfers do not migrate already-accrued fees.

If a name's counter space is exhausted (`type(uint64).max` registrations of
that name), further registrations of that name permanently stop for that
name. Existing XHASHes remain valid and resolvable indefinitely.






## Functions

### renounceOwnership




```solidity
function renounceOwnership() public pure
```

_Ownership renunciation is disabled so future registration fees
cannot be credited to address(0) and become permanently trapped._



### register


Registers the next sequential XHASH for `name` to `msg.sender`.

Example: `register("alice")` assigns `alice#1` on first use of that
name. `msg.sender` pays the fee and receives any refund.

**Requirements:**
- `msg.value` must be at least `REGISTRATION_FEE`.
- `msg.sender` must not already have an XHASH.
- `name` must be valid.
- The name's counter space must not be exhausted.

Emits `Registered`.

```solidity
function register(string name) external payable returns (uint64 number)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| name | string | Name to register. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| number | uint64 | Assigned counter for `name`. |

### registerNameForOwnedContract


Registers the next sequential XHASH for `name` to an owned
smart contract.

Authorization is checked via `recipient.owner()` or, if that call
fails, `recipient.getOwner()`. If `owner()` succeeds, its return value
alone is used (including `address(0)`); `getOwner()` is not tried.
`msg.sender` pays the fee and receives any refund.

**Requirements:**
- `recipient` must contain contract code.
- `msg.sender` must control `recipient` via `owner()` / `getOwner()`.
- `msg.value` must be at least `REGISTRATION_FEE`.
- `recipient` must not already have an XHASH.
- `name` must be valid.
- The name's counter space must not be exhausted.

Emits `Registered`.

```solidity
function registerNameForOwnedContract(address recipient, string name) external payable returns (uint64 number)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| recipient | address | Smart-contract address that will receive the XHASH. |
| name | string | Name to register. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| number | uint64 | Assigned counter for `name`. |

### registerNameWithAuthorization


Registers `name` for `recipient` when authorized via EIP-712.

The signed recipient receives the XHASH; `msg.sender` pays the fee and
receives any refund. Supports EOA and EIP-1271 contract signatures.

**Requirements:**
- `recipient` must not be the zero address.
- `block.timestamp` must be <= `validUntil`.
- The authorization digest must not already have been used.
- `signature` must be a valid EIP-712 / EIP-1271 signature by
  `recipient`.
- `msg.value` must be at least `REGISTRATION_FEE`.
- `recipient` must not already have an XHASH.
- `name` must be valid.
- The name's counter space must not be exhausted.

Emits `Registered`.

```solidity
function registerNameWithAuthorization(struct XHASH.RegisterNameAuth registerNameAuth, bytes signature) external payable returns (uint64 number)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| registerNameAuth | struct XHASH.RegisterNameAuth | Authorization payload (recipient, name, validity). |
| signature | bytes | EIP-712 signature by recipient or EIP-1271 contract signature. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| number | uint64 | Assigned counter for `name`. |

### batchRegisterNameWithAuthorization


Batch version of `registerNameWithAuthorization`.

Entries whose recipient is already registered, or whose authorization
digest was already consumed, are skipped and not charged. `msg.sender`
pays for successful registrations only and receives any refund.

**Requirements:**
- `registerNameAuths` and `signatures` must have equal non-zero length.
- For each eligible entry (not skipped):
  - `recipient` must not be the zero address.
  - `name` must be valid.
  - `block.timestamp` must be <= `validUntil`.
  - `signature` must be valid for `recipient`.
  - The name's counter space must not be exhausted.
- `msg.value` must cover `REGISTRATION_FEE * successfulCount`.

Emits `Registered` for each successful registration.

```solidity
function batchRegisterNameWithAuthorization(struct XHASH.RegisterNameAuth[] registerNameAuths, bytes[] signatures) external payable returns (uint256 successfulCount)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| registerNameAuths | struct XHASH.RegisterNameAuth[] | Array of authorization payloads. |
| signatures | bytes[] | Array of signatures matching `registerNameAuths`. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| successfulCount | uint256 | Number of successful registrations. |

### claimFees


Claims all fees accumulated by `msg.sender` and sends them to
`recipient`.

**Requirements:**
- `recipient` must not be the zero address.
- `msg.sender` must have a non-zero pending fee balance.

Emits `FeesClaimed`.

```solidity
function claimFees(address recipient) external
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| recipient | address | Address that will receive the claimed ETH. |


### claimFeesToSelf


Claims all fees accumulated by `msg.sender` and sends them to
`msg.sender`.

Requires `msg.sender` to have a non-zero pending fee balance.

Emits `FeesClaimed`.

```solidity
function claimFeesToSelf() external
```




### addressOf


Returns the address associated with a name and counter.

Returns `address(0)` when there is no registration for that pair.
That includes invalid names, counter zero, and values outside the
valid range, which are never assigned. `address(0)` itself is
unassignable, so this return value is never a real mapping.

```solidity
function addressOf(string name, uint64 number) external view returns (address target)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| name | string | Name component. |
| number | uint64 | Counter component. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| target | address | Permanently associated address, or address(0). |

### resolve


Returns the address associated with a canonical XHASH string.

Returns `address(0)` when the string is malformed or unregistered.

```solidity
function resolve(string xhash) external view returns (address target)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| xhash | string | Canonical identifier such as `alice#1`. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| target | address | Permanently associated address, or address(0). |

### nameOf


Returns the name assigned to an address.

Returns an empty string if the address is not registered.

```solidity
function nameOf(address target) external view returns (string name)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| target | address | Address to look up. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| name | string | Assigned name, or an empty string. |

### numberOf


Returns the counter assigned to an address.

Returns zero if the address is not registered.

```solidity
function numberOf(address target) external view returns (uint64 number)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| target | address | Address to look up. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| number | uint64 | Assigned counter, or zero. |

### recordOf


Returns the name and counter assigned to an address.

Returns `("", 0)` if the address is not registered.

```solidity
function recordOf(address target) external view returns (string name, uint64 number)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| target | address | Address to look up. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| name | string | Assigned name, or an empty string. |
| number | uint64 | Assigned counter, or zero. |

### isRegistered


Returns whether an address has a registered XHASH.

The zero address always returns false as it's unassignable.

```solidity
function isRegistered(address target) external view returns (bool registered)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| target | address | Address to check. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| registered | bool | True if the address has an XHASH. |

### nextNumberOf


Returns the next counter that would be assigned to `name`.

Returns 1 if the name has never been registered.

After the final counter (`MAX_NUMBER`) is assigned, this remains
`MAX_NUMBER`. Use `registrationOpen` to distinguish exhaustion from
"one slot left".

```solidity
function nextNumberOf(string name) external view returns (uint64 number)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| name | string | Name to look up. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| number | uint64 | Next counter for `name`. |

### registrationOpen


Returns whether additional registrations of `name` are possible.

```solidity
function registrationOpen(string name) external view returns (bool)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| name | string | Name to check. |


### getPendingFees


Returns the protocol fees claimable by `account`.

```solidity
function getPendingFees(address account) external view returns (uint256 amount)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| account | address | Address whose pending balance should be returned. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| amount | uint256 | Pending ETH amount. |

### isValidSignature


Returns whether a `RegisterNameAuth` authorization is currently
usable: cryptographically valid, unused, and not expired.

```solidity
function isValidSignature(struct XHASH.RegisterNameAuth registerNameAuth, bytes signature) external view returns (bool valid)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| registerNameAuth | struct XHASH.RegisterNameAuth | Authorization payload to check. |
| signature | bytes | Signature to validate. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| valid | bool | True if currently usable, false otherwise. |

### xhashOf


Returns the canonical XHASH for a registered address.

Example:

    alice#1

```solidity
function xhashOf(address target) external view returns (string xhash)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| target | address | Registered address. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| xhash | string | Canonical identifier `name#number`. |

### format


Formats a name and counter as a canonical XHASH.

Example:

    format("alice", 1) == "alice#1"
    format("alice-bob", 2) == "alice-bob#2"
    format("x", 2) == "x#2"

Formatting does not require the pair to have been assigned.
This permits deterministic testing and precomputation.

Invalid names, counter zero, and values above MAX_NUMBER revert.

```solidity
function format(string name, uint64 number) public pure returns (string xhash)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| name | string | Name component. |
| number | uint64 | Counter component. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| xhash | string | Canonical identifier `name#number`. |

### parse


Splits a canonical XHASH into its name and counter.

The input must contain exactly one `#`, with a valid name on the
left and a valid unpadded decimal counter on the right.

Examples:
- `parse("alice#1")` returns `("alice", 1)`
- `parse("x#2")` returns `("x", 2)`
- `parse("alice-bob#1")` returns `("alice-bob", 1)`

```solidity
function parse(string xhash) external pure returns (string name, uint64 number)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| xhash | string | Canonical identifier such as `alice#1`. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| name | string | Name component. |
| number | uint64 | Counter component. |

### isValidName


Returns whether `name` is valid.

```solidity
function isValidName(string name) external pure returns (bool valid)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| name | string | Name to check. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| valid | bool | True if the name can be registered. |

### nameKeyOf


Returns the keccak256 hash of a name.

Reverts if the name is invalid.

```solidity
function nameKeyOf(string name) external pure returns (bytes32 nameKey)
```


#### Parameters

| Name | Type | Description |
| ---- | ---- | ----------- |
| name | string | Name to hash. |

#### Return Values

| Name | Type | Description |
| ---- | ---- | ----------- |
| nameKey | bytes32 | keccak256 of the name. |


## Events

### Registered




```solidity
event Registered(bytes32 nameKey, address target, address registrar, string name, uint64 number)
```

_Emitted by `register`, `registerNameForOwnedContract`,
`registerNameWithAuthorization`, and `batchRegisterNameWithAuthorization`._




### FeesClaimed




```solidity
event FeesClaimed(address account, address recipient, uint256 amount)
```

_Emitted by `claimFees` and `claimFeesToSelf`._







## State Variables

### REGISTRATION_FEE


Total ETH required for one registration.

```solidity
uint256 REGISTRATION_FEE
```





### BURN_AMOUNT


Portion of each registration fee burned through DETH.

```solidity
uint256 BURN_AMOUNT
```





### OWNER_FEE


Portion of each registration fee credited to the owner.

```solidity
uint256 OWNER_FEE
```





### MIN_NAME_LENGTH


Minimum number of characters in a name.

```solidity
uint256 MIN_NAME_LENGTH
```





### MAX_NAME_LENGTH


Maximum number of characters in a name.

```solidity
uint256 MAX_NAME_LENGTH
```





### MAX_NUMBER


Largest assignable counter (`type(uint64).max`).

Counters are unpadded decimals with no artificial digit-length cap.
Exhaustion of a name is practically unreachable at the registration fee.

```solidity
uint64 MAX_NUMBER
```





### DETH


DETH contract used to burn ETH on registration.

```solidity
address DETH
```






## Types

### Record

```solidity
struct Record {
  string name;
  uint64 number;
```




_Permanent name and counter assigned to an address.
`number == 0` means the address is not registered._




### RegisterNameAuth

```solidity
struct RegisterNameAuth {
  address recipient;
  string name;
  uint256 validUntil;
```




_Argument for `registerNameWithAuthorization` function (EIP-712 based).
`validUntil` is a unix timestamp; the authorization is invalid after that time._





