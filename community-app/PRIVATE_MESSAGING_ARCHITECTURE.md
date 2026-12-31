# Community private messaging architecture

## Chosen direction

Community-owned accounts and backend, with a separate private-message transport. This does not connect to Signal's public service and does not reuse Signal accounts.

## Existing product boundaries

- `community-app/` is the existing React + TypeScript + Vite Community app.
- Its current identity provider is Supabase Auth and its public community data lives in `community_*` tables.
- `android/` is the existing Kotlin app. Its current Group Chat is a guest-only public room backed by a separate Neon service.
- The public room remains separate from authenticated private conversations.

## Private-message data model

The migration `community-app/supabase/migrations/20261231_community_private_messaging.sql` adds:
- one-to-one conversation and membership records;
- per-installation device records containing public identity/signed-prekey material;
- one-time public prekeys with an atomic claim function;
- ciphertext-only message rows.

Private identity keys and message plaintext must never be uploaded. The database must not receive plaintext, private keys, recovery secrets, or decrypted push-notification content.

## Android cryptography integration

The supplied Signal Android source is a full Signal client, not a drop-in SDK. The integration point is the separately published `org.signal:libsignal-android` and `org.signal:libsignal-client` artifacts, not copying Signal's whole application module into this repository.

The exact dependency version must be pinned and reviewed against the source fork's Gradle version catalog before implementation. The current fork advertises libsignal-client 0.109.2. Signal's own libsignal README says use outside Signal is unsupported and APIs can change without notice. Therefore:
- treat any use here as an experimental integration until reviewed;
- do not claim Signal endorsement or production security certification;
- do not invent or wrap undocumented crypto APIs;
- implement and test identity-key persistence, signed-prekey rotation, one-time-prekey replenishment, session establishment, encrypt/decrypt, device changes, and key verification before enabling message send;
- perform an independent security review before real users rely on it.

## Delivery and push

Push payloads must contain only an opaque message/conversation identifier and generic text such as "New private message". Never include plaintext or decrypted previews. The recipient fetches ciphertext and decrypts locally.

## Web client limitation

The current browser app does not contain a supported Signal-protocol client. Do not label browser messages end-to-end encrypted until a maintained, reviewed protocol implementation exists for that client. The initial encrypted messaging client is Android-only; the web app can show conversation metadata/status only until protocol parity is implemented.

## Deployment checklist

1. Review and apply the SQL migration in the Supabase project.
2. Configure Android to authenticate using the same Supabase project and user identity as Community web.
3. Implement the Android libsignal adapter using only documented APIs from the pinned artifact.
4. Add protocol interoperability tests and server authorization tests.
5. Verify push notifications contain no message body.
6. Add device revocation, key-change warnings, backup/recovery decisions, abuse reporting, and rate limits.
7. Complete security and privacy review before production rollout.

Applying the SQL migration alone does not enable end-to-end encrypted messaging.
