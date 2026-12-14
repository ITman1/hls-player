# HLS Player for Samsung TV

<img src="tv/logo.svg" alt="" width="96" align="right">

Play a live HLS stream full screen on a Samsung Smart TV running Tizen 3.0.
Enter a playlist URL once and the app opens it automatically on the next launch.
The TV connects directly to the stream, so you can turn off your computer after installation.

The interface defaults to English. You can select Czech or Slovak when building the widget.

## Build and install

With Node.js 24 and npm installed, run these commands from the project root.

```sh
npm ci
npm test
npm run build
```

The standard build creates **`dist/HLSPlayer.wgt`** with no preset stream.
It ignores both `.env.local` and `branding.local/`.
Sign the widget and install it on your TV using a compatible tool such as
[Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung/wiki/FAQ).

### Choose the language

Each widget includes one language. Standard builds write to `dist/HLSPlayer.wgt`.
For private builds, set `APP_LANG` in `.env.local`.

| Language | Standard build | Private setting |
| --- | --- | --- |
| English (default) | `npm run build` | `APP_LANG=en` |
| Czech | `npm run build -- --lang=cs` | `APP_LANG=cs` |
| Slovak | `npm run build -- --lang=sk` | `APP_LANG=sk` |

The code `cz` also works for Czech. A command-line option such as
`npm run build:local -- --lang=en` overrides that setting for one build.
Changing the language on the TV requires rebuilding and installing the widget.

## Play a stream

1. Launch **HLS Player**. The address field opens on first use. Press **→** to reopen it later.
2. Enter the full HTTP or HTTPS playlist URL using the
   [TV keyboard](https://developer.samsung.com/smarttv/develop/guides/user-interaction/keyboardime.html).
   The path must end in `.m3u8`. Custom ports and query parameters are supported.
   Prefer HTTPS.
3. Select **Done** on the keyboard, then press **OK** on **Save and play**.
   Use **↑** to edit the URL again or **← →** to switch between buttons.

The TV stores the full URL, including any access tokens, in the app's `localStorage`.
Anyone who opens settings can see it. You can change the URL without reinstalling.
[Uninstalling the app clears its local storage](https://developer.samsung.com/smarttv/develop/faq/data-and-file-handling.html).

## Customize a private build

To customize the name, language or default URL, copy [`.env.example`](.env.example)
to `.env.local` in the project root. All settings are optional.

```dotenv
APP_NAME="My Camera"
APP_LANG=en
STREAM_URL="https://example.org/live/index.m3u8"
```

Replace the example URL with your own or remove that line to enter it on the TV.
Then run

```sh
npm run build:local
```

The output is **`dist/local/HLSPlayer.wgt`**. Keep this file and
`.env.local` private. The widget contains the preset URL in plain text.
Git ignores both files by default.

- `APP_NAME` sets the TV menu label, page title and default loading screen heading.
  It defaults to **HLS Player**. Both builds use the same installation ID,
  so changing the name updates the same app on the TV.
- A URL saved on the TV takes precedence over `STREAM_URL`. To restore a preset,
  open settings, select **Default URL**, then confirm with **Save and play**.

### Use your own artwork

Create a `branding.local/` folder in the project root and add either or both
of these optional assets. No changes to `.env.local` are needed.

| File | Where it appears |
| --- | --- |
| `logo.svg` or `logo.png` | Replaces the loading screen logo and text heading. Choose one format. The image fits within 480 × 216 pixels on a dark green background. |
| `icon.png` | Replaces the TV menu icon. Use a square 500 × 500 PNG. |

Run `npm run build:local` and install the new widget. Missing images fall back
to the default artwork. Git ignores the folder, but the local widget contains
the images. Use only artwork you have permission to use.

## Remote control

| Button | Action during playback |
| --- | --- |
| OK | Reconnect using the current player. |
| ← | Switch between Samsung AVPlay and hls.js when both are available. |
| → | Edit the stream URL, even if playback failed. |
| ↑ | Show or hide the current player and the last error. |
| ↓ | Toggle audio in hls.js, which starts muted. AVPlay uses the TV volume. |
| Back | Close settings without saving, or exit the app. |

## Playback and compatibility

The app tries Samsung AVPlay first. It retries if playback fails, ends, takes
more than 30 seconds to start or stalls for 25 seconds. When possible, it
switches players on retry. The delay between attempts increases to a maximum
of 30 seconds.

Both players rely on the TV's decoder. Check the
[supported media formats for 2017 Samsung TVs](https://developer.samsung.com/smarttv/develop/specifications/media-specifications/2017-tv-video-specifications.html)
if a stream plays on a computer but fails on the TV.

The Node.js tests simulate TV APIs and inspect the widget contents offline.
An earlier version played Full HD video through AVPlay and retained the saved
URL after a restart on a Samsung UE55MU6172 running Tizen 3.0.

## License and attribution

This independent project is unaffiliated with Samsung or any streaming provider.
Use only streams you have permission to access and follow the provider's terms.

The original code, documentation and artwork are available under the
[MIT License](LICENSE). The widget includes [hls.js](https://github.com/video-dev/hls.js),
its copyright notices and the [Apache License 2.0](tv/Apache-2.0.txt).
[fflate](https://github.com/101arrowz/fflate) (MIT) is a build-time dependency.
The project license does not cover third-party streams or trademarks.
