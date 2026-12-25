# データベース

このアプリのデータベース（PostgreSQL、0014）の表、列、表どうしの関係と制約をまとめる。表の形を変えたときは、マイグレーションと合わせてこのファイルも直す。索引（インデックス）と、SQL の書き方は詳細設計で決める。

## 全体図

表どうしの関係を ER 図で示す。表どうしを結ぶ線の端の形は、その端にある表の行が、相手の行1つに対していくつあるかを表す。

| 線の端の形 | 意味 |
|---|---|
| 縦の線が2本 | ちょうど1つ |
| 丸と縦の線 | 0か1つ |
| 丸と、3本に分かれた線（鳥の足の形） | 0個以上 |
| 縦の線と、3本に分かれた線 | 1個以上 |

たとえば、users と declarations を結ぶ線は、users の側が縦の線2本、declarations の側が丸と鳥の足の形になっている。「宣言1つにユーザーはちょうど1人、ユーザー1人に宣言は0個以上」と読む。

表の中の列は、左から型、列の名前、キーの順に並ぶ（Mermaid の書き方で、この順番は決まっている）。キーの `PK` は主キー、`FK` は外部キー、`UK` は UNIQUE を表す。

```mermaid
erDiagram
  users ||--o{ sessions : "ログインしている"
  users ||--o{ email_tokens : "リンクを送られた"
  users ||--o{ declarations : "宣言する"
  declarations ||--|{ tasks : "含む"
  tasks ||--o| achievements : "達成される"
  tasks ||--o{ memos : "付けられる"
  declarations ||--o| daily_results : "結果が決まる"
  users ||--o{ posts : "投稿する"
  declarations ||--o| posts : "宣言の投稿になる"
  achievements ||--o| posts : "達成の投稿になる"
  daily_results ||--o| posts : "1日の結果の投稿になる"
  users ||--o{ follows : "フォローする"
  users ||--o{ follows : "フォローされる"
  users ||--o{ likes : "いいねする"
  posts ||--o{ likes : "いいねされる"

  users {
    bigint id PK
    text email UK
    text password_hash
    text google_sub UK
    timestamptz email_verified_at
    integer failed_login_count
    timestamptz locked_until
    text user_name
    text icon
    text friend_code UK
    text visibility
    text time_zone
    boolean is_demo
    boolean is_sample
    timestamptz created_at
  }
  sessions {
    bigint id PK
    bigint user_id FK
    text token_hash UK
    timestamptz expires_at
    timestamptz reauthenticated_at
    timestamptz created_at
  }
  email_tokens {
    bigint id PK
    bigint user_id FK
    text purpose
    text token_hash UK
    text new_email
    timestamptz expires_at
    timestamptz used_at
    timestamptz created_at
  }
  declarations {
    bigint id PK
    bigint user_id FK
    date date
    timestamptz created_at
  }
  tasks {
    bigint id PK
    bigint declaration_id FK
    text title
    integer position
    timestamptz created_at
  }
  achievements {
    bigint id PK
    bigint task_id FK, UK
    integer achieved_count
    integer declared_count
    text grade
    timestamptz created_at
  }
  memos {
    bigint id PK
    bigint task_id FK
    text body
    timestamptz updated_at
    timestamptz created_at
  }
  daily_results {
    bigint id PK
    bigint declaration_id FK, UK
    integer declared_count
    integer achieved_count
    text grade
    timestamptz created_at
  }
  posts {
    bigint id PK
    bigint user_id FK
    text kind
    bigint declaration_id FK, UK
    bigint achievement_id FK, UK
    bigint daily_result_id FK, UK
    timestamptz created_at
  }
  follows {
    bigint follower_id PK, FK
    bigint followee_id PK, FK
    timestamptz created_at
  }
  likes {
    bigint user_id PK, FK
    bigint post_id PK, FK
    timestamptz created_at
  }
```

## 表の一覧

