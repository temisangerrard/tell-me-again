import SwiftUI

/// Asked once, plainly, before any audio or words leave the phone (js/privacy.js `askTxConsent`).
struct WriteUpConsentSheet: View {
    var mine = false
    var answer: (Bool) -> Void
    @State private var showPrivacy = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text("Write up the stories?")
                        .font(Theme.display(30, relativeTo: .title))
                        .accessibilityAddTraits(.isHeader)
                    Text("The audio goes to Cloudflare's speech-to-text service and the words come back. A writing model on Cloudflare then turns the interview into one story, in \(mine ? "your" : "their") own words. Neither of us keeps the audio or the words. Turn it off any time under Family.")
                        .foregroundStyle(Theme.text)
                    Button("Privacy") { showPrivacy = true }
                        .font(.callout.weight(.semibold))
                }
                .padding(24)
            }
            .safeAreaInset(edge: .bottom) {
                VStack(spacing: 8) {
                    Button("Yes, write them up") { answer(true) }.buttonStyle(PrimaryButtonStyle())
                    Button("Not now") { answer(false) }
                        .font(.body.weight(.semibold)).foregroundStyle(Theme.muted)
                        .frame(maxWidth: .infinity, minHeight: 44)
                }
                .padding(.horizontal, 24).padding(.bottom, 12)
                .background(Theme.bg)
            }
            .background(Theme.bg.ignoresSafeArea())
            .navigationDestination(isPresented: $showPrivacy) { PrivacyView() }
        }
        .presentationDetents([.medium, .large])
    }
}

/// Recording permission belongs to the person speaking (js/privacy.js `recordingPermission`).
struct RecordingPermissionSheet: View {
    var answer: (Bool) -> Void
    @State private var agreed = false

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            Text("Allow this recording?")
                .font(Theme.display(30, relativeTo: .title))
                .accessibilityAddTraits(.isHeader)
            Text("The recording stays on this phone.")
            Button { agreed.toggle() } label: {
                HStack(alignment: .firstTextBaseline, spacing: 12) {
                    Image(systemName: agreed ? "checkmark.square.fill" : "square")
                        .font(.title2)
                        .foregroundStyle(agreed ? Theme.accent : Theme.muted)
                    Text("Everyone being recorded is 16 or older, or has a parent or guardian present and agreeing.")
                        .foregroundStyle(Theme.text)
                        .multilineTextAlignment(.leading)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(agreed ? [.isSelected] : [])
            .accessibilityValue(agreed ? "Checked" : "Not checked")
            Spacer(minLength: 0)
            Button("Allow recording") { answer(true) }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(!agreed)
            Button("Not now") { answer(false) }
                .font(.body.weight(.semibold)).foregroundStyle(Theme.muted)
                .frame(maxWidth: .infinity, minHeight: 44)
        }
        .padding(24)
        .background(Theme.bg.ignoresSafeArea())
        .presentationDetents([.medium, .large])
    }
}
