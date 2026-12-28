import Head from "next/head";
import { Friend } from "../Components";
import { useChatApp } from "../Context/ChatAppContext";

const ChatPage = () => {
  const { unread } = useChatApp();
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
