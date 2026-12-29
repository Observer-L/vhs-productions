# VHS Productions

[简体中文](README.md) | [English](README.en.md) | **日本語** | [한국어](README.ko.md)

ブラウザー上で動作する 69 種類のアナログ映像フィルターとリアルタイムエディター。劣化した VHS テープ、ブラウン管、ビデオシンセサイザー機器、レンズ・フィルムの質感、テープ／グリッチ系トランジションまで、単なるオーバーレイではなく実機の信号・管・デッキ・光学系モデルとして構築されています。

**オンライン体験：[observer-l.github.io/vhs-productions](https://observer-l.github.io/vhs-productions/)**。ローカル動画を読み込み、フィルターを重ね、カスタムプリセットを保存して MP4 を書き出せます。処理はすべてブラウザー内で完結し、動画が外部サーバーへ送信されることはありません。

- **メンテナンス・機能拡張**：观测者（[@Observer-L](https://github.com/Observer-L)） · Webサイト：[observer-l.github.io](https://observer-l.github.io)
- **オリジナル作者**：[@dmitrykurash](https://x.com/dmitrykurash) · 元リポジトリ：[dmitrykurash/vhs-productions](https://github.com/dmitrykurash/vhs-productions) · オリジナル版：[vhs.productions](https://www.vhs.productions)

![エディター画面：左側に適用中レイヤー・カスタムプリセット・全 69 種類のフィルター一覧、中央にプレビュー映像、右側にサンプル素材とパラメーター設定](docs/images/editor.jpg)

## このフォークでの追加機能と改善点

オリジナルの全 69 フィルターおよび WebGL 2 / Remotion エンジンを維持したまま、以下の機能追加・最適化を行っています：

- **4 言語フルローカライズ（中 / 英 / 日 / 韓）**：
  - 上部バーから **简体中文・English・日本語・한국어** を即座に切り替え可能。言語設定の自動保存とブラウザー言語の自動判定に対応。
  - 全 UI 文言、6 つのグループ、69 種類のフィルター名・解説、106 のパラメーター名、49 の選択肢、126 のヒント、25 のサンプル素材説明を 100% 翻訳。
  - 原語・翻訳語のどちらでもフィルター検索が可能で、日中韓（CJK）フォントフォールバックも最適化。
- **カスタムプリセット管理（ローカル保存 ＋ JSON 入出力）**：
  - 左カラムの「レイヤー」直下に折りたたみ式の **プリセット（Presets）** パネルを追加。現在のフィルター構成と全パラメーター値を名前を付けて `localStorage` に永続保存できます。
  - ワンクリック適用、現在構成と完全一致するプリセットの自動ハイライト、ワンクリック上書き更新（`↻`）または同名上書き、誤削除を防ぐインライン 2 段階削除確認に対応。
  - **JSON ファイルへの書き出し**（`vhs-presets-YYYY-MM-DD.json`）および **JSON インポート**（バンドル・配列・単体オブジェクト対応、カタログ検証＋名前／ID によるスマートマージ）で端末間のバックアップや共有が可能。
- **GitHub Pages 自動デプロイと静的ホスティング最適化**：
  - GitHub Actions ワークフロー（[`.github/workflows/pages.yml`](.github/workflows/pages.yml)）を追加し、`main` へのプッシュ時に `npm run typecheck`、`app/.media` キャッシュ付きビルド、GitHub Pages デプロイを自動実行。
  - ファビコンや静的アセットの相対パス化と `SITE_URL` 環境変数対応により、サブパス（`/vhs-productions/`）配下でも他サイトを上書きせず安全に公開可能。
  - `app/media.mjs` を調整し、フィルムグレイン画像（`grain-1~4.png`）を正式な PNG として出力することで厳格な静的ホストでの MIME 競合を回避し、`.nojekyll` も自動付与。
- **長時間利用時のパフォーマンス・メモリ最適化**：
  - **WebGL 遅延確保とテクスチャ再利用**：`focus` / `warp` / `room` / `bloom` / `pickup` の重い HDR バッファを必要時のみ生成。同一サイズの映像フレームは `texSubImage2D` で再利用し同一フレームや空ベクターの再アップロードを省略、不要な浮動小数点 Mipmap や 0 強度ブルーム（13 パス）をスキップ。
  - **待機時ゼロ空転とキャッシュ自動解放**：一時停止・非表示タブ時は `requestAnimationFrame` と Remotion `<Player>` を完全停止し、2ms 間隔の Fence ポーリングを RAF 同期チェックへ置換。未使用素材キャッシュに 30 秒自動解放を導入し、Remotion 解除時にオフスクリーン 2D Canvas を即解放。
  - **DOM / React 再描画の局所化**：Remotion の `MutationObserver` を `<feImage>` 使用フィルターのみに限定し、サイドバー各パネルを `React.memo` 化してスライダー操作時の全体再レンダリングを防止。

## ルックサンプル

リポジトリ付属のサンプル素材で描画した 1 フレームです。画像をクリックすると、そのフィルター構成をそのままエディターで開けます：

| [![曲がった走査線レリーフとグロウの手](docs/images/look-b12-hand.jpg)](https://observer-l.github.io/vhs-productions/#B12+C05?B12.copies=2&B12.haze=1&C05.bloom=1.3&C05.radius=40) | [![縦方向の走査線変調による横顔](docs/images/look-b12-profile.jpg)](https://observer-l.github.io/vhs-productions/#B12?footage=m-profile) | [![過駆動ピンク＆ブルーのシルエットとストリーク](docs/images/look-b14.jpg)](https://observer-l.github.io/vhs-productions/#B14?state=pinklit) |
|:---:|:---:|:---:|
| **B12** スキャンプロセッサー ＋ **C05** ブルーム | **B12** スキャンプロセッサー | **B14** 過駆動スタジオ系統 |
| [![滲み・色ずれ・トラッキング帯を伴う VHS 映像](docs/images/look-vhs-tape.jpg)](https://observer-l.github.io/vhs-productions/#A01+A02+A13+C05?A01.soft=1.5&A13.tape=0.6&A13.track=0.25&C05.radius=32&footage=socket) | [![激しく劣化したテープと広いノイズ帯](docs/images/look-worn-tape.jpg)](https://observer-l.github.io/vhs-productions/#A02+A13?A02.chroma=12&A13.tape=1&A13.track=1&footage=visor) | [![アパーチャーグリル管に映した VHS 映像](docs/images/look-tape-on-a-grille.jpg)](https://observer-l.github.io/vhs-productions/#A13+E02+C05?A13.tape=0.5&A13.track=0.25&E02.closer=0.03&E02.scale=1.5&E02.depth=1.3&C05.bloom=1&C05.radius=30&footage=wait) |
| **A01** 帯域スミア ＋ **A02** クロマ遅延 ＋ **A13** VHS テープ ＋ **C05** ブルーム | **A02** クロマ遅延 ＋ **A13** 劣化 VHS テープ | **A13** VHS テープ ＋ **E02** アパーチャーグリル ＋ **C05** ブルーム |
| [![アンバー単色モニター上のハーフトーン網点](docs/images/look-amber-halftone.jpg)](https://observer-l.github.io/vhs-productions/#B07+E05+C05?B07.cell=6&B07.gain=1.5&E05.colour=amber&E05.closer=0&E05.scale=1.5&C05.radius=30&footage=chin) | [![深い走査線上のサーマルカメラ炎映像](docs/images/look-thermal.jpg)](https://observer-l.github.io/vhs-productions/#B09+E04+C05?B09.gain=0.9&E04.closer=0&E04.scale=1.5&E04.depth=1.3&footage=burst) | [![グリーン単色モニター上で触れ合う両手](docs/images/look-green-monitor.jpg)](https://observer-l.github.io/vhs-productions/#E05+C05?E05.closer=0&C05.bloom=1.2&C05.radius=36&footage=m-hands) |
| **B07** 管面ハーフトーン ＋ **E05** モノクロモニター ＋ **C05** ブルーム | **B09** サーマルカメラ ＋ **E04** ディープ走査線 ＋ **C05** ブルーム | **E05** モノクロモニター ＋ **C05** ブルーム |

## 収録フィルター一覧

| グループ | 主な内容 | 数 |
|---|---|---|
| **A** | 信号・テープ障害：帯域スミア、クロマ遅延、ラインジッター、ティアリング、垂直同期ロール、砂嵐、ゴースト、消磁、VHS テープ、電源投入、ディザ、デジタルグリッチ | 18 |
| **B** | 映像処理・ビデオ機器：網点、硬調モノクロ、粗粒子、サーマル、モザイク、スキャンプロセッサー、カラライザー、過駆動スタジオ系統、点描ノイズ、色同期崩壊帯 | 17 |
| **C** | レンズ・カメラ・プリント：RGB ズーム分離、光学色収差、被写界深度とボケ、ブルーム（グロウ）、粒状・傷・ヘイズ、プリント摩耗、ライトリーク | 11 |
| **D** | トランジション：貫通ズーム、ウィップ、ペイントドラッグ、グリッチ、ロール、順次走査、電源オンオフ、屈折リング波、砂嵐切替、テープカット | 10 |
| **E** | ブラウン管・スクリーン：スロットマスク、アパーチャーグリル、小型テレビ、深い走査線、モノクロモニター、高速シャッター走査、実写スクリーン群、テレビ起動 | 8 |
| **F** | 特殊エフェクト：サーマル縦帯、多層深度カメラ、時間色分散、残像エコー、ローリングシャッター歪み | 5 |

全フィルターの解説・パラメーター・値範囲は **[docs/filters.md](docs/filters.md)**（データ版：[docs/filters.json](docs/filters.json)）を参照してください。

フィルターは次の 2 系統で構成されています：

- **49 種類のシェーダーフィルター**：単一の WebGL 2 エンジン（`engine/`）上で動作し、信号・テープ・ブラウン管・レンズ・カメラを GLSL パスで再現。
- **20 種類のブラウザーフィルター**：SVG と CSS フィルターによる React コンポーネント（`app/src/reel/`）で、[Remotion](https://www.remotion.dev) により再生。

## ローカル起動

Node.js 22 以降が必要です。

```bash
git clone https://github.com/Observer-L/vhs-productions.git
cd vhs-productions
npm install
npm start
```

http://127.0.0.1:5174 を開きます。初回起動時は軽量サンプル素材とサムネイルを `app/.media` に生成するため約 1 分かかり、2 回目以降は数秒で起動します。

`npm run build` を実行すると静的サイト一式が `app/dist` に出力され、任意の静的サーバーや GitHub Pages で配信できます。

## 1 行の URL でルックを共有

フィルター構成と変更した全パラメーターは URL ハッシュにそのまま反映されるため、ブックマークや共有、AI エージェントへの引き渡しが可能です：

```
#A13                                   既定値の VHS テープ
#A13?track=0.6                         単一パラメーターを変更
#A13+E03+C08?A13.track=0.6             VHS テープ ＋ 小型テレビ ＋ フィルムグレイン
```

URL 末尾に付けるだけで再現できます：[observer-l.github.io/vhs-productions/#A13+E03+C08](https://observer-l.github.io/vhs-productions/#A13+E03+C08)。左側の **プリセット** パネルからローカル保存や JSON バックアップも可能です。構文とレイヤー順ルールは [docs/filters.md](docs/filters.md) 先頭に記載されています。

## コーディングエージェントとの連携

Claude Code・Codex・Cursor・Antigravity などの AI エージェント向けに設計されています。クローンして `AGENTS.md` を読ませるだけで編集や拡張を依頼できます：

> AGENTS.md を読んでください。小型テレビで再生した劣化 VHS 風にしたいので、エディターを起動して試せる URL を 2〜3 案出してください。

> AGENTS.md を読んでください。`../my-film` の Remotion プロジェクトのシーン 3 に、トラッキング誤差 0.6 の A13 を適用してください。

> AGENTS.md を読んでください。隔フィールド落ちを再現する新しい信号障害フィルターを頻度スライダー付きで追加してください。

詳細は [AGENTS.md](AGENTS.md) および簡易インデックス [llms.txt](llms.txt) をご覧ください。

## ディレクトリ構成

```
engine/             WebGL 2 エンジン（GLSL シェーダーとパラメーター群）
  crt/                信号・ブラウン管パイプライン
  machina/            ビデオ機器・テープデッキ・トランジション・実写スクリーン
app/                エディター本体
  src/engine/         49 種類のシェーダーフィルター定義とスタック駆動
  src/reel/           20 種類のブラウザーフィルター（Remotion）
  src/export/         ブラウザー内での動画入出力・MP4 書き出し
  src/i18n/           4 言語辞書とランタイム（en / zh / ja / ko）
  src/presets.ts      カスタムプリセット永続化と JSON 入出力ロジック
  src/shell/          UI コンポーネント（presets.tsx を含む）
  tools/              検証スクリプト
.github/workflows/  GitHub Pages 自動ビルド・デプロイ設定
public/             サンプル動画・連番フレーム・実写素材
docs/               フィルターカタログと README 用画像
scripts/            補助スクリプト
```

## チェックコマンド

```bash
npm run check          # 型チェック・カタログ整合性・スタック規則・エンジン数値検証（ブラウザー不要）
npm run check:page     # 仮想 DOM 上でのエディター E2E 検証
npm run check:reel     # 仮想 DOM 上でのブラウザーフィルター検証
npm run check:engine   # ヘッドレス Chrome での WebGL 呼び出し検証
```

## 補足事項

- **対応ブラウザー**：フィルター描画には WebGL 2、書き出しには WebCodecs（最新 Chrome / Edge、または Safari 16.4 以降）が必要です。ブラウザーフィルターを含む構成の書き出しは現在 Safari 非対応です。
- **書き出し仕様**：30 fps、長辺最大 1920 px、1 ファイル最大 120 秒。
- **Remotion ライセンス**：ブラウザーフィルターとプレイヤーには Remotion を使用しています（個人・小規模チームは無料、大企業は商用ライセンスが必要）。詳細は [CREDITS.md](CREDITS.md) を参照してください。
- **独自ホスティング**：`npm run build` の出力を任意の静的ホストへ配置できます。独自ドメインやサブパスで配信する場合は `SITE_URL` 環境変数を設定してください（Vercel 向け `app/deploy.mjs` も同梱）。

## ライセンスとクレジット

- [MIT](LICENSE)、© 2026 Dmitry Kurash。サードパーティ素材および未収録項目は [CREDITS.md](CREDITS.md) を参照。
- オリジナル作者：[@dmitrykurash](https://x.com/dmitrykurash)（[dmitrykurash/vhs-productions](https://github.com/dmitrykurash/vhs-productions)）。
- メンテナンス・機能拡張：**观测者（[@Observer-L](https://github.com/Observer-L)）** · [observer-l.github.io](https://observer-l.github.io)。
