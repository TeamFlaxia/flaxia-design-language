# レビュー出力の形式

レビューは次の 3 ブロックで返す。

## 対象範囲とカバレッジ

| 領域 | 確認した範囲 | 結果 |
| --- | --- | --- |
| アクセシビリティ | <files or screens> | <ok / n findings / Not verified> |
| レイアウト | <files or screens> | <ok / n findings / Not verified> |
| タイポグラフィ | <files or screens> | <ok / n findings / Not verified> |
| 色 | <files or screens> | <ok / n findings / Not verified> |
| UI ポリッシュ | <files or screens> | <ok / n findings / Not verified> |
| モーション | <files or screens> | <ok / n findings / Not verified> |

## 指摘

| 重大度 | 領域 | 場所 | 変更前 | 変更後 | 理由 |
| --- | --- | --- | --- | --- | --- |
| HIGH | 色 | `src/Button.svelte:12` | `color: #22c55e` | `var(--accent)` | 生の HEX は仕様の色トークン経由にする |

- 重大度は HIGH / MEDIUM / LOW のいずれか。
- 領域はアクセシビリティ、レイアウト、タイポグラフィ、色、UI ポリッシュ、モーション。
- 場所はファイルと行、または画面名を書く。
- 証拠が必要な事項は `Not verified` と理由を書く。

## 判定

- **Block**: HIGH の指摘が残る、または契約違反がある。
- **Approve**: HIGH がなく、残る指摘が LOW か許容済みの known-gap のみ。
