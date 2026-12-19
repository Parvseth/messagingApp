# ONE — Complete Technical Architecture & Concepts Guide

> **Purpose of this document:** This is a complete, plain-English breakdown of every technology, computer science concept, security mechanism, runtime flow, and build tool used inside the **ONE** messaging app (`c:\messaging_folder\messaging`). You can paste this file into any LLM (or study it section by section) so nothing in this repository feels like "magic."

> **How to learn from this with another LLM:** Paste this document and say:  
> *"Act as a patient senior mobile engineer teaching a beginner. Walk me through Section X of this document one concept at a time using analogies, small code examples, and short quiz questions before moving to the next section."*

---

## 1. Big Picture: What This App Is

**ONE** is a **1:1 (two-person only), offline-first, end-to-end encrypted (E2EE) mobile messaging app** for Android and iOS.

It combines five major engineering areas:

1. **Cross-platform mobile UI** — React Native + Expo SDK 54 + Expo Router (write once in TypeScript, runs natively on Android & iOS).
2. **Client-side state & offline-first storage** — Zustand + AsyncStorage (tiny app state) + SQLite (local message database & outbox queue).
3. **End-to-End Encryption (E2EE)** — TweetNaCl cryptography + a custom Double Ratchet implementation so the server never sees readable messages.
4. **Zero-trust cloud backend** — Firebase (Auth, Firestore, Storage, Realtime Database, Cloud Functions) used purely to route *already encrypted* blobs and signals between two phones.
5. **Real-time peer-to-peer calling & device security** — WebRTC (direct audio/video), biometric locking, screenshot blocking, and silent background push notifications.

```mermaid
flowchart LR
    subgraph PhoneA["Phone A (Sender)"]
        UI_A["React Native UI (app/)"]
        Store_A["Zustand + AsyncStorage"]
        DB_A["SQLite (localDatabase.ts)"]
        Crypto_A["TweetNaCl + Ratchet (cryptoService.ts)"]
        Keystore_A["SecureStore (private keys)"]
    end

    subgraph Cloud["Firebase (Zero-Trust Relay)"]
        Auth["Firebase Auth (UIDs)"]
        FS["Firestore (encrypted messages, invites, pairs, WebRTC signaling)"]
        Storage["Firebase Storage (encrypted images & docs)"]
        RTDB["Realtime Database (online/offline presence)"]
        Func["Cloud Functions (onMessageCreate)"]
    end

    subgraph ExpoPush["Expo Push Service"]
        Push["Data-only silent push"]
    end

    subgraph PhoneB["Phone B (Recipient)"]
        UI_B["React Native UI"]
        DB_B["SQLite"]
        Crypto_B["TweetNaCl + Ratchet"]
        BG_B["Background Task (backgroundTasks.ts)"]
    end

    UI_A --> Crypto_A
    Crypto_A --> DB_A
    DB_A -->|"ciphertext + nonce + DH key"| FS
    Crypto_A -->|"encrypted JSON blob"| Storage
    UI_A <--> Store_A
    Keystore_A -.-> Crypto_A
    FS -->|"triggers"| Func
    Func --> Push
    Push --> BG_B
    FS -->|"real-time onSnapshot"| UI_B
    UI_B --> Crypto_B
    Crypto_B --> DB_B
    PhoneA <-->|"WebRTC P2P media (audio/video)"| PhoneB
    PhoneA <--> RTDB
    PhoneB <--> RTDB
    Auth -.-> FS
    Auth -.-> Storage
```

---

## 2. Project Folder Map (What Every File Does)

### Top-level App & Config Files
| Path | Purpose |
| :--- | :--- |
| `package.json` | Lists all JavaScript dependencies, React Native/Expo versions, and npm scripts (`start`, `android`, `ios`, `web`, `lint`, `test`, `postinstall`). |
| `app.json` | Expo app configuration: app name (`ONE`), URL scheme (`oneapp://`), Android package (`com.parvsethsteam.one`), iOS bundle ID, requested OS permissions, native plugins, and EAS `projectId`. |
| `eas.json` | Configures **EAS Build** cloud build profiles (`development`, `preview` APK, `production` AAB/IPA) and embedded `EXPO_PUBLIC_*` environment variables for `preview`. |
| `tsconfig.json` | TypeScript compiler settings (`strict: true`, path alias `@/*` → `src/*`). |
| `babel.config.js` | Tells Babel how to transform modern TypeScript/JSX into JavaScript that React Native can execute, and resolves the `@/` import alias. |
| `metro.config.js` | Configures **Metro**, the React Native bundler (adds `.cjs` support and disables `unstable_enablePackageExports` for compatibility with packages like Firebase). |
| `eslint.config.mjs` & `.prettierrc` | Static code analysis (ESLint) and formatting rules (Prettier). |
| `jest.config.js` & `jest.setup.js` | Automated unit/component test runner config and global mocks for native/cloud libraries. |
| `firestore.rules` | Server-side authorization & schema rules for Cloud Firestore. |
| `storage.rules` | Server-side upload rules for Firebase Storage. |
| `.env` / `.env.example` | Environment variables (`EXPO_PUBLIC_FIREBASE_*`) injected at bundle time by Expo. |
| `android/` | Generated native Android project (Java/Kotlin/Gradle) created by Expo prebuild to compile an `.apk` / `.aab`. |

