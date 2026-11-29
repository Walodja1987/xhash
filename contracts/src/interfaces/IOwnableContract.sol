// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

/// @notice Minimal interface for contracts exposing `owner()`.
interface IOwnableContract {
    function owner() external view returns (address);
}
