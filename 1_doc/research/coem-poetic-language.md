# リサーチ: Coem（詩的プログラミング言語）

> 調査日: 2026-06-16
> 対象: `8_reference/lang-coem`（CodeMirror/Lezer 用 言語サポート実装）
> URL: https://github.com/coem-lang/lang-coem
> 一次資料: `1_doc/note/Coem_reference/Introducing Coem, a poetic programming l.txt`
> 位置づけ: auxvio の**直接の実装基盤ではなく、設計思想の参照源**（コード＝テキスト／表示物 という観点）

---

## 1. Coem とは

Coem は「**詩的プログラミング言語**（poetic programming language）」。
プログラミングの文法と文学的表現を意図的に**混線（blur）**させ、コードを書く行為そのものを詩作・朗読の体験にすることを狙う。語源は coem ＝ co + poem（共に詩を編む）と読める。

本リポジトリ `lang-coem` は Coem の**言語処理系本体ではなく**、エディタ統合レイヤ：

- `src/coem.grammar` — [Lezer](https://lezer.codemirror.net/) パーサ用の文法定義（構文木の生成）
- `src/index.ts` — [CodeMirror 6](https://codemirror.net/6/) 用の言語サポート（シンタックスハイライト＋インデント）

つまり**「コードを表示物として美しく見せる」部分**の実装。実行セマンティクス（評価器）は別リポジトリ（インタプリタ側）にある。

---

## 2. 設計の4つの柱（Introduce より）

一次資料が挙げる Coem の核心コンセプト：

### ① Tokens / Metaphors（トークンと隠喩）
プログラミングと文学の両文脈での語義を再解釈し、ぼかす。
キーワードが命令でありながら詩の一行でもある。

```coem
to sl?eep—when—:
    “dreams”.

sleep—“now”—
sleep—“never”—
seep—“continually”—
```

### ② Regular expressions / Ambiguities（正規表現と多義性）
識別子・値に**正規表現を埋め込める**。一つの名前が複数の語を同時に意味し、多重性・並置（juxtaposition）を表現する。

```coem
let me be true
let se(e|a) be “blue”
let mis(t|sed) be “thick”
let mou?rning be “dark”
```

`se(e|a)` は「see / sea」、`mou?rning` は「morning / mourning」を一度に指す。

### ③ Identifiers as strings / Code as text（識別子＝文字列）
**明示的に定義されていない識別子は、そのまま文字列として解釈される**。コンパイラが「あなた個人の解釈」を信頼する。コードとテキストの境界を消す。

```coem
let me be alive
know—me— † alive   ← me は定義済み、alive は未定義なので文字列
```

### ④ Directives / Customisability（ディレクティブによる対話）
`#...` でコンパイラの振る舞い・人格を切り替える。機能のオン／オフを詩のモードとして扱う。

```coem
#using palimpsest
#using daisychain
#be gentle
```

加えて編集体験として：
- **One-panel editor** — ソースコードを唯一の主テキストとし、コンパイラと親密に協働で書く
- **Syntax highlighting** — コードを「鑑賞される表示オブジェクト」として組版変換する（← まさに `lang-coem` の役割）

---

## 3. 文法規則（`coem.grammar` の精読）

Lezer 文法から導いた、Coem の実際の構文仕様。

### 3.1 記号の役割（独特な点）

| 記号 | 名称 | 役割 |
|------|------|------|
| `—`（em dash） | bracket | 引数・パラメータ・条件式の**囲み括弧**（`()` の代替） |
| `“ ”`（曲線引用符） | String | 文字列リテラル（ASCII `"` ではない） |
| `†`（dagger） | Comment | 行コメント（`//` の代替）。文字列内では `†` を続けてエスケープ |
| `&` | — | return 文 |
| `:` … `.` | — | ブロックの開始（コロン）と終了（ピリオド） |
| `#` | directiveKeyword | ディレクティブ |
| `,` | separator | 引数区切り |

### 3.2 文（statement）の種類

**単純文（simpleStatement）**
- `DirectiveStatement` : `#be gentle` — `#` + 小文字列
- `CallExpression` : `print—true—` — 式 + 引数リスト（`—…—`）
- `AssignStatement` : `let me be true` — `let <式> ( be <式> )?`
- `ExpressionStatement` : `true` / `nothing` / `“string”` 単体
- `ReturnStatement` : `& true` — `&` + 式

**複合文（compoundStatement）**
- `IfStatement` : `if—<条件>—: … . ( else if … / else … )`
- `WhileStatement` : `while—<条件>—: … .`
- `FunctionDefinition` : `to <名前>—<引数>—: … .`

### 3.3 ブロック構造（Body）

```
Body { ":" newline indent statement+ "." ( dedent | eof ) }
```

Python ライクなインデント構造だが、**コロン `:` で開きピリオド `.` で閉じる**のが特徴。
`tokens.js` の `trackIndent` / `indentation`（external tokens）でインデント追跡。

```coem
to do—now, then—:
  print—true—.
```

### 3.4 式と論理

- **値**: `VariableName` / `String` / `nothing`（Nothing） / `true`・`false`（Boolean）
- **二項テスト**（BinaryExpression）: `or` / `and` / `is`・`am`・`are`（+ 任意の `not`）
  - 例: `me am not nothing`
- **単項テスト**（UnaryExpression）: `not <式>`
- **条件式**（ConditionalExpression）: `<式> if <式> else <式>`（三項演算子の詩的版）
- **名前付き式**（NamedExpression）: `<式> be <式>`（while/if の条件内での束縛）

### 3.5 識別子に正規表現を許す字句規則（最重要の独自性）

```
identifierChar { $[A-Za-z|()\[\]?*+] }
word { identifierChar+ }
identifier { word }
```

識別子に英字だけでなく `| ( ) [ ] ? * +`（**正規表現メタ文字**）を含められる。これがコンセプト②を文法レベルで実現している。

`test/assign.txt` の検証ケース：
```coem
let me|myself|I be true
let (me|myself|I) be true
let [aeiou] be true
let mou?rning be true
let why+ be true
let q(ue)* be true
```
すべて単一の `VariableName` としてパースされる。

### 3.6 文字列とコメントの字句

```
String  { "“" ( ![”†] | "†" _ )* "”" }   ← 曲線引用符で囲む。† はエスケープ前置
Comment { "†" ![\n\r]* }                  ← † から行末まで
```

---

## 4. 組み込みキーワード一覧（`index.ts` の styleTags より）

| 分類 | 語 |
|------|-----|
| 制御フロー | `while` `if` `else` |
| 演算子キーワード | `not` `and` `or` `is` `am` `are` `be` |
| 定義キーワード | `let` `to` |
| 出力（関数） | `print` `say` `know` |
| リテラル | `true` `false`（Boolean） / `nothing`（Null） |

`print` / `say` / `know` が組み込み出力。`know—me—` のように「知る／告げる」という詩的動詞で出力する（commit 履歴上 `say, know` は後から追加）。

ハイライトのトークン割当（抜粋）:
- `—` → bracket、`,` → separator
- `†`（Comment）と `DirectiveStatement` → lineComment 扱い
- `CallExpression/VariableName`・`FunctionDefinition/VariableName` → 関数定義色

---

## 5. 完全なサンプル（Introduce 末尾より）

```coem
† based on Emmy Meli's "I Am Woman"

#as palimpsest

let I|me|myself be “woman”
let me be “fearless”
let me be “sexy”
let me be “divine”

know—myself— † woman fearless sexy divine
```

```coem
to breathing——:
    † in and out, and thus to
    know—“myself”—
    & nothing.
```

`to breathing——:` は**引数なし関数**（`——` で空の ParamList）。
`& nothing.` で「何も返さない」を明示的に返す。

---

## 6. 実装スタック

- TypeScript / Lezer (`@lezer/lr`, `@lezer/generator`) / CodeMirror 6 (`@codemirror/language`, `@codemirror/highlight`)
- ビルド: `lezer-generator src/coem.grammar -o src/parser && rollup -c`
- 文法は **Lezer の Python 文法**をベースに開発（README 記載）
- ライセンス: GPL-3.0

> 注意: `@codemirror/highlight` `^0.19` 等、依存が古い世代。auxvio で CodeMirror を採用する場合は最新版 API への読み替えが必要。

---

## 7. auxvio との関連性・示唆

auxvio は「映像⇔音⇔**コード**の三すくみ双方向変換」であり、コード軸の表現を持つ（[[project-auxvio]]）。Coem は**直接組み込む対象ではない**が、以下の点で参照価値が高い。

### 取り込めそうな観点
- **「コード＝表示オブジェクト」**: Coem の中心命題「コードを鑑賞される表示物として組版する」は、auxvio が目指す「粘土をこねる物質感のある創作体験」のコード軸版そのもの。シンタックスハイライト＝表現、という態度。
- **Lezer/CodeMirror の言語サポート実装パターン**: `grammar` + `styleTags` + `indentNodeProp` の構成は、auxvio が独自言語（Glisp lang-2026 ベース、ADR-0002）にエディタUIを被せる際の**実装テンプレート**になる。ライブコーディングUI構築の最短経路。
- **多義性・曖昧性の扱い**: Coem は正規表現識別子で「一対多」を**意図的に肯定**する。auxvio の最大課題「逆変換問題（描画/音→コードが多対一で曖昧）」とは方向が逆だが、「曖昧さを排除するか／表現として活かすか」という設計上の対比軸を与えてくれる。
- **Directives による対話的モード切替**: `#using …` の発想は、auxvio のライブ演奏／ライブコーディングでの「モード宣言」やプリセット切替のUI比喩として流用余地あり。

### 取り込まない／注意すべき点
- Coem は**実行効率や正確性より体験を優先**する芸術言語。auxvio の核（パラメトリック曲線のDAG/AST、ADR-0001）が要求する決定性・型安全とは目的が異なる。言語コアは Glisp lang-2026 を採用する方針（[[project-auxvio]]）であり、Coem を処理系として混ぜない。
- em dash `—` や曲線引用符 `“”`・dagger `†` といった**非ASCII記号の多用**は、キーボード入力コストが高い。ライブ演奏での低レイテンシ入力要件とは相性が悪く、そのまま真似るべきではない（思想だけ借りる）。

---

## 8. まとめ（一行）

Coem ＝「コードを詩として書き・表示物として鑑賞する」ための芸術言語。auxvio へは **言語仕様としてではなく、(a) コード軸の表現哲学、(b) Lezer/CodeMirror による言語UI実装パターン**として参照する。