| 表 | 1行が表すもの |
|---|---|
| users | ユーザー1人（普通のユーザー、お試しアカウント、サンプルのユーザー） |
| sessions | ログイン状態1つ（1つの端末でのログイン） |
| email_tokens | メールで送ったリンク1つ（メールアドレスの確認、パスワードの再設定、メールアドレスの変更） |
| declarations | 宣言1つ（ユーザーの1日分） |
| tasks | 宣言に含まれるタスク1つ |
| achievements | タスクの達成1つ |
| memos | タスクに付けたメモ1つ |
| daily_results | 1日の結果1つ（ユーザーの1日分） |
| posts | タイムラインの投稿1つ（宣言、達成、1日の結果のどれか） |
| follows | フォロー1つ（誰が誰を） |
| likes | いいね1つ（誰がどの投稿に） |

## 全体の決まり

- **行の番号**：`id` は `bigint` で、DB が自動で振る（`GENERATED ALWAYS AS IDENTITY`）。follows と likes は、2つの列の組み合わせで1行が決まるので `id` を持たず、その組み合わせを主キーにする
- **時刻**：時刻は `timestamptz` で持ち、DB の中では世界共通の時刻（UTC）で扱う。「何日の分か」は、宣言や結果を作ったときにユーザーのタイムゾーンで決めて、`date` の列に入れる（0002）
- **決まった値の中から選ぶ列**：`text` の列に、入れていい値を CHECK 制約で決める（`visibility`、`purpose`、`kind`、`grade`）
- **一緒に消すもの**：外部キーにはすべて `ON DELETE CASCADE` を付ける。退会したら users の行を消し（0025）、そのユーザーに関係する行を、つながりをたどってすべて一緒に消す
- **DB と API の分担**：DB の制約には、どんな方針になってもありえない値（マイナスの回数、S〜D 以外の評価、中身が空の文字列など）だけを書く。後から変えるかもしれない方針（ログインの失敗の上限、文字数の上限、フレンドID の形など）は API で確かめる。方針の数を DB と API の2か所に書かないためと、DB の変更（マイグレーション）は API の変更より重く、戻しにくいため
- **空の文字列**：`NOT NULL` は値がないこと（null）を断るが、0文字の文字列（`''`）は断れない。入力欄を空のまま送ると `''` が届くので、文字を入力してもらう列には `CHECK (列 <> '')` も付ける。前後の空白を取り除くのは API で行う

## 表ごとの列と制約

`created_at` は、どの表でも `NOT NULL` で、初期値は今の時刻（`DEFAULT now()`）とする。以下の表では繰り返さない。

### ログインの仕組み

#### users

users の行には3種類ある。

| 種類 | メールアドレス | ログインの方法 |
|---|---|---|
| 普通のユーザー | ある | パスワードか Google の、少なくとも1つ |
| お試しアカウント（`is_demo`、F-08） | ない | ない（ボタン1つで入る） |
| サンプルのユーザー（`is_sample`） | ない | ない（誰もログインしない） |

| 列 | 型 | 制約 | 中身 |
|---|---|---|---|
| id | bigint | PRIMARY KEY | ユーザーの番号 |
| email | text | UNIQUE、`CHECK (email = lower(email))` | メールアドレス。大文字と小文字で別人にならないよう、小文字にそろえて保存する。お試しとサンプルは空 |
| password_hash | text | | ハッシュにしたパスワード（Argon2id。方式・設定・ソルトも一緒に入れた形、0045）。Google だけで登録した人と、お試し・サンプルは空 |
| google_sub | text | UNIQUE | Google のユーザーの ID。Google を使わない人は空 |
| email_verified_at | timestamptz | | メールアドレスの確認が済んだ時刻。済んでいなければ空 |
| failed_login_count | integer | NOT NULL、`DEFAULT 0`、`CHECK (failed_login_count >= 0)` | 続けてログインに失敗した回数。成功したら0に戻す |
| locked_until | timestamptz | | この時刻まではログインを断る。普段は空 |
| user_name | text | NOT NULL、`CHECK (user_name <> '')` | ユーザー名。ほかの人とかぶってもよい |
| icon | text | NOT NULL | 選んだアイコンの名前。入れていい名前は API で確かめる（アイコンを足すたびに DB を変えなくて済むように） |
| friend_code | text | NOT NULL、UNIQUE | フレンドID（0008） |
| visibility | text | NOT NULL、`DEFAULT 'mutual'`、`CHECK (visibility IN ('public', 'mutual', 'private'))` | 公開範囲（0022） |
| time_zone | text | NOT NULL | タイムゾーンの名前（例：`Asia/Tokyo`）。正しい名前かは API で確かめる |
| is_demo | boolean | NOT NULL、`DEFAULT false` | お試しアカウントか |
| is_sample | boolean | NOT NULL、`DEFAULT false` | サンプルのユーザーか |

