/**
 * Script to look up the next counter that would be assigned to a name
 *
 * USAGE:
 * `npx hardhat run scripts/examples/nextNumberOf.ts --network <network_name>`
 */

import hre from "hardhat";
import { XHASH_ADDRESS } from "../../constants/addresses";

const RESET = "\x1b[0m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";

/*//////////////////////////////////////////////////////////////
                            USER INPUTS
//////////////////////////////////////////////////////////////*/

const name = "alice";

async function main() {
  const networkName = hre.network.name;
  const contractAddress = XHASH_ADDRESS[networkName];
  if (!contractAddress) {
    throw new Error(
      `XHASH contract address not set for network: ${networkName}. Please add address to constants/addresses.ts`,
    );
  }

  const xhash = await hre.ethers.getContractAt("XHASH", contractAddress);
  const nextNumber = await xhash.nextNumberOf(name);

  console.log(`\nNetwork: ${GREEN}${networkName}${RESET}`);
  console.log(`XHASH contract: ${GREEN}${contractAddress}${RESET}`);
  console.log(`Name: ${GREEN}${name}${RESET}`);
  console.log(`nextNumberOf: ${GREEN}${nextNumber}${RESET}\n`);
}

main().catch((error: unknown) => {
  console.error(
    RED + (error instanceof Error ? error.message : String(error)) + RESET,
  );
  process.exitCode = 1;
});
