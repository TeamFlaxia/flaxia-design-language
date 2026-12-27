# Flaxia Design Language

Flaxia の UI のための、バージョン付きデザイン言語と検査パッケージ。
仕様の正典は [`design-language.json`](./design-language.json)、検査の実装は
[`src/`](./src)。CSS は実装、JSON は契約。両者がずれたら
`npx flaxia-design check` が落ちる。エージェント向けのスキルも同梱する。

- パッケージ: `@flaxia/design-language`
- バージョン: 2.0.0
- パッケージバージョン: 2.0.1
- 配布: `vendor/*.tgz`（npm には公開しない）
- 消費レポ: Flaxia 本体、flaxia-auth、今後の Flaxia 冠レポ

## パッケージとして使う

npm には公開しない。このレポで `npm pack` した tarball を消費レポの
`vendor/` に置き、`file:` 依存で固定する。

```bash
# flaxia-design-language
npm pack
# -> flaxia-design-language-2.0.1.tgz

# 消費レポ
cp ../flaxia-design-language/flaxia-design-language-2.0.1.tgz vendor/
```

```json
{
  "devDependencies": {
    "@flaxia/design-language": "file:vendor/flaxia-design-language-<version>.tgz"
  }
}
```

## 消費レポの設定

各レポはリポジトリ直下に `design.config.json` を置く。パスは設定ファイル
からの相対パス。

```json
{
  "baseline": "design/color-baseline.json",
  "themes": {
    "light": { "file": "src/styles/legacy/theme.css", "selector": ":root" },
    "dark": { "file": "src/styles/legacy/theme.css", "selector": ":root[data-theme=\"dark\"]" }
  },
  "scan": [
    "src/styles/**/*.css",
    "src/app.css",
    "index.html",
    "src/**/*.svelte",
    "src/**/*.ts"
  ],
  "mirrors": [{ "file": "src/app.css", "selector": "@theme", "prefix": "--color-" }]
}
```

| キー | 意味 |
|---|---|
| `baseline` | 生カラーリテラルの ratchet 台帳（レポごとに持つ） |
| `themes` | テーマごとの CSS ファイルとセレクタ。`tokens.*` と一致を検査する |
| `scan` | 生カラーリテラルと非対応色関数を検査するファイル（`*` / `**` 可）。`.css` / `.html` / `.svelte` / `.ts` / `.js` / `.mjs` に対応 |
| `mirrors` | Tailwind などのミラーブロック。`prefix` を除いた名前のトークンと一致を検査する |
| `spec` | 省略可。省略時はこのパッケージ同梱の `design-language.json` |

### スキャン対象の拡張子

消費レポは `scan` に `.svelte` や `.ts` を含められる。抽出の仕組みは
拡張子ごとに異なる。

- `.css`: `/* */` コメントを除き、HEX / `rgba()` と非対応色関数を抽出する。
- `.html`: `<!-- -->` コメントを除いた全体から抽出する。
- `.svelte`: `<!-- -->` を除き、`<style>` ブロック、`style="..."` 属性、SVG の `fill` / `stroke` / `stroke-color` / `stop-color` / `flood-color` 属性だけを読む。`<script>` と本文テキストは読まない。
- `.ts` / `.js` / `.mjs`: 文字列・テンプレートリテラルのうち、CSS 宣言らしい文脈（`background`、`color`、`border`、`fill`、`stroke`、`box-shadow`、`outline`、`text-shadow`、`linear-gradient`、`radial-gradient`、`style=`、`--custom-prop:`）を含むものだけを読む保守的な抽出。
- 未知の拡張子: CSS と同じ抽出にフォールバックする。

この抽出器は依存を持たない小さな実装で、Flaxia が使う構文だけを理解する。
HTML の数値文字参照（`&#8249;` / `&#x2039;` など）は色として扱わず、抽出前に除去する。
`hsl()` / `oklch()` / `lab()` / `lch()` / `color()` / `color-mix()` は
非対応色関数として報告する。

## CLI

```bash
npx flaxia-design check                     # design.config.json を検査
npx flaxia-design check --config path.json  # 設定を指定
npx flaxia-design check --strict            # stale baseline も失敗にする
npx flaxia-design check --format json       # JSON 1 行で出力
npx flaxia-design update                    # baseline を縮小・再生成
npx flaxia-design update --force            # レビュー済みの増加だけ許可
```

- exit `0`: 合格
- exit `1`: 違反あり（未承認の色、非対応色関数、ドリフト、コントラスト等）
- exit `2`: 使い方の誤り、または `update` の拒否

`update` は baseline に新しいエントリを追加しようとすると拒否する。
既存エントリの削除（縮小）は自由。`update --force` は明示的にレビューされた
変更でだけ使う逃げ道。`--strict` を付けると stale な baseline エントリも
失敗として扱う。`--format json` は次の 1 オブジェクトを出力する。

```json
{
  "ok": true,
  "specVersion": "2.0.0",
  "structure": [],
  "drift": [],
  "mirrors": [],
  "colors": {
    "violations": [],
    "stale": [],
    "unsupported": [],
    "stats": { "files": 3, "usages": 12, "unique": 4, "approved": 80, "baselined": 1 }
  }
}
```

