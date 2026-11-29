/**
 * Deploy XHASH Contract
 *
 * DEPLOYMENT COMMAND (using Sepolia as an example):
 * `npx hardhat run scripts/deploy/deployXHASH.ts --network sepolia`
 *
 * REQUIRED SETUP:
 * Before first deployment, set these environment variables using hardhat-vars:
 *
 * 1. Network Independent Setup:
 *    - MNEMONIC:          `npx hardhat vars set MNEMONIC`
 *    - ETHERSCAN_API_KEY: `npx hardhat vars set ETHERSCAN_API_KEY`
 *
 * 2. Network Specific Setup:
 *    - ETH_SEPOLIA_TESTNET_URL: `npx hardhat vars set ETH_SEPOLIA_TESTNET_URL`
 *
 * Note: Variable names must match those in hardhat.config.ts
 */

import hre, { HardhatRuntimeEnvironment } from "hardhat";
import { DETH_ADDRESS } from "../../constants/addresses";

// Colour codes for terminal prints
const RESET = "\x1b[0m";
const GREEN = "\x1b[32m";

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/*//////////////////////////////////////////////////////////////
                            USER INPUTS
//////////////////////////////////////////////////////////////*/

// XHASH contract owner address (recipient of future protocol fees)
// Set to null to use the deployer address as the owner
const xhashOwnerAddress: string | null =
  "0x9AdEFeb576dcF52F5220709c1B267d89d5208D78"; //"0xEd5356Cf46b7cFfbA4ae0bF804E5C810e60e00CC";
// Example: const xhashOwnerAddress: string | null = null; // use deployer address as the owner

export default async function main(hre: HardhatRuntimeEnvironment) {
  console.log("Starting deployment of XHASH...\n");

  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  console.log(
    "Account balance:",
    hre.ethers.formatEther(
      await hre.ethers.provider.getBalance(deployer.address),
    ),
    "ETH\n",
  );

  const ownerAddress = xhashOwnerAddress || deployer.address;

  if (xhashOwnerAddress && !hre.ethers.isAddress(xhashOwnerAddress)) {
    throw new Error(
      `Invalid xhashOwnerAddress: ${xhashOwnerAddress}. Please provide a valid Ethereum address.`,
    );
  }

  console.log(
    `XHASH contract owner will be: ${GREEN}${ownerAddress}${RESET}${
      xhashOwnerAddress ? " (from user input)" : " (deployer address)"
    }\n`,
  );

  const dethAddress = DETH_ADDRESS[hre.network.name];
  if (!dethAddress || !hre.ethers.isAddress(dethAddress)) {
    throw new Error(
      `DETH address not set or invalid for network: ${hre.network.name}. Please update constants/addresses.ts`,
    );
  }

  console.log(`DETH contract address: ${GREEN}${dethAddress}${RESET}\n`);

  const XHASH = await hre.ethers.getContractFactory("XHASH");
  const xhash = await XHASH.deploy(ownerAddress, dethAddress);
  await xhash.waitForDeployment();

  const contractAddress = await xhash.getAddress();
  console.log("XHASH deployed to: " + `${GREEN}${contractAddress}${RESET}\n`);

  console.log(
    "Waiting 30 seconds before beginning the contract verification to allow the block explorer to index the contract...\n",
  );
  await delay(30000);

  await hre.run("verify:verify", {
    address: contractAddress,
    constructorArguments: [ownerAddress, dethAddress],
  });

  console.log("\nDeployment and verification completed successfully!");
  console.log(
    `Remember to add the address to constants/addresses.ts under network "${hre.network.name}".`,
  );
}

main(hre)
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
