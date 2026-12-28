const fs = require("fs");
require("@nomicfoundation/hardhat-toolbox");

// Holds DEPLOYER_PRIVATE_KEY. Git ignores it, and Next.js does not read it.
const DEPLOY_ENV = ".env.deploy.local";
if (fs.existsSync(DEPLOY_ENV)) process.loadEnvFile(DEPLOY_ENV);
const deployerKey = process.env.DEPLOYER_PRIVATE_KEY;

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: "0.8.17",
  networks: {
    hardhat: {
      chainId: 31337,
    },
    baseSepolia: {
      url: process.env.BASE_SEPOLIA_RPC_URL || "https://sepolia.base.org",
      chainId: 84532,
      accounts: deployerKey ? [deployerKey] : [],
    },
  },
};
