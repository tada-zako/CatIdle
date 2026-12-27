# CatIdle third-party notices

## PSD2Live 4.0.0

CatIdle uses the Web export of [PSD2Live v4.0.0](https://github.com/tsunehimatoi/psd2live/releases/tag/v4.0.0). The JS player and WASM binary are unmodified. They match the resources packaged in the local 4.0.0 headless exporter. The runtime test checks their SHA-256 hashes.

| Component | Upstream license | Included text |
| --- | --- | --- |
| `p2l.js` | [Web target · MIT](https://github.com/tsunehimatoi/psd2live/blob/v4.0.0/targets/web/LICENSE) | [MIT](vendor/psd2live/LICENSE) |
| `p2l_runtime.wasm` | [Rust runtime · MIT](https://github.com/tsunehimatoi/psd2live/blob/v4.0.0/runtime/LICENSE) | [MIT](vendor/psd2live/LICENSE) |

Both modules carry the same MIT notice, copyright (c) 2026 PSD2Live contributors. Retain that notice and the following dependency notices with any copies, including downloads and a future static site.

The [upstream notices](https://github.com/tsunehimatoi/psd2live/blob/v4.0.0/THIRD_PARTY_NOTICES.md) identify the WASM decompression dependencies. License files came from the crates.io archives matching the checksums in [runtime/Cargo.lock](https://github.com/tsunehimatoi/psd2live/blob/v4.0.0/runtime/Cargo.lock).

| Component | License included |
| --- | --- |
| [adler2 2.0.1](https://crates.io/crates/adler2/2.0.1) | [0BSD](vendor/psd2live/licenses/adler2-2.0.1-LICENSE-0BSD) |
| [miniz_oxide 0.8.9](https://crates.io/crates/miniz_oxide/0.8.9) | [MIT](vendor/psd2live/licenses/miniz_oxide-0.8.9-LICENSE-MIT.md) |
| [ruzstd 0.8.3](https://crates.io/crates/ruzstd/0.8.3) | [MIT](vendor/psd2live/licenses/ruzstd-0.8.3-LICENSE) |
| [twox-hash 2.1.5](https://crates.io/crates/twox-hash/2.1.5) | [MIT](vendor/psd2live/licenses/twox-hash-2.1.5-LICENSE.txt) |

The PSD2Live application is GPL-3.0. CatIdle ships neither the editor nor the headless application. It only loads a local `.p2lrt` rig. It does not bundle Live2D Cubism Core or an official SDK. The Web player's optional support for other formats is unused. Consult the upstream third-party notices before changing this workflow.

## Windows distribution

- [Electron 45.8.2](https://github.com/electron/electron/tree/v45.8.2) ships its MIT notice in `LICENSE` next to the executable. Keep that file and `LICENSES.chromium.html`. The CatIdle source license resides in `notices/LICENSE` in the packaged build.
- [Koffi 3.5.1](https://www.npmjs.com/package/koffi/v/3.5.1) and the matching Windows native module are MIT licensed. The distribution includes `resources/app/node_modules/koffi/LICENSE.txt`.
- The build uses resedit and optionally FFmpeg for developer previews. Neither tool is included as a standalone executable in the app. See the npm lockfile for development dependencies.

## Artwork

**Gemini-chan (Gemini 娘)** is a community-created fan character. She is not an official Google character.

- **Original character design** by [ZipZipPipe on Bilibili](https://space.bilibili.com/4168597).
- **Reference Artwork / Derivative Design Source** by [SHINO · @shino_ojisan](https://x.com/shino_ojisan), who used AI to create a derivative illustration of ZipZipPipe’s design. [Reference post](https://x.com/shino_ojisan/status/2135037455304982661) · [GitHub · shino369](https://github.com/shino369)
- **CatIdle** used AI to redraw the character based on SHINO’s reference, then separated the layers, rigged the model and animated it.

SHINO agreed to the inclusion of the adapted model in this non-commercial project's public GitHub repository with attribution. This permission comes from the reference artist. It does not establish permission from ZipZipPipe or Google. Please retain both creator credits and the link to the reference post.

The MIT license covers CatIdle’s original program code only. It excludes the character design, reference artwork, redrawn artwork, textures, model and rendered images. CatIdle grants no rights to commercial use of these assets, standalone model redistribution or reuse of the artwork in other projects. Contact the relevant rights holders before other uses.

See the [model notice](assets/models/README.md).
