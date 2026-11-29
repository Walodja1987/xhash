// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

contract OwnerZeroGetOwnerRecipient {
    address private immutable _owner;

    constructor(address owner_) {
        _owner = owner_;
    }

    function owner() external pure returns (address) {
        return address(0);
    }

    function getOwner() external view returns (address) {
        return _owner;
    }
}
