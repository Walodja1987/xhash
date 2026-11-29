// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Minimal interface for contracts exposing `getOwner()`.
interface IGetOwnerContract {
    function getOwner() external view returns (address);
}
