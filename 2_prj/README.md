# 2_prj — プロジェクト管理

auxvio の開発プロセスに関する文書を置く。

| ファイル/dir | 内容 |
|-------------|------|
| [roadmap.md](roadmap.md) | 段階プラン（縦切りスライス単位） |
| [tdd-policy.md](tdd-policy.md) | テスト駆動開発の方針 |
| [devlog/](devlog/) | 開発ログ（日付別 md、1日1ファイル） |

## devlog の書き方

`devlog/YYYY-MM-DD.md` を1日1ファイル。各エントリの推奨セクション:

```markdown
# YYYY-MM-DD

## やったこと
## 決定したこと（ADR化すべきものは 1_doc/adr/ へ）
## 試した / 検証した（結果・数値）
## 詰まった点 / 次にやること
```

設計判断そのものは [1_doc/adr/](../1_doc/adr/)、要件・設計は [1_doc/](../1_doc/) に置き、devlog からはリンクする。devlog は「時系列の作業記録」、ADR/design は「確定した結論」。
