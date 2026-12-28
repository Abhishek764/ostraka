/**
 * Every screen the app can be on. Exactly one holds at a time, so a page never
 * has to combine loading, error and account flags to know what to show.
 */
export const STATUS = Object.freeze({
  STARTING: "starting",
  NO_WALLET: "no-wallet",
  DISCONNECTED: "disconnected",
  WRONG_NETWORK: "wrong-network",
  NO_CONTRACT: "no-contract",
  NEEDS_ACCOUNT: "needs-account",
  FAILED: "failed",
  READY: "ready",
});

/** The life of an outgoing message, before the chain has it. */
export const OUTBOX = Object.freeze({
  SIGNING: "signing",
  MINING: "mining",
  FAILED: "failed",
});

export const initialState = Object.freeze({
  status: STATUS.STARTING,
  account: "",
  friends: [],
  users: [],
  // Bio and avatar by address. An address is missing until its profile has loaded.
  profiles: {},
  conversations: {},
  outbox: {},
  readCounts: {},
});

const patchOutbox = (state, friend, update) => ({
  ...state.outbox,
  [friend]: update(state.outbox[friend] || []),
});

const longest = (current = [], next) => (next.length >= current.length ? next : current);

export const chatReducer = (state, action) => {
  switch (action.type) {
    case "status":
      return { ...initialState, status: action.status, account: action.account || "" };
    case "session":
      return { ...initialState, status: STATUS.READY, ...action.session };
    case "users":
      return { ...state, users: action.users };
    case "profiles":
      return { ...state, profiles: { ...state.profiles, ...action.profiles } };
    case "friends":
      return {
        ...state,
        friends: action.friends,
        conversations: { ...action.conversations, ...state.conversations },
      };
    case "conversation":
      // Messages are only ever appended, so a shorter list is a late response.
      return {
        ...state,
        conversations: {
          ...state.conversations,
          [action.friend]: longest(state.conversations[action.friend], action.messages),
        },
      };
    case "read":
      return { ...state, readCounts: { ...state.readCounts, [action.friend]: action.count } };
    case "outbox/add":
      return { ...state, outbox: patchOutbox(state, action.friend, (list) => [...list, action.message]) };
    case "outbox/update":
      return {
        ...state,
        outbox: patchOutbox(state, action.friend, (list) =>
          list.map((message) => (message.id === action.id ? { ...message, ...action.changes } : message))
        ),
      };
    case "outbox/remove":
      return {
        ...state,
        outbox: patchOutbox(state, action.friend, (list) => list.filter(({ id }) => id !== action.id)),
      };
    default:
      throw new Error(`Unknown chat action: ${action.type}`);
  }
};
