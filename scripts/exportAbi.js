// Copies the compiled ABI into the folder the front end imports from.
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const artifactPath = path.join(root, "artifacts/contracts/Ostraka.sol/Ostraka.json");
const { contractName, abi } = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

fs.writeFileSync(
  path.join(root, "Context/Ostraka.json"),
  `${JSON.stringify({ contractName, abi }, null, 2)}\n`
);
console.log(`Exported ${abi.length} ABI entries to Context/Ostraka.json`);
