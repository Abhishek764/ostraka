import React, { useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { OUTBOX, STATUS, chatReducer, initialState } from "./chatReducer";
import { ChainId, OstrakaAddress } from "./constants";
import {
  checkIfWalletConnected,
  connectWallet as requestWallet,
  connectingWithContract,
  createProvider,
  getWallet,
  isContractDeployed,
  isExpectedNetwork,
  switchNetwork as requestNetwork,
} from "../Utils/apiFeature";
import { describeError } from "../Utils/errors";
import { countUnread, sameAddress, toMessage } from "../Utils/format";
import { readPages } from "../Utils/pages";
import { readStored, writeStored } from "../Utils/storage";

// Keeps one response small enough for a node when many people have pictures.
const PROFILES_PER_CALL = 25;
// The longest message is 3,000 bytes, so a page stays well inside what a node agrees to read.
const MESSAGES_PER_CALL = 50;
const PEOPLE_PER_CALL = 200;

export const OstrakaContext = React.createContext(null);
export const useOstraka = () => useContext(OstrakaContext);

export const storageKey = (kind, ...parts) =>
  ["ostraka", kind, ChainId, OstrakaAddress, ...parts].join(":");

const readConversation = async (contract, friend) =>
  (await readPages((start, count) => contract.readMessages(friend, start, count), MESSAGES_PER_CALL)).map(toMessage);

const loadUsers = async (contract) =>
  (await readPages(contract.getUsers, PEOPLE_PER_CALL)).map(({ name, accountAddress }) => ({
    name,
    address: accountAddress,
  }));

const loadProfiles = async (contract, addresses) => {
  const starts = Array.from({ length: Math.ceil(addresses.length / PROFILES_PER_CALL) }, (_, i) => i * PROFILES_PER_CALL);
  const batches = await Promise.all(
    starts.map((start) => contract.getProfiles(addresses.slice(start, start + PROFILES_PER_CALL)))
  );
  return Object.fromEntries(batches.flat().map(({ bio, avatar }, index) => [addresses[index], { bio, avatar }]));
};

const loadFriends = async (contract) => {
  const friends = (await readPages(contract.getFriends, PEOPLE_PER_CALL)).map(({ name, pubkey }) => ({ name, address: pubkey }));
  const messages = await Promise.all(friends.map(({ address }) => readConversation(contract, address)));
  return {
    friends,
    conversations: Object.fromEntries(friends.map(({ address }, index) => [address, messages[index]])),
  };
};

/** Resolves once the transaction is in a block, including when the user sped it up. */
const waitForBlock = async (transaction) => {
  try {
    await transaction.wait();
  } catch (error) {
    const wasSpedUp = error.code === "TRANSACTION_REPLACED" && !error.cancelled && error.receipt?.status === 1;
    if (!wasSpedUp) throw error;
  }
};

export const OstrakaProvider = ({ children }) => {
  const [state, dispatch] = useReducer(chatReducer, initialState);
  const [error, setError] = useState("");
  const [connecting, setConnecting] = useState(false);
  // The live connection. Work started for an older one checks this and drops its result.
  const sessionRef = useRef(null);
  const nextMessageId = useRef(0);

  const refresh = useCallback(async (session, load, toAction, failure) => {
    try {
      const result = await load(session.contract);
      if (sessionRef.current === session) dispatch(toAction(result));
    } catch (cause) {
      console.error(cause);
      if (sessionRef.current === session) setError(failure);
    }
  }, []);

  const refreshUsers = useCallback(
    (session) =>
      refresh(session, loadUsers, (users) => ({ type: "users", users }), "Could not refresh the list of people."),
    [refresh]
  );

  const refreshProfiles = useCallback(
    (session, addresses) =>
      refresh(
        session,
        (contract) => loadProfiles(contract, addresses),
        (profiles) => ({ type: "profiles", profiles }),
        "Could not load profiles. Reload the page to try again."
      ),
    [refresh]
  );

  const refreshFriends = useCallback(
    (session) =>
      refresh(session, loadFriends, (loaded) => ({ type: "friends", ...loaded }), "Could not refresh your friends."),
    [refresh]
  );

  const refreshConversation = useCallback(
    (session, friend) =>
      refresh(
        session,
        (contract) => readConversation(contract, friend),
        (messages) => ({ type: "conversation", friend, messages }),
        "Could not load new messages. Reload the page to try again."
      ),
    [refresh]
  );

  const subscribe = useCallback(
    (session) => {
      const { contract, account } = session;
      const { MessageSent, FriendAdded, AccountCreated, ProfileUpdated } = contract.filters;
      contract.on(MessageSent(null, account), (from) => refreshConversation(session, from));
      contract.on(MessageSent(account, null), (from, to) => refreshConversation(session, to));
      contract.on(FriendAdded(null, account), () => refreshFriends(session));
      contract.on(FriendAdded(account, null), () => refreshFriends(session));
      contract.on(AccountCreated(), () => refreshUsers(session));
      contract.on(ProfileUpdated(), (address) => {
        refreshUsers(session);
        refreshProfiles(session, [address]);
      });
    },
    [refreshConversation, refreshFriends, refreshUsers, refreshProfiles]
  );

  const closeSession = useCallback(() => {
    sessionRef.current?.contract?.removeAllListeners();
    sessionRef.current = null;
  }, []);

  /** Works out which screen the wallet's current account and network lead to. */
  const openSession = useCallback(async () => {
    closeSession();
    const session = {};
    sessionRef.current = session;
    const show = (action) => {
      if (sessionRef.current === session) dispatch(action);
    };

    if (!getWallet()) return show({ type: "status", status: STATUS.NO_WALLET });

    try {
      const account = await checkIfWalletConnected();
      if (!account) return show({ type: "status", status: STATUS.DISCONNECTED });

      const provider = createProvider();
      if (!(await isExpectedNetwork(provider)))
        return show({ type: "status", status: STATUS.WRONG_NETWORK, account });
      if (!(await isContractDeployed(provider)))
        return show({ type: "status", status: STATUS.NO_CONTRACT, account });

      const contract = connectingWithContract(provider, account);
      Object.assign(session, { account, contract });
      if (!(await contract.checkUserExists(account)))
        return show({ type: "status", status: STATUS.NEEDS_ACCOUNT, account });

      const [users, loaded] = await Promise.all([loadUsers(contract), loadFriends(contract)]);
      if (sessionRef.current !== session) return;
      const readCounts = readStored(storageKey("read", account), {});
      dispatch({ type: "session", session: { account, users, readCounts, ...loaded } });
      subscribe(session);
      refreshProfiles(session, users.map(({ address }) => address));
    } catch (cause) {
      console.error(cause);
      show({ type: "status", status: STATUS.FAILED });
    }
  }, [closeSession, subscribe, refreshProfiles]);

  useEffect(() => {
    openSession();
    const wallet = getWallet();
    wallet?.on?.("accountsChanged", openSession);
    wallet?.on?.("chainChanged", openSession);
    return () => {
      wallet?.removeListener?.("accountsChanged", openSession);
      wallet?.removeListener?.("chainChanged", openSession);
      closeSession();
    };
  }, [openSession, closeSession]);

  useEffect(() => {
    if (state.status === STATUS.READY) writeStored(storageKey("read", state.account), state.readCounts);
  }, [state.status, state.account, state.readCounts]);

  const askWallet = useCallback(
    async (request, failure) => {
      setError("");
      setConnecting(true);
      try {
        await request();
        await openSession();
      } catch (cause) {
        setError(describeError(cause, failure));
      } finally {
        setConnecting(false);
      }
    },
    [openSession]
  );

  const connectWallet = useCallback(
    () => askWallet(requestWallet, "Could not reach your wallet. Open it, then try again."),
    [askWallet]
  );

  const switchNetwork = useCallback(
    () => askWallet(requestNetwork, "Could not switch network. Switch in your wallet instead."),
    [askWallet]
  );

  const createAccount = useCallback(
    async (name) => {
      try {
        await waitForBlock(await sessionRef.current.contract.createAccount(name));
      } catch (cause) {
        throw new Error(describeError(cause, "The account was not created. Try again."));
      }
      await openSession();
    },
    [openSession]
  );

  const saveProfile = useCallback(
    async ({ name, bio, avatar }) => {
      const session = sessionRef.current;
      const { account, contract } = session;
      const replaceAvatar = avatar !== state.profiles[account].avatar;
      try {
        await waitForBlock(await contract.updateProfile(name, bio, replaceAvatar, replaceAvatar ? avatar : "0x"));
      } catch (cause) {
        throw new Error(describeError(cause, "The profile was not saved. Try again."));
      }
      await Promise.all([refreshUsers(session), refreshProfiles(session, [account])]);
    },
    [state.profiles, refreshUsers, refreshProfiles]
  );

  const addFriend = useCallback(
    async ({ address, name }) => {
      const session = sessionRef.current;
      try {
        await waitForBlock(await session.contract.addFriend(address, name));
      } catch (cause) {
        throw new Error(describeError(cause, "The friend was not added. Try again."));
      }
      await refreshFriends(session);
    },
    [refreshFriends]
  );

  const deliver = useCallback(
    async (friend, { id, text }) => {
      const session = sessionRef.current;
      const update = (changes) => {
        if (sessionRef.current === session) dispatch({ type: "outbox/update", friend, id, changes });
      };
      let failure = "This message was not sent.";
      try {
        const transaction = await session.contract.sendMessage(friend, text);
        failure = "No confirmation came back. Check the conversation before you send it again.";
        update({ stage: OUTBOX.MINING });
        await waitForBlock(transaction);
      } catch (cause) {
        update({ stage: OUTBOX.FAILED, error: describeError(cause, failure) });
        return;
      }
      await refreshConversation(session, friend);
      if (sessionRef.current === session) dispatch({ type: "outbox/remove", friend, id });
    },
    [refreshConversation]
  );

  const sendMessage = useCallback(
    (friend, text) => {
      nextMessageId.current += 1;
      const message = { id: String(nextMessageId.current), text, stage: OUTBOX.SIGNING };
      dispatch({ type: "outbox/add", friend, message });
      return deliver(friend, message);
    },
    [deliver]
  );

  const retryMessage = useCallback(
    (friend, message) => {
      dispatch({ type: "outbox/update", friend, id: message.id, changes: { stage: OUTBOX.SIGNING, error: "" } });
      return deliver(friend, message);
    },
    [deliver]
  );

  const discardMessage = useCallback((friend, id) => dispatch({ type: "outbox/remove", friend, id }), []);
  const markRead = useCallback((friend, count) => dispatch({ type: "read", friend, count }), []);
  const clearError = useCallback(() => setError(""), []);

  const unread = useMemo(
    () =>
      Object.fromEntries(
        state.friends.map(({ address }) => [
          address,
          countUnread(state.conversations[address] || [], address, state.readCounts[address]),
        ])
      ),
    [state.friends, state.conversations, state.readCounts]
  );

  const userName = state.users.find(({ address }) => sameAddress(address, state.account))?.name ?? "";

  const value = useMemo(
    () => ({
      ...state,
      userName,
      unread,
      error,
      connecting,
      reload: openSession,
      connectWallet,
      switchNetwork,
      createAccount,
      saveProfile,
      addFriend,
      sendMessage,
      retryMessage,
      discardMessage,
      markRead,
      clearError,
    }),
    [state, userName, unread, error, connecting, openSession, connectWallet, switchNetwork, createAccount,
      saveProfile, addFriend, sendMessage, retryMessage, discardMessage, markRead, clearError]
  );

  return <OstrakaContext.Provider value={value}>{children}</OstrakaContext.Provider>;
};
