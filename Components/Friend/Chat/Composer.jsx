import { useEffect, useId, useState } from "react";
import { Icon } from "../..";
import { storageKey, useOstraka } from "../../../Context/OstrakaContext";
import { MAX_MESSAGE_BYTES, byteLength } from "../../../Utils/limits";
import { readStored, writeStored } from "../../../Utils/storage";
import Style from "./Composer.module.css";

const Composer = ({ friend, onSend }) => {
  const { account } = useOstraka();
  const draftKey = storageKey("draft", account, friend.address);
  const [text, setText] = useState(() => readStored(draftKey, ""));
  const id = useId();
  const isTooLong = byteLength(text.trim()) > MAX_MESSAGE_BYTES;

  useEffect(() => writeStored(draftKey, text), [draftKey, text]);

  const submit = (event) => {
    event.preventDefault();
    if (!text.trim() || isTooLong) return;
    onSend(text.trim());
    setText("");
  };

  const sendOnEnter = (event) => {
    // While an input method is composing, Enter picks a character.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  return (
    <form className={Style.composer} onSubmit={submit}>
      <label htmlFor={id} className="visually-hidden">
        Message to {friend.name}
      </label>
      <textarea
        id={id}
        rows={1}
        placeholder={`Message ${friend.name}`}
        aria-describedby={`${id}-help`}
        aria-invalid={isTooLong || undefined}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={sendOnEnter}
      />
      <button type="submit" className="btn btn--primary" disabled={isTooLong}>
        <Icon name="send" size={18} />
        Send
      </button>
      <p id={`${id}-help`} aria-live="polite">
        {isTooLong
          ? "This message is too long to store. Split it in two."
          : "Public and permanent. Anyone can read this on the chain."}
      </p>
    </form>
  );
};

export default Composer;