## API

```js
import { loadSpec, contrastRatio } from '@flaxia/design-language';
import { runCheck } from '@flaxia/design-language/check';
import { loadConfig } from '@flaxia/design-language/config';
import { extractColorsForFile } from '@flaxia/design-language/extract';
```

## エージェントスキル

このパッケージは 3 つのスキルを同梱する。消費レポでは
`node_modules/@flaxia/design-language/skills` を opencode や Claude の
スキル探索パスに指定して使う。`npm run lint:skills` でスキル文書を検査する。

- [**flaxia-design**](skills/flaxia-design/SKILL.md): Flaxia の UI を設計・実装するときに使うデザイン言語スキル。静かな工芸の原則、色・タイポ・余白・モーション・レイアウト・アクセシビリティの規則を提供する。
- [**flaxia-design-review**](skills/flaxia-design-review/SKILL.md): 画面・フロー・ブランチ・PR・未コミット変更を Flaxia のデザイン言語でレビューし、根拠のある指摘と修正案を返す。 User-invoked.
- [**flaxia-design-fix**](skills/flaxia-design-fix/SKILL.md): Flaxia の色トークン違反を check の出力から修正し、仕様と CSS と baseline を正しく更新する。 User-invoked.

## 原則

Flaxia の視覚言語は **"quiet craft"（静かな工芸）**。

1. **緑は合図。** Flaxia グリーンはブランドの署名色。主アクション、選択中、
   フォーカス、成功にだけ使う。コンテンツ面を緑で塗らない。
2. **青は行き先。** リンクは青。緑が「行動・状態」、青が「移動・参照」。
3. **赤は反応と破壊。** コーラルはいいね・ライブ・反応、危険赤はエラーと
   破壊的操作。装飾に赤を使わない。
4. **色はトークン経由。** コンポーネントに生の HEX を書かず `var(--token)` を使う。
5. **フラットであれ。** グラデーション・ガラス・グローなし。塗りはフラット、
   区切りは 1px 罫線、階層は影と余白。
6. **ダークは反転ではない。** 真っ黒なキャンバスと、意味ごとに選び直した明度。
7. **日本語が第一級。** 日本語対応のサンセリフと palt。
8. **AA コントラスト。** 本文 4.5:1、大きな文字・UI 部品 3:1。

## 色の言語

色空間は sRGB の HEX / `rgba()` のみ。`hsl()` / `oklch()` / `lab()` / `color()` /
`color-mix()` はパレットのレビューを迂回するため使いません。

### 互換トークン

`--gradient-accent` / `--gradient-accent-hover` / `--gradient-glow` は
互換のために残したトークンで、値は `none` に固定されている。
`--surface-glass` / `--chrome-glass` は名前がガラスでも実体は不透明な面で、
後方互換のために残している。新しい面にこれらを使わない（フラット原則）。
これらは既存 CSS の参照を壊さないための残置であり、新規利用は禁止。

### ブランド

| 役割 | 値 | 使う場所 |
|---|---|---|
| `brand.tint` | `#f0fdf4` | ライトの `--bg-secondary`。唯一許された「緑がかった面」 |
| `brand.accent` | `#22c55e` | 署名色。アクセント、アクティブ、フォーカス |
| `brand.primary` | `#16a34a` | 主ボタンの塗り、主アクション |
| `brand.deep` | `#15803d` | 主ボタンの hover / pressed |
| `brand.bright` | `#4ade80` | ダーク面でのアクセント文字 |
| `brand.ink` | `#052e16` | アクセント上の暗い文字（`--on-accent`） |

### セマンティックトークン

| 役割 | トークン | ライト | ダーク |
|---|---|---|---|
| キャンバス | `--bg-primary` | `#ffffff` | `#000000` |
| 面 | `--bg-secondary` | `#f0fdf4` | `#0a0a0a` |
| 沈んだ面 | `--bg-tertiary` | `#f0f0f0` | `#141414` |
| 入力 | `--bg-input` | `#f1f5f9` | `#0d0d0d` |
| 罫線 | `--border` | `#e2e8f0` | `#262626` |
| 強い罫線 | `--border-strong` | `#cbd5e1` | `#404040` |
| 本文 | `--text-primary` | `#0f172a` | `#f5f5f5` |
| 補助本文 | `--text-secondary` | `#334155` | `#d4d4d4` |
| メタ情報 | `--text-muted` | `#64748b` | `#a3a3a3` |
| 主アクション | `--primary` | `#16a34a` | `#16a34a` |
| 署名 | `--accent` | `#22c55e` | `#22c55e` |
| リンク | `--link` | `#3b82f6` | `#60a5fa` |
| 反応 | `--coral` | `#f43f5e` | `#fb7185` |
| 危険 | `--danger` | `#ef4444` | `#ef4444` |
| 警告 | `--warning` | `#f59e0b` | `#fbbf24` |
| ナビ幅 | `--nav-width` | `240px` | テーマ非依存（light 側で定義） |
| ナビ最小 | `--nav-width-min` | `200px` | テーマ非依存（light 側で定義） |
| ナビ最大 | `--nav-width-max` | `350px` | テーマ非依存（light 側で定義） |

