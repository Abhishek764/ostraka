import SwiftUI
import UIKit

/// The labels of the ready-made designs. The position is what the chain stores.
let designs = ["Fish", "Boat", "Sun", "Jar", "Waves", "Bird", "Leaf", "Star"]

/// The contract refuses anything bigger.
private let maxAvatarBytes = 4096
private let pictureSize = 96
private let maxShownSize = 1024
private let qualities = [0.75, 0.55, 0.35, 0.2, 0.1]
private let pictureTypes: Set = ["public.jpeg", "public.png", "org.webmproject.webp"]

func design(of avatar: Data) -> Int? {
    guard avatar.count == 1, let index = avatar.first.map(Int.init), designs.indices.contains(index) else { return nil }
    return index
}

/// The stored picture, or nil. Anyone can store anything, so this checks the size first:
/// a small file can claim to be a picture that would fill the phone's memory.
func picture(of avatar: Data) -> UIImage? {
    guard avatar.count > 1,
          let source = CGImageSourceCreateWithData(avatar as CFData, nil),
          let type = CGImageSourceGetType(source) as String?, pictureTypes.contains(type),
          let facts = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
          let width = facts[kCGImagePropertyPixelWidth] as? Int, let height = facts[kCGImagePropertyPixelHeight] as? Int,
          (1...maxShownSize).contains(max(width, height)),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
    else { return nil }
    return UIImage(cgImage: image)
}

/// Crops and shrinks a picture until the contract accepts it. Redrawing also drops its location data.
func avatar(from file: Data) throws -> Data {
    guard let image = UIImage(data: file), image.size.width > 0, image.size.height > 0 else {
        throw AppError("Could not open that file. Try another picture.")
    }
    let side = CGFloat(pictureSize)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let square = UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: format).image { context in
        UIColor.white.setFill()
        context.fill(CGRect(x: 0, y: 0, width: side, height: side))
        let scale = side / min(image.size.width, image.size.height)
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        image.draw(in: CGRect(x: (side - size.width) / 2, y: (side - size.height) / 2, width: size.width, height: size.height))
    }
    for quality in qualities {
        if let data = square.jpegData(compressionQuality: quality), data.count <= maxAvatarBytes { return data }
    }
    throw AppError("That picture is too detailed to store. Try a simpler one.")
}

struct AvatarView: View {
    let name: String
    let address: String
    let avatar: Data?
    var size: CGFloat = 46

    /// The tint comes from the address, so two people with one name still look different.
    private var tint: Color {
        Theme.tints[Int((UInt64(address.dropFirst(2).prefix(8), radix: 16) ?? 0) % UInt64(Theme.tints.count))]
    }

    var body: some View {
        ZStack {
            tint
            if let picture = avatar.flatMap(picture(of:)) {
                Image(uiImage: picture).resizable().scaledToFill()
            } else if let index = avatar.flatMap(design(of:)) {
                DesignMark(index: index).frame(width: size * 0.6, height: size * 0.6)
            } else {
                Text(firstLetter(of: name)).font(.system(size: size * 0.44, weight: .semibold))
            }
        }
        .foregroundStyle(Theme.ink)
        .frame(width: size, height: size)
        .clipShape(.rect(cornerRadius: size / 4.4))
        .accessibilityHidden(true)
    }
}

struct DesignMark: View {
    let index: Int
    var body: some View { Image("design-\(index)").resizable().scaledToFit() }
}

func firstLetter(of name: String) -> String { name.trimmed.first.map { String($0).localizedUppercase } ?? "?" }