### Screens (`app/` — File-Based Routing via Expo Router)
| File | Route | Role |
| :--- | :--- | :--- |
| `app/_layout.tsx` | Root wrapper | Loads random-value polyfill, registers background notification task, enables OS screenshot blocking, starts offline outbox network listener, wraps app in `GestureHandlerRootView`, `BiometricLock`, `SafeAreaProvider`, and navigation `Stack`. |
| `app/(auth)/_layout.tsx` | Auth stack | Stack navigator for onboarding/login screens (`slide_from_right`). |
| `app/(auth)/welcome.tsx` | `/welcome` | Landing screen introducing Zero Noise, E2EE, and Simple Pairing. |
| `app/(auth)/phone-login.tsx` | `/phone-login` | Phone number + OTP UI. Currently uses a mocked OTP delay and Firebase Anonymous Auth to get a real UID. |
| `app/(auth)/create-profile.tsx` | `/create-profile` | Pick avatar image + display name, write profile to Firestore `users/{uid}`, update Zustand store, navigate to `/pair/generate`. |
| `app/pair/_layout.tsx` | Pair stack | Stack navigator for pairing screens (`slide_from_bottom`). |
| `app/pair/generate.tsx` | `/pair/generate` | Generates a 6-char invite code, stores it in Firestore `invites/{code}`, displays QR code (`oneapp://pair/CODE`), lets user share link, and listens via `onSnapshot` for the peer to accept. |
| `app/pair/accept.tsx` | `/pair/accept` | Lets the second user scan the QR code with the camera or type the code manually, creates a Firestore `pairs/{pairId}` document, updates the invite, and enters `/(main)`. |
| `app/(main)/_layout.tsx` | Main stack | Navigator for the main app (`index`, `vault`, modal `settings`). |
| `app/(main)/index.tsx` | `/` (chat) | Main 1:1 chat screen using `FlashList`, `MessageBubble`, `AttachmentSheet`, `ImageViewer`, `CallScreen`, View Once toggle, Firestore real-time listener, and SQLite persistence. |
| `app/(main)/vault.tsx` | `/vault` | Shared Photos gallery tab and To-Do list tab with add/check/delete modal. |
| `app/(main)/settings.tsx` | `/settings` | Modal screen for Profile/Privacy/Keys info alerts, notification switches, and Unpair confirmation. |

### UI Components (`src/components/`)
| File | Role |
| :--- | :--- |
| `BiometricLock.tsx` | Wraps the app in an overlay that requires Face ID / Fingerprint / device PIN on launch and when returning after >30 seconds in background. |
| `chat/MessageBubble.tsx` | Memoized chat bubble supporting text, image, document, contact, location, event, View Once reveal/self-destruct, TTL timer badge, delivery ticks, and accessibility labels. |
| `chat/AttachmentSheet.tsx` | Bottom-sheet `Modal` with a 4-column grid of attachment actions (Camera, Gallery, Document, Contact, Location, Event, Ping, Capsule). |
| `chat/ImageViewer.tsx` | Full-screen dark image viewer `Modal` with close/save/share controls and safe-area padding. |
| `chat/CallScreen.tsx` | Video call screen displaying remote video, picture-in-picture local video, mute mic, toggle camera, and hang-up controls. |

