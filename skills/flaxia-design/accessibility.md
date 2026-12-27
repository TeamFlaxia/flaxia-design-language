# アクセシビリティ

正典は `design-language.json` の `accessibility`。

## コントラスト

- WCAG AA。本文 `4.5:1`、大きな文字 `3:1`、UI 部品 `3:1`。
- `accessibility.contrast.requiredPairs` が契約で、テストが実比を計算する。
- 既知の未達は `status: "known-gap"` として明示する。
- 現在の known-gap は light の `--link` が白地で `3.68:1`、白 on `--primary #16a34a` が `3.30:1`。
- known-gap を悪化させず、直すときは仕様と CSS と baseline を同時に更新する。

## フォーカス

- スタイルは `2px solid var(--text-primary)`、offset は `2px`。
- マウス・タッチでは `:focus-visible` に従い常時表示しない。
- キーボード操作では常に可視にする。

## モーションと操作

- `prefers-reduced-motion` を尊重する。
- ホバー依存の操作は `@media (hover: hover)` の中に置く。
- インタラクティブな要素は文字ラベルか `aria-label` を持つ。
