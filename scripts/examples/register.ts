/**
 * Script to register an XHASH for a target address
 *
 * USAGE:
 * `npx hardhat run scripts/examples/register.ts --network <network_name>`
 *
 * EXAMPLE:
 * `npx hardhat run scripts/examples/register.ts --network sepolia`
 *
 * REQUIRED SETUP:
 * 1. Network Independent Setup:
 *    - MNEMONIC:          `npx hardhat vars set MNEMONIC`
 *    - ETHERSCAN_API_KEY: `npx hardhat vars set ETHERSCAN_API_KEY`
 * 2. Network Specific Setup:
 *    - ETH_SEPOLIA_TESTNET_URL: `npx hardhat vars set ETH_SEPOLIA_TESTNET_URL`
 */

import hre from "hardhat";
import { formatEther } from "ethers";
import { XHASH_ADDRESS } from "../../constants/addresses";

const RESET = "\x1b[0m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";

/*//////////////////////////////////////////////////////////////
                            USER INPUTS
//////////////////////////////////////////////////////////////*/

// Name to register (counter is assigned automatically)
const name = "alice";

// Target address to register (null = register the signer)
const targetAddress: string | null = null;

// Signer index that pays the registration fee
const signerIndex = 0;

async function main() {
  const networkName = hre.network.name;
  const contractAddress = XHASH_ADDRESS[networkName];
  if (!contractAddress) {
    throw new Error(
      `XHASH contract address not set for network: ${networkName}. Please add address to constants/addresses.ts`,
    );
  }

  const xhash = await hre.ethers.getContractAt("XHASH", contractAddress);
  const signers = await hre.ethers.getSigners();
  const signer = signers[signerIndex];
  const target = targetAddress ?? signer.address;

  if (!hre.ethers.isAddress(target) || target === hre.ethers.ZeroAddress) {
    throw new Error(`Invalid target address: ${target}`);
  }

  const fee = await xhash.REGISTRATION_FEE();

  console.log(`\nNetwork: ${GREEN}${networkName}${RESET}`);
  console.log(`XHASH contract: ${GREEN}${contractAddress}${RESET}`);
  console.log(`Registrar: ${GREEN}${signer.address}${RESET}`);
  console.log(`Target: ${GREEN}${target}${RESET}`);
  console.log(`Name: ${GREEN}${name}${RESET}`);
  console.log(`Fee: ${GREEN}${formatEther(fee)} ETH${RESET}\n`);

  if (await xhash.isRegistered(target)) {
    const identifier = await xhash.xhashOf(target);
    console.log(`Target is already registered as ${identifier}\n`);
    return;
  }

  console.log("Registering...\n");
  const tx = await xhash.connect(signer).register(target, name, { value: fee });
  console.log(`Transaction hash: ${GREEN}${tx.hash}${RESET}\n`);
  await tx.wait();

  const identifier = await xhash.xhashOf(target);

  console.log(`${GREEN}✓ Registered successfully!${RESET}\n`);
  console.log(`XHASH: ${GREEN}${identifier}${RESET}\n`);
}

main().catch((error: unknown) => {
  console.error(
    RED + (error instanceof Error ? error.message : String(error)) + RESET,
  );
  process.exitCode = 1;
});
