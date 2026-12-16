---
title: Building a source
nav_title: Source
description: How a source client reports whether it has audio to offer; detecting audio on an input, what each kind of source checks, combining a button with detection, what a button and its light do while the server decides, and declining a start.
order: 23
---

A source tells the server whether it has audio to offer through `signal` in its source state, `present` or `absent`. The server decides whether to stream it: `signal` is a hint, and only a `start` from the server opens a stream. This chapter covers how a source sets `signal` and when it declines a `start`. The server side is in [step 9 of the server guide](/build/guide/server/#9-sources).

Every source reports `signal`. Set it from what the user does, such as a button or a sharing toggle, from audio detected on the input, or from both. A source that cannot tell reports `absent`, so a server that follows `signal` does not start it on its own. Send `signal` when the source role becomes active, on every change, and in the update that reports `available: true` again, since the server only counts a `signal` it receives.

Spec: [`client/state` source object]({{ latestSpec.url }}#client--server-clientstate-source-object), [Default streaming behavior]({{ latestSpec.url }}#default-streaming-behavior).

## Detect audio on the input

Detect audio on an input fed by another device through an audio-only connection, such as an analog line-in or a turntable preamp. The other device has no way to tell you it is playing, so the input audio is all you have.

Measure the RMS level of each capture buffer against a threshold. Report `present` once the level has stayed at or above the threshold for 100 ms, and `absent` once it has stayed below for 2 seconds. Set the threshold a little above the input's noise floor, measured on your hardware with the input connected and nothing playing. The [sendspin-cpp source example](https://github.com/Sendspin/sendspin-cpp/tree/main/examples/source_client) uses these hold times, and its README runs it with a threshold of -50 dBFS. Use your own values or a better algorithm if you have one: the specification leaves the values and the algorithm open, and no conformance test checks them.

The hold times also apply after boot. The server treats the first `signal` it receives after activation as a change, so start detection from `absent` and require the same 100 ms above the threshold before you report `present`. A pop at power-on then cannot start the room. In sendspin-cpp, `signal` is `absent` until you call `set_signal()`.

## What each kind of source checks

- Analog line-in, turntable preamp: level detection as above.
- Bluetooth receiver: the playback state the phone reports. Some phones keep the audio stream open for a while after pause, so also require samples that are not silent.
- Desktop app: `present` while sharing is on and the operating system reports audio playing.
- HDMI ARC, S/PDIF: input lock plus a check for samples that are not silent. A TV keeps the link locked while it is on, also when it sends silence, so lock alone says nothing.
- Microphone: only a user action, such as a button. Avoid level detection on a microphone, since that keeps it listening and its in-use light on all the time.

Apply hold times to every check of the samples, not only on a line-in. A short sound, such as a notification or a TV menu click, should not turn `signal` to `present`: where such sounds share the stream with music, wait longer than they last before reporting `present`.

## Combine inputs into one state

When more than one thing sets `signal`, such as a button and detection, combine them into the one value the source reports:

- Both must agree: a desktop app reports `present` only while sharing is on and audio plays.
- Either one is enough: a line-in box with a button reports `present` after a press or while detection hears audio.

## A button and its light

A source with a button has two things to show: that it offers audio, and that it streams. With a single light, a momentary button works like this:

1. Idle: report `absent`, light off.
2. The user presses the button: report `present`, blink the light while the server decides.
3. The server sends `start`: open the stream, light solid. Keep reporting `present`, since a change to `absent` is a hint to stop.
4. The user presses again: report `absent`, end the stream if it is open, light off.
5. The server ends the stream, with `stop` or by removing the source role or `playback`: end the stream, go back to `absent` and turn the light off, so one press asks again. After a `stop` with `unsupported_format`, still end the stream, but leave `signal` as it is and blink the light: the server may send `start` again, and you then open the stream in a format every server accepts, or decline it if you cannot (see [Decline a start](#decline-a-start)).
6. No `start` arrives after a while: go back to `absent` and turn the light off, optionally after an error flash. How long to wait is your choice, but allow a few seconds, since a server may hold a change for a moment before it acts.

A `start` can also arrive while idle, when the user starts the source from the server. Open the stream and turn the light solid, without changing `signal`. A press then ends the stream as in step 4. A source that streams only after a press declines such a `start` instead (see [Decline a start](#decline-a-start)).

A sharing toggle, as in a desktop app, is a setting the user leaves on. It stays on in steps 5 and 6. On a box where detection also sets `signal`, steps 4 to 6 reset only the button's part, and the box keeps reporting `present` while detection hears audio. A press then changes nothing the server sees, so after the server stopped such a box, the user starts it again from the server.

## Decline a start

Decline a `start` when the user has said no: sharing is off, the microphone is muted, or the user denied a permission prompt. Also decline one after the server stopped you with `unsupported_format`, if you cannot produce a format every server accepts: `flac` or `pcm` at 16 or 24 bits, 1 or 2 channels, and 16000, 44100 or 48000 Hz. Send `client-stream/end` without opening a stream. Do not open a stream and send silence instead, since the server then plays a source that has nothing to offer. For the same reason, when the user mutes or turns sharing off while the stream runs, end it with `client-stream/end` and report `absent`.

An `absent` signal alone is no reason to decline: a server may send `start` without a change to `present` when the user started the source by hand, for example to play a record that detection missed. A source may still choose to stream only while a press on the device asks for it and decline every other `start`, such as a microphone that should open only when someone presses its button.

Spec: [Source command semantics]({{ latestSpec.url }}#source-command-semantics), [`client-stream/end`]({{ latestSpec.url }}#client--server-client-streamend).
