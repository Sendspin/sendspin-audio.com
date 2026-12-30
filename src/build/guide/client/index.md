---
title: Building a client step by step
nav_title: Client step by step
description: The work of building a Sendspin client in the order you will do it; SDK choice, identity, the hello message, clock sync, timing parameters, output delay, sync, volume, yielding, disconnecting, and a pre-ship checklist.
order: 20
---

Build a client in the following order. Each step links to the relevant [specification]({{ latestSpec.url }}) rules and SDK hooks. See the [pairing chapter](/build/guide/client/pairing/) and the [roles chapter](/build/guide/roles/) for details, and the [source chapter](/build/guide/client/source/) if your device captures audio.

## 1. Pick an SDK

Choose an SDK for your platform:

- **[sendspin-cpp](https://github.com/Sendspin/sendspin-cpp)** is the C++ library for devices. It runs on ESP32 through the ESP-IDF component registry (`sendspin/sendspin-cpp`) and on Linux, macOS and Windows hosts. You add the roles you need when you set up the client, and roles you never use can be left out of the build to save flash. You provide an `on_audio_write` callback, a network-ready provider and a persistence provider; the library hosts the WebSocket server and does Noise, decoding and time sync itself.
- **[aiosendspin](https://github.com/Sendspin/aiosendspin)** is Python. It is the server inside Music Assistant; its client side is mainly a test and reference client.
- **[sendspin-js](https://github.com/Sendspin/sendspin-js)** is TypeScript for browsers.

Whatever you pick, install [sendspin-cpp-cli](https://github.com/Sendspin/sendspin-cpp-cli) on a Raspberry Pi, a Mac or a Windows PC first. Use it as a reference player to compare against yours. The [SDK page](/build/sdks/) lists everything. If you are on ESP32, read the [ESPHome chapter](/build/guide/esphome/) before writing any code.

## 2. The components

<p><img src="/images/client-implementation-guide.jpg" alt="The components of a Sendspin client and the connection flow" /></p>

A client has four components: an mDNS advertisement (`_sendspin._tcp` with the `path` TXT record), a small WebSocket server for servers to connect to, the Sendspin core (handshake, messages, time filter), and your sinks: the audio output, and a display or lights if you have them. The SDK is the core and, in sendspin-cpp, the WebSocket server; the advertisement and the sinks are yours.

Spec: [Server Initiated Connections]({{ latestSpec.url }}#server-initiated-connections), [Encryption]({{ latestSpec.url }}#encryption).

## 3. Identity and what to persist

Decide on persistent storage before anything else, because several things must survive a reboot:

- The **X448 keypair**. The `client_id` is derived from it, so regenerating the key makes the device a stranger to every server that knew it.
- **Pairing records**, at least five. When all slots are full, evict the least recently used one that is not backing an open connection; a pairing never fails for lack of space.
- **Volume and mute.**
- **Output delay**, one per output if the output can change.
- The **last-playback server_id**, which decides between two idle servers.

In sendspin-cpp all of this goes through your `SendspinPersistenceProvider`. The [trust model](/build/guide/pairing-and-encryption/#what-to-keep-and-what-losing-it-costs) says how to store the secrets among them.

Spec: [Identities]({{ latestSpec.url }}#identities), [Pairing Records]({{ latestSpec.url }}#pairing-records), [Multiple servers]({{ latestSpec.url }}#multiple-servers-server-initiated).

## 4. Announce what you can do

`client/hello` is where the server learns what it is talking to. List your roles in preference order. If you implement the player role, list at least one `supported_formats` entry that is guaranteed to be supported by every server:

- `flac` with a `bit_depth` of 16 or 24
- `pcm` with a `bit_depth` of 16

Either one needs 1 or 2 `channels` and a `sample_rate` of 44100 or 48000. Without such an entry, a server may have no format it can send you, and then it leaves your player role inactive.

Opus is optional and carries third-party patent licensing for commercial hardware. A player that cannot switch sample rates without a gap should list one rate and let the server resample. Fill in `device_info` with manufacturer, model and firmware version. Send the MAC address only when you have a deliberate reason: it is a stable identifier. Add a name, your current `unpaired_access` setting and the pairing methods you offer. When a `server/activate` names a role you did not list, close the connection with `client/goodbye` reason `unauthorized`.

Spec: [`client/hello`]({{ latestSpec.url }}#client--server-clienthello), [player@v1 support object]({{ latestSpec.url }}#client--server-clienthello-playerv1-support-object), [`server/activate`]({{ latestSpec.url }}#server--client-serveractivate).

## 5. Sync the clock before your first state report

Run the time filter from the moment the connection is up. Send time exchanges in bursts, each after the reply to the previous one, with bursts starting at most ten seconds apart. A burst is valid when it has at least eight exchanges and no reply timed out. Feed the filter only from valid bursts, and from each only the exchange with the lowest `max_error` above 0. The specification gives the filter's algorithm and parameters, and the [reference implementation](https://github.com/Sendspin/time-filter) is a C++ version you can use as is. Take the receive time of a `server/time` reply, and of every audio chunk, as close as you can to when its last byte reaches the transport, and never later than when your WebSocket library hands you the WebSocket message that carries that byte, so before you decrypt it. sendspin-cpp runs the filter for you.

Every client holds back its first `client/state` until its first valid burst has gone into the filter, a display or a remote too. The server sends no metadata, colors or controller state before it arrives. `available` says nothing about the clock: report `available: false` only while another system holds the device and you will not yield (see step 10). If that is already true when you connect, say so in the first `client/state`.

Spec: [Clock Synchronization]({{ latestSpec.url }}#clock-synchronization), [Time filter]({{ latestSpec.url }}#time-filter), [Receive timestamps]({{ latestSpec.url }}#receive-timestamps), [`client/state`]({{ latestSpec.url }}#client--server-clientstate), [External Source Handling]({{ latestSpec.url }}#external-source-handling).

## 6. Report timing parameters honestly

Two numbers in your player state tell the server how far ahead to send. `required_lead_time_ms` is measured from the start trigger to the first chunk you can play in full; it is often lower for a seek or track jump on a warm pipeline than for a cold `stream/start`, and you may lower it while a stream runs and raise it again before the next one. While a stream runs, keep it at least the most audio your audio backend (a driver or hardware buffer) can hold that still plays after a clear. `min_buffer_ms` comes from the upper tail, around the 95th percentile, of the arrival-delay distribution, measured over a window long enough to include interference, and debounced so it does not jump on every blip. Report the lowest values that reliably avoid underruns. Padding these numbers adds latency for every listener, which is especially noticeable with live sources such as a turntable or a TV.

A `stream/clear` with `from_timestamp` replaces only the audio from that time on, for example to mix in an announcement. Discard the buffered chunks at or after that time and keep playing the earlier ones without a break. Audio already in your backend that you cannot discard still plays, so drop the new chunks' audio up to where it ends. The first new chunk can start earlier than chunks you received before the clear.

Spec: [`client/state` player object]({{ latestSpec.url }}#client--server-clientstate-player-object), [Server Audio Send Constraints]({{ latestSpec.url }}#server-audio-send-constraints), [`stream/clear`]({{ latestSpec.url }}#server--client-streamclear), [`stream/clear` player]({{ latestSpec.url }}#server--client-streamclear-player).

## 7. Set the output delay

Everything after the point where you measure playback (DSP, amplifier, DAC chain, external speakers) that you know about goes in as a default `output_delay_ms`. Let the user adjust it between 0 and 5000 ms, persist it, and keep separate values if the output can change. Delays before the port, such as your own audio buffers, are yours to compensate internally. Decreasing the delay can temporarily leave more audio buffered than you advertised; stay operational and drop quietly if you must.

Spec: [`client/state` player object]({{ latestSpec.url }}#client--server-clientstate-player-object).

## 8. Stay in sync

Measure the error at the output against the time filter's prediction, not against arrival time. Playback is in steady state from ten seconds after the last disturbance: a new connection, a stream that starts from an empty buffer, a seek or track jump (a `stream/clear` without `from_timestamp`), an underrun, a change of output delay, a change of output device or its latency, or a filter update that moves the error outside ±1 ms. In steady state, corrections must be inaudible and the error must stay within ±1 ms, and you should aim for ±0.5 ms.

Gradual corrections must keep playback speed within ±0.5%. Drop chunks that are already late. When the error leaves ±1 ms during playback and the speed cap can bring it back within ten seconds, which covers errors up to about 50 ms, correct it gradually. Snap to position in one shot on startup, after a seek or an underrun, and when the error is too large to correct gradually. The specification describes a sample drop and insert strategy that needs no interpolation and suits small CPUs; ASRC is the higher-quality alternative when you have the cycles.

<div class="callout callout--tip">
<p class="callout__title">Chunks that are partly late</p>

When a chunk's start is already in the past but its tail is still playable, decoding it and dropping only the late prefix keeps the codec state continuous. Discarding the whole chunk is simpler but costs more audio.

</div>

In sendspin-cpp your `on_audio_write` callback receives corrected PCM; the library does the measurement and correction.

Spec: [Sync Accuracy]({{ latestSpec.url }}#sync-accuracy), [Correction Quality]({{ latestSpec.url }}#correction-quality), [Suggested correction strategy]({{ latestSpec.url }}#suggested-correction-strategy).

## 9. Volume

Volume is perceived loudness. Convert it to amplitude with `(volume / 100)^1.5` and apply changes over a short ramp. Mute is independent of volume: a volume command never unmutes. A hardware knob you cannot drive remotely is reported in state but left out of `supported_commands`, so the server shows it read-only.

Spec: [Player messages]({{ latestSpec.url }}#player-messages), [`client/state` player object]({{ latestSpec.url }}#client--server-clientstate-player-object).

## 10. Yield to and reclaim from other sources

Report `available: false` only while you will not yield: HDMI in use, a Bluetooth session, another protocol owning the output. If Sendspin could take the device back at any moment, stay available and send `client/leave` instead so you stop taking part in the group. Keep processing `stream/start`, `stream/clear` and `stream/end` while unavailable; they may have crossed your update on the wire. A device that is also a source, such as a TV, never plays its own input locally; it plays only what the server sends back.

Spec: [External Source Handling]({{ latestSpec.url }}#external-source-handling), [Source messages]({{ latestSpec.url }}#source-messages).

## 11. Disconnect politely and reconnect sensibly

Send `client/goodbye` with the reason that fits: `another_server` when you switch, `shutdown` when you power off, `restart` when you will be back, `user_request` when the user disconnected you. On server-initiated setups the server reconnects. On client-initiated setups, after a lost connection reconnect with exponential backoff, starting at one second and doubling to a 30 second cap, with no limit on retries. Back off after a Noise failure too. In client-initiated mode, check a discovered server the way [a server checks a discovered client](/build/guide/server/#2-discovery). Which server you connect to is up to you. Keep trying a server you are paired with, and do not move to an unpaired server you discovered unless the operator chooses it, since any device on the network can advertise a server.

Spec: [`client/goodbye`]({{ latestSpec.url }}#client--server-clientgoodbye), [Multiple servers (client-initiated)]({{ latestSpec.url }}#multiple-servers-client-initiated).

## 12. Power an attached amplifier from playback state

`group/update` tells you whether your group is playing. Switch the amplifier on when it is and off after a vendor-chosen idle time.

Spec: [`group/update`]({{ latestSpec.url }}#server--client-groupupdate).

## 13. Factory reset

A factory reset restores what you manufactured the device with (identity keypair, pairing PSK, static pairing code, calibrated output delay) and clears everything accumulated since, pairing records included.

Spec: [Definitions]({{ latestSpec.url }}#definitions).

## 14. Before you ship

- Identity survives a reboot and a power loss.
- Pairing records survive a reboot.
- The device sends no `client/state` before its first valid time burst.
- No audible warble at startup or after a seek.
- Stays within ±1 ms of a reference player (sendspin-cpp-cli) over an hour.
- Survives a server restart and a network drop, and comes back without help.
- Output delay persisted and adjustable.
- Volume curve follows the formula; mute and volume are independent.
- Passes the [conformance suite](/build/guide/testing/).
- Trademark use checked against [licensing and trademarks](/licensing/).
