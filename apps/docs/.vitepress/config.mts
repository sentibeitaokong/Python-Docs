import type { DefaultTheme, UserConfigFn } from 'vitepress'
import lightbox from 'vitepress-plugin-lightbox'
import { withMermaid } from 'vitepress-mermaid-viewer'
import footnote from 'markdown-it-footnote'
import taskLists from 'markdown-it-task-lists'
import { ab_mdit, jsdom_init } from 'markdown-it-any-block/node'
import { createRequire } from 'node:module'
import path from 'path'
import { boldQuotesPlugin } from './plugins/boldQuotes'

const require = createRequire(import.meta.url)

// markdown-it-any-block 的 exports 没有暴露 ./styles.css，
// 通过包入口反推包根目录，避免写死 node_modules 的相对路径
// （hoisted 与 isolated 两种安装布局下 node_modules 结构不同）
const anyBlockStyles = path.resolve(
  path.dirname(require.resolve('markdown-it-any-block')),
  '../styles.css',
)

// https://vitepress.dev/reference/site-config
const config: UserConfigFn<DefaultTheme.Config> = async () => {
  // AnyBlock 需要在任何 markdown 渲染之前建好 jsdom 环境（内部分支里有 await import('jsdom')，
  // 上游 demo 那种不 await 的写法存在竞态）
  await jsdom_init()

  // jsdom_init() 会把 window/document 等挂到全局，只有真正处理 AnyBlock 代码块时才
  // enable/disable。空站点一开始没有任何 AnyBlock 块，这些全局对象就会一直存在，
  // 而 VitePress 用 `typeof document !== 'undefined'` 判断是否在浏览器里，
  // 于是 SSR 阶段误访问 location 直接崩溃。初始化完成立刻还原；
  // 后续每个 AnyBlock 块渲染时插件仍会自行 enable/disable。
  for (const key of [
    'Storage',
    'window',
    'history',
    'document',
    'Node',
    'NodeList',
    'HTMLElement',
    'HTMLDivElement',
    'HTMLPreElement',
    'HTMLQuoteElement',
    'HTMLTableElement',
    'HTMLUListElement',
    'HTMLScriptElement',
    'MutationObserver',
  ]) {
    delete (globalThis as Record<string, unknown>)[key]
  }

  // 部署到 GitHub Pages 项目页时，base 必须与仓库名一致（形如 '/仓库名/'）；
  // 当前仓库为 github.com/sentibeitaokong/Python-Docs，因此 base 为 '/Python-Docs/'。
  // 如果只在本机看文档，可以改成 '/'。
  const base = '/Python-Docs/'

  return withMermaid({
    lang: 'zh-CN',
    vite: {
      optimizeDeps: {
        include: ['viewerjs'],
      },
      resolve: {
        alias: {
          // AnyBlock 的 exports 只声明了 "." 和 "./node"，裸导入子路径会被拒绝，
          // 这里显式映射到包内实际文件
          'markdown-it-any-block/styles.css': anyBlockStyles,
        },
      },
    },
    base,
    title: 'Python知识体系',
    description: 'Python学习笔记与知识体系',
    head: [
      //性能优化：预连接，预加载
      [
        'link',
        {
          rel: 'preconnect',
          href: 'https://lq0zts4skc-dsn.algolia.net',
          crossorigin: '',
        },
      ],
      ['meta', { name: 'docsearch:lang', content: 'zh-CN' }],
      [
        'meta',
        { name: 'algolia-site-verification', content: 'F5A988A0B1256968' },
      ],
    ], //要在页面 HTML 的 <head> 标签中呈现的其他元素
    // 首屏优化：hero 图只有首页渲染，全站预取它等于让每篇文章都白下载一张图。
    // transformHead 的返回值是「追加」到已有 head 上的（mergeHead 只对 <meta> 去重），
    transformHead({ page, siteData }) {
      if (page !== 'index.md') return []
      return [
        [
          'link',
          {
            rel: 'preload',
            href: `${siteData.base || '/'}img/xunbei.svg`,
            as: 'image',
            fetchpriority: 'high',
          },
        ],
      ]
    },
    // 首屏优化：withMermaid 把 <Mermaid> 静态挂进了 app 入口，VitePress 会把
    // app chunk 的 dynamicImports 一并写成 modulepreload，于是每个页面（含首页）都以
    // 高优先级预取 ~600KB 的 mermaid.core，真正带图表的页面只有十几个
    // transformHead 删不掉 VitePress 预生成的 link（只会被 mergeHead 合并回来），
    transformHtml(html) {
      return html.replace(
        /\s*<link rel="modulepreload" href="[^"]*(?:mermaid\.core|virtual_mermaid-config)[^"]*\.js">/g,
        '',
      )
    },
    cleanUrls: true, //生成简洁的url
    // 🚨 2. 必须配置 markdown 字段
    markdown: {
      theme: {
        light: 'github-dark',
        dark: 'github-dark',
      },
      // 首屏优化：正文图片大多在首屏之外，默认 eager 会让一篇文章的所有 PNG
      // 跟首屏资源抢带宽。浏览器对 loading="lazy" 的图片在进入视口时仍会立即加载，
      // 首屏内的图不受影响。
      image: {
        lazyLoading: true,
      },
      // Shiki 内置的 plaintext 语法不产出任何 token，text 代码块会退化成单一前景色。
      // 给目录树、忽略清单注册别名并借用 yaml 的着色规则，让它们也有颜色；
      // 别名不能覆盖内置语言（text / txt 本身就是 plaintext 的别名），所以要使用新名字。
      languageAlias: {
        tree: 'yaml',
        gitignore: 'yaml',
      },
      config(md: any) {
        md.use(lightbox, {}) //图片放大
        md.use(taskLists, { enabled: true }) //任务列表
        md.use(footnote) //论文索引
        md.use(ab_mdit) //AnyBlock：表格列宽 [width(30,70)]、列表转表格等
        md.use(boldQuotesPlugin) //自动加粗正文中 "" 与 “” 中间的内容

        // 所有 ```python 代码块都渲染成 PythonPlayground，采用「静态 Shiki + 点击懒加载」：
        // - 构建阶段就用 Shiki 生成高亮 HTML，作为组件的默认插槽直接进静态 HTML，
        //   首屏和爬虫拿到的都是完整代码，不需要为每个代码块加载编辑器；
        // - 源码另外用 base64 塞进 props（避免换行、引号和 HTML 特殊字符破坏标签），
        //   点击代码区时才动态 import CodeMirror，点击「运行」时才加载 Pyodide；
        // - Pyodide 跑在整站单例的 Web Worker 里，见 theme/components/pyodideClient.ts。
        // bash / text 等非 Python 代码块保持原样。
        const renderFence = md.renderer.rules.fence
        md.renderer.rules.fence = (tokens, idx, options, env, self) => {
          const token = tokens[idx]
          const lang = token.info.trim().split(/\s+/)[0]
          if (lang === 'python' && typeof options.highlight === 'function') {
            const code = Buffer.from(token.content, 'utf8').toString('base64')
            const highlighted = options.highlight(token.content, 'python', '')
            return `<PythonPlayground code="${code}">${highlighted}</PythonPlayground>\n`
          }
          return renderFence
            ? renderFence(tokens, idx, options, env, self)
            : self.renderToken(tokens, idx, options)
        }
      },
    },
    themeConfig: {
      lastUpdated: {
        text: '最后更新于', //自定义名称
        formatOptions: {
          dateStyle: 'full',
          timeStyle: 'medium',
        },
      }, //显示最后更新时间
      // 在导航栏右侧显示 GitHub 图标，点击跳转到仓库首页
      socialLinks: [
        {
          icon: 'github',
          link: 'https://github.com/sentibeitaokong/Python-Docs',
          ariaLabel: 'GitHub 仓库',
        },
      ],
      editLink: {
        pattern:
          'https://github.com/sentibeitaokong/Python-Docs/edit/main/apps/docs/:path',
        text: '为此页提供修改建议',
      },
      search: {
        provider: 'algolia',
        options: {
          appId: 'DFG51LWWFT',
          apiKey: '98ea2af90689dc9dec65ee8640227894',
          indexName: 'Python-Docs',
          placeholder: '搜索文档',
          translations: {
            button: {
              buttonText: '搜索文档',
              buttonAriaLabel: '搜索文档',
            },
            modal: {
              searchBox: {
                resetButtonTitle: '清除查询条件',
                resetButtonAriaLabel: '清除查询条件',
                cancelButtonText: '取消',
                cancelButtonAriaLabel: '取消',
              },
              startScreen: {
                recentSearchesTitle: '搜索历史',
                noRecentSearchesText: '没有搜索历史',
                saveRecentSearchButtonTitle: '保存至搜索历史',
                removeRecentSearchButtonTitle: '从搜索历史中移除',
                favoriteSearchesTitle: '收藏',
                removeFavoriteSearchButtonTitle: '从收藏中移除',
              },
              errorScreen: {
                titleText: '无法获取结果',
                helpText: '你可能需要检查你的网络连接',
              },
              footer: {
                selectText: '选择',
                navigateText: '切换',
                closeText: '关闭',
                searchByText: '搜索提供者',
              },
              noResultsScreen: {
                noResultsText: '无法找到相关结果',
                suggestedQueryText: '你可以尝试查询',
                reportMissingResultsText: '你认为该查询应该有结果？',
                reportMissingResultsLinkText: '点击反馈',
              },
            },
          },
        },
      }, //支持使用 Algolia DocSearch 搜索站点文档
      lightModeSwitchTitle: '切换到白天主题', //用于自定义悬停时显示的浅色模式开关标题。
      darkModeSwitchTitle: '切换到黑夜主题', //用于自定义悬停时显示的深色模式开关标题。
      langMenuLabel: '切换语言',
      outline: {
        level: [2, 4],
        label: '页面导航',
      },
      // 修改页面底部导航链接的文本
      docFooter: {
        prev: '上一页：', // 修改“上一篇”按钮的引导文本
        next: '下一页：', // 修改“下一篇”按钮的引导文本
      },
      nav: [
        { text: '简介', link: '/intro' },
        {
          text: '相关链接',
          items: [
            {
              text: 'Python 官方文档（中文）',
              link: 'https://docs.python.org/zh-cn/3/',
            },
            {
              text: 'Python 官方教程',
              link: 'https://docs.python.org/zh-cn/3/tutorial/',
            },
            {
              text: 'PEP 索引',
              link: 'https://peps.python.org/',
            },
          ],
        },
        {
          text: '切换语言',
          items: [
            {
              // 该部分的标题
              items: [
                {
                  text: '简体中文',
                  link: '',
                  activeMatch: `^/`,
                },
              ],
            },
          ],
        },
      ],

      // 新增文档后，在这里登记目录和链接即可出现在侧边栏。
      // 数组顺序就是显示顺序；link 带前导斜杠、不带 .md。
      sidebar: [
        {
          text: '简介',
          collapsed: false,
          items: [{ text: '知识体系', link: '/intro' }],
        },
        {
          text: '基础语法',
          collapsed: true,
          items: [
            {
              text: '语言基础',
              collapsed: true,
              items: [
                {
                  text: '语法与变量',
                  link: '/pythonBasics/basic/syntaxAndVariables',
                },
                { text: '数据类型', link: '/pythonBasics/basic/dataTypes' },
                {
                  text: '运算符与流程控制',
                  link: '/pythonBasics/basic/operatorsAndControlFlow',
                },
                { text: '字符串', link: '/pythonBasics/basic/strings' },
                { text: '异常处理', link: '/pythonBasics/basic/exceptions' },
                {
                  text: '模块与包',
                  link: '/pythonBasics/basic/modulesAndPackages',
                },
                {
                  text: '虚拟环境',
                  link: '/pythonBasics/basic/virtualEnvironments',
                },
              ],
            },
            {
              text: '数据结构',
              collapsed: true,
              items: [
                { text: '列表', link: '/pythonBasics/dataStructures/list' },
                { text: '元组', link: '/pythonBasics/dataStructures/tuple' },
                { text: '字典', link: '/pythonBasics/dataStructures/dict' },
                { text: '集合', link: '/pythonBasics/dataStructures/set' },
                {
                  text: '推导式',
                  link: '/pythonBasics/dataStructures/comprehensions',
                },
              ],
            },
            {
              text: '函数与迭代',
              collapsed: true,
              items: [
                {
                  text: '函数基础与参数模型',
                  link: '/pythonBasics/functions/functionBasics',
                },
                {
                  text: '作用域与闭包',
                  link: '/pythonBasics/functions/closures',
                },
                { text: '装饰器', link: '/pythonBasics/functions/decorators' },
                {
                  text: '迭代器与可迭代对象',
                  link: '/pythonBasics/functions/iterators',
                },
                { text: '生成器', link: '/pythonBasics/functions/generators' },
                {
                  text: '上下文管理器',
                  link: '/pythonBasics/functions/contextManagers',
                },
                {
                  text: '协程与异步语法',
                  link: '/pythonBasics/functions/coroutinesAndAsync',
                },
              ],
            },
            {
              text: '面向对象',
              collapsed: true,
              items: [
                {
                  text: '类与实例',
                  link: '/pythonBasics/oop/classesAndInstances',
                },
                { text: '继承与多态', link: '/pythonBasics/oop/inheritance' },
                { text: '魔术方法', link: '/pythonBasics/oop/magicMethods' },
                {
                  text: '属性管理与描述符',
                  link: '/pythonBasics/oop/propertiesAndDescriptors',
                },
                {
                  text: '抽象基类与协议',
                  link: '/pythonBasics/oop/abcAndProtocols',
                },
              ],
            },
            {
              text: '现代工程目录与规范',
              link: '/pythonBasics/basic/projectStructure',
            },
          ],
        },
        {
          text: '标准库',
          collapsed: false,
          items: [
            {
              text: '标准库总览',
              link: '/pythonBasics/standardLibrary/',
            },
            {
              text: '文件与系统',
              collapsed: false,
              items: [
                {
                  text: '操作系统接口 (os)',
                  link: '/pythonBasics/standardLibrary/filesAndSystem/os',
                },
                {
                  text: '解释器与运行时 (sys)',
                  link: '/pythonBasics/standardLibrary/filesAndSystem/sys',
                },
                {
                  text: '路径处理 (pathlib)',
                  link: '/pythonBasics/standardLibrary/filesAndSystem/pathlib',
                },
                {
                  text: '文件操作 (shutil)',
                  link: '/pythonBasics/standardLibrary/filesAndSystem/shutil',
                },
                {
                  text: '临时文件 (tempfile)',
                  link: '/pythonBasics/standardLibrary/filesAndSystem/tempfile',
                },
                {
                  text: '文件流与内存流 (io)',
                  link: '/pythonBasics/standardLibrary/filesAndSystem/io',
                },
                {
                  text: '文件名匹配 (glob)',
                  link: '/pythonBasics/standardLibrary/filesAndSystem/glob',
                },
                {
                  text: '归档与流式压缩 (zipfile & gzip)',
                  link: '/pythonBasics/standardLibrary/filesAndSystem/archiveAndCompression',
                },
              ],
            },
            {
              text: '文本与数据',
              collapsed: false,
              items: [
                {
                  text: 'JSON 序列化 (json)',
                  link: '/pythonBasics/standardLibrary/textAndData/json',
                },
                {
                  text: 'CSV 读写 (csv)',
                  link: '/pythonBasics/standardLibrary/textAndData/csv',
                },
                {
                  text: '对象序列化 (pickle)',
                  link: '/pythonBasics/standardLibrary/textAndData/pickle',
                },
                {
                  text: 'Base64 编码 (base64)',
                  link: '/pythonBasics/standardLibrary/textAndData/base64',
                },
                {
                  text: '正则表达式 (re)',
                  link: '/pythonBasics/standardLibrary/textAndData/re',
                },
                {
                  text: 'URL 解析与请求 (urllib)',
                  link: '/pythonBasics/standardLibrary/textAndData/urllib',
                },
                {
                  text: '嵌入式数据库 (sqlite3)',
                  link: '/pythonBasics/standardLibrary/textAndData/sqlite3',
                },
                {
                  text: '配置文件 (tomllib & configparser)',
                  link: '/pythonBasics/standardLibrary/textAndData/tomllibAndConfigparser',
                },
              ],
            },
            {
              text: '容器与函数工具',
              collapsed: false,
              items: [
                {
                  text: '容器扩展 (collections)',
                  link: '/pythonBasics/standardLibrary/textAndData/collections',
                },
                {
                  text: '迭代器工具 (itertools)',
                  link: '/pythonBasics/standardLibrary/textAndData/itertools',
                },
                {
                  text: '函数工具 (functools)',
                  link: '/pythonBasics/standardLibrary/textAndData/functools',
                },
              ],
            },
            {
              text: '时间与数学',
              collapsed: false,
              items: [
                {
                  text: '日期与时间 (datetime)',
                  link: '/pythonBasics/standardLibrary/timeAndMath/datetime',
                },
                {
                  text: '时间与计时 (time)',
                  link: '/pythonBasics/standardLibrary/timeAndMath/time',
                },
                {
                  text: '数学函数 (math)',
                  link: '/pythonBasics/standardLibrary/timeAndMath/math',
                },
                {
                  text: '随机数 (random)',
                  link: '/pythonBasics/standardLibrary/timeAndMath/random',
                },
                {
                  text: '哈希摘要 (hashlib)',
                  link: '/pythonBasics/standardLibrary/timeAndMath/hashlib',
                },
                {
                  text: '十进制精确计算 (decimal)',
                  link: '/pythonBasics/standardLibrary/timeAndMath/decimal',
                },
                {
                  text: '唯一标识与安全随机 (uuid & secrets)',
                  link: '/pythonBasics/standardLibrary/timeAndMath/uuidAndSecrets',
                },
              ],
            },
            {
              text: '并发与进程',
              collapsed: false,
              items: [
                {
                  text: '线程 (threading)',
                  link: '/pythonBasics/standardLibrary/concurrency/threading',
                },
                {
                  text: '多进程与执行器 (multiprocessing)',
                  link: '/pythonBasics/standardLibrary/concurrency/multiprocessing',
                },
                {
                  text: '异步 I/O (asyncio)',
                  link: '/pythonBasics/standardLibrary/concurrency/asyncio',
                },
                {
                  text: '异步上下文变量 (contextvars)',
                  link: '/pythonBasics/standardLibrary/concurrency/contextvars',
                },
                {
                  text: '子进程 (subprocess)',
                  link: '/pythonBasics/standardLibrary/concurrency/subprocess',
                },
              ],
            },
            {
              text: '日志与命令行',
              collapsed: false,
              items: [
                {
                  text: '日志 (logging)',
                  link: '/pythonBasics/standardLibrary/loggingAndCli/logging',
                },
                {
                  text: '命令行参数 (argparse)',
                  link: '/pythonBasics/standardLibrary/loggingAndCli/argparse',
                },
              ],
            },
            {
              text: '语言工具',
              collapsed: false,
              items: [
                {
                  text: '上下文管理 (contextlib)',
                  link: '/pythonBasics/standardLibrary/languageTools/contextlib',
                },
                {
                  text: '数据类 (dataclasses)',
                  link: '/pythonBasics/standardLibrary/languageTools/dataclasses',
                },
                {
                  text: '枚举 (enum)',
                  link: '/pythonBasics/standardLibrary/languageTools/enum',
                },
                {
                  text: '类型注解 (typing)',
                  link: '/pythonBasics/standardLibrary/languageTools/typing',
                },
                {
                  text: '运行时自省 (inspect)',
                  link: '/pythonBasics/standardLibrary/languageTools/inspect',
                },
                {
                  text: '复制对象 (copy)',
                  link: '/pythonBasics/standardLibrary/languageTools/copy',
                },
                {
                  text: '单元测试 (unittest)',
                  link: '/pythonBasics/standardLibrary/languageTools/unittest',
                },
              ],
            },
          ],
        },
        {
          // 对应目录：apps/docs/database/（后续按子目录添加，如 /database/<分类>/<页面>）
          text: '数据库与存储',
          collapsed: true,
          items: [],
        },
        {
          // 对应目录：apps/docs/fastapi/（后续按子目录添加，如 /fastapi/<分类>/<页面>）
          text: 'FastAPI 后端',
          collapsed: false,
          items: [
            {
              text: '核心生态与工程基石',
              collapsed: false,
              items: [
                {
                  text: '数据校验与配置 (Pydantic v2)',
                  link: '/fastapi/ecosystem/pydantic',
                },
                {
                  text: '异步 HTTP 客户端 (HTTPX)',
                  link: '/fastapi/ecosystem/httpx',
                },
                {
                  text: '现代测试与异步单测 (Pytest)',
                  link: '/fastapi/ecosystem/pytest',
                },
                {
                  text: '结构化日志与链路追踪 (Loguru & Structlog)',
                  link: '/fastapi/ecosystem/loggingAndTracing',
                },
              ],
            },
          ],
        },
        {
          // 对应目录：apps/docs/aiEngineering/（后续按子目录添加，如 /aiEngineering/<分类>/<页面>）
          text: 'AI 应用工程',
          collapsed: false,
          items: [
            {
              text: '调用基础与可靠性',
              collapsed: false,
              items: [
                {
                  text: '接口重试与容错 (Tenacity)',
                  link: '/aiEngineering/foundation/tenacity',
                },
              ],
            },
          ],
        },
        {
          // 对应目录：apps/docs/fullstackPractice/（后续按子目录添加，如 /fullstackPractice/<分类>/<页面>）
          text: 'AI 全栈实战',
          collapsed: true,
          items: [],
        },
      ],
    },
  })
}

export default config
