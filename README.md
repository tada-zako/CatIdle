# CatIdle

[简体中文](README.zh.md) · [Play in your browser](https://tada-zako.github.io/CatIdle/web/) · [Download for Windows](https://github.com/tada-zako/CatIdle/releases/latest)

**Gemini-chan is ready for head pats.** She follows your cursor, hearts float up when you pat her head, and tapping her star hairpin hides a little surprise.

![Gemini-chan resting on clouds in CatIdle’s interactive demo](docs/images/preview.png)

## Choose your companion

| 🐾 CatIdle Classic | ✨ CatIdle |
| --- | --- |
| **I just want a cat on my desktop.** | **I want a cat who remembers me.** |
| Pet her, watch her chase your cursor, or let her nap in the corner. Fully offline, with no setup. | Set reminders, choose how often she stops by, and edit what she remembers. AI replies and Codex integration are optional. |
| [Download Classic v0.3.0](https://github.com/tada-zako/CatIdle/releases/tag/v0.3.0) | [Browse releases](https://github.com/tada-zako/CatIdle/releases) · v0.7.0 and later |

## Using on Windows

Download the Windows x64 ZIP from [Releases](https://github.com/tada-zako/CatIdle/releases), extract the entire folder and run `CatIdle.exe`. Gemini-chan starts at the bottom right. The portable build is unsigned. It works offline without an API key or a separate Node.js installation.

**Upgrading?** Quit the old copy from the tray and back up the entire `%APPDATA%\CatIdle` folder before extracting to a new location. This folder holds settings, quotes, notes, memories and project permissions. Earlier trial builds may already have permission to send project replies. Check those settings and repair moved hooks before resuming.

## Try the desktop companion

Desktop controls are in Chinese. Hover over Gemini-chan and click the floating ✦ to open the wheel. The star on her hair is a different surprise.

| What to try | Where to find it |
| --- | --- |
| Say hello or tap her head three times | Choose **你好** or **敲头** from the wheel. She remembers recent interactions until you quit. |
| Set a reminder | Open **便签** from the wheel or tray. A date alone sets no alarm. Add a time to get a reminder. |
| Change how often she speaks | Right-click → **设置… → 陪伴**. Choose high, medium, low or off. The daily greeting has its own setting. |
| Review memories | Under **陪伴 → 记忆**, inspect, correct or delete project summaries and long-term preferences. |

### Optional model and Codex features

Configure a Chat Completions endpoint in **模型服务**. Write one persona in **猫猫人设**. Enabling **陪伴 LLM 模式** uses it for wheel actions, occasional remarks, greetings and reminders. Ordinary clicks, pats and dragging stay local.

Codex notifications are enabled per project under **Codex 接入**. Hooks require Node.js on the Codex PATH and your approval in Codex. Sharing replies lets the model summarize them in bubbles and sometimes suggest a next step you can copy. The app saves up to 30 summaries per project and reuses up to three. Prompt sharing and reminder text are separate, opt-in permissions. Read-only alerts can tell you when your weekly Codex quota reaches 30% or less.

See the [desktop guide in Chinese](docs/desktop.zh-CN.md) for authorization, storage and removal instructions.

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

Right-click Gemini-chan or her tray icon. Left-click the tray icon to hide or show her.

- **逗逗她** opens the wheel and a few extra animations.
- **桌面与互动** contains playback, effects, size and position. Switch **播放模式** to **完整 v3 循环** for the 20-second loop, or use **互动待机** for interactive mode.
- If clicks pass through the entire character, right-click the tray icon and turn off **桌面与互动 → 全部点击穿透**. Use **恢复默认大小和位置** in the same menu if she is off-screen.
- **编辑语录…** opens the local quotes file. Save one line per quote. Blank lines and lines starting with `#` are ignored.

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

Thanks to SHINO for allowing the adapted model in this public repository and for [echan](https://github.com/shino369/echan), which inspired the Codex notifications in CatIdle.

## License

The source code is licensed under [MIT](LICENSE). The character, artwork, and model are not covered by MIT; see [asset notes](assets/models/README.md) and [third-party notices](THIRD_PARTY_NOTICES.md) for details.
