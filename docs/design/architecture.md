# 構成

このアプリを構成するパーツ、それぞれの置き場所、パーツの間のやり取りの今の形をまとめる。なぜそうしたかは、各所に書いた判断の記録（`docs/decisions/`）を参照する。構成を変えたときは、判断の記録と合わせてこのファイルも直す。

## 全体図

動いているときの構成と、デプロイとバックアップの流れを、別の図に分ける。どちらの図も、矢印は呼び出す側から呼ばれる側へ向ける。

### 実行時の構成

```mermaid
flowchart LR
  browser["ブラウザ"]
  mailbox["利用者のメールボックス"]

  subgraph cf["Cloudflare"]
    fe["フロントエンド<br/>React・Vite の静的ファイル"]
  end

  subgraph gcp["Google Cloud（東京）"]
    sched["Cloud Scheduler"]
    run["API サーバー<br/>Go・Cloud Run"]
  end

  subgraph sb["Supabase（東京）"]
    pool["Supavisor"]
    db[("PostgreSQL")]
  end

  resend["Resend"]

  browser -->|"kyoyaru.com"| fe
  browser -->|"api.kyoyaru.com<br/>JSON・クッキー"| run
  sched -->|"定期処理"| run
  run --> pool --> db
  run -->|"送信の依頼"| resend
  resend -->|"確認メールなど"| mailbox
```

### デプロイとバックアップ

```mermaid
flowchart LR
  gha["GitHub Actions<br/>push・マージ・スケジュールで動く"]

  subgraph cf["Cloudflare"]
    fe["フロントエンド"]
  end

  subgraph gcp["Google Cloud（東京）"]
    ar["Artifact Registry"]
    run["API サーバー<br/>Cloud Run"]
  end

  subgraph sb["Supabase（東京）"]
    db[("PostgreSQL")]
  end

  gha -->|"dist/ のアップロード<br/>Wrangler"| fe
  gha -->|"イメージの push"| ar
  gha -->|"デプロイの指示"| run
  run -->|"イメージの取得"| ar
  gha -->|"毎日の pg_dump"| db
```

費用は、ドメインの代金を除いて、すべて各サービスの無料枠で賄う（要件定義書の非機能要件の費用）。

## パーツ

| パーツ | 技術 | 置き場所 | 判断の記録 |
|---|---|---|---|
| フロントエンド | React、Vite（SPA） | Cloudflare | 0010、0012、0015 |
| API サーバー | Go | Cloud Run（asia-northeast1） | 0010、0013、0017 |
| データベース | PostgreSQL | Supabase（ap-northeast-1） | 0014、0018 |
| メールの送信 | | Resend | 0006、0019 |
| 定期実行 | | Cloud Scheduler、GitHub Actions | 0020 |
| ビルドとデプロイ | | GitHub Actions | 0016、0017 |
| コンテナイメージの保管 | | Artifact Registry | 0017 |
| ドメインと DNS | | Cloudflare Registrar、Cloudflare DNS | 0021 |

## API サーバーの形

API サーバーは、1つの Go のプログラムとして作る（モノリス）。機能ごとにサービスを分けない。一人で開発・運用し、どの機能も同じデータ（ユーザー、宣言、達成など）を読み書きするので、分けても得るものがなく、デプロイと通信の手間だけが増える。

定期処理（1日の区切り、お試しアカウントのリセット）も、同じ Go のコードに書く。API サーバーと同じサービスで受けるか、Cloud Run Jobs として分けて動かすかは、詳細設計で決める（0020）。

次の版以降で作る MCP サーバー（F-41）は、この API を呼ぶ側として作る（0010）。

## URL

| 用途 | 名前 | 向け先 |
|---|---|---|
| フロントエンド | `kyoyaru.com` | Cloudflare |
| API サーバー | `api.kyoyaru.com` | Cloud Run（東京リージョンのドメインマッピング） |
| メールの送信元 | `mail.kyoyaru.com` などの送信用サブドメイン | Resend |

ドメインの名前は未定である（0021）。

## やり取り

### 画面とデータ

1. ブラウザは、`kyoyaru.com` から静的なファイルを受け取る。どの URL が来ても同じ `index.html` を返す（0012）
2. 画面はブラウザで組み立て、データは `api.kyoyaru.com` の API から JSON で受け取る（0010）
3. ログイン状態は、クッキーで API サーバーに伝える。フロントエンドと API サーバーは同じサイトだがオリジンが違うので、API サーバーで CORS を設定する（0010、0021）
4. API サーバーは、Supavisor を通して PostgreSQL に接続する。Supabase の Data API は無効にし、データベースに接続するのは API サーバーとバックアップだけにする（0018）

### メール

API サーバーが Resend の API を呼んで送る。送信元は送信用サブドメインで、送信ドメイン認証（SPF・DKIM・DMARC）のレコードを Cloudflare の DNS に登録する（0019、0021）。

### 定期処理

| 処理 | いつ動かすか | 呼び出し元 | 実行する場所 |
|---|---|---|---|
| 1日の区切り（F-51・F-24） | 15分ごと | Cloud Scheduler | Cloud Run |
| お試しアカウントのリセット（F-57） | 決まった時間ごと | Cloud Scheduler | Cloud Run |
| データベースのバックアップ | 毎日朝4時 | GitHub Actions のスケジュール | GitHub Actions（`pg_dump`、7日分を残す） |

Cloud Scheduler から呼ぶ処理は、2回呼ばれても結果が変わらないように作る（0020）。

### ビルドとデプロイ

フロントエンドも API サーバーも、GitHub Actions でテストとビルドを行い、テストが通った成果物をデプロイする。

- フロントエンド：`dist/` を Wrangler で Cloudflare にアップロードする。main へのマージで本番に、それ以外のブランチへの push でプレビュー URL にデプロイする（0016）
- API サーバー：コンテナイメージを Artifact Registry に置き、Cloud Run にデプロイする。新しいリビジョンに切り替えて公開し、問題があれば1つ前のリビジョンに戻す。プレビュー URL は、リビジョンのタグで作る（0017）

## 詳細設計で決めること

構成に関わるもので、詳細設計に回したもの。

| 決めること | 判断の記録 |
|---|---|
| Cloudflare で Pages と Workers のどちらを使うか | 0015 |
| CI/CD のワークフローの中身 | 0016、0017 |
| プレビュー URL のフロントエンドが、どの API サーバーとデータベースにつなぐか（`*.workers.dev` などのドメインでは、本番の API とは別のサイトになり、クッキーがサードパーティクッキーとして扱われる） | 0016、0017、0021 |
| Supavisor のトランザクションモードでの、pgx のプリペアドステートメントの設定 | 0018 |
| バックアップの保管先 | 0018 |
| 定期処理の入口の守り方（Cloud Run Jobs か、ID トークンの検証か） | 0020 |
| クッキーの属性 | 0021 |
| データを変えるリクエストの CSRF 対策（クッキーの SameSite に加えて、API サーバーの側でも、違うオリジンからのリクエストを断るか） | 0021、0037 |
