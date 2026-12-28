import { ethers } from "ethers";
import { ChainId, ChainName, OstrakaABI, OstrakaAddress, RpcUrl } from "../Context/constants";

const POLLING_INTERVAL_MS = 2000;
const UNKNOWN_CHAIN_CODE = 4902;

export const getWallet = () => (typeof window === "undefined" ? undefined : window.ethereum);

const firstAccount = ([account]) => (account ? ethers.utils.getAddress(account) : "");

/** The account the user already approved, without opening the wallet. */
export const checkIfWalletConnected = async () =>
  firstAccount(await getWallet().request({ method: "eth_accounts" }));

export const connectWallet = async () =>
  firstAccount(await getWallet().request({ method: "eth_requestAccounts" }));

export const createProvider = () => {
  // "any" lets the provider survive the user switching networks.
  const provider = new ethers.providers.Web3Provider(getWallet(), "any");
  provider.pollingInterval = POLLING_INTERVAL_MS;
  return provider;
};

export const connectingWithContract = (provider, account) =>
  new ethers.Contract(OstrakaAddress, OstrakaABI, provider.getSigner(account));

export const isExpectedNetwork = async (provider) =>
  (await provider.getNetwork()).chainId === ChainId;

export const isContractDeployed = async (provider) =>
  (await provider.getCode(OstrakaAddress)) !== "0x";

export const switchNetwork = async () => {
  const chainId = ethers.utils.hexValue(ChainId);
  try {
    await getWallet().request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (error) {
    if (error.code !== UNKNOWN_CHAIN_CODE) throw error;
    await getWallet().request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId,
          chainName: ChainName,
          rpcUrls: [RpcUrl],
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
        },
      ],
    });
  }
};

export const isAddress = (value) => ethers.utils.isAddress(value);
