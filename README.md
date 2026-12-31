<img src="public/social.png" alt="Ostraka: chat where every message is an Ethereum transaction. The Android and iPhone apps are shown side by side.">

# Ostraka

[![Web](https://github.com/Abhishek764/ostraka/actions/workflows/web.yml/badge.svg)](https://github.com/Abhishek764/ostraka/actions/workflows/web.yml)
[![Release](https://img.shields.io/github/v/release/Abhishek764/ostraka?include_prereleases)](https://github.com/Abhishek764/ostraka/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

Message friends from an Ethereum wallet. Accounts, friend lists and messages live in one Solidity contract, with no server and no database. Use it from the website (Next.js), the Android app (Kotlin) or the iPhone app (Swift).

[Website](https://ostraka-two.vercel.app) · [Download the apps](https://github.com/Abhishek764/ostraka/releases) · [Run it locally](#run-it-locally) · [Contribute](CONTRIBUTING.md)

> **Status:** the contract is not on Base Sepolia yet, so the website and the released apps cannot chat. Everything works on a local chain.

Ostraka (OSS-tra-ka) are the broken pieces of pottery that ancient Greeks and Egyptians wrote short messages on.

**Messages are public.** The contract stores plain text. Anyone can read it from the chain, and it cannot be deleted. Do not send anything private.

## What it does

- Create one named account per wallet, and add friends by address or from the People page
- Set a name, a short bio and an avatar, all stored in the contract
- Send messages and see replies arrive without reloading the page
- Follow each message from wallet approval to its block, and retry it if it fails
- See unread counts in the list and in the tab title
- Search friends, people and the messages in a chat
- Download a chat as text
- Keep unsent drafts and read positions in the browser
- Get asked to switch when the wallet is on the wrong network

## Profiles and gas

An avatar is either one of eight designs or your own picture. The browser crops a picture to 96 by 96 pixels and compresses it to 4 KB or less before the contract stores it. Measured on a local Hardhat chain:

| Saved | Gas |
| --- | --- |
| Short bio and a design | about 81,000 |
| Short bio and a 1.5 KB picture | about 1.1 million |
| Short bio and a 4 KB picture, the limit | about 3 million |

The contract also limits names to 120 bytes, bios to 480 and messages to 3,000, so no single text can grow too big for others to load.

Anyone can store any picture, and the app has no moderation. Replaced pictures stay in the chain's history.

## Run it locally

You need Node.js 22 and a browser wallet such as MetaMask.

```bash
npm install
npm run chain      # terminal 1: a local chain with funded test accounts
npm run deploy     # terminal 2: deploys the contract
npm run dev        # terminal 2: http://localhost:3000
```

Import one of the private keys that `npm run chain` prints into your wallet. Those keys are public, so never send real funds to them. To chat with yourself, import a second key in another browser profile.

The local chain forgets everything when it stops. After a restart, deploy again and clear the account's activity data in MetaMask, or its transaction count will be wrong.

## Deploy it

The live site is set up for Base Sepolia, a free test network. To deploy your own copy there:

1. Put `DEPLOYER_PRIVATE_KEY=0x…` in `.env.deploy.local`. Git ignores this file. Use a wallet made for testing, never one with real funds.
2. Get free test ETH for that wallet from a [Base Sepolia faucet](https://docs.base.org/base-chain/network-information/network-faucets).
3. Run `npm run deploy:testnet` and copy the address it prints.
4. Set the variables from `.env.example` where you host the site, then build it.

For any other network, add it to `hardhat.config.js` first.

The app needs this version of the contract, `Ostraka.sol`. Deploy it again if you have an older one; accounts and messages do not move across.

## Phone apps

<img src="docs/apps.png" alt="Four screens: the Android welcome page and a chat, then the iPhone People page and profile editor.">

`android/` holds the Android app (Kotlin, Jetpack Compose) and `ios/` the iPhone app (Swift, SwiftUI). Both do what the website does, except downloading a chat.

Phones have no browser wallet, so each app makes its own. The recovery phrase stays on the phone, encrypted with an Android Keystore key or saved in the iOS Keychain. **Use these wallets for test ETH only.** Sending a message does not ask for approval first.

**Android** needs Android 9 or later. To build it you need JDK 21 and the Android SDK:

```bash
cd android
./gradlew installDebug       # puts the app on a connected phone or emulator
./gradlew assembleRelease    # unsigned, unless android/keystore.properties names a key
```

`keystore.properties` has four lines: `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. Git ignores it. Keep a copy of the key somewhere safe: Android only accepts updates signed with the same one.

**iOS** needs iOS 17 or later, and a Mac with Xcode to build it:

```bash
brew install xcodegen
cd ios && xcodegen generate && open Ostraka.xcodeproj
```

The network and the contract address are in `android/app/build.gradle.kts` and `ios/Ostraka/Config.swift`.

GitHub Actions runs each app from an empty phone to a conversation, against a local chain. To do that yourself, run `npx hardhat node --port 8546`, then `node scripts/mobileTestChain.js`. That script also adds Bo, who answers every message.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run compile` | Compiles the contract and copies its ABI to `Context/Ostraka.json` |
| `npm run test:contract` | Tests the contract |
| `npm run test:unit` | Tests the front end's formatting, error and state logic |
| `npm test` | Runs both |
| `npm run build` | Builds the front end for production |
| `npm run mobile:assets` | Copies drawings to the phone apps and rewrites their test vectors |

Run `npm run compile` after every contract change, then `npm run mobile:assets`.

## Where things are

| Path | Contents |
| --- | --- |
| `contracts/` | The chat contract |
| `Context/` | App state, wallet session and contract settings |
| `Utils/` | Wallet calls, formatting, error messages and local storage |
| `Components/` | Interface parts, each with its own stylesheet |
| `styles/tokens.css` | Colours, type, spacing and motion |
| `android/`, `ios/` | The phone apps |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems as [SECURITY.md](SECURITY.md) describes.

## License

[MIT](LICENSE). The bundled Android fonts keep their own licence, the SIL Open Font License, in `android/licenses/`.

## Credits

The contract began as an MIT-licensed tutorial contract.

Icons are from [Phosphor](https://phosphoricons.com) (MIT). Type is Clash Display from [Fontshare](https://www.fontshare.com/fonts/clash-display), with Hanken Grotesk and DM Mono from Google Fonts. The pot on the first screen is drawn in the browser with [three.js](https://threejs.org), which loads only there.
