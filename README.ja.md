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
| ロール | メールアドレス | パスワード |
|---|---|---|
| オーナー | `owner@demo.kintai.example` | `DemoPass2026!` |
| 店長 | `manager@demo.kintai.example` | `DemoPass2026!` |
| スタッフ | `staff@demo.kintai.example` | `DemoPass2026!` |

## 主な実装ポイント
- **労働基準法エンジン**: 休憩（6時間超45分・8時間超60分）、深夜（22:00〜05:00）、時間外・法定休日・月60時間超割増、36協定、年少者・留学生（週28時間上限）、有給休暇FIFO消化、年収の壁シミュレーション。
- **日本実務対応**: Shift-JIS (CP932) / UTF-8 BOM CSV出力、給与明細・出勤簿PDF（和暦/西暦切替）、NFKC正規化、フリガナ対応。
- **信頼性**: テナント分離（越境IDは404）、二重シフト防止、冪等な打刻API、SHA-256ハッシュチェーン監査ログ。
