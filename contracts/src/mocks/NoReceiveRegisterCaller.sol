// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IXHASH} from "../interfaces/IXHASH.sol";

/// @title NoReceiveRegisterCaller
/// @notice Calls `XHASH.register` but cannot accept ETH, used to test refund failures.
contract NoReceiveRegisterCaller {
    function register(
        address xhash,
        address target,
        string calldata name
    ) external payable {
        IXHASH(xhash).register{value: msg.value}(target, name);
    }
}
