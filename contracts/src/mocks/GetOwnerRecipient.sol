// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract GetOwnerRecipient {
    address private immutable _owner;

    constructor(address owner_) {
        _owner = owner_;
    }

    function getOwner() external view returns (address) {
        return _owner;
    }
}
