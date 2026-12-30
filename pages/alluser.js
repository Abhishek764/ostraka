import { useMemo, useState } from "react";
import Head from "next/head";

import { AddFriend, Filter, UserCard } from "../Components";
import { useOstraka } from "../Context/OstrakaContext";
import { matchesQuery, sameAddress } from "../Utils/format";
import Style from "../styles/alluser.module.css";

const AllUsersPage = () => {
  const { users, friends, account } = useOstraka();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(null);

  const friendAddresses = useMemo(() => new Set(friends.map(({ address }) => address)), [friends]);
  const shown = users.filter(({ name, address }) => matchesQuery(query, name, address));

  return (
    <main id="main" className={Style.page}>
      <Head>
        <title>People | Ostraka</title>
      </Head>
      <header className={Style.head}>
        <h1>People with an account</h1>
        <Filter label="Search people" value={query} onChange={setQuery} />
      </header>

      {shown.length > 0 ? (
        <ul className={`glass ${Style.list}`}>
          {shown.map((user) => (
            <UserCard
              key={user.address}
              user={user}
              isYou={sameAddress(user.address, account)}
              isFriend={friendAddresses.has(user.address)}
              onAdd={() => setAdding(user)}
            />
          ))}
        </ul>
      ) : (
        <p className={Style.empty}>
          Nobody here matches “{query}”.{" "}
          <button type="button" className="link-btn" onClick={() => setQuery("")}>
            Clear the search
          </button>
        </p>
      )}

      {adding && <AddFriend initial={adding} onClose={() => setAdding(null)} />}
    </main>
  );
};

export default AllUsersPage;