行全体にかける CHECK 制約：

| 制約 | 防ぐもの |
|---|---|
| `CHECK (is_demo OR is_sample OR email IS NOT NULL)` | 普通のユーザーなのに、メールアドレスがない |
| `CHECK (is_demo OR is_sample OR password_hash IS NOT NULL OR google_sub IS NOT NULL)` | 普通のユーザーなのに、ログインの方法がない |
| `CHECK (NOT (is_demo AND is_sample))` | お試しとサンプルの両方になっている |

#### sessions

| 列 | 型 | 制約 | 中身 |
|---|---|---|---|
| id | bigint | PRIMARY KEY | 行の番号 |
| user_id | bigint | NOT NULL、FK → users | 誰のログイン状態か |
| token_hash | text | NOT NULL、UNIQUE | クッキーに入れる値を、ハッシュにしたもの |
| expires_at | timestamptz | NOT NULL | いつ切れるか。使うたびに先へ延ばす |
| reauthenticated_at | timestamptz | | このログイン状態で、本人だと確かめ直した時刻（メールアドレスの変更と退会の前。api.md）。確かめ直していなければ空 |

ログアウトしたら、その行を消す。

#### email_tokens

| 列 | 型 | 制約 | 中身 |
|---|---|---|---|
| id | bigint | PRIMARY KEY | 行の番号 |
| user_id | bigint | NOT NULL、FK → users | 誰に送ったか |
| purpose | text | NOT NULL、`CHECK (purpose IN ('verify_email', 'reset_password', 'change_email'))` | 何のリンクか |
| token_hash | text | NOT NULL、UNIQUE | リンクに入れる値を、ハッシュにしたもの |
| new_email | text | `CHECK ((purpose = 'change_email') = (new_email IS NOT NULL))` | 変更先のメールアドレス。メールアドレスの変更のときだけ入る |
| expires_at | timestamptz | NOT NULL | リンクの期限（F-58） |
| used_at | timestamptz | | リンクを使った時刻。まだなら空 |

`created_at` は、確認メールを再送するときの間隔を見るのにも使う。

### 宣言と達成

#### declarations

| 列 | 型 | 制約 | 中身 |
|---|---|---|---|
| id | bigint | PRIMARY KEY | 行の番号 |
| user_id | bigint | NOT NULL、FK → users | 誰の宣言か |
| date | date | NOT NULL | 何日の分の宣言か（そのユーザーのタイムゾーンでの日付） |

組み合わせの制約：`UNIQUE (user_id, date)`。宣言は1日に1回だけ（F-11）。

#### tasks

| 列 | 型 | 制約 | 中身 |
|---|---|---|---|
| id | bigint | PRIMARY KEY | 行の番号 |
| declaration_id | bigint | NOT NULL、FK → declarations | どの宣言のタスクか |
| title | text | NOT NULL、`CHECK (title <> '')` | タスクの内容 |
| position | integer | NOT NULL、`CHECK (position >= 1)` | 入力した順番（1、2、3…） |

組み合わせの制約：`UNIQUE (declaration_id, position)`。同じ宣言の中で、同じ順番のタスクは2つない。

宣言のロック（F-53）は、DB の制約ではなく、タスクを編集・削除する処理を API に作らないことで守る。退会とお試しの「宣言に戻る」（0024）で消えるのは、`ON DELETE CASCADE` で一緒に消える分だけである。後から追加したタスクの印（F-14）は、F-14 を作るときに列を足す。

#### achievements

