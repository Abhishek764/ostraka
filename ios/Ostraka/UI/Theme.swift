import SwiftUI

extension Color {
    init(rgb: UInt32) {
        self.init(
            red: Double(rgb >> 16 & 0xFF) / 255, green: Double(rgb >> 8 & 0xFF) / 255, blue: Double(rgb & 0xFF) / 255
        )
    }
}

enum Theme {
    static let paper = Color(rgb: 0xFAF7EF)
    static let paperGreen = Color(rgb: 0xE9F8EF)
    static let ink = Color(rgb: 0x0C1C16)
    static let muted = Color(rgb: 0x54655D)
    static let rule = Color(rgb: 0xCBD6C9)
    static let accent = Color(rgb: 0x007948)
    static let accentSoft = Color(rgb: 0xA9E8C6)
    static let light = Color(rgb: 0xFFFDF1)
    static let error = Color(rgb: 0xBE2323)

    // The dark green ground of the first screens.
    static let field = Color(rgb: 0x053122)
    static let fieldInk = Color(rgb: 0xF6F2E3)
    static let fieldMuted = Color(rgb: 0xC4D7C7)
    static let fieldRule = Color(rgb: 0x2E5746)
    static let fieldError = Color(rgb: 0xFBA587)
    static let clay = Color(rgb: 0xE68A58)

    static let tints: [Color] =
        [0xEEC1BF, 0xF2CFAF, 0xEEE4B4, 0xA8E2C2, 0xB1DDE6, 0xBFCAE9, 0xDAC1DE].map { Color(rgb: $0) }
}

/// The filled button for the one main action of a screen.
struct PrimaryButtonStyle: ButtonStyle {
    var fill = Theme.accent
    var ink = Theme.light
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .frame(maxWidth: .infinity, minHeight: 52)
            .foregroundStyle(ink)
            .background(fill, in: .rect(cornerRadius: 12))
            .opacity(isEnabled ? (configuration.isPressed ? 0.8 : 1) : 0.5)
    }
}

struct PlainButtonStyle: ButtonStyle {
    var border = Theme.rule
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.medium))
            .frame(maxWidth: .infinity, minHeight: 48)
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(border))
            .contentShape(.rect)
            .opacity(isEnabled ? (configuration.isPressed ? 0.6 : 1) : 0.5)
    }
}
