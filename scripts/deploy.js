const hre = require("hardhat");

async function main() {
  const Ostraka = await hre.ethers.getContractFactory("Ostraka");
  const ostraka = await Ostraka.deploy();

  await ostraka.deployed();

  console.log(` Contract Address: ${ostraka.address}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
