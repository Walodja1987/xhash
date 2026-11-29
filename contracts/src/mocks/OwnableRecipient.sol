// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract OwnableRecipient {
    address private immutable _owner;

    constructor(address owner_) {
        _owner = owner_;
    }

    function owner() external view returns (address) {
        return _owner;
    }
}
