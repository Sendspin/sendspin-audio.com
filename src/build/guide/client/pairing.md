---
title: Pairing on the device
nav_title: Pairing
description: How a client offers pairing; choosing the method for your hardware, speaking or showing the code, unpaired access defaults, pairing records, the pairing window and its limits, and the security controls to document for testing.
order: 21
---

Pairing is the one-time step that turns an unpaired connection into one where both sides know exactly who the other is. It is optional for playback: a speaker can admit [unpaired access](#unpaired-access-is-your-default-to-choose), which users know as guest mode, and play music for any server the operator approves. It is what lets a server trust your device after the setup phase, and a device with a microphone needs it before a server can use the input, unless the operator opens the device to unpaired servers. This chapter covers the client side; the [trust model](/build/guide/pairing-and-encryption/) explains why it is built this way, and the [server UX chapter](/build/guide/server/ux/) covers what the operator sees.

From the user's point of view there are three ways a device joins a server: guest mode, a dynamic PIN the device shows, speaks or displays in your app, or a static PIN printed on the device. Keep automated pairing out of this menu.

## Choose the code method for your hardware

You offer exactly one code-based method, chosen by where the device can show or say a code.

| Your device has | Offer |
|---|---|
| A display | Dynamic pairing code, as digits and as a QR code |
| A speaker but no display | Dynamic pairing code, spoken |
| An app that can show the code | Dynamic pairing code, shown in the app |
| None of these | Static pairing code printed on the device, behind a pairing window opened by a button, powering it on or a power-cycle pattern |

Never list both code methods. The server would have to ask the operator which one to use, and the operator has no way to know. An app can be your own or one such as Home Assistant: the device generates the code as usual and the app shows it, which also covers devices that gained Sendspin in a firmware update and have no code on their label. Either method needs a gesture on the device that opens a [pairing window](#the-pairing-window), so plan a button, a touch control or a setting in your own app that no server can drive.

Tell the server where the operator finds the code, so it can send them to the right place. For a dynamic code, `out_channels` lists `display`, `speaker` or `app`. List `app` for a code an app shows, not `display`, or the server sends the operator to a device that shows nothing. For a static code, `locations` lists `device`, `leaflet` or `operator`, the last for a code the operator set. Send an empty list when no value fits.

Protect the link between the device and the app with encryption, and make each side authenticate the other. The specification does not secure that link: whoever can change the code on the way can make the server pair with them instead of your device, and whoever can read it can pair with your device themselves.

Spec: [Methods]({{ latestSpec.url }}#methods), [pair-method descriptor]({{ latestSpec.url }}#client--server-clienthello-pair-method-descriptor), [Dynamic Pairing Code Flow]({{ latestSpec.url }}#dynamic-pairing-code-flow).

## The pairing PSK is for automation

Every client also implements the pairing PSK method for automated pairing between systems: Home Assistant handing an ESPHome device's secret to Music Assistant so the device shows up already paired, a vendor cloud or app provisioning a server it manages, one server enrolling devices on behalf of another. The device exposes the secret as a pairing token (text or QR, starting with `SP:`) to the system that is allowed to read it; the user never types it. Treat the token like a Wi-Fi password: available to the owner's own platform, never printed where a visitor can photograph it. Leave `locations` out of the `pairing_psk` descriptor when the token never passes through the user's hands, so servers know not to ask for it.

Spec: [Pairing PSK Flow]({{ latestSpec.url }}#pairing-psk-flow), [Pairing Token]({{ latestSpec.url }}#pairing-token), [pair-method descriptor]({{ latestSpec.url }}#client--server-clienthello-pair-method-descriptor).

## When a pairing secret leaks

Anyone who holds the pairing token can pair a server with the device at any time, and anyone who read the static pairing code can while a pairing window is open. A factory reset does not help: it restores the secret the device was manufactured with. You may offer a way to replace it, such as a "New pairing code" button in your app, that makes the device generate a new random one. Clear the pairing records at the same time, since a new secret does not undo a pairing someone already made with the old one.

Spec: [Pairing PSK Flow]({{ latestSpec.url }}#pairing-psk-flow), [pair-method descriptor]({{ latestSpec.url }}#client--server-clienthello-pair-method-descriptor), [Definitions]({{ latestSpec.url }}#definitions).

## Showing and speaking the code

A dynamic code is six digits, presented as `123-456`. A static code is eight, presented as `1234-5678`. The hyphen is presentation only. A QR code carries the pairing token as plain text, with no URI scheme, so a scan and a paste give the server identical input.

A speaking device bundles its own digit audio. The project does not ship or host voice packs today, though it may host packs if there is demand. Pick the language from the `languages` hint in `server/hello` using RFC 4647 lookup, and fall back to your own default when nothing matches. Leave a short gap between digits and a longer one between the two groups of three. The code does not change between rounds, so speak it again at the start of every round; the operator may have missed it the first time.

Spec: [Pairing Code Presentation]({{ latestSpec.url }}#pairing-code-presentation), [Pairing Token]({{ latestSpec.url }}#pairing-token), [Dynamic Pairing Code Flow]({{ latestSpec.url }}#dynamic-pairing-code-flow).

## Unpaired access is your default to choose

Whether the device ships with unpaired access on is the manufacturer's call. Speakers usually ship with it on, because the user expects to pick the device in an app and hear music. The source role always needs explicit server-side approval, regardless of your setting. Changing the setting is a local action on the device or in your app, never something a server can do. After the user enables it, send `client/goodbye` with reason `restart` on any existing unpaired connection so the next `client/hello` advertises the new value.

A device with a microphone or another privacy-sensitive input keeps it closed to unpaired servers in one of two ways. It ships with unpaired access off, or it lists `source@v1` in `supported_roles` only on a paired session and keeps playing for unpaired servers. You know whether the session is paired from the PSK that matched in the handshake, before you send `client/hello`. When pairing promotes a session on which you left the role out, you may close the connection with `client/goodbye` reason `restart` after the `server/activate` that follows the re-handshake, so your next `client/hello` lists the role.

Where you let the operator open the microphone to unpaired servers, say what that means: any device on the network can then capture from it, since a server that skips its own approval step can activate the role.

Spec: [Unpaired Access]({{ latestSpec.url }}#unpaired-access), [Source messages]({{ latestSpec.url }}#source-messages).

## Pairing records

Store at least five records, each a long-term PSK with the server's `server_id`. When the sixth pairing arrives, evict the least recently used record that is not backing an open connection. You do not need to notify the evicted server. Its next handshake references a PSK you no longer hold and falls back to the Sentinel key, so the server can offer to pair again.

Spec: [Pairing Records]({{ latestSpec.url }}#pairing-records), [Sentinel Fallback]({{ latestSpec.url }}#sentinel-fallback).

## Pairing runs alongside playback

A pairing `server/activate` does not touch your roles, streams or group. If you offer the dynamic code, hold all server-driven output while a [pairing window](#the-pairing-window) is open or an attempt it gates runs, not only the output that emits the code: mute the speaker, take the artwork, the metadata and the visualizer off the display, stop following the server's light colours, and emit nothing but pairing state. Any server you admit can show an image or play audio, so an attacker who poses as your device to the operator's server could otherwise make your device show the attacker's code as artwork or play it as audio, and the operator would pair with the attacker. You stay `available`, the streams keep running and their timeline is untouched, so discard the audio scheduled during the hold and resume in sync when it ends. Bound every attempt with a timeout of about two minutes from its first message and abort with `attempt_timeout` when it expires.

Spec: [Entering and leaving pairing]({{ latestSpec.url }}#entering-and-leaving-pairing), [Dynamic Pairing Code Flow]({{ latestSpec.url }}#dynamic-pairing-code-flow), [Pairing Window]({{ latestSpec.url }}#pairing-window).

## The pairing window

Every code-based attempt, dynamic or static, waits for a pairing window, which the operator opens with a deliberate gesture on the device. Until a window is open, answer the pairing `server/activate` with `client/pair-pending`, and send `client/pair-init` once the operator makes the gesture. If a window is open, not exhausted and not taken by another connection, start straight away. Say what the operator has to do in the `client/pair-pending` message, such as "Press the pairing button on the back", in a language from the server's hint.

A window usually lasts about five minutes from the gesture and admits attempts only on the connection that carried its first. It closes on a completed pairing, on a cancel gesture on the device, when its lifetime runs out, or when the operator makes the opening gesture again. An attempt already running when the lifetime runs out continues to its own end. If the connection drops before the window is exhausted, the window is free again for another connection's first attempt. The window keeps its count of attempts and rounds when that happens. Failed attempts never close it: five static attempts, or the round limit in the dynamic flow, exhaust it. An exhausted window stays open and admits no further attempts, and a new opening gesture replaces it.

Pick a gesture that is deliberate for that product: a button, a long press, a pinhole for a device with no other control, a button combination, a touch control, a setting in your own app that no server can drive, a power-cycle pattern, or powering the device on, which opens a window for a set time after it starts, such as 15 minutes rather than the usual five. Powering on or a power-cycle pattern suits a hardwired, stationary device nobody unplugs by accident. Both are a poor choice on a device on a switched outlet or a portable, battery-powered one, because those get power-cycled all the time and a smart plug can do it remotely. A device that offers the dynamic code holds its output while that window is open, so it stays quiet for that time after every boot.

Show that the device is in pairing mode for as long as the window is open, with whatever the hardware has: keep a pairing screen up on a display, say "Currently pairing" on a speaker, or flash the LEDs in a colour you use for nothing else. A device that offers only the static code can skip the indicator for a window opened by powering on.

<div class="callout callout--warn">
<p class="callout__title">Choose a gesture nobody can make remotely</p>

Each window allows a fixed number of wrong guesses, and each new gesture allows as many again, so the limits are only as strong as the gesture. A device may initially allow playback from any approved server, then gain a privacy-sensitive role, such as a microphone, in a firmware update. An attacker who could open window after window, for example by switching the smart plug the speaker sits on, and brute-forced a code before the update would already hold a pairing record indistinguishable from a legitimate one. Choose a gesture that needs someone at the device, or a setting in your own app that no server can drive, even when pairing is optional for the features you ship today.

</div>

Spec: [Pairing Window]({{ latestSpec.url }}#pairing-window), [`client/pair-pending`]({{ latestSpec.url }}#client--server-clientpair-pending).

## Rounds and the round limit

In the dynamic flow an attempt runs rounds against the same code until the server's key confirmation verifies. A round counts toward the window's limit as soon as it begins, also when the attempt is then cancelled or times out. When a round fails and the window has counted 20, end the attempt with `pair/abort` reason `pairing_code_mismatch` instead of asking for another round. The window is then exhausted: answer the next pairing `server/activate` with `client/pair-pending` until the operator opens a new window. You may stop earlier. The count belongs to the window, so a new window starts from zero and nothing carries over from one window to the next.

Spec: [Rounds]({{ latestSpec.url }}#rounds).

## Static code

A static code is a random eight-digit value per device, never a shared default, printed on a label. Each window admits five attempts. An attempt counts when you receive `server/pair-auth`, whether or not the code was right.

Do not light a permanent "locked" LED when a window is exhausted. Keep showing pairing mode, and let the next gesture open a fresh window.

Spec: [Static Pairing Code Flow]({{ latestSpec.url }}#static-pairing-code-flow), [Pairing Window]({{ latestSpec.url }}#pairing-window).

## When an attempt ends

A server may abort at any point with `pair/abort` reason `user_cancelled` before it leaves pairing. Show the user why the attempt ended, whether they cancelled it on the server, the code was wrong or it timed out. A cancelled or timed-out attempt does not close the window, but it still counts: in the dynamic flow every round that began, in the static flow the attempt if you had received `server/pair-auth`.

The window outlives the attempt, so after a cancel or a failure a device that offers the dynamic code keeps holding its output until the window expires or the operator cancels it on the device. To an operator who pressed cancel in an app, the speaker simply stays quiet until the window ends. Make it clear the silence is on purpose: keep the pairing indication up and say how to leave, such as "Pairing mode. Hold the button to cancel." on a display, or the same sentence spoken once on a speaker. A shorter window lifetime shortens the silence but leaves the operator less time to start an attempt. When the window has closed and no attempt it gated is still running, return the output to normal use and resume playback in sync.

Spec: [`pair/abort`]({{ latestSpec.url }}#client--server-pairabort), [Entering and leaving pairing]({{ latestSpec.url }}#entering-and-leaving-pairing), [Pairing Window]({{ latestSpec.url }}#pairing-window).

## Security and regulatory notes

Unpaired and static-code sessions are exposed to a man in the middle during setup only. Once pairing completes, every later connection is authenticated by the long-term PSK and the Noise handshake. The round limit and the gesture gating give a test lab a specification section to point at for ETSI EN 303 645 provision 5.1-5 and EN 18031-1 AUM-6; cite [Rounds]({{ latestSpec.url }}#rounds) and [Pairing Window]({{ latestSpec.url }}#pairing-window) in your compliance file.

Spec: [Unpaired Access]({{ latestSpec.url }}#unpaired-access), [Encryption]({{ latestSpec.url }}#encryption).

<div class="callout callout--example">
<p class="callout__title">sendspin-cpp does it like this</p>

You declare `pairing_code_out_channels` and `pairing_code_formats`, and implement `on_pairing_code` and `on_clear_pairing_code` to drive your display or speaker. For the static flow you set `static_pairing_code`. For either code you receive `on_open_pairing_window` when an attempt waits for the gesture and `on_close_pairing_window` when that attempt ends, and call `confirm_pairing_window` when the user makes the gesture or `cancel_pairing_window` when they cancel on the device. A factory-provisioned PSK goes in `pairing_psk`, and the library produces the `SP:` pairing token for the platform that pairs on the user's behalf. If you offer the dynamic code, `on_hold_output` and `on_release_output` bracket the hold: the library writes silence in place of the audio and drops visualizer frames. You discard any audio your output buffers, and stop showing artwork, metadata and colours.

</div>
