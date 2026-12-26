import SwiftUI

struct AccountRootView: View {
    @ObservedObject var store: Store
    var body: some View {
        if let account = store.account {
            AccountGate(store: store, account: account)
        } else {
            HomeView()
        }
    }
}

private struct AccountGate: View {
    @ObservedObject var store: Store
    @ObservedObject var account: AccountSession
    @Environment(\.scenePhase) private var scenePhase
    @State private var libraryRequested = false

    var body: some View {
        Group {
            if account.canCreate || libraryRequested || !store.interviews.isEmpty || !store.family.people.isEmpty || !store.family.myName.isEmpty {
                HomeView(initialTab: libraryRequested ? 2 : 0)
            } else {
                NavigationStack {
                    SignInView(account: account, openLibrary: { libraryRequested = true })
                }
            }
        }
        .task { await account.refresh() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { Task { await account.refresh() } }
        }
    }
}

struct SignInView: View {
    @ObservedObject var account: AccountSession
    var dismissOnSuccess = false
    var openLibrary: (() -> Void)?
    @State private var email = ""
    @State private var code = ""
    @State private var accepted = false
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text("Tell Me Again").font(Theme.display(36, relativeTo: .largeTitle)).accessibilityAddTraits(.isHeader)
                if let pending = account.pendingEmail {
                    Text("Check your email").font(Theme.display(27))
                    Text(pending).foregroundStyle(Theme.muted)
                    TextField("Six-digit code", text: $code)
                        .keyboardType(.numberPad)
                        .textContentType(.oneTimeCode)
                        .textFieldStyle(.roundedBorder)
                        .onChange(of: code) { _, value in code = String(value.filter { $0.isASCII && $0.isNumber }.prefix(6)) }
                    Button("Verify code") { Task { await account.verify(code: code, acceptedTerms: accepted) } }
                        .buttonStyle(PrimaryButtonStyle()).disabled(account.busy || code.count != 6 || !accepted)
                    Button("Resend code") { Task { await account.sendCode(email: pending, acceptedTerms: accepted) } }
                        .buttonStyle(SecondaryButtonStyle()).disabled(account.busy)
                    Button("Change email") { account.resetCode(); code = "" }.disabled(account.busy)
                } else {
                    Text("Sign in or create an account").font(Theme.display(27))
                    TextField("Email address", text: $email)
                        .keyboardType(.emailAddress)
                        .textContentType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .textFieldStyle(.roundedBorder)
                    Toggle("I accept the terms of use and have read the privacy notice.", isOn: $accepted)
                    HStack(spacing: 20) {
                        NavigationLink("Terms of use") { AccountTermsView() }
                        NavigationLink("Privacy notice") { PrivacyView() }
                    }.font(.callout)
                    Button("Send code") { Task { await account.sendCode(email: email, acceptedTerms: accepted) } }
                        .buttonStyle(PrimaryButtonStyle()).disabled(account.busy || !accepted || email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    if let openLibrary {
                        Button("Restore a backup") { openLibrary() }.buttonStyle(SecondaryButtonStyle())
                    }
                }
                if account.busy { ProgressView() }
                if let error = account.error { Text(error).foregroundStyle(Theme.danger).accessibilityAddTraits(.updatesFrequently) }
            }
            .padding(24).frame(maxWidth: 520, alignment: .leading).frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Theme.bg.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: account.canCreate) { _, signedIn in
            if signedIn && dismissOnSuccess { dismiss() }
        }
        .onAppear {
            email = account.pendingEmail ?? account.email ?? email
            // A pending code may survive navigation on this screen only after the user already accepted.
            accepted = account.pendingEmail != nil
        }
    }
}

/// An existing local library remains available after sign-out, including account deletion.
struct AccountSettingsSection: View {
    @ObservedObject var account: AccountSession
    @State private var confirmSignOut = false
    @State private var confirmDelete = false

    var body: some View {
        Section("Account") {
            if account.canCreate {
                if let email = account.email { Text(email).foregroundStyle(Theme.muted) }
                Button("Sign out") { confirmSignOut = true }.disabled(account.busy)
                Button("Delete account", role: .destructive) { confirmDelete = true }.disabled(account.busy)
            } else {
                NavigationLink("Sign in or create an account") { SignInView(account: account, dismissOnSuccess: true) }
                if account.email != nil {
                    Button("Clear expired sign-in") { confirmSignOut = true }.disabled(account.busy)
                }
            }
            if account.offline && account.canCreate { Text("Offline").foregroundStyle(Theme.muted) }
            if account.busy { ProgressView() }
            if let error = account.error { Text(error).foregroundStyle(Theme.danger) }
        }
        .confirmationDialog("Sign out of Tell Me Again?", isPresented: $confirmSignOut, titleVisibility: .visible) {
            Button("Sign out", role: .destructive) { Task { await account.signOut() } }
        } message: {
            Text("Saved stories and recordings stay on this phone.")
        }
        .confirmationDialog("Delete your account?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete account", role: .destructive) { Task { await account.deleteAccount() } }
        } message: {
            Text("Your email and account access will be removed. Family recordings, stories and backups stay on this phone.")
        }
    }
}

struct AccountTermsView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Terms of use").font(Theme.display(34, relativeTo: .largeTitle)).accessibilityAddTraits(.isHeader)
                Text("Keep your sign-in code private. Use an email address you control.")
                Text("Only record people who agree. A parent or guardian must agree and be present when recording anyone under 16.")
                Text("You control your family library. Keep a protected backup before changing phones. Use recordings or stories only with the people’s permission.")
                Text("Writing with AI is optional and requires separate consent. Review the result before sharing it.")
                Link("Apple standard app licence", destination: URL(string: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")!)
                NavigationLink("Privacy notice") { PrivacyView() }
                Link("Support", destination: URL(string: "https://tellagain.app/ios-support")!)
            }.padding(24).frame(maxWidth: 620, alignment: .leading).frame(maxWidth: .infinity)
        }.background(Theme.bg.ignoresSafeArea()).navigationBarTitleDisplayMode(.inline)
    }
}
