# LeggioPrompter

**An on-screen teleprompter with camera, right in your browser.**
Paste your script, pick a speed and read it while looking straight into the camera.

![LeggioPrompter](docs/images/promo-marquee-1400x560.png)

Great for YouTube and social videos, online classes, video calls, presentations and podcasts.

## Features

- Auto-scrolling text at adjustable speed; pause anytime with the space bar
- Camera in a movable, resizable box, or full screen behind the text with adjustable dimming
- Adjustable text size, width, line spacing and alignment
- High-contrast themes: white on black, black on white, yellow or green on black
- Reading guide line and countdown before starting
- Horizontal and vertical mirroring for hardware glass teleprompters
- Full screen and keyboard shortcuts for every control
- Opens in a separate window or a new tab (<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd>)
- Word count and reading-time estimate
- English and Italian interface

## Screenshots

| | |
|---|---|
| ![Editor](docs/images/screenshot-1-1280x800.png) | ![Camera in a box](docs/images/screenshot-2-1280x800.png) |
| ![Full-screen camera](docs/images/screenshot-3-1280x800.png) | ![Yellow theme with guide line](docs/images/screenshot-4-1280x800.png) |

## Installation

The extension is not on the Chrome Web Store: load it unpacked.

1. Download the code (`git clone https://github.com/roberiacono/teleprompter.git` or **Code → Download ZIP** and unzip it).
2. Open `chrome://extensions` in Chrome (or any Chromium browser, version 116 or later).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the project folder.
5. Click the LeggioPrompter icon in the toolbar, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd>.

## Keyboard shortcuts

| Key | Action |
|---|---|
| <kbd>Space</kbd> | Play / pause |
| <kbd>↑</kbd> <kbd>↓</kbd> | Speed |
| <kbd>+</kbd> <kbd>−</kbd> | Text size |
| <kbd>PgUp</kbd> <kbd>PgDn</kbd> / mouse wheel | Scroll manually |
| <kbd>R</kbd> | Back to start |
| <kbd>M</kbd> | Mirror |
| <kbd>[</kbd> <kbd>]</kbd> | Text width |
| <kbd>C</kbd> | Camera: off / background / box |
| <kbd>D</kbd> | Camera background dimming |
| <kbd>F</kbd> | Full screen |
| <kbd>Esc</kbd> | Back to editor |

## Privacy

Your camera video stays on your computer: it is never recorded, saved or sent anywhere. Your script and settings are stored locally in your browser (`chrome.storage`). No account, no tracking, no network requests.

Full text: [privacy policy](docs/privacy-policy.html) (English and Italian).

## Project structure

```
manifest.json        Manifest V3
background.js        Opens the teleprompter window/tab from the toolbar icon
teleprompter.html    Editor and teleprompter UI
teleprompter.js      Scrolling, camera, settings, shortcuts
teleprompter.css     Styles
_locales/            English (default) and Italian strings
icons/               Extension icons
docs/                Privacy policy and README images
```

No build step and no dependencies: edit the files and reload the extension in `chrome://extensions`.

## Contributing

Issues and pull requests are welcome. To add a language, copy `_locales/en/messages.json` into `_locales/<code>/` and translate the `message` values.

## License

[MIT](LICENSE)
