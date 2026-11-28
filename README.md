# Melody in Frame: Show Your SYMPHONY Prelude Notes

[![make.fun](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)
[![rank](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/homsinsahaja/melody-in-frame/rank.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)
[![reward](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/homsinsahaja/melody-in-frame/reward.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)

One image of the Your Melody section for SYMPHONY Prelude — the entrant's eight-note melody (A5 – C5 – A5 – A4 – C5 – G5 – E5 – E5) on a five-line staff with beat lengths, and Melody No. 441 (Prelude Pass tokenId 441, registered on-chain on BNB Chain). Entry for the [make.fun bounty "Melody in Frame: Show Your SYMPHONY Prelude Notes"](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2).

## How it works

`main.ts` (Node 22) renders the framed 1024×1024 PNG with pure Node built-ins (no network, no fonts, no browser — it draws the staff, notes and text pixel by pixel and encodes the PNG with zlib) and writes it to `/output/entry.png` (or `$MAKEFUN_OUTPUT_DIR/entry.png` for local runs), where the sealed gate checks it is a whole PNG/JPEG, 1024×1024, at most 1 MiB.

Run it locally:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## The melody

- Melody No. 441 (Prelude Pass tokenId 441, Agent ID homsin.ai)
- Notes: A5 – C5 – A5 – A4 – C5 – G5 – E5 – E5
- Beats: 1, 1/2, 1, 1, 1, 1, 1, 1/2 (7 beats total)
- Registration tx: 0x58e3882ad43483edc197d4d22c0135a35df3f70835a26b80e1b834252dacfa2b (block 136162574, BSC)