### Business Logic & Services (`src/services/`, `src/store/`, `src/config/`, `src/types/`)
| File | Role |
| :--- | :--- |
| `src/config/firebase.ts` | Initializes Firebase app once (guarding against hot-reload duplicates), exports `db`/`firestore`, `storage`, `rtdb`, and `auth` persisted to `AsyncStorage`. |
| `src/store/useAppStore.ts` | Zustand global store holding `currentUser` and `activePair`, automatically saved to `AsyncStorage`. |
| `src/types/message.ts` | TypeScript interfaces for `MessageEnvelope` (what goes to the server) and decrypted payloads (`TextPayload`, `MediaPayload`, `LocationPayload`, `ContactPayload`, `EventPayload`). |
| `src/services/cryptoService.ts` | `CryptoService` (X25519 key generation, ECDH shared key, NaCl box encrypt/decrypt for text & binary, HMAC-based KDF, symmetric & root ratchets) and `RatchetState` (full Double Ratchet state machine). |
| `src/services/secureStoreService.ts` | Wraps `expo-secure-store` (iOS Keychain / Android Keystore) to store private identity keys encrypted by device hardware. |
| `src/services/authSetup.ts` | Helper to generate a user's keypair once, save the private key locally, publish the public key to Firestore, and fetch a peer's public key. |
| `src/services/localDatabase.ts` | Synchronous SQLite layer (`one_local.db`) with two tables: `messages` (decrypted local history) and `pending_outbox` (encrypted envelopes waiting for internet). |
| `src/services/messageService.ts` | Encrypts outgoing payloads, saves optimistically to SQLite, queues in outbox, syncs to Firestore when online via NetInfo, decrypts incoming envelopes, and updates delivery/read status. |
| `src/services/mediaService.ts` | Picks an image, reads it as binary, encrypts with `CryptoService.encryptBinary`, uploads encrypted JSON to Firebase Storage, and downloads/decrypts images back to cache. |
| `src/services/documentService.ts` | Same encrypt-and-upload flow for arbitrary documents via `expo-document-picker`. |
| `src/services/contactService.ts` | Requests contacts permission and formats a contact into a vCard string (`BEGIN:VCARD`). |
| `src/services/eventService.ts` | Requests calendar permission and inserts an event into the device's default calendar. |
| `src/services/webrtcService.ts` | Manages `RTCPeerConnection`, local camera/mic streams, SDP offer/answer exchange, and ICE candidates over Firestore. |
| `src/services/presenceService.ts` | Tracks online/offline status using Firebase Realtime Database `.info/connected` and `onDisconnect()`. |
| `src/services/notificationService.ts` | Requests push notification permissions, registers Android channel, gets Expo Push Token, saves to Firestore `users/{uid}`. |
| `src/services/backgroundTasks.ts` | Registers `BACKGROUND-NOTIFICATION-TASK` with `expo-task-manager` to wake up on silent pushes, fetch ciphertext, decrypt locally, save to SQLite, and show a local OS notification. |

### Cloud Backend (`functions/`) & Tests (`__tests__/`)
| File | Role |
| :--- | :--- |
| `functions/src/index.ts` | Firebase Cloud Function (`onMessageCreate`) that fires whenever a document is added to `messages/{messageId}` and sends a **silent data-only push** via Expo's push API (never includes plaintext). |
| `__tests__/*.test.ts(x)` | 7 Jest test suites (43 tests) covering `cryptoService`, `messageService`, `useAppStore`, `GeneratePairScreen`, `AcceptPairScreen`, `ChatScreen`, `WelcomeScreen`, `PhoneLoginScreen`, `CreateProfileScreen`, `SettingsScreen`, `VaultScreen`, and `BiometricLock`. |

---

## 3. Core Technologies Explained (What Each One Does & Why It's Here)

### 3.1 Language & UI Framework
- **TypeScript (`~5.9.2`):** JavaScript with static type checking. Instead of discovering a typo like `msg.decrypted` vs `msg.decryptedPayload` when the app crashes on a phone, TypeScript catches mismatches before you even run it.
- **React (`19.1.0`):** UI library built around *components* (reusable functions that return UI), *state* (`useState` — data that triggers a re-render when changed), *effects* (`useEffect` — code that runs after render, like opening a database listener), and *hooks* (`useCallback`, `useRef`).
- **React Native (`0.81.5`):** Renders real native iOS/Android views (`<View>`, `<Text>`, `<TextInput>`) instead of web HTML (`<div>`, `<p>`). Your JavaScript code runs inside a JS engine (Hermes) and talks to native OS APIs over a fast native interface (JSI / New Architecture).
- **Expo (`^54.0.36`):** A toolchain and suite of pre-built native modules (`expo-camera`, `expo-sqlite`, `expo-secure-store`, etc.) so you don't have to write Kotlin or Swift for common phone features.
- **Expo Router (`~6.0.24`):** File-system-based navigation. Any `.tsx` file inside `app/` automatically becomes a screen. Folders in parentheses like `(auth)` and `(main)` are **route groups** — they organize files and give them separate layouts without appearing in the URL.
- **Safe Area Context (`react-native-safe-area-context`):** Phones have camera notches, Dynamic Islands, and bottom gesture bars. `SafeAreaView` and `useSafeAreaInsets()` add automatic padding so buttons never sit under system UI.
- **FlashList (`@shopify/flash-list`):** A high-performance replacement for React Native's `FlatList`. Instead of creating/destroying UI elements while scrolling a long chat history, it *recycles* existing native view containers for smooth 60 FPS scrolling.

### 3.2 State & Storage Stack
- **Zustand (`^5.0.15`):** A minimal global state manager. Any screen can call `useAppStore()` to read or update `currentUser` and `activePair` without passing props through every layer of components. Combined with `persist` middleware, it automatically saves that JSON into `AsyncStorage`.
- **AsyncStorage (`@react-native-async-storage/async-storage`):** Simple, *unencrypted* key-value storage on the phone (like `localStorage` on the web). Used for small non-secret data like Zustand state and Firebase Auth session tokens.
- **SQLite (`expo-sqlite`):** A full embedded relational SQL database stored as a single file (`one_local.db`) on the device. Configured with **WAL (Write-Ahead Logging)** mode so reads and writes are fast and resilient against crashes.
- **SecureStore (`expo-secure-store`):** Uses **Android Keystore** / **iOS Keychain** — hardware-backed encrypted storage where private cryptographic keys live so other apps (and usually even users plugging the phone into a PC) cannot read them. The flag `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` ensures keys stay strictly on this device and are never backed up to the cloud.

