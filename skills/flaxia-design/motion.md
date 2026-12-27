# モーション

正典は `design-language.json` の `motion` と `tokens` の `--duration-*` / `--ease-*`。

## 時間

- fast `100ms`、base `150ms`、slow `200ms`、slower `260ms`。
- 操作の反応は 150-200ms を基本にし、ページ遷移でも 260ms を超えない。

## イージング

- standard `cubic-bezier(0.2, 0.8, 0.2, 1)`
- out `cubic-bezier(0.16, 1, 0.3, 1)`
- in `cubic-bezier(0.4, 0, 1, 1)`
- in-out `cubic-bezier(0.65, 0, 0.35, 1)`
- spring `cubic-bezier(0.2, 1.2, 0.3, 1)`

## 規則

- 動かすプロパティは `transform` と `opacity` だけ。
- バウンドは「反応」（いいね・ポップ）に限り、レイアウト遷移には使わない。
- `prefers-reduced-motion: reduce` を必ず尊重する。
- グローバルリセットに乗り、低減設定では移動と拡大を止める。
