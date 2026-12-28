import { OUTBOX } from "../../../Context/chatReducer";
import { clockTime } from "../../../Utils/format";
import Style from "./Message.module.css";

const STAGE_TEXT = {
  [OUTBOX.SIGNING]: "Confirm in your wallet",
  [OUTBOX.MINING]: "Waiting for a block",
};

export const StoredMessage = ({ message, isOwn, isStamped }) => (
  <li className={`${Style.message} ${isOwn ? Style.own : ""}`}>
    <span className="visually-hidden">{isOwn ? "You" : "Them"}: </span>
    <p className={Style.text}>{message.text}</p>
    <time className={isStamped ? Style.stamp : Style.time} dateTime={new Date(message.sentAt).toISOString()}>
      {isStamped ? `Stored ${clockTime(message.sentAt)}` : clockTime(message.sentAt)}
    </time>
  </li>
);

export const PendingMessage = ({ message, onRetry, onDiscard }) => {
  const hasFailed = message.stage === OUTBOX.FAILED;
  return (
    <li className={`${Style.message} ${Style.own} ${Style.pending}`}>
      <p className={Style.text}>{message.text}</p>
      {hasFailed ? (
        <div className={Style.failed}>
          <p>{message.error}</p>
          <button type="button" className="link-btn" onClick={onRetry}>
            Send again
          </button>
          <button type="button" className="link-btn" onClick={onDiscard}>
            Discard
          </button>
        </div>
      ) : (
        <span className={Style.stage}>{STAGE_TEXT[message.stage]}</span>
      )}
    </li>
  );
};
