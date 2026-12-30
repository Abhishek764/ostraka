import { useState } from "react";
import { useRouter } from "next/router";

import { AddFriend, Filter, Icon, Mark } from "..";
import { useOstraka } from "../../Context/OstrakaContext";
import { matchesQuery, sameAddress } from "../../Utils/format";
import Card from "./Card/Card";
import Chat from "./Chat/Chat";
import Style from "./Friend.module.css";

const lastSentAt = (messages = []) => messages[messages.length - 1]?.sentAt ?? 0;

const Friend = () => {
  const { friends, conversations, unread } = useOstraka();
  const { query: route } = useRouter();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);

  const active = friends.find(({ address }) => sameAddress(address, route.chat));
  const shown = friends
    .filter(({ name, address }) => matchesQuery(search, name, address))
    .sort((a, b) => lastSentAt(conversations[b.address]) - lastSentAt(conversations[a.address]));

  return (
    <main id="main" className={`${Style.layout} ${active ? Style.isOpen : ""}`}>
      <section className={`glass ${Style.sidebar}`} aria-label="Your chats">
        <h1 className="visually-hidden">Chats</h1>
        <div className={Style.tools}>
          <Filter label="Search friends" value={search} onChange={setSearch} />
          <button type="button" className="btn" onClick={() => setAdding(true)}>
            <Icon name="plus" size={18} />
            Add
          </button>
        </div>
        {friends.length === 0 && (
          <p className={Style.hint}>No friends yet. Add someone by wallet address, or find them under People.</p>
        )}
        {friends.length > 0 && shown.length === 0 && <p className={Style.hint}>No friend matches “{search}”.</p>}
        <ul className={Style.list}>
          {shown.map((friend) => (
            <Card
              key={friend.address}
              friend={friend}
              messages={conversations[friend.address]}
              unread={unread[friend.address]}
              isActive={friend === active}
            />
          ))}
        </ul>
      </section>

      {active ? (
        <Chat key={active.address} friend={active} />
      ) : (
        <section className={`glass ${Style.none}`}>
          <Mark size={120} />
          <h2>{friends.length ? "Pick a chat to read it" : "Add a friend to start a chat"}</h2>
          <p>New messages show up here on their own, usually within a few seconds of their block.</p>
        </section>
      )}

      {adding && <AddFriend onClose={() => setAdding(false)} />}
    </main>
  );
};

export default Friend;
