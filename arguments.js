// JavaScript module that exports the constructor as an argument list
// Required by the Hardhat plugin `hardhat-etherscan`
// See also here: https://hardhat.org/plugins/nomiclabs-hardhat-etherscan.html#complex-arguments
//
// XHASH constructor: [initialOwner, deth]
module.exports = [
  "0xEd5356Cf46b7cFfbA4ae0bF804E5C810e60e00CC", // initialOwner
  "0xE46861C9f28c46F27949fb471986d59B256500a7", // deth (ethMain)
];
