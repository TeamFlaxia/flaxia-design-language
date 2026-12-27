---
name: flaxia-design-fix
description: Flaxia の色トークン違反を check の出力から修正し、仕様と CSS と baseline を正しく更新する。
disable-model-invocation: true
---
# Flaxia Design Fix

色の違反を `flaxia-design check` の出力から直すユーザー起動スキル。
いきなり新しい色を足さず、既存トークンで表せるかを先に確認する。

## 手順

1. 消費レポで `npx flaxia-design check` を実行し、違反を読む。
2. 違反が `unapproved colour literals` なら、まず既存トークンで置き換えられないか確認する。
3. 置き換えられない場合だけ、色の意味を考える。既存の green / neutral / coral / danger / warning / post-text で足りないか検討する。
4. 新しい色が必要なら `design-language.json` の `color.palette` に名前と意味を足す。
5. 必要に応じて `tokens.light` と `tokens.dark` を更新し、消費レポの theme CSS を同時に更新する。
6. `npx flaxia-design check` を通し、余った baseline を `npx flaxia-design update` で縮める。
7. baseline の縮小は自由。増える更新は `--force` を使わず、レビューで承認された変更のときだけ使う。
8. `npm test` と関係するテストを実行し、変更と検証結果を簡潔に報告する。報告の形式は `flaxia-design` の `reporting.md` を参照する。

## baseline の扱い

- baseline は既存負債の台帳であり、増やさない。
- `update` は新しいエントリを追加しようとすると拒否する。
- `update --force` は明示的にレビューされた変更のときだけ使う。
- `--strict` を付けると stale なエントリも失敗として扱われる。

## Before you finish

| 検出パターン | 修正 |
| --- | --- |
| `check` に未承認の HEX が出ている | 既存トークンを探し、なければ `design-language.json` に意味付きで追加する |
| `color-mix()` や `oklch()` が残っている | 承認済みの HEX か `rgb()`/`rgba()`、またはトークンに置き換える |
| theme CSS と JSON の値がずれている | 両方を同じ変更で更新し、`token drift` をなくす |
| baseline が増えている | 追加をやめ、仕様化するか既存トークンに置き換える |
| stale な baseline が残っている | `npx flaxia-design update` で縮める |
| 検証が未実行 | `npx flaxia-design check` と `npm test` を実行して結果を報告する |
