import Link from "next/link";
import { Avatar } from "../..";
import { listTime, sameAddress } from "../../../Utils/format";
import Style from "./Card.module.css";

const preview = (message, friend) => {
  if (!message) return "No messages yet";
  return sameAddress(message.sender, friend.address) ? message.text : `You: ${message.text}`;
};

const Card = ({ friend, messages = [], unread, isActive }) => {
  const last = messages[messages.length - 1];
  return (
    <li>
      <Link href={{ pathname: "/", query: { chat: friend.address } }}>
        <a className={Style.card} aria-current={isActive ? "true" : undefined}>
          <Avatar name={friend.name} address={friend.address} />
          <span className={Style.name}>{friend.name}</span>
          {last && <time className={Style.time}>{listTime(last.sentAt)}</time>}
          <span className={Style.preview}>{preview(last, friend)}</span>
          {unread > 0 && (
            <span className={Style.unread}>
              {unread}
              <span className="visually-hidden"> unread</span>
            </span>
          )}
        </a>
      </Link>
    </li>
  );
};

export default Card;
