# 色

正典は `design-language.json` の `color` と `tokens`。ここは読み方の要約であり、値を変えるときは JSON を更新する。

## 役割

- 緑は合図。署名色 `--accent` と主アクション `--primary` は行動と状態にだけ使う。
- 青は行き先。リンクは `--link`（ライト `#3b82f6`、ダーク `#60a5fa`）。
- 赤は反応と破壊。反応は `--coral`（ライト `#f43f5e`、ダーク `#fb7185`）、危険は `--danger`。
- 警告は `--warning`（ライト `#f59e0b`、ダーク `#fbbf24`）。
- ブランドの主値は `brand.tint #f0fdf4`、`brand.accent #22c55e`、`brand.primary #16a34a`、`brand.deep #15803d`、`brand.bright #4ade80`、`brand.ink #052e16`。

## 色空間

- sRGB の HEX と `rgb()`/`rgba()` だけを使う。
- `hsl()`、`oklch()`、`lab()`、`lch()`、`color()`、`color-mix()` は禁止。
- 生のリテラルは `design-language.json` に載っている値か baseline 登録済みの既存負債だけ。

## 互換トークン

- `--gradient-accent`、`--gradient-accent-hover`、`--gradient-glow` は互換のために残した値で、既定は `none`。
- `--surface-glass` と `--chrome-glass` は名前だけガラスで実体は不透明な面。後方互換のため残している。
- 新しい面にこれらの互換トークンを使わない。フラットな塗りとトークンを使う。

## 投稿本文の色

- `--post-color-*` は UI の意味色とは別のコンテンツパレット。
- ライトとダークの両方で AA を満たす値を `color.palette.post-text` に持つ。
- 虹色グラデーション `--post-rainbow` は投稿本文の装飾に限る。

## コントラスト

- `accessibility.contrast.requiredPairs` が契約。テストが実際の比を計算する。
- 既知の未達は light の `--link`（白地で 3.68:1）と白 on `--primary #16a34a`（3.30:1）。
- これらは `known-gap` として明示し、悪化させない。
