import Link from "next/link";
import { Avatar } from "..";
import { useOstraka } from "../../Context/OstrakaContext";
import { shortAddress } from "../../Utils/format";
import Style from "./UserCard.module.css";

const Action = ({ user, isYou, isFriend, onAdd }) => {
  if (isYou) return <span className={Style.you}>You</span>;
  if (isFriend)
    return (
      <Link
        href={{ pathname: "/", query: { chat: user.address } }}
        className="btn"
        aria-label={`Open chat with ${user.name}`}
      >
        Open chat
      </Link>
    );
  return (
    <button type="button" className="btn" onClick={onAdd} aria-label={`Add ${user.name} as a friend`}>
      Add friend
    </button>
  );
};

const UserCard = (props) => {
  const { name, address } = props.user;
  const { profiles } = useOstraka();
  const bio = profiles[address]?.bio;
  return (
    <li className={Style.row}>
      <Avatar name={name} address={address} />
      <div className={Style.who}>
        <p className={Style.name}>{name}</p>
        {bio && <p className={Style.bio}>{bio}</p>}
        <p className={`address ${Style.address}`} title={address}>
          {shortAddress(address)}
        </p>
      </div>
      <Action {...props} />
    </li>
  );
};

export default UserCard;
