# CatIdle

[简体中文](README.zh.md) · [Play in your browser](https://tada-zako.github.io/CatIdle/) · [Download for Windows](https://github.com/tada-zako/CatIdle/releases/latest)

Gemini-chan is ready for head pats! She follows your cursor, flicks her ears and winks when you tap her star hairpin. CatIdle runs offline on Windows x64.

![Gemini-chan resting on clouds in CatIdle’s interactive demo](docs/preview.png)

## Using CatIdle

1. Get `CatIdle-Pet-0.3.0-win-x64.zip` from [Releases](https://github.com/tada-zako/CatIdle/releases). The portable build is unsigned. Compare its SHA-256 with `SHA256SUMS.txt` from the same release.
2. Extract the entire folder. Keep `resources`, `locales` and the other files next to `CatIdle.exe`. Quit any running copy from the system tray before upgrading.
3. Launch `CatIdle.exe`. Gemini-chan appears near the bottom-right corner of your main display on first launch. Upgrades preserve size, position, settings and quotes.

You don't need Node.js, an API key or a server to run the portable app. It doesn't call an LLM or access your camera, microphone or screen, and it doesn't register itself to start with Windows.

### Play with Gemini-chan

| Try this | What happens |
| --- | --- |
| Move your cursor | Her eyes follow first, then her head and shoulders. Her hair and star charm sway. When the pointer rests far away, she relaxes. |
| Tap an ear or the curl on top | The ear flicks twice or the curl sways. |
| Tap the star hairpin | She winks and sticks out her tongue as stars scatter. |
| Tap her head or move back and forth over it | She closes her eyes and blushes as hearts float up. A tap also makes her bounce. |
| Tap twice or four times within about 1.5 seconds | She winks and sticks out her tongue or squeezes her eyes shut. |
| Drag and release | Her head sways as you move her around the desktop. She bounces gently when you let go and stays within the work area. |
| Scroll over her | Resize the pet. CatIdle remembers the size. |
| Leave the computer idle for three minutes | She dozes off and wakes on keyboard or mouse activity. |

### Tray controls and playback

Right-click Gemini-chan or the two-tone cat icon in the system tray. Check the hidden icons menu if you can't see it. Left-click the tray icon to hide or show her. Transparent areas let clicks through.

The desktop menus are in Chinese. Here are the controls you'll use most.

| Menu item | Function |
| --- | --- |
| 播放模式 → 互动待机 | Default interactive mode. Switch back here to restore reactions. |
| 播放模式 → 完整 v3 循环 | Repeat the 20-second v3 animation. Cursor tracking, naps, tap reactions, bounce and particles pause. Click quotes, dragging and resizing still work. |
| 逗逗她 | Preview reactions such as looking around, nodding off or shaking her head. |
| 星光和爱心特效 | Toggle star and heart particles. |
| 全部点击穿透 | Send all clicks to windows behind her. Use the tray menu to turn this off again. |
| 恢复默认大小和位置 | Bring her back if she moves out of sight. |
| 退出 CatIdle | Quit the desktop pet. |

### Customize quotes

Select **编辑语录…** and save one quote per line in UTF-8. Changes take effect on the next click. Blank lines and lines starting with `#` are ignored. CatIdle avoids immediate repeats when it has at least two distinct quotes. Aim for 20 characters or fewer per line. Bubbles display up to 42 characters. Toggle **点击显示语录** to hide or show speech bubbles.

Quit before backing up `%APPDATA%\CatIdle\quotes.txt` and `%APPDATA%\CatIdle\settings.json`.

## Run from source

The repository includes the CatIdle v3 model and PSD2Live Web runtime. With Node.js 24 and npm installed, run these commands from the project root on Windows. The first install and Electron launch may need an internet connection.

```powershell
npm ci
npm start
```

For a browser-only preview, run `npm run dev:web` and open the [local demo](http://127.0.0.1:4173/web/). Choose **EN** in the top bar. Tap the character on a touchscreen, or focus her with Tab and press Space or Enter.

Run `npm run build` for the Windows ZIP or `npm run build:web` for the static site. For further development, start with [development.md](docs/development.md) (in Chinese).

## Character and artwork credits

**Gemini-chan (Gemini 娘)** is a community-created fan character. She is not an official Google character.

- **Original character design** by [ZipZipPipe on Bilibili](https://space.bilibili.com/4168597).
- **Reference Artwork / Derivative Design Source** by [SHINO · @shino_ojisan](https://x.com/shino_ojisan), who used AI to create a derivative illustration of ZipZipPipe’s design. [Reference post](https://x.com/shino_ojisan/status/2135037455304982661) · [GitHub · shino369](https://github.com/shino369)
- **CatIdle** used AI to redraw the character based on SHINO’s reference, then separated the layers, rigged the model and animated it.

SHINO gave permission to include the adapted model with attribution in this non-commercial project’s public GitHub repository. This permission does not represent authorization from ZipZipPipe or Google.

The desktop app and browser demo share a [PSD2Live](https://github.com/tsunehimatoi/psd2live) rig and interaction code. The production workflow also drew on SHINO’s [live2d-from-image](https://github.com/shino369/live2d-from-image).

## License

[MIT](LICENSE) covers original CatIdle program code. The artwork and model have [separate terms](assets/models/README.md). See [third-party notices](THIRD_PARTY_NOTICES.md) for bundled components.