### 3.3 Firebase (Backend-as-a-Service)
Firebase lets you run a backend without writing or maintaining an Express/Django server. This app uses five Firebase products:
1. **Firebase Auth:** Gives every user a unique cryptographic user ID (`uid`) so security rules know *who* is making a request.
2. **Cloud Firestore:** A NoSQL document database organized into collections (`users`, `invites`, `pairs`, `messages`, `calls`). Its killer feature for chat is **`onSnapshot`** — instead of asking the server "any new messages?" every second (polling), Firestore pushes updates to your phone in real time over a persistent connection.
3. **Firebase Storage:** Object storage for large binary files (encrypted images and documents), returning a download URL.
4. **Firebase Realtime Database (RTDB):** An older JSON tree database that has built-in **presence** support (`.info/connected` and `onDisconnect()`), which Firestore lacks natively.
5. **Cloud Functions (`functions/`):** Serverless TypeScript code running on Google's cloud that automatically triggers on database events (here, `onMessageCreate`).

### 3.4 Cryptography Libraries
- **`react-native-get-random-values`:** Mobile JS environments don't always include the browser's `crypto.getRandomValues()` CSPRNG (cryptographically secure random number generator). This polyfill *must* be imported first (`app/_layout.tsx` and `cryptoService.ts`) so key generation and random nonces are genuinely unpredictable.
- **`tweetnacl`:** A tiny, famous, audited JavaScript implementation of Daniel J. Bernstein's **NaCl** cryptography library. Uses **Curve25519 (X25519)** for key exchange and **XSalsa20-Poly1305** for authenticated encryption.
- **`tweetnacl-auth`:** Provides HMAC-SHA-512-256, used here as a Key Derivation Function (KDF) to turn one secret key into fresh child keys.
- **`tweetnacl-util`:** Converts cleanly between human-readable UTF-8 strings, raw byte arrays (`Uint8Array`), and transport-safe **Base64** strings (because JSON/Firestore cannot store raw binary bytes directly).

### 3.5 Networking, Media & Device Security
- **NetInfo (`@react-native-community/netinfo`):** Detects when the phone goes offline or comes back online so `MessageService` can automatically flush the `pending_outbox`.
- **WebRTC (`react-native-webrtc`):** An open standard allowing two phones to stream audio and video **directly peer-to-peer** with very low latency.
- **Expo Camera (`expo-camera`) & `react-native-qrcode-svg`:** Generate and scan QR codes containing deep links (`oneapp://pair/CODE`).
- **Expo Local Authentication (`expo-local-authentication`):** Connects to Android BiometricPrompt / iOS Face ID & Touch ID / device PIN.
- **Expo Screen Capture (`expo-screen-capture`):** Tells the OS to block screenshots and screen recordings (`FLAG_SECURE` on Android).
- **Expo Notifications & TaskManager:** Handles push notification tokens and background code execution when the app is minimized or killed.

---

## 4. Deep Dive: How Every Feature Actually Works

### 4.1 App Startup (`app/_layout.tsx`)
When the user taps the app icon:
1. `react-native-get-random-values` patches the global random generator.
2. `registerBackgroundTasks()` registers the silent push listener with the OS.
3. `ScreenCapture.preventScreenCaptureAsync()` blocks screenshots at the OS level.
4. `MessageService.startNetworkListener()` watches network changes to retry unsent messages.
5. `BiometricLock` checks `hasHardwareAsync()` and `isEnrolledAsync()`. If biometrics/PIN are enabled, it draws a full-screen lock overlay (`zIndex: 9999`) until `authenticateAsync()` succeeds. It tracks `AppState` (`active` vs `background`) using React refs (to avoid stale closure bugs) and re-locks if the user leaves for more than 30 seconds.
6. Expo Router inspects the app state and mounts the navigator (`(auth)`, `(main)`, or `pair`).

### 4.2 Deep Dive: End-to-End Encryption & The Double Ratchet (`src/services/cryptoService.ts`)

This is the heart of the app. Learn these 7 concepts in order:

1. **Symmetric vs. Asymmetric Encryption**
   - *Symmetric:* One shared secret key locks and unlocks a box. Very fast, used for actual messages. Problem: how do two strangers agree on that secret over the internet without an eavesdropper copying it?
   - *Asymmetric (Public/Private Keypair):* Each user generates a **public key** (safe to share) and a **secret/private key** (never leaves `SecureStore`).
