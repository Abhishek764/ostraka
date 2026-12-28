import { useState } from "react";
import { Icon, Model, ProfileForm, ProfileHead } from "..";
import { ChainName, OstrakaAddress } from "../../Context/constants";
import { useOstraka } from "../../Context/OstrakaContext";
import CopyButton from "./CopyButton";
import Style from "./AccountPanel.module.css";

const AccountPanel = ({ onClose }) => {
  const { account, userName, profiles } = useOstraka();
  const [editing, setEditing] = useState(false);

  if (editing)
    return (
      <Model title="Edit profile" onClose={onClose}>
        <ProfileForm onDone={() => setEditing(false)} />
      </Model>
    );

  return (
    <Model title={userName} onClose={onClose}>
      <ProfileHead name={userName} address={account} />
      <button type="button" className="btn" onClick={() => setEditing(true)} disabled={!profiles[account]}>
        <Icon name="edit" size={18} />
        Edit profile
      </button>
      <dl className={Style.facts}>
        <dt>Your address</dt>
        <dd>
          <span className="address">{account}</span>
          <CopyButton value={account} />
        </dd>
        <dt>Network</dt>
        <dd>{ChainName}</dd>
        <dt>Ostraka contract</dt>
        <dd>
          <span className="address">{OstrakaAddress}</span>
          <CopyButton value={OstrakaAddress} />
        </dd>
      </dl>
      <p className={Style.note}>To use another account, switch it in your wallet. This page follows.</p>
    </Model>
  );
};

export default AccountPanel;
