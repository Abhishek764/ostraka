import { Icon, Loader, Vessel } from "..";
import { ChainName, OstrakaAddress } from "../../Context/constants";
import { useOstraka } from "../../Context/OstrakaContext";
import { STATUS } from "../../Context/chatReducer";
import CreateAccount from "./CreateAccount";
import Style from "./Gate.module.css";

const FACTS = [
  ["wallet", "Your wallet is the login", "No password and no email address."],
  ["block", "Each message is a transaction", "You approve it in your wallet and pay the gas."],
  ["eye", "Anyone can read it, for good", "Nothing here is encrypted, and nothing can be deleted."],
];

const screens = {
  [STATUS.NO_WALLET]: {
    title: "Install a wallet to start",
    text: "Ostraka needs a browser wallet such as MetaMask. Install one, then reload this page.",
    action: () => (
      <a className="btn btn--primary" href="https://metamask.io/download/" target="_blank" rel="noreferrer">
        Install MetaMask
      </a>
    ),
  },
  [STATUS.DISCONNECTED]: {
    title: "Write it once. It stays.",
    text: "Message friends from your Ethereum wallet. Every word is kept on the chain, in public.",
    action: ({ connectWallet, connecting }) => (
      <button type="button" className="btn btn--primary" onClick={connectWallet} disabled={connecting} aria-busy={connecting}>
        {connecting ? "Check your wallet…" : "Connect wallet"}
      </button>
    ),
  },
  [STATUS.WRONG_NETWORK]: {
    title: `Switch to ${ChainName}`,
    text: "Your wallet is on another network, where this chat does not exist.",
    action: ({ switchNetwork, connecting }) => (
      <button type="button" className="btn btn--primary" onClick={switchNetwork} disabled={connecting} aria-busy={connecting}>
        {connecting ? "Check your wallet…" : "Switch network"}
      </button>
    ),
  },
  [STATUS.NO_CONTRACT]: {
    title: "The chat contract is missing",
    text: `Nothing is deployed at ${OstrakaAddress} on ${ChainName}. Deploy the contract, then check again.`,
    action: ({ reload }) => (
      <button type="button" className="btn btn--primary" onClick={reload}>
        Check again
      </button>
    ),
  },
  [STATUS.NEEDS_ACCOUNT]: {
    title: "Choose the name friends will see",
    text: "One name per wallet. It is public. You can change it later and add a picture.",
    action: () => <CreateAccount />,
  },
  [STATUS.FAILED]: {
    title: "Could not reach the network",
    text: `Check that ${ChainName} is running and that your wallet can reach it.`,
    action: ({ reload }) => (
      <button type="button" className="btn btn--primary" onClick={reload}>
        Try again
      </button>
    ),
  },
};

/** Shows the app once an account is ready, and the next step until then. */
const Gate = ({ children }) => {
  const chat = useOstraka();
  if (chat.status === STATUS.READY) return children;
  if (chat.status === STATUS.STARTING)
    return (
      <main id="main" className={Style.starting}>
        <Loader label="Opening your chats…" />
      </main>
    );

  const { title, text, action } = screens[chat.status];
  return (
    <main id="main" className={`${Style.gate} on-field`}>
      <div className={Style.inner}>
        <section className={Style.step}>
          <h1 className={chat.status === STATUS.DISCONNECTED ? undefined : Style.long}>{title}</h1>
          <p className={Style.text}>{text}</p>
          {action(chat)}
        </section>
        <div className={Style.vessel}>
          <Vessel />
        </div>
        <ul className={`glass ${Style.facts}`} aria-label="Before you start">
          {FACTS.map(([icon, fact, detail]) => (
            <li key={fact}>
              <Icon name={icon} size={24} />
              <strong>{fact}</strong>
              <span>{detail}</span>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
};

export default Gate;