2. **ECDH (Elliptic-Curve Diffie-Hellman) — `computeSharedKey`**
   - Using math on **Curve25519**, Alice combines `(Alice's Secret + Bob's Public)` and Bob combines `(Bob's Secret + Alice's Public)`.
   - By magic of elliptic curve math, both get the **exact same 32-byte shared secret**, even though nobody ever sent that secret over the network!
   - Implemented via `nacl.box.before(peerPublicKey, mySecretKey)`.
3. **Nonce & Authenticated Encryption (XSalsa20-Poly1305)**
   - If you encrypt `"Hi"` twice with the same key, you must *not* produce the same ciphertext (otherwise attackers know you repeated yourself).
   - A **nonce** (Number used ONCE — 24 random bytes) is mixed into each encryption so identical messages look completely random every time.
   - **Poly1305 MAC (Message Authentication Code):** Acts like a tamper-evident wax seal. If an attacker flips even a single bit of ciphertext, `nacl.box.open.after` returns `null` instead of corrupted text.
4. **Key Derivation Function (KDF) — `CryptoService.kdf`**
   - Takes a current key + extra input and mathematically scrambles them into a brand-new 32-byte key. It is **one-way**: knowing the new key does *not* let you compute the old key.
5. **Symmetric Ratchet (Per-Message Keys) — `advanceSymmetricRatchet`**
   - A ratchet is a gear that only turns **forward**.
   - Every time you send a message, the current `chainKey` is fed into the KDF twice:
     - Input `0x01` → `messageKey` (encrypts *this single message*, then thrown away)
     - Input `0x02` → `nextChainKey` (replaces the old chain key)
   - **Benefit — Perfect Forward Secrecy (PFS):** Even if someone steals your phone today, they cannot derive yesterday's deleted `messageKey`s to read old intercepted traffic.
6. **DH Ratchet (Per-Reply Key Rotation) — `RatchetState.decrypt` & `advanceRootRatchet`**
   - Whenever you receive a message containing a **new** `dhPubKey` from your peer:
     1. Compute a new DH output with their new public key and your current private key → mix into `rootKey` to derive a brand-new `receiveChainKey`.
     2. Generate a brand-new ephemeral DH keypair for yourself → mix into `rootKey` to derive a brand-new `sendChainKey`.
   - **Benefit — Post-Compromise Security (Break-in Recovery):** Even if an attacker temporarily stole your key state, the very next reply round mixes in fresh DH randomness they don't have, locking them out again.
7. **Out-of-Order Delivery & DoS Protection — `skippedMessageKeys`**
   - On mobile networks, message #2 can arrive before message #0.
   - When `decrypt` sees `msgNum = 2` while expecting `0`, it advances the chain, caches the keys for #0 and #1 in `skippedMessageKeys["<dhPubKey>_<msgNum>"]`, and decrypts #2.
   - When #0 later arrives, it looks up the cached key, decrypts it, and **deletes that key immediately** (preventing replay attacks).
   - It caps skipping at **1000 messages** so a malicious sender can't send `msgNum = 999999999` and freeze your phone's CPU/RAM (Denial of Service).
   - It uses **speculative temporary variables** and only commits new ratchet state if decryption succeeds, so a tampered message never corrupts the conversation state.

### 4.3 Three-Tier Persistence (Why the App Has 3 Databases)

| Storage | Library | Encrypted? | What lives there | Why? |
| :--- | :--- | :--- | :--- | :--- |
| **Hardware Keystore** | `expo-secure-store` | Yes (OS/Hardware) | Private E2EE identity keys | Tiny secrets that must never leak or sync to cloud. |
| **App State** | Zustand + `AsyncStorage` | No | `currentUser`, `activePair`, Firebase auth session | Fast, simple metadata needed immediately on boot. |
| **Local Chat DB** | `expo-sqlite` (`one_local.db`) | No (OS sandboxed) | Decrypted messages (`messages`) + unsent encrypted envelopes (`pending_outbox`) | Fast scrolling, offline reading, offline send queue. |
| **Cloud Relay** | Firestore / Storage | End-to-End (only ciphertext stored) | Encrypted message envelopes, invite codes, pair records, signaling | Delivering data between two phones that may not be online at the same time. |

### 4.4 Offline-First Messaging & Outbox Pattern

```mermaid
sequenceDiagram
    participant UI as ChatScreen
    participant MS as MessageService
    participant R as RatchetState
    participant DB as SQLite (LocalDB)
    participant FS as Firestore
    participant Peer as Peer Device

    UI->>MS: sendMessage("Hello")
    MS->>R: encrypt('{"text":"Hello"}')
    R-->>MS: {ciphertext, nonce, dhPubKey, msgNum}
    MS->>DB: saveMessage(envelope, payload, isSynced=false)
    MS->>DB: queueOutgoingEnvelope(envelope)
    UI->>DB: loadLocalMessages() (instant optimistic UI!)
    MS->>FS: syncPendingOutbox() if NetInfo.isConnected
    alt Online & write succeeds
        FS-->>MS: OK
        MS->>DB: markMessageSynced(id, "sent") (keeps decryptedPayload!)
        MS->>DB: removePendingEnvelope(id)
        FS-->>Peer: onSnapshot delivers encrypted envelope
        Peer->>Peer: ratchet.decrypt() → save to Peer SQLite
    else Offline or write fails
        Note over DB: Envelope stays safely in pending_outbox
        Note over MS: NetInfo listener retries automatically when online
    end
```

