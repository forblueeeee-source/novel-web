# Novel Web UI 架构文档

## 项目概览

Novel Web UI 是一个蒸汽朋克风格的网文爬虫管理界面，采用 React + TypeScript + Tailwind CSS 技术栈开发。

## 技术栈

### 核心依赖
- **React 19.2.0** - UI 框架
- **TypeScript 5.9.3** - 类型系统
- **Vite 7.3.0** - 构建工具
- **Tailwind CSS 4.1.18** - 样式框架
- **Framer Motion 12** - 动画库

### 工具链
- **Axios** - HTTP 客户端
- **Vitest** - 单元测试框架
- **ESLint** - 代码规范检查

---

## 目录结构

```
src/
├── types/              # TypeScript 类型定义
│   └── index.ts       # 统一导出所有类型
│
├── utils/              # 工具函数
│   ├── cn.ts          # Tailwind 类名合并
│   ├── constants.ts   # 全局常量
│   ├── urlNormalizer.ts   # URL 处理
│   ├── sanitizers.ts  # 数据清洗
│   └── position.ts    # 位置计算
│
├── services/           # 外部服务
│   └── novelApi.ts    # 后端 API 调用
│
├── hooks/              # 自定义 Hooks
│   ├── usePersistentState.ts  # 持久化状态
│   └── useNovelScraper.ts     # 爬取任务管理
│
├── components/         # UI 组件
│   ├── ui/            # 通用组件
│   │   ├── ErrorBoundary.tsx
│   │   ├── RetroKey.tsx
│   │   └── SiteIcon.tsx
│   ├── bookmark/      # 书签相关
│   │   ├── StickyNote.tsx
│   │   └── BookmarkBoard.tsx
│   └── layout/        # 布局组件
│       └── DeskControl.tsx
│
├── App.tsx            # 主应用组件
├── main.tsx           # 应用入口
└── index.css          # 全局样式
```

---

## 核心模块说明

### 1. 类型系统 (`types/`)

**职责**：定义全局 TypeScript 类型

**核心类型**：
- `BookmarkType` - 书签便签数据
- `SavedSite` - 持久化书签
- `ScrapingTask` - 爬取任务状态
- `AppStatus` - 应用全局状态
- `PersistedData<T>` - 带版本号的存储数据

---

### 2. 工具函数 (`utils/`)

#### URL 处理 (`urlNormalizer.ts`)
- `normalizeHttpUrl()` - 规范化并验证 URL
- `getDomain()` - 提取域名
- `getDomainInitial()` - 获取域名首字母（用于图标）
- `openSafeUrl()` - 安全打开外部链接

#### 数据清洗 (`sanitizers.ts`)
- `sanitizeBookmarks()` - 清洗书签数据
- `sanitizeSavedSites()` - 清洗已保存站点
- `clampNumber()` - 数值限制
- `getNextZIndex()` - 计算下一个 z-index

#### 常量定义 (`constants.ts`)
- 日志文案、键盘布局、CSS 图案
- 默认数据、配置参数

---

### 3. API 服务层 (`services/`)

#### `novelApi.ts`
对接后端 Python 爬虫系统：

```typescript
export const novelApi = {
  startScraping(params): Promise<{ taskId: string }>,
  getTaskProgress(taskId): Promise<TaskProgress>,
  getHistory(): Promise<ScrapingTask[]>,
  downloadFile(taskId): Promise<Blob>,
};
```

**后端依赖接口**：
- `POST /api/scrape` - 启动爬取
- `GET /api/tasks/{taskId}` - 查询进度
- `GET /api/history` - 历史记录
- `GET /api/download/{taskId}` - 下载文件

---

### 4. 自定义 Hooks (`hooks/`)

#### `usePersistentState.ts`
带版本控制的 LocalStorage 持久化

**特性**：
- 自动版本迁移
- 数据清洗和验证
- 防抖写入（800ms）

**使用示例**：
```typescript
const [bookmarks, setBookmarks] = usePersistentState(
  'bookmarks',
  DEFAULT_BOOKMARKS,
  {
    sanitize: sanitizeBookmarks,
    version: 2,
    migrate: (old, oldVersion) => {
      if (oldVersion === 1) return migrateV1ToV2(old);
      return old;
    }
  }
);
```

