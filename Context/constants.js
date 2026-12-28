import ostrakaJSON from "./Ostraka.json";

// The address Hardhat gives the first contract deployed on a fresh local node.
const LOCAL_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const LOCAL_CHAIN_ID = 31337;

export const OstrakaAddress = process.env.NEXT_PUBLIC_OSTRAKA_ADDRESS || LOCAL_ADDRESS;
export const ChainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID || LOCAL_CHAIN_ID);
export const ChainName = process.env.NEXT_PUBLIC_CHAIN_NAME || "Hardhat local";
export const RpcUrl = process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545";
/** Where newcomers get free test ETH. Leave it unset on a network with real money. */
export const FaucetUrl = process.env.NEXT_PUBLIC_FAUCET_URL || "";

export const OstrakaABI = ostrakaJSON.abi;
