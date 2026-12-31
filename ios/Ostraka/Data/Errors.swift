import Foundation

/// A failure in words a person can act on.
struct AppError: LocalizedError {
    let errorDescription: String?
    init(_ description: String) { errorDescription = description }
}

/// The transaction left the phone, but nothing shows whether a block took it.
struct UnconfirmedError: Error {}

private let noGas = "This wallet does not have enough ETH to pay for gas."
private let refusals = [
    ("USER already Exist", "This wallet already has an account."),
    ("Username cannot be empty", "Enter a name first."),
    ("User cannot add themselves as friend", "That is your own address."),
    ("These User are already friends", "You are already friends with this person."),
    ("User is not registered", "That address has no account here yet. Ask them to create one first."),
    ("Name is too long", "That name is too long. Choose a shorter one."),
    ("Message is too long", "This message is too long to store. Split it in two."),
    ("Bio is too long", "That bio is too long. Shorten it, then save again."),
    ("Avatar is too big", "That picture is too big to store. Try another one."),
    ("create an account first", "Create an account first."),
    ("You are not friend with the given user", "Add this person as a friend before you write to them."),
    ("insufficient funds", noGas),
    // What a node says when the wallet cannot even cover the estimate.
    ("gas required exceeds allowance", noGas),
]

func describe(_ error: Error, fallback: String) -> String {
    if error is UnconfirmedError {
        return "No confirmation came back. Check whether it worked before you try again."
    }
    guard let message = (error as? NodeError)?.message else { return fallback }
    return refusals.first { message.localizedCaseInsensitiveContains($0.0) }?.1 ?? fallback
}
