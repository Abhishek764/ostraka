import Foundation

/** The network and contract the app talks to. */
struct Config {
    let contract: String
    let rpcURL: URL
    let chainID: UInt64
    let chainName: String

    static let faucet = URL(string: "https://docs.base.org/base-chain/network-information/network-faucets")!

    private static let baseSepolia = Config(
        contract: "0x72241659c06f13469422417e567a6A498a38b06b",
        rpcURL: URL(string: "https://sepolia.base.org")!,
        chainID: 84532,
        chainName: "Base Sepolia"
    )

    #if DEBUG
    /// The UI tests point a debug build at a local chain.
    static let current: Config = {
        let environment = ProcessInfo.processInfo.environment
        guard let contract = environment["OSTRAKA_CONTRACT"],
              let url = environment["OSTRAKA_RPC_URL"].flatMap(URL.init(string:)) else { return baseSepolia }
        return Config(contract: contract, rpcURL: url, chainID: 31337, chainName: "Hardhat local")
    }()
    #else
    static let current = baseSepolia
    #endif
}
