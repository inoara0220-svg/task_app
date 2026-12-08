# API

API サーバー（Go、0013）が受け付けるリクエストの一覧をまとめる。画面（`screens.md`）の操作と表示から、API に頼むことを拾い出したものである。それぞれに送るもの・返すもの・失敗したときの返事は、OpenAPI の形で `openapi.yaml` に書く。

## 書き方の決まり

API は、何に対して（URL）、何をするか（メソッド）の組み合わせで表す。

| メソッド | すること |
|---|---|
| GET | 取る（読むだけで、何も変えない） |
| POST | 新しく作る |
| PATCH | 一部を直す |
| DELETE | 消す |

- URL には名詞を書き、作る・消すなどの動詞はメソッドで表す
- ただし、登録とログインの周り（ログイン、ログアウト、メールの送信など）だけは、`/auth/` の下に動詞で書く（`POST /auth/login` など）。名詞で書くと「ログイン状態を作る」（`POST /sessions`）のような言い換えになり、URL を見ただけでは何のための API か分かりにくいため
- あるものの中のものは、入れ子にする（`/tasks/{taskId}/memos` は、あるタスクのメモ）
- 1つのものを指すときは、後ろに番号を付ける（`/memos/{memoId}`）
- ほかのユーザーを指すときは、DB の `id` ではなくフレンドID（`{friendCode}`）を使う。画面の URL（`/users/:friendCode`）とそろえるためと、DB の中の番号を外に出さないため
- ログインしているユーザー自身は `/me` で指す。ログイン状態はクッキーで送られるので、URL に自分の番号を入れなくて済む
- 「今日」は、ログインしているユーザーのタイムゾーンでの今日とする（0002）
- 送るものと返すものは JSON にする

「ログイン」の列は、ログインしていないと呼べないものに「要る」と書く。

## 一覧

### 登録とログイン

| API | メソッドと URL | ログイン | 画面 | 機能 |
|---|---|---|---|---|
| ユーザーを登録する（確認メールを送る） | POST /auth/signup | | S-01 | F-01、F-07 |
| ログインする | POST /auth/login | | S-02 | F-02 |
| ログアウトする | POST /auth/logout | | S-16 | F-02 |
| お試しアカウントを作ってログインする | POST /auth/demo-login | | S-01 | F-08 |
| Google の同意画面に移る（`?purpose=reauth` を付けると、Google で本人だと確かめ直す） | GET /auth/google | | S-01、S-02、S-17、S-18 | F-01、F-02、F-04、F-05 |
| Google から戻ってくる | GET /auth/google/callback | | （Google から） | F-01、F-02 |
| ユーザー名を決めて、Google での登録を終える | POST /auth/google/signup | | S-09 | F-01 |
| 確認メールを再送する | POST /auth/resend-verification | | S-03 | F-07 |
| メールのリンクを確かめる | POST /auth/verify-email | | S-06 | F-07、F-04、F-58 |
| 再設定のメールを送る | POST /auth/forgot-password | | S-04 | F-06 |
| パスワードを再設定する | POST /auth/reset-password | | S-05 | F-06、F-58 |

Google の2つは、画面からデータを取るものではなく、ブラウザを Google の画面へ移し、Google から戻ってくるときの入口である。Google での登録が初めてのときは、`/auth/google/callback` の後に S-09 でユーザー名を入れてもらい、`POST /auth/google/signup` で users の行を作る（ユーザー名は空にできないため）。

### 自分のアカウント

| API | メソッドと URL | ログイン | 画面 | 機能 |
|---|---|---|---|---|
| 自分を取る（ログインしているか、お試しか、パスワードを持っているか） | GET /me | 要る | すべての画面 | F-02、F-08 |
| アイコン・ユーザー名・公開範囲・タイムゾーンを変える | PATCH /me | 要る | S-16、S-17 | F-04、F-30 |
| メールアドレスの変更を申し込む（新しいアドレスに確認メールを送る） | POST /me/email-change-requests | 要る | S-17 | F-04 |
| パスワードを変える | PATCH /me/password | 要る | S-17 | F-04 |
| 退会する | DELETE /me | 要る | S-18 | F-05 |
| パスワードで本人だと確かめ直す | POST /me/reauth | 要る | S-17、S-18 | F-04、F-05 |

