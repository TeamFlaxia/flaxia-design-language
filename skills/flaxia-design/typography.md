# タイポグラフィ

正典は `design-language.json` の `typography` と `tokens`。数値とスタックは JSON を確認する。

## フォントスタック

- sans: `"Noto Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- display: 同じく `"Noto Sans"` 先頭 + OS フォールバック。
- mono: `ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace`
- 等幅はコード、ファイル名、数値メタ情報だけに使う。

## サイズと行間

- 本文は 15-16px、行間は 1.6-1.7。
- 見出しは display スタック + `palt` 有効。
- 新しい固定 px を増やさず rem で拡大する。

## 字間

- `--tracking-tight` と `--tracking-wide` はどちらも `0`。
- 日本語本文は `palt` で詰め、英字の字間トークンを流用しない。
