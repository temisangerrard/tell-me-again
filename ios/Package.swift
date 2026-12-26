// swift-tools-version: 5.9
// Runs the app's model, API and audio-file tests on a Mac with `swift test`, no simulator needed.
// The app itself is built from TellMeAgain.xcodeproj.
import PackageDescription

let package = Package(
    name: "TellMeAgain",
    platforms: [.macOS(.v14), .iOS(.v17)],
    targets: [
        .target(name: "TellMeAgain", path: "TellMeAgain",
                exclude: ["App", "Design", "Views", "Audio/Recorder.swift", "Assets.xcassets", "Resources", "PrivacyInfo.xcprivacy"],
                sources: ["Model", "API", "Audio"]),
        .testTarget(name: "TellMeAgainTests", dependencies: ["TellMeAgain"], path: "TellMeAgainTests"),
    ]
)
