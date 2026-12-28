import { Model } from "..";
import { ChainName, ChatAppAddress } from "../../Context/constants";
import { useChatApp } from "../../Context/ChatAppContext";
import CopyButton from "./CopyButton";
import Style from "./AccountPanel.module.css";

const AccountPanel = ({ onClose }) => {
  const { account, userName } = useChatApp();
  return (
    <Model title={userName} onClose={onClose}>
      <dl className={Style.facts}>
        <dt>Your address</dt>
        <dd>
          <span className="address">{account}</span>
          <CopyButton value={account} />
        </dd>
        <dt>Network</dt>
        <dd>{ChainName}</dd>
        <dt>Chat contract</dt>
        <dd>
          <span className="address">{ChatAppAddress}</span>
          <CopyButton value={ChatAppAddress} />
        </dd>
      </dl>
      <p className={Style.note}>To use another account, switch it in your wallet. This page follows.</p>
    </Model>
  );
};

export default AccountPanel;
