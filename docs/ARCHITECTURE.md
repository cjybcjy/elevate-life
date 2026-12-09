# Elevate Life 项目架构地图

> 自部署个人/家庭财务全栈 Web 应用（手机端通过浏览器 / PWA 使用）。
> 早期应用商店上架套件与 Capacitor 原生移动壳已完整归档至 Git 标签 `archive/store-and-mobile-2026-12`。

## 1. 技术栈与目录边界

- **运行时**：Next.js 16（App Router）+ React 19 + TypeScript 5 + Tailwind CSS 4 + ECharts
- **数据层**：Prisma 7（`@prisma/adapter-pg`）+ PostgreSQL 15
- **认证与安全**：NextAuth v5（Credentials + JWT）+ `bcrypt` + 字段级 AES-256-GCM 加密 + PG 滑动窗口限流

```text
elevate-life/
├── src/
│   ├── proxy.ts                   # Next.js 16 请求入口守卫（鉴权 + 标记首屏路径）
│   ├── instrumentation.ts         # 服务端启动钩子（每 60s 触发周期任务检查）
│   ├── app/
│   │   ├── (auth)/                # 登录 / 注册
│   │   ├── (dashboard)/           # 11 个核心业务页（总览、资产、负债、账本、预算、目标、周期、分类、物品、持仓成本、我的）
│   │   ├── api/                   # /api/data/[resource] 统一读 + AI / 行情 / Cron / Auth 路由
│   │   └── privacy|terms|support|account-deletion  # 公开合规页
│   ├── components/                # UI 组件（layout / widgets / charts / ledger / slides / providers）
│   ├── hooks/                     # 6 个 SWR 数据钩子（useAssets / useTransactions 等）
│   └── lib/
│       ├── actions/               # 13 个 Server Actions 写入入口（含各域 getter）
│       ├── services/              # 后台与跨表服务（asset-balance / recurring-processor / fund-dca / price/）
│       ├── security/              # 凭据校验、PG 限流、AI Endpoint 白名单
│       └── *.ts (+ *.test.ts)     # 纯函数财务规则与日历（188 个单元测试）
├── prisma/
│   ├── schema.prisma              # 唯一数据真相源（14 张表）
│   ├── migrations/                # SQL 迁移历史
│   └── seed.ts                    # 示例/演示数据初始化
├── scripts/                       # 4 个运维/测试脚本（分类回填、手抓黄金、安全头单测、移动端记账 E2E）
├── deploy/systemd/                # 本机常驻服务模板
└── docs/operations/               # 本机服务与数据库运维红线
```

## 2. 四条核心链路

### ① 读写分离（SSR 首屏预注 + SWR 增量读）
1. **首屏进入**：`src/proxy.ts` 校验登录态并为文档请求注入 `x-elevate-initial-path` → `src/app/(dashboard)/layout.tsx` 调用 `getInitialDashboardData()` 并发拉取该路由所需数据 → 注入 `SWRDataProvider` 的 `fallback`。
2. **客户端增量读**：前端通过 `src/hooks/use*.ts` → `src/lib/read-data.ts` → 统一请求 `GET /api/data/[resource]`（响应固定 `Cache-Control: private, no-store`）。
3. **所有写入（Mutation）**：直接调用 `src/lib/actions/*.ts` 的 Server Actions，完成后通过 `revalidateTag` 与 SWR `mutate` 同步界面。

### ② 记账事务与余额联动
- 页面表单（`LedgerManager` / `MobileQuickEntry`）→ `src/lib/actions/ledger.ts`。
- 预算匹配与改账差额由纯函数 `src/lib/transaction-budget.ts`、`src/lib/transaction-effects.ts` 计算。
- 资产余额变更统一走 `src/lib/services/asset-balance.ts`（单事务内 `SELECT ... FOR UPDATE` 行锁 + 解密/加减/重加密），防止并发串账。

### ③ 密钥派生与字段级加密
- 登录时在 `src/lib/auth.ts` 校验密码，并以 `scryptSync(password, userId)` 派生 `derivedKey`，写入 JWT 并缓存在进程内存 `src/lib/key-cache.ts`（`globalThis`，TTL 对齐会话过期时间）。
- **加密存储字段（`enc:` 前缀，AES-256-GCM）**：
  - `User`：`stockPrincipal`（手动记录的股票账户投入本金）
  - `Asset`：`balance`、`costPrice`
  - `Liability`：`principal`、`currentBalance`、`monthlyPayment`
  - `Possession`：`purchasePrice`、`soldPrice`
- **重启注意**：服务重启会清空内存 `key-cache`；用户再次访问时会从加密 JWT 自动回填，但若重启后尚无用户请求，后台定时任务在拿到用户密钥前不会解密写入。

### ④ 周期自动化与场外基金定投
- `src/instrumentation.ts` 每 60 秒轮询 `processAllDueRecurring()`，同时支持 `/api/cron/recurring` 与打开资产页触发基金定投对账（`reconcileFundRulesForUser`）。
- 周期频率支持普通日/周/月/年及工作日/美股交易日（`src/lib/china-work-calendar.ts` + `src/lib/recurring-workdays.ts`），并通过 `ruleId:YYYY-MM-DD` 与 `reconcileThrough` 保证幂等补记。
- 行情抓取位于 `src/lib/services/price/`（6 源：A股、场外基金、港股、美股、黄金、汇率）；场外基金历史净值写入 `FundNav`，由 `src/lib/services/fund-dca.ts` 按确切净值日折算持仓份额，未出净值的申购暂计为待确认金额。

## 3. 数据模型总览（`prisma/schema.prisma`，14 张表）

- **账本核心（6）**：`User`、`Asset`、`Liability`、`DebtMilestone`、`Transaction`、`Category`
- **预算、目标与物品（4）**：`Budget`、`SavingsGoal`、`Possession`、`CategoryRule`
- **自动化与行情（3）**：`RecurringRule`、`MarketPrice`、`FundNav`
- **安全限流（1）**：`SecurityRateLimit`

## 4. 运维红线与日常检查

- **标准校验命令**：`npm run typecheck`、`npm test`、`npm run lint`、`npm run build`。
- **更新本机常驻服务**：必须按 `systemctl --user stop elevate-life` → `npm run build` → `systemctl --user start elevate-life` 顺序执行，切勿在服务运行中直接覆盖 `.next/`（详见 [本机后台服务说明](operations/local-service.md)）。
- **数据库红线**：本机运行的是 Docker 容器 `postgres`（`local-postgres:15` + 持久卷 `postgres_data`），**禁止**用根目录 `docker-compose.yml`（声明的是 `postgres:16-alpine`）重建或替代本机容器。
- **代码复杂度止损**：`LedgerManager.tsx`（~1005 行）、`LiabilityManager.tsx`（~990 行）、`LiabilityCards.tsx`（~810 行）、`BudgetManager.tsx`（~780 行）体积较大，后续迭代涉及这些页面时优先将新增表单/弹窗与纯逻辑拆出。
