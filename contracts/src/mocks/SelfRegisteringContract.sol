// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IXHASH} from "../interfaces/IXHASH.sol";

/// @title SelfRegisteringContract
/// @notice Mock contract that can register an XHASH for itself via `register`.
contract SelfRegisteringContract {
    IXHASH public xhash;
    string public name;

    /// @notice Constructor that optionally registers an XHASH for this contract.
    /// @param _xhash The XHASH contract address.
    /// @param _name Name to register.
    /// @param registerNow If true, registers `address(this)` during construction.
    constructor(address _xhash, string memory _name, bool registerNow) payable {
        xhash = IXHASH(_xhash);
        name = _name;

        if (registerNow) {
            xhash.register{value: msg.value}(address(this), _name);
        }
    }

    /// @notice Registers an XHASH for this contract after deployment.
    function register() external payable {
        xhash.register{value: msg.value}(address(this), name);
    }

    /// @notice Accept ETH refunds from XHASH on overpayment.
    receive() external payable {}
}
