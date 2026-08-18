/**
 * Script to look up the name and counter assigned to an address
 *
 * USAGE:
 * `npx hardhat run scripts/examples/numberOf.ts --network <network_name>`
 */

import hre from "hardhat";
import { XHASH_ADDRESS } from "../../constants/addresses";

const RESET = "\x1b[0m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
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
  const record = await xhash.recordOf(target);

  console.log(`\nNetwork: ${GREEN}${networkName}${RESET}`);
  console.log(`XHASH contract: ${GREEN}${contractAddress}${RESET}`);
  console.log(`Address: ${GREEN}${target}${RESET}`);

  if (record.number === 0n) {
    console.log(`Record: ${YELLOW}unregistered${RESET}\n`);
  } else {
    console.log(`Name: ${GREEN}${record.name}${RESET}`);
    console.log(`Number: ${GREEN}${record.number}${RESET}\n`);
  }
}

main().catch((error: unknown) => {
  console.error(
    RED + (error instanceof Error ? error.message : String(error)) + RESET,
  );
  process.exitCode = 1;
});
