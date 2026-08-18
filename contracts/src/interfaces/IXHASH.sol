// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface IXHASH {
    event Registered(
        bytes32 indexed nameKey,
        address indexed target,
        address indexed registrar,
        string name,
        uint64 number
    );
    event FeesClaimed(
        address indexed account,
        address indexed recipient,
        uint256 amount
    );

    function register(
        address target,
        string calldata name
    ) external payable returns (uint64 number);
    function claimFees(address recipient) external;
    function claimFeesToSelf() external;

    function addressOf(
        string calldata name,
        uint64 number
    ) external view returns (address target);
    function resolve(string calldata xhash) external view returns (address target);
    function nameOf(address target) external view returns (string memory name);
    function numberOf(address target) external view returns (uint64 number);
    function recordOf(
        address target
    ) external view returns (string memory name, uint64 number);
    function isRegistered(address target) external view returns (bool registered);
    function nextNumberOf(string calldata name) external view returns (uint64 number);
    function registrationOpen(string calldata name) external view returns (bool);
    function getPendingFees(address account) external view returns (uint256 amount);

    function xhashOf(address target) external view returns (string memory xhash);
    function format(
        string calldata name,
        uint64 number
    ) external pure returns (string memory xhash);
    function parse(
        string calldata xhash
    ) external pure returns (string memory name, uint64 number);
    function isValidName(string calldata name) external pure returns (bool valid);
    function nameKeyOf(string calldata name) external pure returns (bytes32 nameKey);

    // OpenZeppelin Ownable2Step functions (inherited, not declared in interface):
    // function transferOwnership(address newOwner) external;
    // function acceptOwnership() external;
    // function owner() external view returns (address);
    // function pendingOwner() external view returns (address);
    // function renounceOwnership() external; // overridden to always revert
}
