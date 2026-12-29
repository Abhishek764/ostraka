import XCTest

/// Drives the real app against a local Hardhat chain that already has Bo on it.
/// `scripts/mobileTestChain.js` starts that chain.
@MainActor
final class ChatFlowTests: XCTestCase {
    private static let node = "http://127.0.0.1:8546"
    private let app = XCUIApplication()

    override func setUp() async throws {
        continueAfterFailure = false
        app.launchEnvironment = [
            "OSTRAKA_RPC_URL": Self.node,
            "OSTRAKA_CONTRACT": "0x5FbDB2315678afecb367f032d93F642f64180aa3",
        ]
    }

    func testFromAnEmptyPhoneToAConversation() async throws {
        app.launch()
        tap("Create a wallet")

        let address = app.staticTexts["address"]
        XCTAssertTrue(address.waitForExistence(timeout: 20))
        keepScreenshot("1 fund")
        try await fund(address.label)

        let name = app.textFields["Your name"]
        XCTAssertTrue(name.waitForExistence(timeout: 20))
        name.tap()
        name.typeText("Ada")
        tap("Create account")

        tap("Find people")
        keepScreenshot("2 people")
        tap("Add Bo as a friend")
        tap("Add friend")
        tap("Open chat with Bo")

        let composer = app.textFields["Write a public message"].firstMatch.exists
            ? app.textFields["Write a public message"].firstMatch : app.textViews["Write a public message"].firstMatch
        XCTAssertTrue(composer.waitForExistence(timeout: 10))
        composer.tap()
        composer.typeText("Hello from iOS")
        tap("Send")
        XCTAssertTrue(app.staticTexts["Hello from iOS"].waitForExistence(timeout: 10))
        // Bo answers every message, which proves that news reaches an open chat.
        XCTAssertTrue(app.staticTexts["Got it: Hello from iOS"].waitForExistence(timeout: 30))
        XCTAssertFalse(app.staticTexts["Waiting for a block…"].exists)
        keepScreenshot("3 chat")

        // The wallet, the account and the messages outlive the app.
        app.terminate()
        app.launch()
        XCTAssertTrue(app.staticTexts["Got it: Hello from iOS"].waitForExistence(timeout: 30))
        keepScreenshot("4 chats")
        tap("Your account")
        tap("Show recovery phrase")
        XCTAssertEqual(app.staticTexts["phrase"].label.split(separator: " ").count, 12)

        app.staticTexts["Edit profile"].firstMatch.exists ? app.staticTexts["Edit profile"].firstMatch.tap() : tap("Edit profile")
        tap("Jar")
        keepScreenshot("5 profile")
        app.swipeUp()
        tap("Save profile")
        XCTAssertTrue(app.staticTexts["Your address"].waitForExistence(timeout: 30) || app.staticTexts["YOUR ADDRESS"].exists)
    }

    private func tap(_ label: String) {
        let button = app.buttons[label].firstMatch
        XCTAssertTrue(button.waitForExistence(timeout: 30), "No button called \(label)")
        let isReady = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: button)
        XCTAssertEqual(XCTWaiter.wait(for: [isReady], timeout: 15), .completed, "\(label) stayed disabled")
        button.tap()
    }

    private func fund(_ address: String) async throws {
        var request = URLRequest(url: URL(string: Self.node)!)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = Data(
            #"{"jsonrpc":"2.0","id":1,"method":"hardhat_setBalance","params":["\#(address)","0xde0b6b3a7640000"]}"#.utf8
        )
        let (data, _) = try await URLSession.shared.data(for: request)
        XCTAssertFalse(String(decoding: data, as: UTF8.self).contains("error"))
    }

    private func keepScreenshot(_ name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