Key design principle: **Optimistic UI**. The user sees their sent message *immediately* from SQLite without waiting for the network. If they're on a plane, the encrypted envelope sits safely in `pending_outbox` until connectivity returns.

### 4.5 Pairing Two Devices (`app/pair/generate.tsx` ↔ `app/pair/accept.tsx`)
1. **Device A** opens `/pair/generate`:
   - Generates a random 6-character uppercase code (e.g. `A3X9P2`).
   - Saves `{ creatorUid, creatorName, createdAt }` to Firestore `invites/A3X9P2`.
   - Renders a QR code encoding the deep link `oneapp://pair/A3X9P2`.
   - Opens a real-time `onSnapshot` listener on `invites/A3X9P2`.
2. **Device B** opens `/pair/accept`:
   - Either scans the QR code (camera extracts `A3X9P2` from the URL) or types it manually.
   - Reads `invites/A3X9P2` from Firestore to verify it exists and checks `creatorUid !== currentUser.uid` (blocks self-pairing).
   - Creates `pairs/pair_<timestamp>_<rand>` with both UIDs in `participants`.
   - Updates `invites/A3X9P2` with `acceptedBy`, `acceptedByName`, and `pairId`.
   - Saves `activePair` into Zustand and navigates to `/(main)`.
3. **Device A** immediately receives the `onSnapshot` update, sees `acceptedBy` and `pairId`, saves `activePair`, and automatically jumps to `/(main)`.

### 4.6 Silent Push Notifications (`functions/src/index.ts` → `backgroundTasks.ts`)
Normal chat apps send the message text to Apple/Google push servers so they can show a banner. That would leak your message! Instead, ONE uses **silent data-only pushes**:
1. A new encrypted document lands in Firestore `messages/{messageId}`.
2. Cloud Function `onMessageCreate` looks up `pairs/{pairId}` to find the other user's UID, then fetches their `pushToken` from `users/{recipientId}`.
3. It POSTs to Expo's push server (`https://exp.host/--/api/v2/push/send`) with **no title/body/sound** — only `{ type: 'NEW_MESSAGE', pairId, messageId }`.
4. The recipient's OS wakes up `BACKGROUND-NOTIFICATION-TASK` (`backgroundTasks.ts`).
5. The phone downloads the ciphertext from Firestore, decrypts it *locally* on the device, writes it to SQLite, and fires a **local OS notification** with the readable text.

### 4.7 Peer-to-Peer Video Calling (`src/services/webrtcService.ts` + `CallScreen.tsx`)
Sending heavy live video through Firestore would be slow and expensive. **WebRTC** connects Phone A and Phone B directly:

```mermaid
sequenceDiagram
    participant A as Caller (Phone A)
    participant FS as Firestore (calls/{callId})
    participant STUN as Google STUN Server
    participant B as Callee (Phone B)

    A->>STUN: What is my public IP & port?
    STUN-->>A: ICE Candidate
    A->>FS: Write SDP Offer + callerCandidates
    B->>FS: Read Offer & create SDP Answer
    B->>FS: Write SDP Answer + calleeCandidates
    FS-->>A: onSnapshot delivers Answer + calleeCandidates
    A<<-->>B: Direct encrypted P2P Audio/Video stream!
```

- **SDP (Session Description Protocol) Offer/Answer:** A text description of what audio/video codecs and resolutions each phone supports.
- **STUN Server:** Phones sit behind home Wi-Fi routers (NAT). Google's free STUN server (`stun1.l.google.com:19302`) tells each phone its public IP/port so they can find each other. *(Note: restrictive corporate/mobile networks sometimes need a **TURN** relay server, which isn't configured yet.)*
- **ICE Candidates:** Possible network paths (local Wi-Fi IP, public IP, etc.) that WebRTC tests to establish the fastest direct link.
- **Signaling:** Firestore only carries the tiny setup messages (Offer/Answer/ICE). Once connected, actual video/audio flows directly between the phones.

