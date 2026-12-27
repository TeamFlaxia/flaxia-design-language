# レイアウト

正典は `design-language.json` の `layout` と `tokens`。

## カラム

- デスクトップは 3 カラム。ナビ、フィード、レールで構成する。
- ナビはリサイズ可能。既定 240px、最小 200px、最大 350px。
- ナビ用トークンは `--nav-width`（既定 `240px`）、`--nav-width-min`（`200px`）、`--nav-width-max`（`350px`）。
- フィードは 600px、レールは 350px、3 カラムのコンテナは 1200px。
- ナビ幅を固定値でベタ書きせず、上記トークンと `layout.columns.nav` に従う。

## ブレークポイント

- mobile `480px`、phablet `640px`、tablet `768px`、smallDesktop `1024px`、threeColumn `1200px`。
- 768px 以下は 1 カラム + 固定ボトムナビにする。

## ステージ

- メディアステージは常に暗いキャンバス `--stage-canvas`（`#000000`）に置く。
- ステージ上の文字は `--stage-fg`、補助は `--stage-canvas-soft` を使う。
