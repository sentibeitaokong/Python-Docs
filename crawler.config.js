// Algolia Crawler 配置（版本化副本）
//
// 唯一事实来源是 Crawler 后台的 Editor：
//   https://dashboard.algolia.com/crawler → 选择 crawler → Editor
// 这里保留一份副本方便 review / 回溯；改完需要同步到后台才会生效。
//
// appId 不是密钥；apiKey 是写入型密钥，后台已保存真实值，
// 切勿提交真实 apiKey 到仓库，粘贴配置时保留后台里的那一行即可。
new Crawler({
  appId: 'DFG51LWWFT',
  apiKey: 'REPLACE_WITH_BACKEND_API_KEY',
  indexPrefix: '',
  rateLimit: 8,
  maxDepth: 10,
  maxUrls: 500,
  schedule: 'at 03:00 every 1 day',

  // VitePress 静态站点关闭 JS 渲染更快更省额度；若有客户端异步正文再改为 true
  renderJavaScript: false,

  startUrls: ['https://sentibeitaokong.github.io/Python-Docs/'],
  sitemaps: ['https://sentibeitaokong.github.io/Python-Docs/sitemap.xml'],
  discoveryPatterns: ['https://sentibeitaokong.github.io/Python-Docs/**'],
  exclusionPatterns: ['https://sentibeitaokong.github.io/Python-Docs/404.html'],
  ignoreCanonicalTo: false,

  actions: [
    {
      indexName: 'Python-Docs',
      pathsToMatch: ['https://sentibeitaokong.github.io/Python-Docs/**'],
      recordExtractor: ({ $, helpers }) => {
        // 移除标题锚点、底部上下页导航与复制按钮，避免污染搜索结果
        $('.header-anchor, .VPDocFooter, button.copy').remove()

        const records = helpers.docsearch({
          recordProps: {
            lvl0: {
              selectors: '.VPContent h1',
              defaultValue: 'Documentation',
            },
            lvl1: '.VPContent h2',
            lvl2: '.VPContent h3',
            lvl3: '.VPContent h4',
            lvl4: '.VPContent h5',
            content: '.VPContent p, .VPContent li',
          },
          aggregateContent: true,
          recordVersion: 'v3',
        })

        // 读取 <html lang="zh-CN"> 写入记录，与前端 facetFilters 对齐
        const lang = $('html').attr('lang') || 'zh-CN'
        for (const record of records) {
          record.lang = lang
        }

        return records
      },
    },
  ],

  safetyChecks: {
    beforeIndexPublishing: { maxLostRecordsPercentage: 30 },
  },

  // 注意：仅在“新建索引”时应用；修改此处后需先删旧索引再重抓才会生效
  initialIndexSettings: {
    'Python-Docs': {
      attributesForFaceting: ['type', 'lang', 'language', 'version'],
      attributesToRetrieve: [
        'hierarchy',
        'content',
        'anchor',
        'url',
        'url_without_anchor',
        'type',
        'lang',
        'language',
        'version',
      ],
      attributesToHighlight: ['hierarchy', 'content'],
      attributesToSnippet: ['content:10'],
      camelCaseAttributes: ['hierarchy', 'content'],
      searchableAttributes: [
        'unordered(hierarchy.lvl0)',
        'unordered(hierarchy.lvl1)',
        'unordered(hierarchy.lvl2)',
        'unordered(hierarchy.lvl3)',
        'unordered(hierarchy.lvl4)',
        'unordered(hierarchy.lvl5)',
        'unordered(hierarchy.lvl6)',
        'content',
      ],
      distinct: true,
      attributeForDistinct: 'url',
      customRanking: [
        'desc(weight.pageRank)',
        'desc(weight.level)',
        'asc(weight.position)',
      ],
      ranking: [
        'words',
        'filters',
        'typo',
        'attribute',
        'proximity',
        'exact',
        'custom',
      ],
      highlightPreTag: '<span class="algolia-docsearch-suggestion--highlight">',
      highlightPostTag: '</span>',
      minWordSizefor1Typo: 3,
      minWordSizefor2Typos: 7,
      allowTyposOnNumericTokens: false,
      minProximity: 1,
      ignorePlurals: true,
      advancedSyntax: true,
      attributeCriteriaComputedByMinProximity: true,
      removeWordsIfNoResults: 'allOptional',
      separatorsToIndex: '_',
      indexLanguages: ['zh', 'en'],
      queryLanguages: ['zh', 'en'],
    },
  },
})
