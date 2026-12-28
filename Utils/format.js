const MS_PER_SECOND = 1000;

export const shortAddress = (address) => `${address.slice(0, 6)}…${address.slice(-4)}`;

export const sameAddress = (a, b) =>
  Boolean(a) && Boolean(b) && a.toLowerCase() === b.toLowerCase();

/** Turns a contract message tuple into the plain object the UI renders. */
export const toMessage = ({ sender, timestamp, msg }) => ({
  sender,
  text: msg,
  // Block timestamps are in seconds, JavaScript dates in milliseconds.
  sentAt: Number(timestamp) * MS_PER_SECOND,
});

export const clockTime = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const startOfDay = (ms) => new Date(ms).setHours(0, 0, 0, 0);

export const dayLabel = (ms, now = Date.now()) => {
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);

  if (startOfDay(ms) === startOfDay(now)) return "Today";
  if (startOfDay(ms) === startOfDay(yesterday.getTime())) return "Yesterday";
  return new Date(ms).toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" });
};

/** Time for today's messages, the day for anything older. */
export const listTime = (ms, now = Date.now()) =>
  startOfDay(ms) === startOfDay(now) ? clockTime(ms) : dayLabel(ms, now);

export const groupByDay = (messages) =>
  messages.reduce((groups, message) => {
    const day = startOfDay(message.sentAt);
    const last = groups[groups.length - 1];
    if (last && last.day === day) {
      return [...groups.slice(0, -1), { ...last, messages: [...last.messages, message] }];
    }
    return [...groups, { day, messages: [message] }];
  }, []);

export const matchesQuery = (query, ...fields) => {
  const needle = query.trim().toLowerCase();
  return !needle || fields.some((field) => field.toLowerCase().includes(needle));
};

/** Messages from the friend that are newer than your last visit and your last reply. */
export const countUnread = (messages, friendAddress, readCount = 0) => {
  const lastOwn = messages.reduce(
    (last, message, index) => (sameAddress(message.sender, friendAddress) ? last : index + 1),
    0
  );
  // Messages are never deleted, so a higher count was saved on a chain since reset.
  const visited = readCount > messages.length ? 0 : readCount;
  return messages.slice(Math.max(visited, lastOwn)).length;
};

export const conversationToText = (messages, nameOf) =>
  messages
    .map(({ sender, sentAt, text }) => `[${new Date(sentAt).toISOString()}] ${nameOf(sender)}: ${text}`)
    .join("\n");
