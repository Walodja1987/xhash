/**
 * Script to look up the canonical XHASH string for an address
 *
 * USAGE:
 * `npx hardhat run scripts/examples/xhashOf.ts --network <network_name>`
 */

import hre from "hardhat";
import { XHASH_ADDRESS } from "../../constants/addresses";

const RESET = "\x1b[0m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";

/*//////////////////////////////////////////////////////////////
                            USER INPUTS
//////////////////////////////////////////////////////////////*/

// Address to look up (null = use signer)
const targetAddress: string | null = null;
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
  const target = targetAddress ?? signers[signerIndex].address;

  console.log(`\nNetwork: ${GREEN}${networkName}${RESET}`);
  console.log(`XHASH contract: ${GREEN}${contractAddress}${RESET}`);
  console.log(`Address: ${GREEN}${target}${RESET}`);

  const identifier = await xhash.xhashOf(target);
  const name = await xhash.nameOf(target);
  const number = await xhash.numberOf(target);

  console.log(`Name: ${GREEN}${name}${RESET}`);
  console.log(`Number: ${GREEN}${number}${RESET}`);
  console.log(`XHASH: ${GREEN}${identifier}${RESET}\n`);
}

main().catch((error: unknown) => {
  console.error(
    RED + (error instanceof Error ? error.message : String(error)) + RESET,
  );
  process.exitCode = 1;
});