| 列 | 型 | 制約 | 中身 |
|---|---|---|---|
| id | bigint | PRIMARY KEY | 行の番号 |
| task_id | bigint | NOT NULL、UNIQUE、FK → tasks | どのタスクの達成か。1つのタスクに達成は1つまで |
| achieved_count | integer | NOT NULL、`CHECK (achieved_count >= 1)` | 達成した時点で、達成済みのタスクの数（今回の達成を含む） |
| declared_count | integer | NOT NULL、`CHECK (achieved_count <= declared_count)` | 達成した時点で、宣言に入っているタスクの数 |
| grade | text | NOT NULL、`CHECK (grade IN ('S', 'A', 'B', 'C', 'D'))` | 達成した時点の評価（0004） |

`created_at` が、達成した時刻になる。達成を取り消したら（F-22）、この行を消す。達成の投稿と、そこに付いたいいねも `ON DELETE CASCADE` で一緒に消える。

`achieved_count` は UNIQUE にしない。取り消しがあると、同じ宣言の中で同じ数の行ができるためである（A を達成 → 1、B を達成 → 2、A を取り消す、C を達成 → 2。B と C がどちらも2になる）。

#### memos

| 列 | 型 | 制約 | 中身 |
|---|---|---|---|
| id | bigint | PRIMARY KEY | 行の番号 |
| task_id | bigint | NOT NULL、FK → tasks | どのタスクのメモか。1つのタスクに、メモはいくつでも付けられる（F-13） |
| body | text | NOT NULL、`CHECK (body <> '')` | メモの文章 |
| updated_at | timestamptz | | 直した時刻。まだ直していなければ空 |

#### daily_results

| 列 | 型 | 制約 | 中身 |
|---|---|---|---|
| id | bigint | PRIMARY KEY | 行の番号 |
| declaration_id | bigint | NOT NULL、UNIQUE、FK → declarations | どの宣言の結果か。1つの宣言に、結果は1つまで |
| declared_count | integer | NOT NULL、`CHECK (declared_count >= 1)` | 宣言したタスクの数。宣言しなかった日は、結果の行を作らない |
| achieved_count | integer | NOT NULL、`CHECK (achieved_count >= 0)`、`CHECK (achieved_count <= declared_count)` | 達成したタスクの数。1つも達成しなかった日は0 |
| grade | text | NOT NULL、`CHECK (grade IN ('S', 'A', 'B', 'C', 'D'))` | その日の評価（0004） |

1日の結果は、宣言1つに1つまで（`declaration_id` の UNIQUE）。宣言の表の `UNIQUE (user_id, date)` と合わせて、1人につき1日に1つになる。

`created_at` が、評価を確定した時刻になる。

### つながり

#### posts

| 列 | 型 | 制約 | 中身 |
|---|---|---|---|
| id | bigint | PRIMARY KEY | 行の番号 |
| user_id | bigint | NOT NULL、FK → users | 誰の投稿か |
| kind | text | NOT NULL、`CHECK (kind IN ('declaration', 'achievement', 'daily_result'))` | 投稿の種類 |
| declaration_id | bigint | UNIQUE、FK → declarations | 宣言の投稿のとき、どの宣言か |
| achievement_id | bigint | UNIQUE、FK → achievements | 達成の投稿のとき、どの達成か |
| daily_result_id | bigint | UNIQUE、FK → daily_results | 1日の結果の投稿のとき、どの結果か |

`created_at` で、タイムラインを新しい順に並べる。

元の行を指す3つの列は、投稿の種類に合わせて、どれか1つだけが埋まる。ほかの種類の投稿では空になるので `NOT NULL` にはできない。UNIQUE は null どうしを重複とみなさないので、空の行がいくつあっても断られない。種類と埋まっている列が合っていることは、行全体の CHECK 制約で守る。

```sql
CHECK (
     (kind = 'declaration'  AND declaration_id  IS NOT NULL AND achievement_id IS NULL AND daily_result_id IS NULL)
  OR (kind = 'achievement'  AND achievement_id  IS NOT NULL AND declaration_id IS NULL AND daily_result_id IS NULL)
  OR (kind = 'daily_result' AND daily_result_id IS NOT NULL AND declaration_id IS NULL AND achievement_id  IS NULL)
)
```

