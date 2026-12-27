# CatIdle

[简体中文](README.md) · [Desktop guide in Chinese](docs/desktop.zh-CN.md) · [Development and releases](docs/development.md)

A catgirl companion for Windows. She follows your cursor with her eyes, leans away when you poke her cheek, and sends up little hearts when you pat her head. Try tapping her star hairpin.

**Original illustration by SHINO** · [X @shino_ojisan](https://x.com/shino_ojisan) · [Original post](https://x.com/shino_ojisan/status/2135037455304982661) · [GitHub shino369](https://github.com/shino369)

Thank you to SHINO for allowing this non-commercial project to include the adapted model in its public repository with attribution.

![CatIdle resting on clouds in the interactive browser demo](docs/preview.png)

## Run on Windows

1. Open **Releases** and download the Windows x64 ZIP starting with `CatIdle-Pet-`. Compare its SHA-256 with `SHA256SUMS.txt` from the same release.
2. Extract the entire folder and launch `CatIdle.exe`. The portable build is unsigned.
3. Drag to move, scroll to resize, and right-click the cat or tray icon to change settings. The desktop menus are in Chinese. Choose **退出 CatIdle** to quit before upgrading.

The desktop pet runs offline without an API key, camera or microphone. Preferences and editable quotes live in `%APPDATA%\CatIdle`.

## Run from source

The repository includes the CatIdle v3 model and PSD2Live Web runtime. Use Node.js 24 and npm from the project root. The first install and Electron launch may download dependencies.

```powershell
npm ci
npm start
```

For a browser-only demo, run `npm run dev:web` and visit the [local preview](http://127.0.0.1:4173/web/). Choose **EN** in the top bar. Touch input works too. Press Tab to focus the cat, then Space or Enter to pat her.

| Command | Purpose |
| --- | --- |
| `npm run test:model` | Verify the model and test motion, interactions, window behavior and credits |
| `npm run smoke` | Exercise Windows and WebGL in a hidden window with a temporary profile |
| `npm run build` | Build the Windows portable ZIP and SHA-256 manifest |
| `npm run verify:release` | Verify the archive checksum, embedded model and credits |
| `npm run build:web` | Build the static site in `dist/site/` for HTTP hosting |

## Credits and licensing

CatIdle uses AI-assisted redrawing and layer separation based on SHINO’s illustration, with rigging and animation in [PSD2Live](https://github.com/tsunehimatoi/psd2live). The desktop app and browser demo share the same animation and interaction code. The production workflow also drew on SHINO’s [live2d-from-image](https://github.com/shino369/live2d-from-image).

- Original CatIdle code is licensed under [MIT](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for other components.
- The MIT license excludes the artwork, character, textures, model and rendered media. This project grants no permission on behalf of the artist for commercial use, standalone model distribution or reuse in unrelated projects. Please retain the credits and see the [model notice](assets/models/README.md).
