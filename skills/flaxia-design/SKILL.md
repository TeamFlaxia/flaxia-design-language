---
name: flaxia-design
description: Flaxia の UI を設計・実装するときに使うデザイン言語スキル。静かな工芸の原則、色・タイポ・余白・モーション・レイアウト・アクセシビリティの規則を提供する。
---
# Flaxia Design

Flaxia の UI は **quiet craft（静かな工芸）** を原則とする。
仕様の唯一の正典は `design-language.json`（`@flaxia/design-language/design-language.json`）。
このスキルは値を暗記するためではなく、判断の順序と完了前チェックを渡すためのもの。
具体的な HEX・トークン値・コントラスト下限は必ず `design-language.json` を読む。

## 原則

- 緑は合図。主アクション、選択中、フォーカス、成功にだけ使う。
- 青は行き先。リンクは青にし、緑の行動・状態と分ける。
- 赤は反応と破壊。コーラルは反応、危険赤はエラーと破壊的操作にだけ使う。
- 色はトークン経由。コンポーネントに生の HEX や `rgb()` を書かず `var(--token)` を使う。
- フラットであれ。グラデーション・ガラス・グロー・ネオンは使わない。
- ダークは反転ではない。真っ黒なキャンバスに意味ごとの明度を選び直す。
- 日本語が第一級。日本語向けサンセリフと palt を基準に組み、等幅はコードとメタ情報だけに使う。
- AA コントラスト。本文 4.5:1、大きな文字と UI 部品 3:1 を下限にする。

## 色の規則

- 使える色空間は sRGB の HEX と `rgb()`/`rgba()` だけ。
- `hsl()`、`oklch()`、`lab()`、`color()`、`color-mix()` を使わない。
- 不透明度が必要ならトークン側で `rgba()` として定義する。
- 新しい色を足す前に既存の green / neutral / coral / danger / warning / post-text で表せないか考える。
- 詳細と互換トークンは [color.md](color.md) を見る。

## タイポグラフィ

- 本文は sans スタック（Noto Sans 先頭 + OS フォールバック）、本文 15-16px、行間 1.6-1.7。
- 見出しは display スタック + `palt` 有効。
- 等幅はコード、ファイル名、数値メタ情報だけに使う。
- 詳細な値と規則は [typography.md](typography.md) を見る。

## 余白・角丸・影

- 余白は 4px グリッド。カード内 12-16px、セクション間 24-32px。
- 角丸は 8px 基調。カード `--radius-card`、ボタン `--radius-button`、チップとバッジは pill。
- 影は黒の alpha のみ。色付きの影・グローは禁止。カードは原則影なしで 1px 罫線にする。

## モーション

- 動かすのは `transform` と `opacity` だけ。
- 基本 150-200ms、最長 260ms。イージングは `--ease-out` と `--ease-standard`。
- バウンドは反応系だけに限る。
- `prefers-reduced-motion: reduce` を必ず尊重する。
- 詳細は [motion.md](motion.md) を見る。

## レイアウト

- デスクトップは 3 カラム。ナビは可変で既定 240px、最小 200px、最大 350px。
- フィードは 600px、レールは 350px、コンテナは 1200px。
- 768px 以下は 1 カラム + 固定ボトムナビ。
- メディアステージは常に暗いキャンバス `--stage-canvas` に置く。
- ブレークポイントとトークンは [layout.md](layout.md) を見る。

## アクセシビリティ

- コントラストは `accessibility.contrast.requiredPairs` が契約。本文 4.5:1、大きな文字と UI 部品 3:1。
- フォーカスリングは `2px solid var(--text-primary)`、offset 2px、`:focus-visible` のみ。
- 既知の AA 未達は `status: "known-gap"` として明示し、悪化させない。
- 詳細は [accessibility.md](accessibility.md) を見る。

## Before you finish

| 検出パターン | 修正 |
| --- | --- |
| コンポーネントに生の HEX や `rgb()` を書いている | `var(--token)` に置き換え、必要なら `design-language.json` に意味付きで追加する |
| `hsl()` `oklch()` `lab()` `color()` を使っている | 承認済みの HEX リテラルか `rgb()`/`rgba()`、またはトークンに戻す |
| コンポーネント側で `color-mix()` を使っている | 不透明度はトークン内の `rgba()` にし、コンポーネントは `var(--token)` を使う |
| 入れ子の内側の角丸が外側より大きい | 内側は外枠の角丸から余白を引いた値以下にする（外 8px・余白 4px なら内 4px） |
| `:hover` を `@media (hover: hover)` なしで書いている | ホバーは `@media (hover: hover)` の中に置き、タッチでは押下状態で示す |
| ナビ幅を 240px 固定で書いている | `--nav-width` と `--nav-width-min`/`--nav-width-max` を使い 200-350px で可変にする |
| 緑を装飾や大きな面の塗りに使っている | 緑は主アクション・選択・フォーカス・成功の合図だけに使う |
| グラデーション・ガラス・グローを新しく作っている | フラットな塗りと 1px 罫線に置き換える（`--gradient-*` は互換用で `none`） |
| `transform` と `opacity` 以外をアニメーションしている | 動かすプロパティを限定し、150-200ms と `prefers-reduced-motion` を守る |
| フォーカスリングを `:focus` で常時表示している | `:focus-visible` のみにし `2px solid var(--text-primary)` と offset 2px を使う |
| コントラスト下限を確認していない | AA の 4.5:1 / 3:1 を計算し、known-gap を悪化させない |

## Reporting

レビューや変更の報告は [reporting.md](reporting.md) の形式に従う。
変更したファイル、使ったトークン、`flaxia-design check` の結果、未解決の known-gap を簡潔に残す。

## 補助ドキュメント

- [reporting.md](reporting.md): 報告の形式。
- [color.md](color.md): 色の役割、色空間、互換トークン。
- [typography.md](typography.md): フォントスタック、サイズ、行間、palt。
- [layout.md](layout.md): 3 カラム、リサイズ可能なナビ、ブレークポイント。
- [motion.md](motion.md): 時間、イージング、reduced-motion。
- [accessibility.md](accessibility.md): コントラスト、フォーカス、既知のギャップ。