`posts.user_id` と、元の行のユーザーが同じ人であることは、DB では守れない（CHECK 制約はその行の中の値しか見られない）。API が投稿を作るときに守る。

#### follows

| 列 | 型 | 制約 | 中身 |
|---|---|---|---|
| follower_id | bigint | NOT NULL、FK → users | フォローした人 |
| followee_id | bigint | NOT NULL、FK → users | フォローされた人 |

組み合わせの制約：`PRIMARY KEY (follower_id, followee_id)`（同じ人を2回フォローできない）、`CHECK (follower_id <> followee_id)`（自分自身はフォローできない）。フォローは片方向で、相手の許可は要らない（0007）。自分の投稿がタイムラインに出るのは、タイムラインを読むときに自分の投稿も一緒に取るからで、自分をフォローしているからではない。

#### likes

| 列 | 型 | 制約 | 中身 |
|---|---|---|---|
| user_id | bigint | NOT NULL、FK → users | 誰が付けたか |
| post_id | bigint | NOT NULL、FK → posts | どの投稿に付けたか |

組み合わせの制約：`PRIMARY KEY (user_id, post_id)`。同じ投稿に2回いいねできない。自分の投稿にもいいねできる。

## 設計の判断

表の形に関わる判断を残す。見出しは何を決めたかで、各節の最初に採用した形を書き、そのあとに理由と、検討して見送った案を書く。

### タイムラインの投稿の持ち方

**決めたこと**：投稿1つを1行とする posts の表を作る。

宣言・達成・1日の結果を、それぞれの表のままタイムラインに出す形も考えられる。しかしその形では、タイムラインを作るたびに3つの表をまとめて（UNION）並べ直すことになり、決まった件数ずつ読み込む処理が複雑になる。また、いいねが3種類の表のどれかを指すことになり、外部キーで守れない。タイムラインはこのアプリの中心の画面なので、そこを単純にするために、投稿1つを1行とする posts を作る。

元の行を指す列を `source_id` の1列にまとめる案も見送った。1つの列に3つの表の id が混ざると、どの表を指すのかを DB に教えられず、外部キーを付けられないためである。

posts に `user_id` を持たせるのは、タイムラインで「フォロー中の人と自分の投稿」を探すときに、元の行までたどらなくて済むようにするためである（非正規化）。投稿を作った後に持ち主が変わることはないので、値が食い違う心配は小さい。

### 達成した時点の数と評価の置き場所

**決めたこと**：達成を独立した表（achievements）にして、そこに保存する。

達成した時点の数と評価（例：3/5 で B）は、後から宣言にタスクを足しても（F-14）変わらないように、達成したときに保存する。置き場所は次の3つを比べた。

| 案 | 達成していないときの空の列 | 取り消すときの操作 |
|---|---|---|
| tasks に列を足す | 未達成のタスクで4つの列が空 | tasks の4つの列を空に戻し、投稿を消す（2つの操作） |
| posts に列を足す | 宣言と1日の結果の投稿で3つの列が空 | 投稿を消し、tasks の達成の時刻を空に戻す（2つの操作） |
| **achievements の表を作る（採用）** | 出ない（未達成なら行がないだけ） | achievements の行を消すだけ（1つの操作） |

achievements を選んだ理由は2つある。1つ目は、取り消しが1つの操作で済むこと。投稿といいねは `ON DELETE CASCADE` で同じ操作の中で一緒に消えるので、「タスクは未達成なのに投稿が残っている」という途中までの形が起きない。2つ目は、「達成したのに評価がない」のような、ありえない形を表の形そのものが作らせないこと。列で持つ案では、CHECK 制約を書いて防ぐ必要がある。

tasks に足す案には、達成したかどうかがタスクの1行で見えるという良さがある。達成の投稿をタイムラインに出すときの結合（JOIN）も、achievements の案より1回少ない。ただ、id で1行を探す結合は軽く、規模が変わっても差の割合は変わらないので、決め手にしなかった。

