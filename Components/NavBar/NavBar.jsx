import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";

import { AccountPanel, Avatar, Mark } from "..";
import { useOstraka } from "../../Context/OstrakaContext";
import { STATUS } from "../../Context/chatReducer";
import Style from "./NavBar.module.css";

const DESTINATIONS = [
  { href: "/", label: "Chats" },
  { href: "/alluser", label: "People" },
];

const NavBar = () => {
  const { pathname } = useRouter();
  const { status, account, userName } = useOstraka();
  const [showAccount, setShowAccount] = useState(false);
  const [plays, setPlays] = useState(0);
  const isReady = status === STATUS.READY;

  return (
    <header className={Style.bar}>
      <Link href="/">
        <a className={Style.wordmark} onPointerEnter={() => setPlays((count) => count + 1)}>
          <Mark key={plays} />
          Ostraka
        </a>
      </Link>
      {isReady && (
        <>
          <nav className={Style.nav} aria-label="Main">
            {DESTINATIONS.map(({ href, label }) => (
              <Link key={href} href={href}>
                <a aria-current={pathname === href ? "page" : undefined}>{label}</a>
              </Link>
            ))}
          </nav>
          <button type="button" className={Style.account} onClick={() => setShowAccount(true)}>
            <span className={Style.name}>{userName}</span>
            <Avatar name={userName} address={account} />
            <span className="visually-hidden">Account details</span>
          </button>
        </>
      )}
      {isReady && showAccount && <AccountPanel onClose={() => setShowAccount(false)} />}
    </header>
  );
};

export default NavBar;
