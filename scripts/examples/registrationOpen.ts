/**
 * Script to check whether registrations of a name are still open
 *
 * USAGE:
 * `npx hardhat run scripts/examples/registrationOpen.ts --network <network_name>`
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
  const open = await xhash.registrationOpen(name);
  const nextNumber = await xhash.nextNumberOf(name);
  const maxNumber = await xhash.MAX_NUMBER();

  console.log(`\nNetwork: ${GREEN}${networkName}${RESET}`);
  console.log(`XHASH contract: ${GREEN}${contractAddress}${RESET}`);
  console.log(`Name: ${GREEN}${name}${RESET}`);
  console.log(`nextNumberOf: ${GREEN}${nextNumber}${RESET}`);
  console.log(`MAX_NUMBER: ${GREEN}${maxNumber}${RESET}`);
  console.log(
    `registrationOpen: ${open ? GREEN + "true" : YELLOW + "false"}${RESET}\n`,
  );
}

main().catch((error: unknown) => {
  console.error(
    RED + (error instanceof Error ? error.message : String(error)) + RESET,
  );
  process.exitCode = 1;
});
