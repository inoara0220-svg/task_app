# 0038 フロントエンドのコードのチェック（linter）には ESLint を使う

- 状態：決定
- 決めた日：2026-12-19

## 背景

フロントエンドのコード（TypeScript と React）には、型のチェック（tsc）では見つからない間違いがある。たとえば、Promise の結果を受け取り忘れることや、React の useEffect が使う値の書き忘れである。こうした書き方の間違いを、動かす前に見つける道具（linter）を決める必要がある。

Vite の雛形を作るときに、ESLint と Oxlint から選べた。ほかによく比べられるものに Biome がある。

## 決めたこと

- linter には ESLint を使い、TypeScript のルール（typescript-eslint）と、React のルール（eslint-plugin-react-hooks）を足す
- typescript-eslint は、型の情報を使うルール（`recommendedTypeChecked`）まで使う
- 決め手は、型の情報を使うルールが typescript-eslint で長く使われ、固まっていること。API を呼ぶコードでは、Promise の待ち忘れや失敗の握りつぶしが起きやすく、これは型の情報がないと見つけられない。0028・0033・0036 と同じく、ずれを動かす前に止めるための道具なので、止められる範囲の広さを優先した

## 検討した他の案

| 案 | 見送った理由 |
|---|---|
| Oxlint | Rust で書かれていて、ESLint よりずっと速い。Vite と同じ会社が作っていて、雛形の初期値になっている。しかしこのアプリの規模では、ESLint でもチェックは数秒で終わり、速さは決め手にならない。型の情報を使うルールは、typescript-eslint ほど固まっていない |
| Biome | Rust で書かれていて速く、linter と formatter を1つの道具と1つの設定ファイルでまかなえる。しかし型の情報を使うルールは、TypeScript の型チェッカーを使わずに自前で型を推測するので、typescript-eslint より見つけられる範囲が狭い。React のフックのルールも、React のチームが ESLint のプラグインとして出しているものを Biome が作り直したもので、本家の更新を待つことになる。道具が1つで済む点は、止められる範囲の広さより軽い |

## この決定で起きること

- CI で `pnpm lint` を流す
- 型の情報を読むので、lint は型を使わない設定より遅くなる
- インデントなどの整形は linter ではなく formatter の役目なので、別に決める
