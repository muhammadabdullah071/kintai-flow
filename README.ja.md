# 勤怠フロー (Kintai Flow)

**日本のアルバイト・パート向け 日英バイリンガル マルチテナント勤怠・シフト管理SaaS**

## クイックスタート
```bash
npm install
docker compose up -d --build
npm run seed --workspace=backend
```
- Webアプリ: `http://localhost:5173`
- API / OpenAPI: `http://localhost:4000/docs`

## デモアカウント
| ロール | 店舗 | メールアドレス | パスワード | 従業員番号 | キオスクPIN |
|---|---|---|---|---|---|
| オーナー | 全店舗 | `owner@demo.kintai.example` | `Owner@Sakura2026` | `EMP-001` | `1001` |
| 店長 | 渋谷店 | `manager@demo.kintai.example` | `Shibuya@Sakura2026` | `EMP-002` | `1002` |
| 店長 | 新宿店 | `shinjuku.manager@demo.kintai.example` | `Shinjuku@Sakura2026` | `EMP-011` | `1011` |
| 店長 | 代官山店 | `daikanyama.manager@demo.kintai.example` | `Daikanyama@Sakura2026` | `EMP-012` | `1012` |
| スタッフ | 渋谷店 | `staff@demo.kintai.example` | `Kenji@Sakura2026` | `EMP-003` | `1003` |
| スタッフ | 渋谷店 | `mei@demo.kintai.example` | `Mei@Sakura2026` | `EMP-004` | `1004` |
| スタッフ | 渋谷店 | `haruki@demo.kintai.example` | `Haruki@Sakura2026` | `EMP-005` | `1005` |
| スタッフ | 渋谷店 | `yui@demo.kintai.example` | `Yui@Sakura2026` | `EMP-013` | `1013` |
| スタッフ | 新宿店 | `aoi@demo.kintai.example` | `Aoi@Sakura2026` | `EMP-006` | `1006` |
| スタッフ | 新宿店 | `yuna@demo.kintai.example` | `Yuna@Sakura2026` | `EMP-007` | `1007` |
| スタッフ | 新宿店 | `haru@demo.kintai.example` | `Haru@Sakura2026` | `EMP-014` | `1014` |
| スタッフ | 新宿店 | `riku@demo.kintai.example` | `Riku@Sakura2026` | `EMP-016` | `1016` |
| スタッフ | 代官山店 | `sora@demo.kintai.example` | `Sora@Sakura2026` | `EMP-008` | `1008` |
| スタッフ | 代官山店 | `mio@demo.kintai.example` | `Mio@Sakura2026` | `EMP-009` | `1009` |
| スタッフ | 代官山店 | `ren@demo.kintai.example` | `Ren@Sakura2026` | `EMP-010` | `1010` |
| スタッフ | 代官山店 | `nana@demo.kintai.example` | `Nana@Sakura2026` | `EMP-015` | `1015` |
| オーナー | Konbini Hikari | `manager@konbini.example` | `Konbini@Sakura2026` | `KH-001` | `2001` |
| オーナー | Izakaya Tsukimi | `manager@izakaya.example` | `Izakaya@Sakura2026` | `IZ-001` | `3001` |

- キオスクのPINは従業員ごとに異なり、選択したスタッフのカード下に `Demo PIN: ####` として表示されます。打刻するとその従業員としてログインし、ダッシュボードへ移動します。
- 各デモ店舗にはスタッフが4名（店長を除く）在籍し、キオスクから新規登録した店舗にも `EMP-NNN` 連番のスタッフが4名自動作成されます（パスワード `Kintai-EMP-NNN@2026`、PINは従業員番号由来）。
- 店長アカウントは担当店舗のデータのみ表示します。オーナーは全店舗・全店長・全スタッフを閲覧できます。

## 主な実装ポイント
- **労働基準法エンジン**: 休憩（6時間超45分・8時間超60分）、深夜（22:00〜05:00）、時間外・法定休日・月60時間超割増、36協定、年少者・留学生（週28時間上限）、有給休暇FIFO消化、年収の壁シミュレーション。
- **日本実務対応**: Shift-JIS (CP932) / UTF-8 BOM CSV出力、給与明細・出勤簿PDF（和暦/西暦切替）、NFKC正規化、フリガナ対応。
- **信頼性**: テナント分離（越境IDは404）、二重シフト防止、冪等な打刻API、SHA-256ハッシュチェーン監査ログ。
