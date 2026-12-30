---
title: Building a server step by step
nav_title: Server step by step
description: The work of building a Sendspin server in the order you will meet it; discovery, identity, activation, encoding, timing, metadata, controller semantics, sources, availability, reconnection and multi-server etiquette.
order: 30
---

A server discovers clients, encodes a stream per client, keeps them on one timeline, and manages pairing, groups and volume. Each step below links to the relevant specification rules. The user interface is in [what users expect from a server](/build/guide/server/ux/); the reasoning behind pairing is in [the trust model](/build/guide/pairing-and-encryption/).

## 1. Choose your base

If you work in Python, start from [aiosendspin](https://github.com/Sendspin/aiosendspin), the Apache 2.0 server that runs inside Music Assistant. It handles the handshake, the per-client encoders, send-ahead and pairing. You implement the queue, user interface and group policy. In C++, [sendspin-server-cpp](https://github.com/Sendspin/sendspin-server-cpp) is in early development; pin a commit if you build on it. In any other language, implement from the [specification]({{ latestSpec.url }}) and run the [conformance suite](/build/guide/testing/) from the first day. Whatever you build, keep a Music Assistant instance next to it as the reference to compare behavior with.

## 2. Discovery

Browse for `_sendspin._tcp` and connect to each client you find. That is the server-initiated mode, the one with defined behavior when there is more than one server. Do not connect to an advertised loopback or unspecified address, also in IPv4-mapped IPv6 form such as `::ffff:127.0.0.1`, or with a `path` that does not start with `/` or starts with `//`. Do not follow an HTTP redirect in answer to the upgrade request: some WebSocket libraries, such as aiohttp, follow one by default. Also advertise `_sendspin-server._tcp` yourself, on port 8927 with the `path` TXT record, so client-initiated devices, scripts and test tools can reach you. Servers support both; it is clients that pick one.

The TXT `name` is a discovery-time hint, so you do not need a connection just to read a name. Connecting is fine anyway: the hello exchange completes before the client decides whether to admit you, and a connection with empty activities does not disturb a client that is playing from another server.

Know a client by the `client_id` its handshake proves, not by its service name or address, since any device on the network can advertise either. When an mDNS response gives a new address for a client you know, connect to it, but keep the old address on record until a peer at the new one completes the handshake as that `client_id`. When the client's service is removed, stop retrying as the specification asks, but keep the client, its approval and its pairing record.

Spec: [Server Initiated Connections]({{ latestSpec.url }}#server-initiated-connections), [Client Initiated Connections]({{ latestSpec.url }}#client-initiated-connections), [`client/goodbye`]({{ latestSpec.url }}#client--server-clientgoodbye).

## 3. Identity

Generate the server keypair once, from a CSPRNG. Your `server_id` is derived from the public key: it is how every client recognizes you and the name its pairing records are filed under. A new key is a new server. No paired device will recognize it, and the operator has to pair everything again. Put the private key in the backup and restore set, and carry it along when the server moves to new hardware. The [trust model](/build/guide/pairing-and-encryption/#what-to-keep-and-what-losing-it-costs) says how to store it.

The session keys of a connection are separate from this identity key. Rotate them on a long-running connection by re-handshaking with its current PSK, once per week. The specification asks servers to rotate and leaves how often to you. Rotate while the connection carries no stream if you can, and during a stream otherwise. While the re-handshake runs you hold back new application messages, audio chunks and `server/time` included, for about one round trip plus the key computation, and players keep playing from their buffer.

Spec: [Identities]({{ latestSpec.url }}#identities), [Re-handshake]({{ latestSpec.url }}#re-handshake).

## 4. Hello and activation

After the handshake, send `server/hello` with your name and the operator's `languages`. Devices use that list to pick the language in which they speak or display a pairing code, so send the operator's configured languages. Read `client/hello`: roles, formats, `device_info`, whether the device admits unpaired access, and the pairing methods it offers. Count every role, role version or core version (in the `versions` of `client/init`) that a client lists and you do not implement, except roles and role versions that start with `_`. It means the client speaks a newer revision than you do and your server needs an update.

Then declare your purpose with `server/activate`: `playback` only when you will play on this client or stream from its source, `pairing` while a pairing attempt runs, and nothing otherwise. Drop an activity as soon as its purpose ends. Clients arbitrate between servers on the highest activity declared, so a `playback` that lingers after the music stopped blocks the next server from using that device.

Spec: [`server/hello`]({{ latestSpec.url }}#server--client-serverhello), [`client/hello`]({{ latestSpec.url }}#client--server-clienthello), [`server/activate`]({{ latestSpec.url }}#server--client-serveractivate), [Detecting Outdated Servers]({{ latestSpec.url }}#detecting-outdated-servers).

## 5. Formats and encoding

You must be able to serve FLAC and PCM. Opus is optional and covered by third-party patents; a commercial device that ships it owes the patent pool a per-device fee, so decide that with your licensing people. Encode separately for every client; a group may mix a microcontroller that wants 16-bit FLAC at 44.1 kHz with a desktop that takes 24-bit at 96 kHz. A client that lists a single sample rate cannot switch without a gap; resample for it. When a client changes its `format` preference while a stream is active, re-derive the stream and send a new `stream/start` if it changed.

Treat the whole queue as one continuous stream per client. Track changes do not end the stream, which is what makes gapless playback and crossfades possible. A seek or a jump to another track is a `stream/clear`, never a `stream/end`.

Spec: [player support object]({{ latestSpec.url }}#client--server-clienthello-playerv1-support-object), [`stream/start`]({{ latestSpec.url }}#server--client-streamstart), [`stream/clear`]({{ latestSpec.url }}#server--client-streamclear), [`stream/end`]({{ latestSpec.url }}#server--client-streamend).

## 6. Timing and buffers

Every chunk carries the server time at which it plays. After a `stream/start` from empty or a `stream/clear` without `from_timestamp`, schedule the first chunk at least `min_buffer_ms + output_delay_ms` ahead, and extend the lead toward `required_lead_time_ms` only when that adds no latency: for a library track, yes; for a turntable, no. A `stream/clear` with `from_timestamp` keeps the timeline running: put `from_timestamp` at least the larger of `min_buffer_ms` and `required_lead_time_ms`, plus `output_delay_ms`, after the moment you send it. Chunks are 15 to 150 ms. In a group the send-ahead is the maximum over its members; recompute it on every join, leave or timing update, and when it drops, decide between lower latency (reduce) and no glitches (keep).

For buffered content, fill each player toward its `buffer_capacity`; the accounting counts header plus payload of every chunk until its completion time has passed. Debounce the timing updates clients send so one noisy device does not reschedule the group every few seconds. A late joiner gets future timestamps only, so it buffers and comes in on the beat. Take `server_transmitted` and `send_ahead` as late as you can, right before encryption; a timestamp taken when the chunk was queued distorts the client's delay measurements.

Spec: [Server Audio Send Constraints]({{ latestSpec.url }}#server-audio-send-constraints), [Player Buffer Accounting]({{ latestSpec.url }}#player-buffer-accounting), [Transmit timestamps]({{ latestSpec.url }}#transmit-timestamps).

## 7. Metadata, artwork and color

Wait for the client's first `client/state` before you send any `server/state`: it tells you the client's clock is in sync. Then send the current state of `metadata`, `controller` and `color` right away, and again when you activate one of these roles later. When an artwork stream starts, send the current image on every channel; a display that joins mid-track must not stay blank until the next song. Updates for the next track carry a future timestamp and go out no more than 20 seconds ahead.

Artwork travels in parts of at most 65519 bytes. Send JPEG as baseline in YCbCr, and PNG without interlacing and with at most 8 bits per channel, so that small displays can decode it. Pace the parts: a large image sent back to back sits in front of the audio chunks on the same connection, and the player hears it as jitter. Palettes come with contrast rules, 4.5:1 between each background and the text that goes on it, so check before you send.

<div class="callout callout--example">
<p class="callout__title">Music Assistant does it like this</p>

Music Assistant sends the next track's metadata, artwork and colors when it queues that track into the stream, a few seconds before the audible change. That stays inside the 20-second rule and gives displays time to receive the artwork before it is due.

</div>

Spec: [`server/state`]({{ latestSpec.url }}#server--client-serverstate), [Scheduled metadata updates]({{ latestSpec.url }}#scheduled-metadata-updates), [Server rules for scheduled artwork]({{ latestSpec.url }}#server-rules-for-scheduled-artwork), [Scheduled color updates]({{ latestSpec.url }}#scheduled-color-updates).

## 8. Controller semantics

A `play` with nothing queued resumes what the group last played, and that history survives a restart of your server; a single button on a wall panel depends on it. For group volume, compute the delta from the current average, apply it to every player that supports volume, clamp, redistribute what clamping lost among the rest, and then send one command per player. A player that reports a volume but does not list the `volume` command has a knob; show its level read-only. `switch` cycles the client through playing multi-client groups, then players playing alone, then, if the client is a player, its own solo group. If the client, or else a member that moves with it, is still parked, its previous group comes first. The available members of a multichannel group, such as a stereo pair, switch together.

Spec: [Command behaviour]({{ latestSpec.url }}#command-behaviour), [Switch command cycle]({{ latestSpec.url }}#switch-command-cycle), [controller state object]({{ latestSpec.url }}#server--client-serverstate-controller-object).

## 9. Sources

A source timestamps each capture in your time domain, using its time filter in reverse. Do not cut the audio at those timestamps. Estimate the source's effective sample rate from the samples that arrive, use the timestamps to anchor the stream and detect gaps, and absorb the rate deviation with asynchronous sample-rate conversion. After a network stall the timestamps may jump; the samples are what stays continuous.

Nothing streams until you send `start`, and you send `start` only once the operator has explicitly approved this device as a source. Pressing play on a speaker is implied approval for playback; it is never approval for an input. Send `start` only while the source role is active and `playback` is among the activities you declared, after the source state that activating the role requires has arrived, and while the client reports `available: true`. A source ignores a `start` without `playback`. Then decide an auto-switch policy.

Every source reports `signal`, and you may treat a change to `present` as a hint to start the room and a change to `absent` as a hint to stop it. Act on changes, not on the value, so a turntable that still reports `present` after the user stopped its stream does not restart it. The first `signal` after you activate the source role, or after the client reports `available: true` again, counts as a change, so you can start or resume a turntable switched on mid-record, a source that reconnects mid-stream, and one that comes back after another system used it. You may remember that the user stopped a source and skip the automatic start after a reconnect.

A source may decline your `start` by sending `client-stream/end` without opening a stream, for example when its sharing is off or its microphone is muted. Treat that as a decline, not a protocol error: show the user that the source declined, and do not send `start` again in a loop. When a source ends an open stream itself, stop playing it, since it sends no audio until your next `start`. How a source decides `signal` is in [building a source](/build/guide/client/source/).

<div class="callout callout--example">
<p class="callout__title">Music Assistant does it like this</p>

Music Assistant starts the room two seconds after an approved input's signal changes to present and stops it a minute after it changes to absent, and lets the user turn the automatic start off per source. It does not act on the first signal after a connection yet. The off switch matters: an input with hum on it reports signal all day, and a device that is source and player at once can start its own room every time the TV is switched on.

</div>

Spec: [Source messages]({{ latestSpec.url }}#source-messages), [Source command semantics]({{ latestSpec.url }}#source-command-semantics), [Default streaming behavior]({{ latestSpec.url }}#default-streaming-behavior), [source audio chunks]({{ latestSpec.url }}#client--server-source-audio-chunks-binary).

## 10. Availability and groups

When a client reports `available: false` or sends `client/leave`, remember its group as the previous group, move it to a stopped solo group of its own and tell it with `group/update`. End its streams when it became unavailable; after a `client/leave`, each stream continues or ends as it would for any client in that solo group. When it comes back, leave it there: it rejoins only through an explicit `switch` or an action in your interface. Messages cross on the way: the client keeps processing your stream messages while unavailable, so send the `stream/end` anyway and let state settle.

Spec: [External Source Handling]({{ latestSpec.url }}#external-source-handling).

## 11. Reconnection

Follow the goodbye reasons. Reconnect on `restart` and `shutdown`, and after a silent drop of a connection whose activities were empty or included `playback`, since that most likely was a restart too. While the client's mDNS service is gone, stop retrying and wait until it is announced again. Do not reconnect on `another_server`, `user_request`, `unpaired`, `pairing_required` or a reason you do not recognize; retry later on `concurrent_attempt`. Once the client has admitted a newer connection from you, ignore how the older one ended. Back off exponentially when the Noise handshake fails repeatedly. Show a client that left for another server as available, and reconnect when the operator requests it or the next play command needs it.

Spec: [`client/goodbye`]({{ latestSpec.url }}#client--server-clientgoodbye), [Failure Handling]({{ latestSpec.url }}#failure-handling).

## 12. Multi-server etiquette

Several servers in one home is the normal case. You will lose clients to the others and get them back. Never fight over one: when a client says `another_server`, stop; when it says `concurrent_attempt`, wait. Keep your activities empty while you have nothing to do, so the server that does have something to do wins the device. A client remembers which server last played on it and prefers that one among idle connections.

Spec: [Multiple servers]({{ latestSpec.url }}#multiple-servers-server-initiated).

## 13. Before you ship

- The identity key is in the backup and restore set, and a restore on new hardware keeps every pairing.
- Both discovery modes work: you connect to advertised clients, and client-initiated devices find you.
- The [conformance suite](/build/guide/testing/) passes.
- The states and flows in [What users expect from a server](/build/guide/server/ux/) exist in your interface.
- You have played, paired and unpaired against sendspin-cpp-cli, an [ESPHome device](/build/guide/esphome/) and [sendspin-js](https://github.com/Sendspin/sendspin-js) in a browser.
