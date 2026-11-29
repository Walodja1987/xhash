// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.28;

import {IDETH} from "./interfaces/IDETH.sol";
import {IOwnableContract} from "./interfaces/IOwnableContract.sol";
import {IGetOwnerContract} from "./interfaces/IGetOwnerContract.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

///////////////////////////////////
// __   ___  _  __    __  _  _   // 
// \ \_/ / || |/  \ /' _/| || |  //
// > , <| >< | /\ |`._`.| >< |   //
// _/_ \_\_||_|_||_||___/|_||_|  //
//                               //
///////////////////////////////////

/// @title XHASH
/// @author Wladimir Weinbender (DIVA Technologies AG)
///
/// @notice Assigns permanent, human-readable identifiers to Ethereum addresses.
///
/// Canonical format:
///
///     name#number
///
/// Components:
/// - `name`: chosen identifier (`a-z`, `0-9`, `-`)
/// - `#`: fixed separator
/// - `number`: sequential decimal counter for that name, starting at 1
///
/// Examples:
///
///     alice#1
///     x#2
///     alice-bob#1
///
/// Registering `alice` assigns `alice#1`. The next registration of `alice`
/// assigns `alice#2`, and so on. Registrants choose the name but cannot
/// choose the counter.
///
/// Name rules (same charset and hyphen rules as XNS labels):
/// - Must be 1–20 characters long
/// - Must consist only of `[a-z0-9-]` (lowercase letters, digits, and hyphens)
/// - Cannot start or end with `-`
/// - Cannot contain consecutive hyphens (`--`)
///
/// Core properties:
/// - Every valid XHASH maps to exactly one nonzero Ethereum address.
/// - Every address can receive at most one XHASH.
/// - Callers may register for themselves, or for owned smart contracts.
/// - Registrations are permanent, immutable, and non-transferable.
/// - Counters are allocated sequentially per name, starting at 1.
/// - Registrants cannot select their counter.
/// - The zero address is unassignable because it is the unregistered-address sentinel.
/// - The owner controls only the receipt of future protocol fees.
/// - Ownership transfers use OpenZeppelin's two-step process.
/// - Renouncing ownership is disabled so future fees cannot be permanently
///   stranded at address(0).
///
/// Registration economics:
/// - Total registration fee: 0.001 ETH
/// - Burned through DETH contract: 0.0004 ETH
/// - Credited to the current owner: 0.0006 ETH
///
/// Accrued fees remain claimable by the address to which they were originally
/// credited. Transferring ownership affects only future protocol fees.
///
/// If a name's counter space is exhausted (999,999 registrations of that
/// name) further registrations of that name permanently stop. Other names
/// remain registrable. Existing XHASHes remain valid and resolvable
/// indefinitely.
contract XHASH is EIP712, Ownable2Step, ReentrancyGuard {
    // -------------------------------------------------------------------------
    // Types
    // -------------------------------------------------------------------------

    /// @dev Permanent name and counter assigned to an address.
    /// `number == 0` means the address is not registered.
    struct Record {
        string name;
        uint64 number;
    }

    /// @dev Argument for `registerNameWithAuthorization` function (EIP-712 based).
    /// `validUntil` is a unix timestamp; the authorization is invalid after that time.
    struct RegisterNameAuth {
        address recipient;
        string name;
        uint256 validUntil;
    }

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    /// @dev Name hash and counter to associated address.
    /// The zero address means that pair is not registered.
    mapping(bytes32 nameKey => mapping(uint64 number => address target))
        private _addressOf;

    /// @dev Address to associated name and counter.
    mapping(address target => Record record) private _recordOf;

    /// @dev Next counter to assign for a name hash.
    /// A value of zero means the name has never been registered and the next
    /// counter is 1.
    mapping(bytes32 nameKey => uint64 nextNumber) private _nextNumberOf;

    /// @dev Pull-based protocol fees credited to current and former owners.
    mapping(address account => uint256 amount) private _pendingFees;

    /// @dev Tracks used authorization digests to prevent replay.
    mapping(bytes32 digest => bool used) private _usedAuthorizations;

    // EIP-712 struct type hash for `RegisterNameAuth`.
    bytes32 private constant _REGISTER_NAME_AUTH_TYPEHASH =
        keccak256("RegisterNameAuth(address recipient,string name,uint256 validUntil)");

    // -------------------------------------------------------------------------
    // Constants
    // -------------------------------------------------------------------------

    /// @notice Total ETH required for one registration.
    uint256 public constant REGISTRATION_FEE = 0.001 ether;

    /// @notice Portion of each registration fee burned through DETH.
    uint256 public constant BURN_AMOUNT = 0.0004 ether;

    /// @notice Portion of each registration fee credited to the owner.
    uint256 public constant OWNER_FEE = REGISTRATION_FEE - BURN_AMOUNT; // 0.0006 ETH

    /// @notice Minimum number of characters in a name.
    uint256 public constant MIN_NAME_LENGTH = 1;

    /// @notice Maximum number of characters in a name.
    uint256 public constant MAX_NAME_LENGTH = 20;

    /**
     * @notice Largest assignable counter (six decimal digits, unpadded).
     *
     * 999,999 registrations per name. Canonical identifiers are at most
     * 27 characters (`20`-char name + `#` + `999999`).
     */
    uint64 public constant MAX_NUMBER = 999_999;

    /// @notice DETH contract used to burn part of each registration fee.
    address public immutable DETH;

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    /// @notice Emitted whenever an XHASH is assigned.
    /// @param nameKey keccak256 of the name.
    /// @param target Address associated with the XHASH.
    /// @param registrar Address that paid for the registration.
    /// @param name Name component.
    /// @param number Sequential counter assigned for that name.
    event Registered(
        bytes32 indexed nameKey,
        address indexed target,
        address indexed registrar,
        string name,
        uint64 number
    );

    /// @notice Emitted when accumulated protocol fees are claimed.
    /// @param account Address whose accrued balance was claimed.
    /// @param recipient Address that received the ETH.
    /// @param amount Amount claimed.
    event FeesClaimed(
        address indexed account,
        address indexed recipient,
        uint256 amount
    );

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    /// @param initialOwner Initial owner and recipient of future protocol fees.
    /// @param deth Address of the DETH contract used for burns.
    constructor(
        address initialOwner,
        address deth
    ) EIP712("XHASH", "1") Ownable(initialOwner) {
        require(deth != address(0), "XHASH: zero deth");
        DETH = deth;
    }

    /// @notice Renouncing ownership is disabled.
    ///
    /// Ownership exists solely to receive future protocol fees. Setting the
    /// owner to `address(0)` would permanently strand those fees.
    function renounceOwnership() public pure override {
        revert("XHASH: renounce disabled");
    }

    // =========================================================================
    // State-modifying functions
    // =========================================================================

    /// @notice Assigns the next sequential XHASH for `name` to `msg.sender`.
    ///
    /// Only the caller may register, and only for itself. There is no
    /// sponsored registration for another address.
    ///
    /// The caller chooses `name`. The contract assigns the next unused
    /// counter for that name. The first registration of `alice` becomes
    /// `alice#1`. The next becomes `alice#2`. A single-character name such
    /// as `x` is valid and becomes `x#1`.
    ///
    /// Names must be 1–20 characters of `[a-z0-9-]`, must not start or end
    /// with `-`, and must not contain consecutive hyphens (`--`).
    ///
    /// Overpayment is accepted and refunded.
    ///
    /// Fee allocation:
    /// - 0.0004 ETH is burned through DETH and credited by DETH to `msg.sender`.
    /// - 0.0006 ETH is credited to the current XHASH owner.
    ///
    /// @param name Name to register.
    /// @return number Assigned counter for `name`.
    function register(
        string calldata name
    ) external payable nonReentrant returns (uint64 number) {
        return _register(msg.sender, name);
    }

    /// @notice Assigns the next sequential XHASH for `name` to an owned smart
    /// contract.
    ///
    /// Authorization is checked via `recipient.owner()` or, if that call
    /// fails, `recipient.getOwner()`. If `owner()` succeeds, its return value
    /// alone is used (including `address(0)`); `getOwner()` is not tried.
    ///
    /// @param recipient Smart-contract address that will receive the XHASH.
    /// @param name Name to register.
    /// @return number Assigned counter for `name`.
    function registerNameForOwnedContract(
        address recipient,
        string calldata name
    ) external payable nonReentrant returns (uint64 number) {
        require(recipient.code.length > 0, "XHASH: recipient not contract");
        require(_isOwnerOf(recipient, msg.sender), "XHASH: not authorized");

        return _register(recipient, name);
    }

    /// @notice Registers `name` for `recipient` when explicitly authorized via
    /// EIP-712 signature by `recipient`.
    ///
    /// This allows sponsorship: the caller pays, but the signed recipient
    /// receives the XHASH.
    ///
    /// Supports both EOA signatures and EIP-1271 contract-wallet signatures.
    ///
    /// @param registerNameAuth Authorization payload (recipient, name, validity).
    /// @param signature EIP-712 signature by recipient or EIP-1271 contract signature.
    /// @return number Assigned counter for `name`.
    function registerNameWithAuthorization(
        RegisterNameAuth calldata registerNameAuth,
        bytes calldata signature
    ) external payable nonReentrant returns (uint64 number) {
        require(registerNameAuth.recipient != address(0), "XHASH: zero recipient");
        require(block.timestamp <= registerNameAuth.validUntil, "XHASH: authorization expired");

        bytes32 digest = _hashTypedDataV4(
            _getRegisterNameAuthHash(registerNameAuth)
        );
        require(!_usedAuthorizations[digest], "XHASH: authorization already used");
        require(
            SignatureChecker.isValidSignatureNow(
                registerNameAuth.recipient,
                digest,
                signature
            ),
            "XHASH: bad authorization"
        );

        _usedAuthorizations[digest] = true;

        number = _assignName(registerNameAuth.recipient, registerNameAuth.name);
        _processETHPayment(REGISTRATION_FEE);
    }

    /// @notice Batch version of `registerNameWithAuthorization`.
    ///
    /// Entries where the recipient is already registered are skipped and not
    /// charged. All other validation/auth checks are enforced.
    ///
    /// @param registerNameAuths Array of authorization payloads.
    /// @param signatures Array of signatures matching `registerNameAuths`.
    /// @return successfulCount Number of successful registrations.
    function batchRegisterNameWithAuthorization(
        RegisterNameAuth[] calldata registerNameAuths,
        bytes[] calldata signatures
    ) external payable nonReentrant returns (uint256 successfulCount) {
        require(registerNameAuths.length == signatures.length, "XHASH: length mismatch");
        require(registerNameAuths.length > 0, "XHASH: empty array");

        uint256 successful = 0;
        for (uint256 i; i < registerNameAuths.length; ) {
            RegisterNameAuth calldata auth = registerNameAuths[i];

            require(auth.recipient != address(0), "XHASH: zero recipient");
            require(_isValidName(auth.name), "XHASH: invalid name");

            // Skip if recipient already has a name (griefing protection).
            if (_recordOf[auth.recipient].number > 0) {
                unchecked {
                    ++i;
                }
                continue;
            }

            bytes32 digest = _hashTypedDataV4(_getRegisterNameAuthHash(auth));

            // Skip if this authorization digest was already consumed.
            if (_usedAuthorizations[digest]) {
                unchecked {
                    ++i;
                }
                continue;
            }

            require(block.timestamp <= auth.validUntil, "XHASH: authorization expired");
            require(
                SignatureChecker.isValidSignatureNow(
                    auth.recipient,
                    digest,
                    signatures[i]
                ),
                "XHASH: bad authorization"
            );

            _usedAuthorizations[digest] = true;
            _assignName(auth.recipient, auth.name);
            unchecked {
                ++successful;
                ++i;
            }
        }

        if (successful > 0) {
            uint256 requiredAmount = REGISTRATION_FEE * successful;
            require(msg.value >= requiredAmount, "XHASH: insufficient payment");
            _processETHPayment(requiredAmount);
            return successful;
        }

        // If no registrations succeeded, refund all payment.
        if (msg.value > 0) {
            (bool ok, ) = msg.sender.call{value: msg.value}("");
            require(ok, "XHASH: refund failed");
        }
        return 0;
    }

    /// @dev Shared registration body used by self-registration and
    /// owned-contract registration.
    function _register(
        address target,
        string calldata name
    ) private returns (uint64 number) {
        require(msg.value >= REGISTRATION_FEE, "XHASH: insufficient payment");
        number = _assignName(target, name);
        _processETHPayment(REGISTRATION_FEE);
    }

    /// @dev Assigns the next counter of `name` to `target` and emits
    /// `Registered`.
    function _assignName(
        address target,
        string calldata name
    ) private returns (uint64 number) {
        require(_recordOf[target].number == 0, "XHASH: address already registered");
        require(_isValidName(name), "XHASH: invalid name");

        bytes32 nameKey = keccak256(bytes(name));
        number = _nextNumberOf[nameKey];
        if (number == 0) {
            number = 1;
        }

        require(number <= MAX_NUMBER, "XHASH: number space exhausted");

        _addressOf[nameKey][number] = target;
        _recordOf[target] = Record({name: name, number: number});

        unchecked {
            _nextNumberOf[nameKey] = number + 1;
        }

        emit Registered(nameKey, target, msg.sender, name, number);
    }

    /// @notice Claims all fees accrued to `msg.sender` and sends them to
    /// `recipient`.
    ///
    /// Ownership transfers do not migrate already-accrued balances.
    ///
    /// @param recipient Address that will receive the claimed ETH.
    function claimFees(address recipient) external nonReentrant {
        require(recipient != address(0), "XHASH: zero recipient");

        _claimFees(recipient);
    }

    /// @notice Claims all fees accrued to `msg.sender`.
    function claimFeesToSelf() external nonReentrant {
        _claimFees(msg.sender);
    }

    // =========================================================================
    // Registry views
    // =========================================================================

    /// @notice Returns the address associated with a name and counter.
    ///
    /// Returns `address(0)` when there is no registration for that pair.
    /// That includes invalid names, counter zero, and values outside the
    /// valid range, which are never assigned. `address(0)` itself is
    /// unassignable, so this return value is never a real mapping.
    ///
    /// @param name Name component.
    /// @param number Counter component.
    /// @return target Permanently associated address, or address(0).
    function addressOf(
        string calldata name,
        uint64 number
    ) external view returns (address target) {
        if (!_isValidName(name)) {
            return address(0);
        }

        return _addressOf[keccak256(bytes(name))][number];
    }

    /// @notice Returns the address associated with a canonical XHASH string.
    ///
    /// Returns `address(0)` when the string is malformed or unregistered.
    ///
    /// @param xhash Canonical identifier such as `alice#1`.
    /// @return target Permanently associated address, or address(0).
    function resolve(
        string calldata xhash
    ) external view returns (address target) {
        (
            bytes memory nameBytes,
            uint64 number,
            bool valid
        ) = _tryParse(xhash);

        if (!valid) {
            return address(0);
        }

        return _addressOf[keccak256(nameBytes)][number];
    }

    /// @notice Returns the name assigned to an address.
    ///
    /// Returns an empty string if the address is not registered.
    ///
    /// @param target Address to look up.
    /// @return name Assigned name, or an empty string.
    function nameOf(
        address target
    ) external view returns (string memory name) {
        return _recordOf[target].name;
    }

    /// @notice Returns the counter assigned to an address.
    ///
    /// Returns zero if the address is not registered.
    ///
    /// @param target Address to look up.
    /// @return number Assigned counter, or zero.
    function numberOf(
        address target
    ) external view returns (uint64 number) {
        return _recordOf[target].number;
    }

    /// @notice Returns the name and counter assigned to an address.
    ///
    /// Returns `("", 0)` if the address is not registered.
    ///
    /// @param target Address to look up.
    /// @return name Assigned name, or an empty string.
    /// @return number Assigned counter, or zero.
    function recordOf(
        address target
    ) external view returns (string memory name, uint64 number) {
        Record storage record = _recordOf[target];
        return (record.name, record.number);
    }

    /// @notice Returns whether an address has a registered XHASH.
    ///
    /// The zero address always returns false as it's unassignable.
    ///
    /// @param target Address to check.
    /// @return registered True if the address has an XHASH.
    function isRegistered(
        address target
    ) external view returns (bool registered) {
        return _recordOf[target].number != 0;
    }

    /// @notice Returns the next counter that would be assigned to `name`.
    ///
    /// Returns 1 if the name has never been registered.
    ///
    /// After the final counter is assigned, this becomes MAX_NUMBER + 1,
    /// which represents permanent exhaustion for that name.
    ///
    /// @param name Name to look up.
    /// @return number Next counter for `name`.
    function nextNumberOf(
        string calldata name
    ) external view returns (uint64 number) {
        require(_isValidName(name), "XHASH: invalid name");

        number = _nextNumberOf[keccak256(bytes(name))];

        if (number == 0) {
            return 1;
        }
    }

    /// @notice Returns whether additional registrations of `name` are possible.
    ///
    /// @param name Name to check.
    function registrationOpen(
        string calldata name
    ) external view returns (bool) {
        if (!_isValidName(name)) {
            return false;
        }

        uint64 number = _nextNumberOf[keccak256(bytes(name))];

        if (number == 0) {
            return true;
        }

        return number <= MAX_NUMBER;
    }

    /// @notice Returns the protocol fees claimable by `account`.
    ///
    /// @param account Address whose pending balance should be returned.
    /// @return amount Pending ETH amount.
    function getPendingFees(
        address account
    ) external view returns (uint256 amount) {
        return _pendingFees[account];
    }

    /// @notice Returns whether a `RegisterNameAuth` authorization is currently
    /// usable: cryptographically valid, unused, and not expired.
    ///
    /// @param registerNameAuth Authorization payload to check.
    /// @param signature Signature to validate.
    /// @return valid True if currently usable, false otherwise.
    function isValidSignature(
        RegisterNameAuth calldata registerNameAuth,
        bytes calldata signature
    ) external view returns (bool valid) {
        if (registerNameAuth.recipient == address(0)) {
            return false;
        }
        if (block.timestamp > registerNameAuth.validUntil) {
            return false;
        }

        bytes32 digest = _hashTypedDataV4(
            _getRegisterNameAuthHash(registerNameAuth)
        );
        if (_usedAuthorizations[digest]) {
            return false;
        }

        return SignatureChecker.isValidSignatureNow(
            registerNameAuth.recipient,
            digest,
            signature
        );
    }

    // =========================================================================
    // XHASH formatting
    // =========================================================================

    /// @notice Returns the canonical XHASH for a registered address.
    ///
    /// Example:
    ///
    ///     alice#1
    ///
    /// @param target Registered address.
    /// @return xhash Canonical identifier `name#number`.
    function xhashOf(
        address target
    ) external view returns (string memory xhash) {
        Record storage record = _recordOf[target];

        require(record.number != 0, "XHASH: address not registered");

        return _format(bytes(record.name), record.number);
    }

    /// @notice Formats a name and counter as a canonical XHASH.
    ///
    /// Example:
    ///
    ///     format("alice", 1) == "alice#1"
    ///     format("alice-bob", 2) == "alice-bob#2"
    ///     format("x", 2) == "x#2"
    ///
    /// Formatting does not require the pair to have been assigned.
    /// This permits deterministic testing and precomputation.
    ///
    /// Invalid names, counter zero, and values above MAX_NUMBER revert.
    ///
    /// @param name Name component.
    /// @param number Counter component.
    /// @return xhash Canonical identifier `name#number`.
    function format(
        string calldata name,
        uint64 number
    ) public pure returns (string memory xhash) {
        require(_isValidName(name), "XHASH: invalid name");
        _validateNumber(number);

        return _format(bytes(name), number);
    }

    /// @notice Splits a canonical XHASH into its name and counter.
    ///
    /// The input must contain exactly one `#`, with a valid name on the
    /// left and a valid unpadded decimal counter on the right.
    ///
    /// Examples:
    /// - `parse("alice#1")` returns `("alice", 1)`
    /// - `parse("x#2")` returns `("x", 2)`
    /// - `parse("alice-bob#1")` returns `("alice-bob", 1)`
    ///
    /// @param xhash Canonical identifier such as `alice#1`.
    /// @return name Name component.
    /// @return number Counter component.
    function parse(
        string calldata xhash
    ) external pure returns (string memory name, uint64 number) {
        (bytes memory nameBytes, uint64 parsedNumber, bool valid) = _tryParse(
            xhash
        );

        require(valid, "XHASH: invalid xhash");

        return (string(nameBytes), parsedNumber);
    }

    /// @notice Returns whether `name` is valid.
    ///
    /// @param name Name to check.
    /// @return valid True if the name can be registered.
    function isValidName(
        string calldata name
    ) external pure returns (bool valid) {
        return _isValidName(name);
    }

    /// @notice Returns the keccak256 hash of a name.
    ///
    /// Reverts if the name is invalid.
    ///
    /// @param name Name to hash.
    /// @return nameKey keccak256 of the name.
    function nameKeyOf(
        string calldata name
    ) external pure returns (bytes32 nameKey) {
        require(_isValidName(name), "XHASH: invalid name");

        return keccak256(bytes(name));
    }

    // =========================================================================
    // Internal payment functions
    // =========================================================================

    /// @dev Burns part of the registration fee, credits the protocol fee,
    /// and refunds any excess payment.
    function _processETHPayment(uint256 requiredAmount) private {
        uint256 burnAmount = (requiredAmount * BURN_AMOUNT) / REGISTRATION_FEE;
        uint256 ownerFee = requiredAmount - burnAmount;

        // DETH credits the caller that funded the registration.
        IDETH(DETH).burn{value: burnAmount}(msg.sender);

        /*
         * Credit the owner at registration time. A later ownership transfer
         * does not migrate this already-accrued balance.
         */
        _pendingFees[owner()] += ownerFee;

        uint256 excess = msg.value - requiredAmount;

        if (excess > 0) {
            (bool success, ) = msg.sender.call{value: excess}("");
            require(success, "XHASH: refund failed");
        }
    }

    /// @dev Claims all fees accrued to msg.sender.
    function _claimFees(address recipient) private {
        uint256 amount = _pendingFees[msg.sender];

        require(amount > 0, "XHASH: no fees to claim");

        _pendingFees[msg.sender] = 0;

        (bool success, ) = recipient.call{value: amount}("");
        require(success, "XHASH: fee transfer failed");

        emit FeesClaimed(msg.sender, recipient, amount);
    }

    // =========================================================================
    // Internal formatting and validation functions
    // =========================================================================

    /// @dev Rejects zero and values above MAX_NUMBER.
    function _validateNumber(uint64 number) private pure {
        require(
            number > 0 && number <= MAX_NUMBER,
            "XHASH: invalid number"
        );
    }

    /// @dev Validates a name using the same charset and hyphen rules as XNS.
    ///
    /// A valid name:
    /// - has length between MIN_NAME_LENGTH and MAX_NAME_LENGTH inclusive;
    /// - contains only `[a-z0-9-]`;
    /// - does not start or end with `-`;
    /// - does not contain consecutive hyphens (`--`).
    function _isValidName(string memory name) private pure returns (bool) {
        bytes memory raw = bytes(name);
        uint256 length = raw.length;

        if (length < MIN_NAME_LENGTH || length > MAX_NAME_LENGTH) {
            return false;
        }

        for (uint256 i; i < length; ) {
            bytes1 character = raw[i];
            bool isLowercaseLetter = character >= 0x61 && character <= 0x7A;
            bool isDigit = character >= 0x30 && character <= 0x39;
            bool isHyphen = character == 0x2D;

            if (!isLowercaseLetter && !isDigit && !isHyphen) {
                return false;
            }

            if (isHyphen && i > 0 && raw[i - 1] == 0x2D) {
                return false;
            }

            unchecked {
                ++i;
            }
        }

        if (raw[0] == 0x2D || raw[length - 1] == 0x2D) {
            return false;
        }

        return true;
    }

    /// @dev Returns whether `caller` controls `target` via `owner()` or
    /// `getOwner()`.
    ///
    /// If `owner()` succeeds, its return value is authoritative (including
    /// `address(0)`). `getOwner()` is only tried when `owner()` reverts or is
    /// absent.
    function _isOwnerOf(address target, address caller) private view returns (bool) {
        try IOwnableContract(target).owner() returns (address contractOwner) {
            return contractOwner == caller;
        } catch {}

        try IGetOwnerContract(target).getOwner() returns (address contractOwner) {
            return contractOwner == caller;
        } catch {}

        return false;
    }

    /// @dev Helper function to return hash of `RegisterNameAuth` details.
    function _getRegisterNameAuthHash(
        RegisterNameAuth calldata registerNameAuth
    ) private pure returns (bytes32 registerNameAuthHash) {
        registerNameAuthHash = keccak256(
            abi.encode(
                _REGISTER_NAME_AUTH_TYPEHASH,
                registerNameAuth.recipient,
                keccak256(bytes(registerNameAuth.name)),
                registerNameAuth.validUntil
            )
        );
    }

    /// @dev Formats an already-validated name and a validated counter.
    function _format(
        bytes memory nameBytes,
        uint64 number
    ) private pure returns (string memory xhash) {
        bytes memory digits = _encodeNumber(number);
        uint256 nameLength = nameBytes.length;
        uint256 digitLength = digits.length;

        bytes memory result = new bytes(nameLength + 1 + digitLength);

        for (uint256 i; i < nameLength; ) {
            result[i] = nameBytes[i];

            unchecked {
                ++i;
            }
        }

        result[nameLength] = 0x23; // '#'

        for (uint256 i; i < digitLength; ) {
            result[nameLength + 1 + i] = digits[i];

            unchecked {
                ++i;
            }
        }

        return string(result);
    }

    /// @dev Encodes a counter as unpadded ASCII decimal digits.
    ///
    /// For example, `1` becomes `"1"` and `10` becomes `"10"`.
    ///
    /// The function fills the output from right to left. In each iteration:
    ///
    /// 1. `remaining % 10` extracts the rightmost decimal digit.
    /// 2. Adding 48 converts that digit into its ASCII character.
    /// 3. `remaining /= 10` removes the processed rightmost digit.
    ///
    /// @param number Numeric counter. Must be greater than zero.
    /// @return encoded Unpadded ASCII decimal digits.
    function _encodeNumber(
        uint64 number
    ) private pure returns (bytes memory encoded) {
        uint256 digitCount = 1;
        uint256 remaining = number;

        while (remaining > 9) {
            remaining /= 10;

            unchecked {
                ++digitCount;
            }
        }

        encoded = new bytes(digitCount);
        remaining = number;

        for (uint256 i = digitCount; i != 0; ) {
            unchecked {
                --i;
            }

            encoded[i] = bytes1(uint8(48 + (remaining % 10)));
            remaining /= 10;
        }
    }

    /// @dev Splits `name#number` into a name and a counter.
    ///
    /// Returns `valid == false` when:
    /// - there is not exactly one `#`;
    /// - the name is invalid;
    /// - the counter is not a valid unpadded decimal in `(0, MAX_NUMBER]`.
    function _tryParse(
        string memory xhash
    )
        private
        pure
        returns (bytes memory nameBytes, uint64 number, bool valid)
    {
        bytes memory raw = bytes(xhash);
        uint256 length = raw.length;

        uint256 separatorIndex = type(uint256).max;

        for (uint256 i; i < length; ) {
            if (raw[i] == 0x23) {
                if (separatorIndex != type(uint256).max) {
                    return ("", 0, false);
                }

                separatorIndex = i;
            }

            unchecked {
                ++i;
            }
        }

        if (
            separatorIndex == type(uint256).max ||
            separatorIndex == 0 ||
            separatorIndex == length - 1
        ) {
            return ("", 0, false);
        }

        nameBytes = new bytes(separatorIndex);

        for (uint256 i; i < separatorIndex; ) {
            nameBytes[i] = raw[i];

            unchecked {
                ++i;
            }
        }

        if (!_isValidName(string(nameBytes))) {
            return ("", 0, false);
        }

        uint256 digitStart = separatorIndex + 1;
        uint256 digitLength = length - digitStart;

        if (digitLength > 1 && raw[digitStart] == 0x30) {
            return ("", 0, false);
        }

        uint256 parsed;

        for (uint256 i = digitStart; i < length; ) {
            uint8 character = uint8(raw[i]);

            if (character < 48 || character > 57) {
                return ("", 0, false);
            }

            parsed = parsed * 10 + (character - 48);

            if (parsed > MAX_NUMBER) {
                return ("", 0, false);
            }

            unchecked {
                ++i;
            }
        }

        if (parsed == 0) {
            return ("", 0, false);
        }

        return (nameBytes, uint64(parsed), true);
    }
}