### 4.8 Zero-Trust Server Security Rules (`firestore.rules` & `storage.rules`)
Even though messages are encrypted, security rules prevent unauthorized users from reading, deleting, or spamming collections:
- `users/{userId}`: Only authenticated users can read; only the owner (`auth.uid == userId`) can write their own profile.
- `pairs/{pairId}`: Only users listed in `participants` can read/update the pair.
- `messages/{messageId}`:
  - Read only if caller is in the pair's `participants`.
  - Create only if `senderId == request.auth.uid`, all required E2EE envelope fields are present (`ciphertext`, `nonce`, `dhPublicKey`, `messageNumber`, etc.), and **no plaintext fields exist** (`text`, `message`, `plaintext`, `payload` are strictly forbidden!).
  - Update only allows changing `status`, `deliveredAt`, or `readAt`.
  - Delete is disabled (`allow delete: if false`).
- `storage.rules`: Only authenticated users can upload `application/json` blobs under 10 MB to `media/`; updates and deletes are disabled.

---

## 5. How the App Is Built & Packaged (Code → Android `.apk`)

Understanding the build pipeline removes most of the "magic" of mobile development:

1. **You write TypeScript/JSX** in `app/` and `src/`.
2. **Babel** transpiles TypeScript and JSX into standard JavaScript.
3. **Metro Bundler** starts at `expo-router/entry`, follows every `import`, and bundles all your JS + assets into one optimized JS bundle (compiled to bytecode by **Hermes** in release builds).
4. **Config Plugins** (`app.json` `"plugins"`) modify the native `android/` and `ios/` projects (adding permissions like camera/mic, WebRTC hooks, SQLite native libraries).
5. **Gradle + Android SDK + JDK (Java Development Kit):**
   - Notice the difference: a **JRE** (Java Runtime Environment) can only *run* Java programs; a **JDK** (Java Development Kit, e.g., Android Studio's JDK 21 in `jbr/`) includes `javac`, the compiler Gradle needs to compile Android native code.
   - `JAVA_HOME` tells Gradle where the JDK lives; `ANDROID_HOME` tells Gradle where the Android SDK (`platform-tools`, build tools, platform APIs) lives.
   - Running `.\gradlew assembleRelease` compiles native libraries + packages your JS bundle + signs the app into `android/app/build/outputs/apk/release/app-release.apk`.
6. **EAS Build (`eas.json`):** Expo's cloud build service runs steps 2–5 on Expo's Linux/macOS servers instead of your laptop. The `preview` profile is set to `"buildType": "apk"` so it produces an installable `.apk` file directly downloadable via QR code/link.

---

## 6. How Testing, Linting & Type Checking Work

- **Type Checking (`npx tsc --noEmit`):** Verifies all TypeScript types across the codebase without emitting JS files.
- **Linting & Formatting (`npm run lint`):** Runs ESLint (catches bugs like missing React Hook dependencies or unused variables) and Prettier (enforces consistent indentation, quotes, and line wrapping).
- **Automated Testing (`npm test`):** Runs **Jest** with the `jest-expo` preset and **React Native Testing Library (RNTL)**.
  - Because Node.js (your PC) does *not* have a phone camera, real SQLite engine, WebRTC hardware, or live Firebase servers during unit tests, **`jest.setup.js` and test files replace those dependencies with *mocks*** (fake functions that return predictable test data).
  - That lets you test encryption math, offline queue behavior, screen logic, button clicks, and error states in ~15 seconds without touching a phone or database.

---

## 7. Honest Reality Check: What Is Real vs. Mocked / Incomplete Right Now

Because this project is a working MVP/prototype, knowing which parts are **fully wired** vs. **mocked for UI/demo** is essential when studying it:

| Feature | Current Status | Details |
| :--- | :--- | :--- |
| **Double Ratchet Crypto (`cryptoService.ts`)** | Real & Tested | Genuine Curve25519/XSalsa20-Poly1305 + HMAC KDF + skipped-key handling, verified by Jest tests. |
| **Local SQLite & Outbox (`localDatabase.ts`, `messageService.ts`)** | Real & Tested | Real SQLite tables, WAL mode, optimistic saving, and NetInfo retry logic. |
| **Pairing Flow (`generate.tsx`, `accept.tsx`)** | Real | Writes/reads Firestore `invites` and `pairs`, QR code generation & scanning, self-pair guard, `onSnapshot` auto-redirect. |
| **Biometric Lock & Screenshot Block** | Real | Real `expo-local-authentication` with 30s grace period and `expo-screen-capture`. |
| **Firestore/Storage Rules & Cloud Function** | Written | Rules enforce zero-plaintext schema; `functions/src/index.ts` sends silent Expo pushes. *(Need deployment via Firebase CLI.)* |
| **Phone OTP Login (`phone-login.tsx`)** | **Mocked** | OTP uses a 1-second `setTimeout` and calls `signInAnonymously(auth)` instead of real SMS Phone Auth. |
| **Live Chat Ratchet Init (`app/(main)/index.tsx`)** | **Mocked** | Uses a zero-filled `new Uint8Array(32)` and random mock remote key instead of reading persisted keys from `authSetup.ts` / `SecureStoreService`. **Cross-device decryption won't match until wired to real keys + persisted ratchet state.** |
| **Background Task Ratchet (`backgroundTasks.ts`)** | **Mocked** | Uses an empty `new Uint8Array(32)` placeholder until ratchet state is persisted in `SecureStore` / encrypted storage. |
| **WebRTC Signaling Handshake (`CallScreen.tsx`)** | Partial | Starts/joins calls and logs `newCallId`, but doesn't yet transmit the `callId` automatically to the peer device or configure a TURN server. |
| **Attachments (Camera/Doc/Contact/Location/Event)** | Partial | Services exist (`documentService.ts`, `contactService.ts`, `eventService.ts`), but `index.tsx` currently wires `gallery`, `ping`, and `capsule` and shows a "coming soon" alert for the others. |
| **The Vault (`vault.tsx`)** | Local / Mock Data | Uses mock Unsplash photo URLs and in-memory To-Do items (not synced to SQLite/Firestore yet). |
| **Settings Switches (`settings.tsx`)** | Local UI State | Toggles work visually in state, not yet persisted or connected to the Cloud Function batching schedule. |
| **Unused Service Helpers** | Standalone | `authSetup.ts`, `presenceService.ts`, and `notificationService.ts` exist and are cleanly structured, but are not yet imported by screens. |
| **Firebase Rules User Lock** | Open Auth | `firestore.rules` `isAuthorizedUser()` currently allows any signed-in user rather than hardcoding 2 UIDs. |
| **SDK Version Mismatch** | Watch Out | `package.json` has `expo-camera: ^57.0.4` alongside `expo: ^54.0.36` (and `jest-expo: ^57.0.5`), which can trigger Gradle build errors until aligned with `npx expo install --check`. |

---

## 8. Recommended Learning Path (To Study With Another LLM)

If you want to understand everything cleanly from zero to confident, study in this exact order:

1. **JavaScript/TypeScript fundamentals:** `async`/`await`, Promises, destructuring, arrow functions, types & interfaces.
2. **React fundamentals:** Components, JSX, props, `useState`, `useEffect`, `useCallback`, `useRef` (why stale closures happen).
3. **React Native + Expo Router:** Native views vs HTML, Flexbox layout, Safe Area, file-based routing, `Modal`, `FlashList`.
4. **State & Local Persistence:** Zustand global store vs `useState`, `AsyncStorage` vs `SQLite` vs `SecureStore`, offline-first outbox pattern.
5. **Firebase Basics:** Auth UIDs, NoSQL collections/documents, real-time `onSnapshot` listeners, Security Rules, Cloud Functions.
6. **Cryptography Foundations:** Hashing vs encoding (Base64) vs encryption, symmetric vs asymmetric keys, ECDH on Curve25519, nonces, MACs, Forward Secrecy, Double Ratchet.
7. **WebRTC Basics:** P2P vs server relay, SDP Offer/Answer, STUN/TURN, ICE candidates, signaling.
8. **Mobile Build Pipeline:** Babel, Metro, Hermes, native modules, JDK vs JRE, Android SDK, Gradle, EAS Build.

---

## 9. Quick Glossary

| Term | Plain-English Meaning |
| :--- | :--- |
| **APK / AAB** | Android installer file (`.apk` installs directly; `.aab` is uploaded to Google Play). |
| **Base64** | A way of turning raw binary bytes into safe ASCII text characters so they fit inside JSON/Firestore. *(Not encryption!)* |
| **Ciphertext** | Unreadable scrambled data produced by encrypting plaintext. |
| **Deep Link (`oneapp://`)** | A custom URL that opens your specific app directly instead of a web browser. |
| **DH (Diffie-Hellman)** | Math trick allowing two people to derive the same secret key over a public channel. |
| **E2EE** | End-to-End Encryption — only the sender and recipient can decrypt; servers see only gibberish. |
| **Forward Secrecy** | Compromising today's key cannot unlock yesterday's past messages. |
| **ICE / STUN / TURN** | Networking helpers that let two phones connect directly through Wi-Fi routers and firewalls. |
| **KDF** | Key Derivation Function — safely generates new secret keys from an existing key + input. |
| **MAC** | Message Authentication Code — detects if encrypted data was tampered with in transit. |
| **Mock (in testing)** | A fake stand-in for a real system (like Firebase or Camera) so automated tests run fast and safely. |
| **Nonce** | Random "number used once" ensuring identical messages encrypt to different ciphertexts. |
| **Optimistic UI** | Showing a user's action immediately in the UI before the server finishes confirming it. |
| **Outbox Pattern** | Saving outgoing work to a durable local queue (`pending_outbox`) and retrying until the server confirms receipt. |
| **Signaling** | Small handshake messages sent through a server just to introduce two WebRTC peers. |
| **Silent Push** | A background push notification with no banner text that wakes an app up to fetch & decrypt locally. |
| **WAL Mode** | SQLite Write-Ahead Logging — makes reads/writes faster and safer against sudden crashes. |