### 投稿本文の色

Flaxia+ の投稿本文装飾は UI の意味色とは別の「コンテンツパレット」。
両テーマで AA を満たす。記法は flaxia 本体の `docs/post-text-colors.md`。

| 名前 | ライト | ダーク |
|---|---|---|
| red | `#b91c1c` | `#f87171` |
| orange | `#c2410c` | `#fb923c` |
| yellow | `#a16207` | `#facc15` |
| green | `#15803d` | `#4ade80` |
| blue | `#1d4ed8` | `#60a5fa` |
| purple | `#7e22ce` | `#c084fc` |
| pink | `#be185d` | `#f472b6` |
| gray | `#475569` | `#94a3b8` |
| mikan | `#b45309` | `#f59e0b` |
| kimwaipu | `#047857` | `#6ee7b7` |
| rainbow | 7 色グラデーション | 7 色グラデーション |

## タイポグラフィ

- sans / display: `"Noto Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- mono: コード、ファイル名、数値メタ情報のみ
- 本文 15–16px、行間 1.6–1.7。新しい固定 px を増やさず rem で拡大する
- 見出しは display スタック + `palt`

## 余白・角丸・影

- **余白**: 4px グリッド。カード内 12–16px、セクション間 24–32px
- **角丸**: 2 / 4 / 6 / 8 / 12px、カード 8px、ボタン 6px、チップ・バッジは pill
- **影**: 黒の alpha のみ。色付きの影・グローは禁止。カードは原則影なしで罫線

## モーション

- `transform` と `opacity` だけを動かす
- 基本 150–200ms、最長 260ms
- イージングは `--ease-out` / `--ease-standard`。バウンドは反応系のみ
- `prefers-reduced-motion: reduce` を必ず尊重する

## レイアウト

- デスクトップ: 3 カラム。ナビは可変で既定 240px、最小 200px、最大 350px、フィード 600px、レール 350px（コンテナ 1200px）
- 左ナビは `--nav-width`（既定 `240px`）を基準に `--nav-width-min`（`200px`）から `--nav-width-max`（`350px`）の範囲でリサイズできる
- 768px 以下: 1 カラム + 固定ボトムナビ
- ブレークポイント: 480 / 640 / 768 / 1024 / 1200px
- メディアステージは常に暗いキャンバス

## アクセシビリティ

- フォーカスリング: `2px solid var(--text-primary)`、offset 2px、`:focus-visible` のみ
- コントラストは `design-language.json` の
  `accessibility.contrast.requiredPairs` が契約。テストが実際の比を計算する
- 既知の AA 未達は `status: "known-gap"` として明示し、**悪化させない**
  （ライトの青リンク 3.68:1、緑ボタン上の白 3.30:1）

## 履行（enforcement）

`flaxia-design check` は `design.config.json` を読んで次を検証する:

1. **構造**: 仕様が必須セクションを持ち、すべての色がパースできる
2. **ドリフト**: `tokens.light` / `tokens.dark` が設定された CSS の
   テーマブロックと完全一致する（過不足も検出）
3. **ミラー**: `mirrors` の `--color-*` などが同名トークンと一致する
4. **色**: `scan` の範囲内の生カラーリテラルが、仕様に載っているか
   baseline に登録済みでなければ失敗する。HEX / `rgba()` 以外の色関数も失敗する
   （`color-mix()` を含む）
5. **コントラスト**: 消費レポのテストが `requiredPairs` の実比を計算する

baseline のキーは `<相対パス>::<正規化した色>` の形式。

### 新しい色を足すとき

1. 既存トークンで表せないか考える（たいていは表せる）
2. `design-language.json` の `color.palette` に**名前と意味**を足す
3. 必要なら `tokens.light` / `tokens.dark` と各レポの theme CSS を同時に更新する
4. `npx flaxia-design check` を通す
5. baseline に色が残っている場合は `npx flaxia-design update` で縮める
   （`update` は増加を拒否する。増加が必要なのは `--force` を使うレビュー済み変更のみ）

### 色を消す・移すとき

baseline は自動では縮まない。`update` を実行して差分をレビューする。
baseline のエントリが「仕様に載った」「もう使われない」状態になると
検査が stale として報告する。`check --strict` では stale も失敗になる。

## バージョニング

`design-language.json` の `version` は**言語仕様**、`package.json` の `version` は
**配布物**のセマンティックバージョン。言語が変わらなければパッケージだけ patch を上げる。
README の `- バージョン:` 行は言語仕様のバージョンと一致させる。
どちらもセマンティックバージョンで:

- **patch**: コメント・ドキュメントのみ
- **minor**: 意味を変えないトークン追加、AA の改善
- **major**: 既存トークンの意味・値の変更、削除

破壊的変更は `tokens.*`、各レポの theme CSS、baseline、スクリーンショットテストを
同じ変更で更新する。配布は GitHub Release の tarball と各レポの `vendor/` 固定。
