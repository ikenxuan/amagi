# amagi-docs

[@ikenxuan/amagi](https://www.npmjs.com/package/@ikenxuan/amagi) 文档站点。

基于 [Fumadocs](https://fumadocs.dev) + [Next.js](https://nextjs.org) 构建。

## 在线访问

https://ikenxuan.github.io/amagi

## 本地开发

文档站需要 Node.js 24.14 或更新版本，以及完整的 Git 历史。页面历史在构建时生成；如果当前是浅克隆，先运行 `git fetch --unshallow`。

从仓库根目录运行：

```bash
pnpm install
pnpm docs:dev
```

访问 http://localhost:3000。提交文档修改后，重启开发服务器即可看到新的历史记录。

## 许可证

[GPL-3.0](../../LICENSE)
