# PDF Enhancer (Obsidian Plugin)

面向 Obsidian 的两阶段 PDF 精读与知识沉淀工作台。

## 核心理念
1. **读时零阻力**：轻量划词高亮 + 快捷键高亮笔 + 随手写注释，不修改原 PDF、不制造碎片文件。
2. **按主题批量沉淀**：将离散高亮多选打包归入已有笔记或生成主题卡片，100% 沉淀为原生 Markdown。
3. **平滑双向联动**：可控的 PDF ↔ Markdown 防抖同步滚动、脉冲高亮提示、不抢占输入焦点。

详细架构设计见 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)。

## 开发命令

```bash
npm install
npm run dev       # 监听模式构建 main.js
npm run typecheck # TypeScript 类型检查
npm run build     # 类型检查 + 生产构建
```
