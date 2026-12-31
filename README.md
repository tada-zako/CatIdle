# CatIdle

[简体中文](README.zh.md) · [Play in your browser](https://tada-zako.github.io/CatIdle/web/) · [Download for Windows](https://github.com/tada-zako/CatIdle/releases/latest)

**Gemini-chan is ready for head pats.** She follows your cursor, hearts float up when you pat her head, and tapping her star hairpin hides a little surprise.

![Gemini-chan resting on clouds in CatIdle’s interactive demo](docs/images/preview.png)

## Choose your companion

| 🐾 CatIdle Classic | ✨ CatIdle |
| --- | --- |
| **I just want a cat on my desktop.** | **I want a cat who remembers me.** |
| Pet her, watch her chase your cursor, or let her nap in the corner. Fully offline, with no setup. | Set reminders, choose how often she stops by, and edit what she remembers. AI replies and Codex integration are optional. |
| [Download Classic v0.3.0](https://github.com/tada-zako/CatIdle/releases/tag/v0.3.0) | [CatIdle v0.7.3](https://github.com/tada-zako/CatIdle/releases/tag/v0.7.3) |

## Using on Windows

Download `CatIdle-Pet-0.7.3-win-x64.zip` from [Releases](https://github.com/tada-zako/CatIdle/releases), extract the entire folder and run `CatIdle.exe`. Gemini-chan starts at the bottom right. The portable build is unsigned. It works offline without an API key or a separate Node.js installation.

**Upgrading?** Quit the old copy from the tray and back up the entire `%APPDATA%\CatIdle` folder before extracting to a new location. Your settings, quotes, notes, memories and project permissions carry over. If you use Codex, review sharing permissions and repair any hooks that point to the old location.

## Try the desktop companion

The desktop controls are in Chinese. On supported Windows 11 systems, settings and notes open in rounded panels with a blurred background. The appearance depends on your graphics and accessibility settings.

Hover over Gemini-chan and click the ✦ by her ear to open the fan of actions. Near the right edge of the screen, both the star button and the fan move to the left. The star on her hair is a different surprise.

| What to try | Where to find it |
| --- | --- |
| Say hello or tap her head three times | Choose **你好** or **敲头** from the wheel. She remembers recent interactions until you quit. |
| Set a reminder | Open **便签** from the wheel or tray. Type a task, click the bell and choose **今天** (today), **明天** (tomorrow) or a calendar date. Add a time, click **确定** and press Enter to save. |
| Change how often she speaks | Right-click → **设置… → 陪伴**. Choose off, occasional, moderate or frequent. Daily greetings are on by default. Upgrades keep your previous choice. |
| Review memories | Under **人设与记忆**, view recent actions, browse project summaries by folder or edit long-term preferences. **Codex 接入 → 查看项目记忆** opens summaries for the selected folder. |

### Optional model and Codex features

Configure a Chat Completions endpoint in **模型服务**. Describe your preferred tone and level of detail in **人设与记忆**. Enabling **陪伴 LLM 模式** uses this persona for wheel actions, occasional remarks, greetings and reminders. Clicks, pats and dragging work offline. Later wheel actions and occasional remarks may send recent interaction data to the model.

**Save only an endpoint you trust.** Changing the address keeps your saved API key and sharing permissions. Subsequent authorized requests go to the new endpoint without another prompt. Replace or clear the key and adjust sharing before saving if needed.

Codex notifications are enabled per project under **Codex 接入**. Hooks require Node.js on the Codex PATH and your approval in Codex. Sharing replies lets the model summarize them in bubbles and sometimes suggest a next step you can copy. The app saves up to 30 summaries per project and reuses up to three. Prompt sharing and reminder text are separate, opt-in permissions. Optional read-only alerts tell you when your weekly Codex quota reaches an adjustable threshold, set to 30% remaining by default.

The project memory view shows only summaries. CatIdle may also store project-specific preferences and milestones and reuse them in authorized requests for that project. Clearing summaries leaves these records intact. See the [desktop guide in Chinese](docs/desktop.zh-CN.md) for authorization, storage and removal instructions.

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
