// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/// @notice Minimal ERC-1271 wallet mock that validates signatures from an EOA owner.
contract ContractSignatureWallet {
    address private immutable _owner;
    bytes4 private constant MAGIC_VALUE = 0x1626ba7e;

    constructor(address owner_) {
        _owner = owner_;
    }

    function owner() external view returns (address) {
        return _owner;
    }

    function isValidSignature(
        bytes32 hash,
        bytes memory signature
    ) external view returns (bytes4) {
        if (ECDSA.recover(hash, signature) == _owner) {
            return MAGIC_VALUE;
        }
        return 0xffffffff;
    }
}