### 1日の結果の数と評価を、計算するか保存するか

**決めたこと**：毎回計算せず、締めたときに daily_results に保存する。

daily_results には、その日の数（`declared_count`、`achieved_count`）と評価（`grade`）を保存する。数は、締めた後は変わらないうえに、プロフィールを見られるたびに何度も読まれるので、毎回タスクを数え直すより、締めたときに1回だけ数えて保存しておくほうがよい。評価を保存するのは、評価の基準（0004）を後で変えても、過去の記録の評価が変わらないようにするためである。割り算を省けて速くなることは、理由にしていない（読み出し全体の時間の中で、割り算が占める割合はごくわずかなため）。

### 1日の結果と宣言のつながり

**決めたこと**：daily_results は `declaration_id` で宣言を指す。ユーザーと日付は、宣言の行から読む。

宣言と1日の結果は1対1なので、宣言を指す形にすれば、ユーザーと日付を2か所に持たずに済む。お試しアカウントの「宣言に戻る」（0024）で今日の宣言を消したときも、1日の結果とその投稿が `ON DELETE CASCADE` で一緒に消えるので、消し忘れが起きない。

`user_id` と `date` を直接持ち、宣言を指さない案は見送った。週・月・年の評価を集計するときに宣言の表と結合せずに済むが、「宣言に戻る」で1日の結果を消す処理を別に書く必要があり、書き忘れると結果だけが残る。結合は、宣言の表の `UNIQUE (user_id, date)` の索引で引けるので、手間の差は小さい。

### 週・月・年・全期間の評価の数え方

**決めたこと**：合計の表は作らず、見るときに、その期間の宣言につながった daily_results の行を合計する（0023）。今日の分は、その時点の達成の数を足す。

週・月・全期間の合計を持つ表を作り、1日の結果を作るたびに足し込んでおく案は見送った。表が1つ増えるうえに、お試しアカウントの「宣言に戻る」で1日の結果を消したときなどに、合計を直し忘れると数が食い違うためである。1日の結果は1人につき1日1行なので、1年使っても365行にしかならない。宣言の表の `UNIQUE (user_id, date)` の索引でその期間の宣言はすぐに見つかり、結果も `declaration_id` の UNIQUE の索引でたどれるので、合計する時間も、行を読む時間に比べてごくわずかである。

### メモを書いた人の持ち方

**決めたこと**：memos に `user_id` を持たせない。

メモを書いた人は、タスク → 宣言 → ユーザーとたどれば分かる。メモは、タスクごとに読むだけで、ユーザーで探すことはないので、`user_id` を持たせない。

### メールのリンクの表の分け方

**決めたこと**：3種類のリンクを、1つの表（email_tokens）にまとめる。

確認、再設定、メールアドレスの変更の3種類のリンクは、持つ列がほとんど同じなので、1つの表にまとめて `purpose` で見分ける。変更先のメールアドレスだけは変更のときにしか使わないので、CHECK 制約で、変更のときだけ入るようにする。

### クッキーとリンクに入れる値の保存の仕方

**決めたこと**：値そのものではなく、ハッシュにして保存する。

クッキーに入れる値（sessions）とメールのリンクに入れる値（email_tokens）は、そのままではなくハッシュにして保存する。DB の中身が漏れても、そこからクッキーやリンクを作れないようにするためである。

### 確認前のアカウントと同じメールアドレスで、Google でのログインが来たとき

**決めたこと**：確認前の行のパスワードを消して `google_sub` を付け、確認済みにする。

`email` は UNIQUE なので、同じメールアドレスの行は1つしか作れない。パスワードで登録して、まだ確認していないメールアドレスで、Google でのログインが来たときは、その行のパスワードを消して `google_sub` を付け、確認済みにする。Google でログインできた時点で、その人がメールアドレスの持ち主だと分かるので、先に登録した人のパスワードは使えなくする（0005 の乗っ取りの防止）。確認前の行を消して、Google のユーザーを新しく作る案もあるが、1つの行を書き換える1回の操作で済むほうを選んだ。
