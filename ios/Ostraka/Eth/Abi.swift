import BigInt
import CryptoSwift
import Foundation
import Web3Core

private let wordSize = 32
private let addressSize = 20

extension Data {
    var hex: String { "0x" + map { String(format: "%02x", $0) }.joined() }

    init?(hex text: String) {
        let digits = Array(text.hasPrefix("0x") ? text.dropFirst(2) : Substring(text))
        guard digits.count.isMultiple(of: 2) else { return nil }
        var bytes = [UInt8]()
        for index in stride(from: 0, to: digits.count, by: 2) {
            guard let byte = UInt8(String(digits[index...index + 1]), radix: 16) else { return nil }
            bytes.append(byte)
        }
        self.init(bytes)
    }
}

func checksumAddress(_ address: String) -> String? { EthereumAddress.toChecksumAddress(address) }

/// The values the Ostraka contract takes.
enum Arg {
    case address(String)
    case number(Int)
    case bool(Bool)
    case text(String)
    case bytes(Data)
    case addresses([String])
}

struct AbiError: Error {
    let reason: String
}

enum Abi {
    /// How a log names its event.
    static func topic(_ event: String) -> String { Data(event.utf8).sha3(.keccak256).hex }

    static func encodeCall(_ signature: String, _ args: [Arg]) throws -> Data {
        var heads = Data()
        var tails = Data()
        func appendTail(_ tail: Data) {
            heads += number(args.count * wordSize + tails.count)
            tails += tail
        }
        for arg in args {
            switch arg {
            case .address(let value): heads += try address(value)
            case .number(let value): heads += number(value)
            case .bool(let value): heads += number(value ? 1 : 0)
            case .text(let value): appendTail(bytes(Data(value.utf8)))
            case .bytes(let value): appendTail(bytes(value))
            case .addresses(let values): appendTail(try values.reduce(number(values.count)) { try $0 + address($1) })
            }
        }
        return Data(signature.utf8).sha3(.keccak256).prefix(4) + heads + tails
    }

    private static func number(_ value: Int) -> Data { leftPad(BigUInt(value).serialize()) }
    private static func leftPad(_ value: Data) -> Data { Data(count: wordSize - value.count) + value }

    private static func address(_ value: String) throws -> Data {
        guard let raw = Data(hex: value), raw.count == addressSize else { throw AbiError(reason: "Not an address") }
        return leftPad(raw)
    }

    private static func bytes(_ value: Data) -> Data {
        let padding = (wordSize - value.count % wordSize) % wordSize
        return number(value.count) + value + Data(count: padding)
    }
}

/// Reads the fields of one tuple. Every offset inside it counts from `base`.
struct AbiReader {
    private let data: [UInt8]
    private let base: Int

    init(_ data: Data) {
        self.init(data: Array(data), base: 0)
    }

    private init(data: [UInt8], base: Int) {
        self.data = data
        self.base = base
    }

    func uint(_ slot: Int) throws -> BigUInt { BigUInt(Data(try word(at: base + slot * wordSize))) }
    func bool(_ slot: Int) throws -> Bool { try uint(slot) != 0 }
    func text(_ slot: Int) throws -> String { String(decoding: try bytes(slot), as: UTF8.self) }

    func address(_ slot: Int) throws -> String {
        let raw = Data(try word(at: base + slot * wordSize).suffix(addressSize))
        guard let address = checksumAddress(raw.hex) else { throw AbiError(reason: "Not an address") }
        return address
    }

    func bytes(_ slot: Int) throws -> Data {
        let start = try target(slot)
        return Data(try slice(at: start + wordSize, count: number(at: start)))
    }

    /// An array of tuples that hold at least one text or bytes field.
    func tuples<T>(_ slot: Int, _ read: (AbiReader) throws -> T) throws -> [T] {
        let start = try target(slot)
        let items = AbiReader(data: data, base: start + wordSize)
        return try (0..<number(at: start)).map { try read(AbiReader(data: data, base: items.target($0))) }
    }

    private func target(_ slot: Int) throws -> Int { base + (try number(at: base + slot * wordSize)) }

    /// Offsets and lengths. None can honestly be larger than the data itself.
    private func number(at start: Int) throws -> Int {
        let value = BigUInt(Data(try word(at: start)))
        guard value <= BigUInt(data.count) else { throw AbiError(reason: "Offset is out of range") }
        return Int(value)
    }

    private func word(at start: Int) throws -> ArraySlice<UInt8> { try slice(at: start, count: wordSize) }

    private func slice(at start: Int, count: Int) throws -> ArraySlice<UInt8> {
        guard start >= 0, count >= 0, start <= data.count - count else {
            throw AbiError(reason: "Answer from the node is cut short")
        }
        return data[start..<start + count]
    }
}
