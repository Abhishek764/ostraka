import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { Avatar, Filter, Icon, PersonPanel } from "../..";
import CopyButton from "../../AccountPanel/CopyButton";
import { useOstraka } from "../../../Context/OstrakaContext";
import {
  conversationToText, dayLabel, groupByDay, matchesQuery, sameAddress, shortAddress,
} from "../../../Utils/format";
import Composer from "./Composer";
import { PendingMessage, StoredMessage } from "./Message";
import Style from "./Chat.module.css";

const downloadText = (fileName, text) => {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: fileName });
  link.click();
  URL.revokeObjectURL(url);
};

/** Marks the conversation read while it is on screen, not while the tab is hidden. */
const useMarkRead = (address, count) => {
  const { markRead } = useOstraka();
  useEffect(() => {
    const mark = () => {
      if (document.visibilityState === "visible") markRead(address, count);
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [address, count, markRead]);
};

/** Tells the log how tall the glass docks over it are, so they never hide the first or last message. */
const useDockHeights = () => {
  const topRef = useRef(null);
  const bottomRef = useRef(null);
  useEffect(() => {
    const docks = { "--dock-top": topRef.current, "--dock-bottom": bottomRef.current };
    const measure = () =>
      Object.entries(docks).forEach(([name, dock]) =>
        dock.parentElement.style.setProperty(name, `${dock.offsetHeight}px`)
      );
    const observer = new ResizeObserver(measure);
    Object.values(docks).forEach((dock) => observer.observe(dock));
    return () => observer.disconnect();
  }, []);
  return { topRef, bottomRef };
};

const EmptyLine = ({ hasMessages, search, name }) => (
  <p className={Style.empty}>
    {hasMessages ? `No message contains “${search}”.` : `Nothing here yet. Write the first message to ${name}.`}
  </p>
);

const Chat = ({ friend }) => {
  const { account, userName, conversations, outbox, sendMessage, retryMessage, discardMessage } = useOstraka();
  const [searching, setSearching] = useState(false);
  const [showPerson, setShowPerson] = useState(false);
  const [search, setSearch] = useState("");
  const logRef = useRef(null);
  const { topRef, bottomRef } = useDockHeights();

  const messages = conversations[friend.address] || [];
  const pending = search ? [] : outbox[friend.address] || [];
  const shown = messages.filter(({ text }) => matchesQuery(search, text));
  const lastOwn = messages.filter(({ sender }) => sameAddress(sender, account)).pop();
  useMarkRead(friend.address, messages.length);

  const toggleSearch = () => {
    setSearch("");
    setSearching((open) => !open);
  };

  const exportChat = () => {
    const nameOf = (sender) => (sameAddress(sender, account) ? userName : friend.name);
    downloadText(`chat-${friend.address}.txt`, conversationToText(messages, nameOf));
  };

  const send = (text) => {
    // The log is reversed, so zero is its newest end.
    logRef.current.scrollTop = 0;
    if (searching) toggleSearch();
    sendMessage(friend.address, text);
  };

  return (
    <section className={`glass-under ${Style.chat}`} aria-label={`Chat with ${friend.name}`}>
      <div className={`glass glass--bar ${Style.dock} ${Style.top}`} ref={topRef}>
        <header className={Style.head}>
          <Link href="/">
            <a className={`icon-btn ${Style.back}`} aria-label="Back to all chats">
              <Icon name="back" />
            </a>
          </Link>
          <button type="button" className={Style.person} onClick={() => setShowPerson(true)} aria-label={`Profile of ${friend.name}`} title="View profile">
            <Avatar name={friend.name} address={friend.address} />
          </button>
          <div className={Style.who}>
            <h2>{friend.name}</h2>
            <p className={`address ${Style.address}`}>{shortAddress(friend.address)}</p>
          </div>
          <CopyButton value={friend.address} />
          <button type="button" className="icon-btn" aria-pressed={searching} onClick={toggleSearch} aria-label="Search this chat" title="Search this chat">
            <Icon name="search" />
          </button>
          <button type="button" className="icon-btn" onClick={exportChat} disabled={!messages.length} aria-label="Download as text" title="Download as text">
            <Icon name="download" />
          </button>
        </header>

        {searching && (
          <div className={Style.search}>
            <Filter label="Search messages" value={search} onChange={setSearch} autoFocus />
          </div>
        )}
      </div>

      <div className={Style.log} ref={logRef} role="log" tabIndex={0} aria-label="Messages">
        <div className={Style.messages}>
          {!shown.length && !pending.length && (
            <EmptyLine hasMessages={messages.length > 0} search={search} name={friend.name} />
          )}
          {groupByDay(shown).map(({ day, messages: ofDay }) => (
            <section key={day}>
              <h3 className={Style.day}>{dayLabel(day)}</h3>
              <ol>
                {ofDay.map((message) => (
                  <StoredMessage
                    key={messages.indexOf(message)}
                    message={message}
                    isOwn={sameAddress(message.sender, account)}
                    isStamped={message === lastOwn}
                  />
                ))}
              </ol>
            </section>
          ))}
          <ol>
            {pending.map((message) => (
              <PendingMessage
                key={message.id}
                message={message}
                onRetry={() => retryMessage(friend.address, message)}
                onDiscard={() => discardMessage(friend.address, message.id)}
              />
            ))}
          </ol>
        </div>
      </div>

      <div className={`glass glass--bar ${Style.dock} ${Style.bottom}`} ref={bottomRef}>
        <Composer friend={friend} onSend={send} />
      </div>
      {showPerson && <PersonPanel friend={friend} onClose={() => setShowPerson(false)} />}
    </section>
  );
};

export default Chat;
