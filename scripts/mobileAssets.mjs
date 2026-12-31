// Writes what the phone apps share with the website: drawings, and test vectors made
// with ethers. Run `npm run mobile:assets` after changing the contract or a drawing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ethers } from "ethers";
import { ICON_PATHS } from "../Components/Icon/iconPaths.js";
import { DESIGNS } from "../Utils/avatar.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const write = (file, text) => {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
};
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

const { abi } = JSON.parse(fs.readFileSync(path.join(root, "Context/Ostraka.json"), "utf8"));
const contract = new ethers.utils.Interface(abi);

// The first two accounts of every local Hardhat chain. Their keys are public.
const PHRASE = "test test test test test test test test test test test junk";
const wallet = ethers.Wallet.fromMnemonic(PHRASE);
const FRIEND = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const CONTRACT = "0x72241659c06f13469422417e567a6A498a38b06b";

const call = (name, ...args) => contract.encodeFunctionData(name, args);
const result = (name, value) => contract.encodeFunctionResult(name, [value]);
const LONG_TEXT = "Καλημέρα 👋 ".repeat(9);

const transaction = {
  nonce: 7, gasPrice: 7500000, gasLimit: 123456, to: CONTRACT, value: 0,
  data: call("sendMessage", FRIEND, "hello"), chainId: 84532,
};

const vectors = {
  wallet: { phrase: PHRASE, address: wallet.address },
  friend: FRIEND,
  contract: CONTRACT,
  longText: LONG_TEXT,
  calls: {
    checkUserExists: call("checkUserExists", FRIEND),
    createAccount: call("createAccount", "Ada"),
    addFriend: call("addFriend", FRIEND, "Bo"),
    sendMessage: call("sendMessage", FRIEND, LONG_TEXT),
    readMessages: call("readMessages", FRIEND, 0, 50),
    getUsers: call("getUsers", 0, 200),
    getFriends: call("getFriends", 0, 200),
    getProfiles: call("getProfiles", [wallet.address, FRIEND]),
    updateProfile: call("updateProfile", "Ada", "I throw pots.", true, "0x03"),
  },
  results: {
    userExists: contract.encodeFunctionResult("checkUserExists", [true]),
    users: result("getUsers", [["Ada", wallet.address], ["Bo", FRIEND]]),
    fullPageOfUsers: result("getUsers", Array(200).fill(["Bo", FRIEND])),
    friends: result("getFriends", [[FRIEND, "Bo"]]),
    noFriends: result("getFriends", []),
    messages: result("readMessages", [[wallet.address, 1766990000, LONG_TEXT], [FRIEND, 1766990060, ""]]),
    profiles: result("getProfiles", [["I throw pots.", "0x03"], ["", "0x"]]),
  },
  topics: Object.fromEntries(Object.values(contract.events).map((event) => [event.name, contract.getEventTopic(event)])),
  transaction: { ...transaction, raw: await wallet.signTransaction(transaction) },
};
write("tests/fixtures/mobile.json", json(vectors));

const kotlinString = (text) => JSON.stringify(text).replaceAll("$", "\\$");
write(
  "android/app/src/main/kotlin/io/github/abhishek764/ostraka/ui/Drawings.kt",
  `// Written by scripts/mobileAssets.mjs. Do not edit.
// Drawings from Phosphor Icons 2.1.1 (MIT), on a 256 unit grid.
package io.github.abhishek764.ostraka.ui

val ICON_PATHS = mapOf(
${Object.entries(ICON_PATHS).map(([name, d]) => `    ${kotlinString(name)} to ${kotlinString(d)},`).join("\n")}
)

/** The position of a design is what the chain stores. */
val DESIGNS = listOf(
${DESIGNS.map(({ label, path: d }) => `    ${kotlinString(label)} to ${kotlinString(d)},`).join("\n")}
)
`
);

DESIGNS.forEach(({ path: d }, index) => {
  const folder = `ios/Ostraka/Assets.xcassets/design-${index}.imageset`;
  write(`${folder}/design.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><path d="${d}"/></svg>\n`);
  write(`${folder}/Contents.json`, json({
    images: [{ filename: "design.svg", idiom: "universal" }],
    info: { author: "xcode", version: 1 },
    properties: { "preserves-vector-representation": true, "template-rendering-intent": "template" },
  }));
});
console.log(`Wrote ${DESIGNS.length} designs, ${Object.keys(ICON_PATHS).length} icons and the test vectors.`);
