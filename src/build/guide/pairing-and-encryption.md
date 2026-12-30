---
title: Pairing and encryption explained
nav_title: Trust model
description: How Sendspin encrypts every connection, what pairing adds on top, what each pairing method protects against, and what to persist, rate-limit and document before a security sign-off.
section: Security
order: 40
mermaid: true
---

This chapter is for the engineer who implements the handshake and for the person who has to sign off on it. It explains what the protocol guarantees, what it leaves to the operator, and where the limits are. The flows themselves are in the [server UX](/build/guide/server/ux/) and [client pairing](/build/guide/client/pairing/) chapters.

## Encrypted, always

Every Sendspin connection is encrypted. There is no plaintext mode and no downgrade: a peer that cannot complete the handshake gets no session at all. Encryption gives you confidentiality (nobody on the network reads the audio or the metadata), integrity (a modified message fails authentication and ends the connection) and replay protection (a repeated or reordered message fails the same way). Ephemeral keys in every handshake add forward secrecy, so a key stolen tomorrow does not decrypt the traffic recorded today.

Pairing authenticates the peer at the other end of the encrypted connection.

Spec: [Encryption]({{ latestSpec.url }}#encryption), [Pattern]({{ latestSpec.url }}#pattern).

## The pieces

**Noise `KKpsk2`.** A fixed handshake pattern from the Noise framework. Both sides know each other's static public key before the handshake starts, and a pre-shared key is mixed in at the end of the second message. The server is always the Noise initiator, whichever side opened the WebSocket.

**Two ciphers.** ChaCha20-Poly1305 is fast in software and the natural choice on a microcontroller. AES-GCM uses the hardware acceleration of larger chips. Servers implement both; a client picks one and announces it, so there is no negotiation to get wrong.

**Identities.** Each side has a static X448 keypair. The `client_id` and the `server_id` are derived from the public keys. Changing the key means becoming a different device.

**The PSK slot** carries one of three kinds of key, and which kind tells both sides how much they trust each other:

- The **Sentinel PSK** is a published constant. It means no trust has been established; the session is unpaired.
- The **pairing PSK** is a secret the device was manufactured with or generated on first boot, handed to a server out of band as a pairing token by a system that already knows the device. It is used once per server to pair, without any code for a person to enter.
- A **long-term PSK** is the output of a successful pairing, stored on both sides as a pairing record. It means both sides have proven who they are before.

**The prologue** mixes the cleartext opening messages into the handshake, so tampering with them breaks it. **Re-handshake** reruns the pattern inside a live connection with a different PSK, which promotes a session from unpaired to paired without dropping the stream.

Spec: [Ciphers]({{ latestSpec.url }}#ciphers), [Identities]({{ latestSpec.url }}#identities), [Pre-Shared Key]({{ latestSpec.url }}#pre-shared-key), [Prologue]({{ latestSpec.url }}#prologue), [Re-handshake]({{ latestSpec.url }}#re-handshake).

## Three ways to pair

**Pairing PSK.** A system that already knows the device hands its pairing token to the server: Home Assistant passing an ESPHome device's secret to Music Assistant, or a platform provisioning its own servers. The token carries the `client_id` and the pairing PSK together, so the server knows which device it is talking to and holds a secret only that device has. The handshake with that PSK authenticates both sides from the first byte, and no person enters anything. Whoever holds the token can pair. Keep it inside the owner's own platform, protect it the way you protect a Wi-Fi password, and never print it where a visitor can photograph it.

**Dynamic pairing code.** The device shows or speaks a six-digit code that exists only for this attempt. It is derived from the handshake hash and two nonces, one committed by the device before it sees the server's, so neither side can steer it. The code feeds a PAKE, CPace, which lets both sides prove they hold the same code without sending it. If the code is wrong, the proof fails without revealing the correct code. A man in the middle relaying between two handshakes has two different handshake hashes and therefore two different codes, and fails on both legs. The new long-term PSK crosses the wire wrapped under the PAKE output, so only the party that completed the proof can read it. The code proves something only when the operator reads it from the device's own pairing logic. Any server the device admits can put an image on its display or audio on its speaker, so an attacker can pose as the device to the operator's server and make the real device show the attacker's code as artwork. Every dynamic attempt therefore waits for a gesture on the device that opens a pairing window, the device holds all server-driven output while the window is open or an attempt it gates runs, and the server tells the operator to trigger pairing on the device before reading the code. When an app shows the code, the link between the device and that app needs protection too: whoever can change the code on the way can pose as the device to the server, and whoever can read it can pair with the device themselves.

**Static pairing code.** The same PAKE, but the eight-digit code is fixed and printed on the device, so anyone who learns it can pair. Two things bound the exposure: an attempt needs an operator gesture on the device that opens a pairing window, and five attempts exhaust the window. It exists for devices with no display, speaker or app that can give the operator a code; a device that has one should use the dynamic code.

Spec: [Methods]({{ latestSpec.url }}#methods), [Pairing PSK Flow]({{ latestSpec.url }}#pairing-psk-flow), [Dynamic Pairing Code Flow]({{ latestSpec.url }}#dynamic-pairing-code-flow), [Static Pairing Code Flow]({{ latestSpec.url }}#static-pairing-code-flow), [PAKE]({{ latestSpec.url }}#pake), [Wrapping]({{ latestSpec.url }}#wrapping).

## Unpaired access and its risk

A Sentinel session is encrypted, but neither side knows to whom. Someone on the same network can impersonate the speaker to the server, or the server to the speaker, and relay between them. For music on a living room speaker that risk is accepted every day in the form of cast targets, so a device may admit unpaired access and a server may use it once its operator approves the device.

An attacker in the middle of an unpaired source session can hear the captured audio. The source role therefore needs explicit operator approval, never approval implied by pressing play, and a device with a microphone or any other privacy-sensitive input keeps it closed to unpaired servers: it ships with unpaired access off, or offers the source role only on a paired session. After pairing, the server can authenticate the device.

Spec: [Unpaired Access]({{ latestSpec.url }}#unpaired-access), [Source messages]({{ latestSpec.url }}#source-messages).

## The life of a trust relationship

```mermaid
flowchart TD
    A["First contact<br/>Sentinel PSK, unpaired"] --> B{Operator decides}
    B -->|Approve| C["Unpaired playback<br/>on an approved client"]
    B -->|Pair| D["Pairing attempt<br/>dynamic code or static code,<br/>or an automated PSK hand-off"]
    C -->|Pair later| D
    D -->|Record stored on both sides| E["Paired session<br/>re-handshake to the long-term PSK"]
    E -->|server/unpair| A
    E -->|"Factory reset, evicted record<br/>or interrupted finalize"| F["Credential mismatch<br/>Sentinel fallback, no playback"]
    F -->|Re-pair| D
```

When a server references a record the client no longer holds, the client completes the handshake with the Sentinel key instead of failing, and the server learns, authenticated by the client's static key, that its credential was not usable. Neither side deletes anything on that signal alone. The server does not play on the device while its record exists; it surfaces the problem and offers re-pairing. A server that quietly fell back to unpaired playback would let an attacker downgrade a paired device by making it forget.

Spec: [Sentinel Fallback]({{ latestSpec.url }}#sentinel-fallback), [Pairing Records]({{ latestSpec.url }}#pairing-records).

## What to keep, and what losing it costs

On the **client**: the identity keypair, the pairing PSK, the static pairing code if it has one, at least five pairing records, the last-playback server and the unpaired-access setting. Lose the keypair and the device is a stranger to every server. Lose the records and every paired server sees a mismatch and asks to re-pair. Lose a pairing PSK the device generated itself and any platform holding its token can no longer pair it; a factory reset restores a manufactured one.

On the **server**: the identity keypair, the pairing records and the approvals. Lose the keypair and you are a new server; records filed under the old identity are useless, and every device has to be paired again. Lose the records and your paired devices still hold theirs, but you connect as a stranger and the operator re-pairs. Lose the approvals and the operator re-approves. Back up the keypair and the records together, or neither, and protect the backup like the keys themselves.

The identity private key, the pairing PSK, the static pairing code and the long-term PSK of every pairing record are secrets. Keep them in the platform's key store or encrypted storage where it has one, and out of logs and diagnostic exports.

Spec: [Identities]({{ latestSpec.url }}#identities), [Pairing Records]({{ latestSpec.url }}#pairing-records), [Definitions]({{ latestSpec.url }}#definitions).

## Brute force

The dynamic code has a million values and is fresh per attempt; a guess is a round, and a pairing window allows twenty rounds. The static code has a hundred million values and a window allows five attempts. Cancelling an attempt or dropping the connection after a guess does not give that guess back. Every window needs a gesture on the device, and each new gesture allows as many guesses again, so the limits are only as strong as the gesture. If a power cycle opens the window and the speaker sits on a smart plug, an attacker who controls the plug can open window after window and keep guessing. A pairing record obtained this way remains indistinguishable from a legitimate one after a firmware update adds a privacy-sensitive role. Choose a gesture that needs someone at the device, or a setting in your own app that no server can drive.

Spec: [Rounds]({{ latestSpec.url }}#rounds), [Pairing Window]({{ latestSpec.url }}#pairing-window).

## Text and messages from a peer

Clean every string a peer sent before you log it or print it. A name, a metadata field, a `client/pair-pending` message or a `server/error` reason can carry control characters as well as links and markup, and a control character in a log line or on a terminal can change what the reader sees. The specification defines such strings as plain text. A receiver removes or replaces the control characters (`U+0000-U+001f` and `U+007f-U+009f`) in such a string, never interprets it as links or markup, and escapes it when it embeds it in a format that would, such as HTML. A `server/error` arrives before the handshake, so any device on the network can send one. Close the connection on every `server/error`, and if you show or log a reason you do not recognize, label it as text the server sent.

Refuse a message over the limit before you buffer it in full: set your WebSocket library's maximum message size where it has one, or count the bytes as they arrive. The limit is 16384 bytes until the handshake completes and 65535 bytes after it. Limit the buffer in which you reassemble a fragmented Sendspin message too. A server still sends `server/error` with reason `malformed` before it closes on an oversized `client/init`.

Spec: [Plain text]({{ latestSpec.url }}#definitions), [`server/error`]({{ latestSpec.url }}#server--client-servererror), [Communication]({{ latestSpec.url }}#communication), [Fragmentation]({{ latestSpec.url }}#fragmentation).

## If you write the cryptography yourself

The SDKs implement the handshake and the pairing code math. An implementation that writes its own has three rules to follow, and breaking any of them still gives a working connection:

- Stop with an error when a Noise nonce counter reaches 2^64-1, as the [Noise specification](https://noiseprotocol.org/noise.html) requires, instead of letting it wrap around.
- Close the connection when a CPace share you received makes the X448 function return all zeros, as the [CPace draft](https://datatracker.ietf.org/doc/draft-irtf-cfrg-cpace/21/) requires. An attacker can otherwise force that result and pair without knowing the code. Make this check yourself, since Noise does not require it of the X448 function in a Noise library.
- Use constant-time arithmetic wherever you compute with or compare the pairing code, such as in CPace, so the time a computation takes reveals nothing about the code.

Spec: [Encryption]({{ latestSpec.url }}#encryption), [PAKE]({{ latestSpec.url }}#pake).

## For the compliance file

The round limit, the window and its attempt limit are what a test lab can point at when it asks how authentication resists brute force; ETSI EN 303 645 provision 5.1-5 and EN 18031-1 mechanism AUM-6 ask that question. Document the limits your firmware enforces and the gesture that opens a window. Per-device identity keys, pairing PSKs and static codes drawn from a CSPRNG answer the provisions on universal default credentials.

A device can go further and keep Sendspin disabled until a per-device credential exists, so it never answers on the network without an identity. ESPHome offers an action for this, which lets you build EN 18031-style defaults without changing the protocol. With guest mode on, audio, artwork images and metadata from an unauthenticated peer reach your decoders and parsers. Treat those paths as network-facing input and fuzz them.

## Where to look next

The recorded pairing and onboarding flows live in [What users expect from a server](/build/guide/server/ux/). The device-side choices, which methods to offer and how to show a code, are in [client pairing](/build/guide/client/pairing/). The normative text for everything above starts at [Pairing]({{ latestSpec.url }}#pairing) in the specification.
