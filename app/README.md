# XHASH app

Single-file dapp (`index.html`) for registering and looking up XHASH names (`name#number`) on Ethereum mainnet and Sepolia. No build step: ethers 6.13.5 is loaded from jsDelivr and WalletConnect is imported from esm.sh on demand.

## Run

```bash
cd app
npm run serve
```

This runs `npx --yes serve .` and serves `index.html` locally (usually http://localhost:3000). Any static file server works; wallets need `http://localhost` or `https`, not `file://`.

## Configure after deploy

`XHASH_ADDRESS` in `index.html` is empty until the contract is deployed. Fill in the address for each network:

```js
const XHASH_ADDRESS = {
  1: "0x…",        // Ethereum mainnet
  11155111: "0x…", // Sepolia
};
```

Until an address is set, the app shows "XHASH not deployed on this network yet" for that chain.

## Minify

```bash
cd app
npm run minify
```

Writes `index.min.html` next to `index.html` (uses `npx html-minifier-terser`). Pass `--in` / `--out` to override paths. Upload the minified file if you want a smaller deploy.
