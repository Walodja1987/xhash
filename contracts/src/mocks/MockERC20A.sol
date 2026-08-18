// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IXHASH} from "../interfaces/IXHASH.sol";

/// @title MockERC20A
/// @notice Mock ERC20 that demonstrates registering an XHASH for the token
/// contract inside the constructor.
contract MockERC20A is ERC20 {
    /// @notice Constructor that optionally registers an XHASH for this contract.
    /// @param _name Token name.
    /// @param _symbol Token symbol.
    /// @param _xhash The XHASH contract address.
    /// @param _initialSupply Initial token supply.
    /// @param registerNow If true, registers `address(this)` during construction.
    /// @param xhashName Name to register if `registerNow` is true.
    constructor(
        string memory _name,
        string memory _symbol,
        address _xhash,
        uint256 _initialSupply,
        bool registerNow,
        string memory xhashName
    ) ERC20(_name, _symbol) payable {
        _mint(msg.sender, _initialSupply);

        if (registerNow) {
            IXHASH(_xhash).register{value: msg.value}(address(this), xhashName);
        }
    }

    /// @notice Accept ETH refunds from XHASH on overpayment.
    receive() external payable {}
}
