# Reporting

変更やレビューの結果は短く、検証可能な形で残す。

## 含めるもの

- 対象の範囲（ファイル、画面、フロー、コミット）。
- 変更したファイルと使ったトークン名。
- 実行した検証コマンドと結果（`npx flaxia-design check`、テスト）。
- 未解決の事項。known-gap や `Not verified` は隠さない。

## 書式

```
## 変更
- <file>: <what changed and which token>

## 検証
- npx flaxia-design check: <result>
- npm test: <result>

## 未解決
- <known-gap or Not verified item>
```
