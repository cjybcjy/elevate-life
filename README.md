# Elevate Life

自部署个人/家庭财务管理 Web 应用（支持桌面端与手机浏览器 / PWA），基于 **Next.js 16 + React 19 + Prisma 7 + PostgreSQL** 单体全栈架构。

覆盖资产与行情估值（A股/场外基金/港股/美股/黄金/汇率）、负债与还款模拟、账本流水与手机快捷记账、预算追踪、储蓄目标、工作日/美股交易日周期定投、大件物品折旧成本及 AI 财务分析。

## 常用命令

```sh
# 开发启动（默认 http://localhost:3000）
npm run dev

# 日常验证
npm run typecheck
npm test
npm run lint

# 数据工具
npm run db:seed
npm run ledger:categories:backfill
```

## 本机后台运行

本机通过用户级 systemd 服务常驻运行（`http://localhost:3000`），已配置开机自启与异常退出自动拉起：

```sh
systemctl --user status elevate-life --no-pager
systemctl --user restart elevate-life
journalctl --user -u elevate-life -n 100 --no-pager
```

更新生产构建前请先停止服务再构建（避免运行中的服务读到半途替换的 `.next` 目录）：

```sh
systemctl --user stop elevate-life
npm run build
systemctl --user start elevate-life
```

## 文档导航

- [项目架构地图](docs/ARCHITECTURE.md)：目录边界、读写/加密/定投四条主链路、14 张数据表总览与开发红线
- [本机后台服务说明](docs/operations/local-service.md)：systemd 安装、日志排查与本机 PostgreSQL 容器维护注意事项
- **历史归档**：早期应用商店上架工具链与 Capacitor 原生移动壳已封存在 Git 标签 `archive/store-and-mobile-2026-12`（可通过 `git checkout archive/store-and-mobile-2026-12 -- <路径>` 按需恢复）
