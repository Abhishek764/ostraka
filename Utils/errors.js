const REJECTED_CODES = [4001, "ACTION_REJECTED"];

const REVERT_MESSAGES = [
  ["USER already Exist", "This wallet already has an account."],
  ["Username cannot be empty", "Enter a name first."],
  ["User cannot add themselves as friend", "That is your own address."],
  ["These User are already friends", "You are already friends with this person."],
  ["User Is not registered", "That address has no account here yet. Ask them to create one first."],
  ["User is not registered", "That address has no account here yet. Ask them to create one first."],
  ["Name is too long", "That name is too long. Choose a shorter one."],
  ["Message is too long", "This message is too long to store. Split it in two."],
  ["Bio is too long", "That bio is too long. Shorten it, then save again."],
  ["Avatar is too big", "That picture is too big to store. Try another one."],
  ["create an account first", "Create an account first."],
  ["You are not friend with the given user", "Add this person as a friend before you write to them."],
];

const collectText = (error) =>
  [error?.reason, error?.message, error?.data?.message, error?.error?.message, error?.error?.data?.message]
    .filter(Boolean)
    .join(" ");

/** Says what went wrong in words a person can act on. */
export const describeError = (error, fallback) => {
  if (REJECTED_CODES.includes(error?.code)) return "You declined the request in your wallet.";

  const text = collectText(error).toLowerCase();
  const known = REVERT_MESSAGES.find(([reason]) => text.includes(reason.toLowerCase()));
  if (known) return known[1];
  if (text.includes("insufficient funds")) return "This wallet does not have enough ETH to pay for gas.";
  return fallback;
};
