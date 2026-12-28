import Head from "next/head";
import { Friend } from "../Components";
import { useOstraka } from "../Context/OstrakaContext";

const ChatPage = () => {
  const { unread } = useOstraka();
  const total = Object.values(unread).reduce((sum, count) => sum + count, 0);

  return (
    <>
      <Head>
        <title>{total ? `(${total}) Chats | Ostraka` : "Chats | Ostraka"}</title>
      </Head>
      <Friend />
    </>
  );
};

export default ChatPage;
