// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract OwnerRevertsRecipient {
    address private immutable _owner;

    constructor(address owner_) {
        _owner = owner_;
    }

    function owner() external pure returns (address) {
        revert("owner unavailable");
    }

    function getOwner() external view returns (address) {
        return _owner;
    }
}
