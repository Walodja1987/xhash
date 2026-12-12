# XHASH app

Single-file dapp (`index.html`) for registering and looking up XHASH names (`name#number`) on Ethereum mainnet. No build step: ethers 6.13.5 is loaded from jsDelivr and WalletConnect is imported from esm.sh on demand.

## Run

```bash
cd app
npm run serve
```

This runs `npx --yes serve .` and serves `index.html` locally (usually http://localhost:3000). Any static file server works; wallets need `http://localhost` or `https`, not `file://`.

## Network

The app is Ethereum mainnet only (`chainId` 1). There is no network picker. A static Ethereum mark sits beside the wallet button. If the wallet is on another chain, the app prompts a switch to mainnet (on connect and before register).

```js
const CHAIN_ID = 1;
const XHASH_ADDRESS = "0x35a8600AC6E2384e4E980692F41F64DD5381831b";
```

## Brand images

Edit `brand/og.svg` and `brand/apple-touch-icon.svg`, then:

```bash
cd app
node scripts/generate-brand-images.js
```

That writes `brand/og.png` (1200×630) and `brand/apple-touch-icon.png` (180×180). Upload those to the public R2 bucket; `index.html` points `og:image` / `apple-touch-icon` at:

- `https://pub-df8ed16406994ba09f89ac2b50011f2b.r2.dev/og.png`
- `https://pub-df8ed16406994ba09f89ac2b50011f2b.r2.dev/apple-touch-icon.png`

## Minify

```bash
cd app
npm run minify
```

Writes `index.min.html` next to `index.html` (uses `npx html-minifier-terser`). Pass `--in` / `--out` to override paths. Upload the minified file if you want a smaller deploy.
