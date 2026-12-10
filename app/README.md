# XHASH app

Single-file dapp (`index.html`) for registering and looking up XHASH names (`name#number`) on Ethereum mainnet and Sepolia. No build step: ethers 6.13.5 is loaded from jsDelivr and WalletConnect is imported from esm.sh on demand.

## Run

```bash
cd app
npm run serve
```

This runs `npx --yes serve .` and serves `index.html` locally (usually http://localhost:3000). Any static file server works; wallets need `http://localhost` or `https`, not `file://`.

## Contract addresses

`XHASH_ADDRESS` in `index.html` maps chain IDs to deployments:

```js
const XHASH_ADDRESS = {
  1: "0x35a8600AC6E2384e4E980692F41F64DD5381831b",        // Ethereum mainnet
  11155111: "0x648E4F05aF2b7eB85109A8dc8AE81D8E006457D8", // Sepolia
};
```

If an address is missing for a chain, the app shows "XHASH not deployed on this network yet".

## Minify

```bash
cd app
npm run minify
```

Writes `index.min.html` next to `index.html` (uses `npx html-minifier-terser`). Pass `--in` / `--out` to override paths. Upload the minified file if you want a smaller deploy.