#### `useNovelScraper.ts`
爬取任务管理 Hook

**模式**：
- `mock` - 前端模拟（默认）
- `api` - 真实调用后端

**返回值**：
```typescript
{
  status: AppStatus,
  progress: number,      // 0-100
  logs: string[],
  error: Error | null,
  startScrape: (url: string) => Promise<void>,
  pause: () => void,
  reset: () => void,
}
```

---

### 5. 组件系统 (`components/`)

#### 通用组件 (`ui/`)

**ErrorBoundary.tsx**
- React 错误边界
- 蒸汽朋克风格错误页面
- 提供重置按钮

**RetroKey.tsx**
- 机械按键组件
- 支持多种颜色和尺寸
- 按压动画效果

**SiteIcon.tsx**
- 站点图标（显示域名首字母）

#### 书签系统 (`bookmark/`)

**StickyNote.tsx**
- 可拖拽的便签卡片
- 支持点击填充URL
- 层级管理（zIndex）

**BookmarkBoard.tsx**
- 书签管理面板
- 添加/删除书签
- 键盘导航支持

#### 布局组件 (`layout/`)

**DeskControl.tsx**
- 右下角浮动控制面板
- 归档开关
- 添加便签按钮

---

## 数据流

### 状态管理

```
LocalStorage
    ↓
usePersistentState
    ↓
App.tsx (React State)
    ↓
Components (Props)
```

### API 调用流程

```
User Input (URL)
    ↓
useNovelScraper.startScrape()
    ↓
novelApi.startScraping()  →  POST /api/scrape
    ↓
Polling (每1秒)
    ↓
novelApi.getTaskProgress()  →  GET /api/tasks/{id}
    ↓
Update UI (progress, logs)
```

---

## 开发指南

### 启动开发服务器

```bash
npm run dev
```

### 类型检查

```bash
npm run type-check
```

### 运行测试

```bash
npm run test
```

### 构建生产版本

```bash
npm run build
```

---

## 性能优化

1. **组件优化**
   - `StickyNote` 使用 `React.memo` 避免不必要的重渲染
   - 拖拽计算使用 `useCallback` 避免函数重建

2. **状态更新**
   - LocalStorage 写入采用防抖（800ms）
   - API 轮询间隔为 1 秒

3. **代码分割**
   - 动态导入（未实现，可选）

---

## 可访问性 (A11y)

- 所有交互元素添加 `aria-label`
- 支持键盘导航（`Tab`, `Enter`, `Escape`）
- 错误边界提供友好降级

---

## 扩展方向

### 后端集成
1. 确保 Python 后端实现以下接口：
   - `POST /api/scrape`
   - `GET /api/tasks/{taskId}`
   - `GET /api/history`
   - `GET /api/download/{taskId}`

2. 修改 `App.tsx`：
   ```typescript
   const scraper = useNovelScraper('api'); // mock → api
   ```

### WebSocket 实时日志
在 `services/` 中添加 `websocket.ts`：

```typescript
export class LogStream {
  private ws: WebSocket;
  
  connect(onLog: (log: string) => void) {
    this.ws = new WebSocket('ws://localhost:8000/ws/logs');
    this.ws.onmessage = (e) => onLog(e.data);
  }
}
```

### 状态管理升级
如需更复杂的状态管理，可引入 Zustand：

```bash
npm install zustand
```

---

## 常见问题

### Q: 如何切换到真实 API？
A: 在 `App.tsx` 中修改：
```typescript
const scraper = useNovelScraper('api');
```

### Q: LocalStorage 数据如何迁移？
A: 修改 `usePersistentState` 调用时的 `version` 和 `migrate` 参数。

### Q: 如何添加新的书签颜色？
A: 在 `utils/constants.ts` 中修改 `BOOKMARK_COLORS` 数组，并更新类型定义中的 `BookmarkType.color`。

---

## 贡献指南

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交变更 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 提交 Pull Request

---

## 许可证

MIT License
