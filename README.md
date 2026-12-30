# CatIdle

[简体中文](README.zh.md) · [Play in your browser](https://tada-zako.github.io/CatIdle/web/) · [Download for Windows](https://github.com/tada-zako/CatIdle/releases/latest)

**Gemini-chan is ready for head pats.** She follows your cursor, hearts float up when you pat her head, and tapping her star hairpin hides a little surprise.

![Gemini-chan resting on clouds in CatIdle’s interactive demo](docs/images/preview.png)

## Using on Windows

Find public builds on [Releases](https://github.com/tada-zako/CatIdle/releases). Extract the entire Windows x64 ZIP and launch `CatIdle.exe`.

The local candidate on this branch adds an interaction wheel, occasional greetings, reminders and editable memories. Model-generated summaries, per-project Codex integration and read-only weekly quota alerts are optional. See the [trial and upgrade guide in Chinese](docs/desktop.zh-CN.md).

- Offline and portable—no installation, API key, camera, or microphone required, and it doesn't add itself to startup.
- The build is unsigned. Before upgrading, quit the previous version from the system tray and back up `%APPDATA%\CatIdle`. Size, position and quotes are preserved.

> She appears in the bottom-right corner of your main display by default, and transparent areas let clicks pass through.

## Interactions and Menu

| Action                | Reaction                                                                |
| --------------------- | ----------------------------------------------------------------------- |
| Move cursor           | Her eyes follow first, then her head and shoulders                      |
| Click ear / ahoge     | The ear flicks twice, or the ahoge sways                                |
| Click star hairpin    | She winks, sticks out her tongue, and scatters colorful stars           |
| Click or stroke head  | She closes her eyes and blushes with floating hearts (clicking bounces) |
| Tap 2× / 4× in ~1.5 s | Wink and tongue-out / shy squeezed eyes                                 |
| Drag / scroll         | Dragging has inertia; scroll to resize and remember position            |
| Idle for 3 min        | Slowly closes her eyes to nap and wakes on input                        |

Right-click Gemini-chan or the system tray icon to open the menu (left-click the tray icon to hide/show, or use **恢复默认大小和位置** to reset position if she's lost). Desktop menus are in Chinese:

- **Playback mode (`播放模式`)**: Defaults to interactive idle (`互动待机`). Switch to full v3 loop (`完整 v3 循环`) to continuously play the 20-second animation (pauses interactive expressions and particles).
- **Play & effects (`逗逗她` / `星光和爱心特效`)**: Manually trigger idle animations, or toggle star and heart particles.
- **Click-through all (`全部点击穿透`)**: To turn it back off once enabled, uncheck it from the tray icon's right-click menu.
- **Edit quotes (`编辑语录…`)**: One quote per line (blank lines and `#` comments are ignored). Takes effect on save.

Config files are stored in `%APPDATA%\CatIdle\` (`quotes.txt` and `settings.json`).

## Run from Source

Requires Node.js 24 and npm (the repository includes the model and PSD2Live Web runtime):

```powershell
npm ci
npm start        # Launch the desktop app
npm run dev:web  # Start the local web demo: http://127.0.0.1:4173/web/
```

Build and package:

- `npm run build`: Build the Windows portable ZIP
- `npm run build:web`: Build the static website
- See [development.md](docs/development.md) (in Chinese) for more details

## Character Credits

**Gemini-chan (Gemini 娘)** is a community-created fan character, not an official Google character.

- **Original character design**: [ZipZipPipe on Bilibili](https://space.bilibili.com/4168597)
- **Reference artwork / derivative design**: [SHINO · @shino_ojisan](https://x.com/shino_ojisan) ([original post](https://x.com/shino_ojisan/status/2135037455304982661) · [GitHub](https://github.com/shino369))
- **CatIdle**: AI-redrawn, layered, and rigged based on SHINO's derivative artwork, powered by [PSD2Live](https://github.com/tsunehimatoi/psd2live) (workflow also inspired by SHINO's [live2d-from-image](https://github.com/shino369/live2d-from-image)).

Thanks to SHINO for allowing the derivative model to be included in this project's public repository.

## License

The source code is licensed under [MIT](LICENSE). The character, artwork, and model are not covered by MIT; see [asset notes](assets/models/README.md) and [third-party notices](THIRD_PARTY_NOTICES.md) for details.
