import { Model } from "..";
import { useOstraka } from "../../Context/OstrakaContext";
import { sameAddress } from "../../Utils/format";
import CopyButton from "../AccountPanel/CopyButton";
import Facts from "../AccountPanel/AccountPanel.module.css";
import ProfileHead from "./ProfileHead";

/** A friend's profile. You named them yourself, so it also shows the name they chose. */
const PersonPanel = ({ friend, onClose }) => {
  const { users } = useOstraka();
  const ownName = users.find(({ address }) => sameAddress(address, friend.address))?.name ?? friend.name;
  return (
    <Model title={friend.name} onClose={onClose}>
      <ProfileHead name={friend.name} address={friend.address} />
      <dl className={Facts.facts}>
        <dt>Name they chose</dt>
        <dd>{ownName}</dd>
        <dt>Wallet address</dt>
        <dd>
          <span className="address">{friend.address}</span>
          <CopyButton value={friend.address} />
        </dd>
      </dl>
    </Model>
  );
};

export default PersonPanel;
