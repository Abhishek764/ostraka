// Sets up a local chain for testing the phone apps: deploys the contract and adds Bo,
// who answers every message. Start the chain first: npx hardhat node --port 8546
const { ethers } = require("ethers");
const { abi, bytecode } = require("../artifacts/contracts/Ostraka.sol/Ostraka.json");

const RPC_URL = process.env.RPC_URL || "http://127.0.0.1:8546";
const CONTRACT = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

async function main() {
  const provider = new ethers.providers.JsonRpcProvider(RPC_URL);
  provider.pollingInterval = 500;
  if ((await provider.getCode(CONTRACT)) === "0x") {
    const deployed = await new ethers.ContractFactory(abi, bytecode, provider.getSigner(0)).deploy();
    await deployed.deployed();
    if (deployed.address !== CONTRACT) throw new Error(`Not a fresh chain: deployed at ${deployed.address}`);
  }

  const signer = provider.getSigner(1);
  const bo = await signer.getAddress();
  const contract = new ethers.Contract(CONTRACT, abi, signer);
  if (!(await contract.checkUserExists(bo))) {
    await (await contract.createAccount("Bo")).wait();
    await (await contract.updateProfile("Bo", "I answer everything.", true, "0x05")).wait();
  }

  contract.on(contract.filters.MessageSent(null, bo), async (from) => {
    try {
      const messages = await contract.readMessages(from, 0, ethers.constants.MaxUint256);
      await contract.sendMessage(from, `Got it: ${messages[messages.length - 1].msg}`);
    } catch (error) {
      console.error(error);
    }
  });
  console.log(`Bo is waiting at ${bo}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