`GET /me` は、画面を開いたときに、ログインしているかどうかと、画面の出し分けに要ること（お試しアカウントか、Google だけで登録した人か）を知るために呼ぶ。ログインしていなければ、「ログインしていない」という失敗の返事が返るので、それでログインしていないと分かる。

メールアドレスの変更と退会の前には、操作しているのが本人であることを確かめ直す（要件定義書のセキュリティ）。パスワードを持っている人は `POST /me/reauth`、Google だけで登録した人は `GET /auth/google?purpose=reauth` を使う。どちらも、成功したら今のログイン状態に時刻を記録し、数分以内なら変更と退会を受け付ける。パスワードの変更は、今のパスワードを入れてもらうこと自体が確かめ直しになる。

### ユーザーとフォロー

| API | メソッドと URL | ログイン | 画面 | 機能 |
|---|---|---|---|---|
| ユーザーのプロフィールを取る（フレンドID での検索にも使う） | GET /users/{friendCode} | 要る | S-13、S-14 | F-03、F-32、F-33 |
| ユーザーの評価を取る（期間を指定して） | GET /users/{friendCode}/grades | 要る | S-13 | F-03、F-33 |
| ユーザーの投稿を取る | GET /users/{friendCode}/posts | 要る | S-13 | F-03、F-33 |
| フォロー一覧を取る | GET /users/{friendCode}/following | 要る | S-15 | F-40 |
| フォロワー一覧を取る | GET /users/{friendCode}/followers | 要る | S-15 | F-40 |
| フォローする | POST /me/following/{friendCode} | 要る | S-13、S-14、S-15 | F-31 |
| フォローを外す | DELETE /me/following/{friendCode} | 要る | S-13、S-14、S-15 | F-31 |

フレンドID での検索（S-14）は、完全に一致したユーザーだけを出すので、プロフィールを取る API をそのまま使う。見つからなければ「見つかりませんでした」と出す。

### タイムラインといいね

| API | メソッドと URL | ログイン | 画面 | 機能 |
|---|---|---|---|---|
| タイムラインを取る | GET /timeline | 要る | S-11 | F-34 |
| いいねを付ける | POST /posts/{postId}/likes | 要る | S-11、S-13 | F-35 |
| いいねを外す | DELETE /posts/{postId}/likes | 要る | S-11、S-13 | F-35 |

### 宣言・達成・メモ

| API | メソッドと URL | ログイン | 画面 | 機能 |
|---|---|---|---|---|
| 今日の宣言を取る（タスク、達成、暫定評価と数） | GET /declarations/today | 要る | S-12 | F-11、F-23 |
| 宣言を作る | POST /declarations | 要る | S-12 | F-11、F-53 |
| 達成を記録する | POST /tasks/{taskId}/achievement | 要る | S-12 | F-21、F-23、F-52、F-54 |
| 達成を取り消す | DELETE /tasks/{taskId}/achievement | 要る | S-12 | F-22、F-54 |
| タスクのメモを取る | GET /tasks/{taskId}/memos | 要る | S-11、S-12、S-13 | F-13 |
| タスクにメモを付ける | POST /tasks/{taskId}/memos | 要る | S-12 | F-13 |
| メモを直す | PATCH /memos/{memoId} | 要る | S-12 | F-13 |
| メモを消す | DELETE /memos/{memoId} | 要る | S-12 | F-13 |

達成は1つのタスクに1つまでなので、`achievement` は1つのものとして書く（`{achievementId}` を付けない）。

### お試しアカウントだけ

| API | メソッドと URL | ログイン | 画面 | 機能 |
|---|---|---|---|---|
| 今日の評価を確定する（1日の結果を作る） | POST /daily-results | 要る | S-12 | F-08、F-24 |
| 今日の宣言を消す | DELETE /declarations/today | 要る | S-12 | F-08 |

お試しアカウントでないユーザーが呼んだら断る（0024）。

### 定期処理（画面からは呼ばない）

Cloud Scheduler が決まった時刻に呼ぶ（0020）。入口の守り方は詳細設計で決める。

| API | メソッドと URL | いつ | 機能 |
|---|---|---|---|
| 1日の区切り（評価を確定し、1日の結果を投稿する） | POST /internal/jobs/day-boundary | 15分ごと | F-24、F-51、F-52 |
| お試しアカウントのリセット | POST /internal/jobs/demo-reset | 決まった時間ごと（間隔は詳細設計） | F-57 |
