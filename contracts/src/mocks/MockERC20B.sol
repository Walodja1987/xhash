// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IXHASH} from "../interfaces/IXHASH.sol";

/// @title MockERC20B
/// @notice Mock ERC20 that demonstrates registering an XHASH for the token
/// contract via a separate `register` function after deployment.
contract MockERC20B is ERC20 {
    IXHASH public immutable xhash;
    string public nameToRegister;

    /// @param _name Token name.
    /// @param _symbol Token symbol.
    /// @param _xhash The XHASH contract address.
    /// @param _initialSupply Initial token supply.
    /// @param _nameToRegister Name to register when `register` is called.
    constructor(
        string memory _name,
        string memory _symbol,
        address _xhash,
        uint256 _initialSupply,
        string memory _nameToRegister
    ) ERC20(_name, _symbol) {
        xhash = IXHASH(_xhash);
        nameToRegister = _nameToRegister;
        _mint(msg.sender, _initialSupply);
    }

    /// @notice Registers an XHASH for this contract.
    /// @dev Excess payment is refunded by XHASH to this contract.
    function register() external payable {
        xhash.register{value: msg.value}(address(this), nameToRegister);
    }

    /// @notice Accept ETH refunds from XHASH on overpayment.
    receive() external payable {}
}
