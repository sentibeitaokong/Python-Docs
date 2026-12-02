// Algolia Crawler 配置（版本化副本）
//
// 唯一事实来源是 Crawler 后台的 Editor：
//   https://dashboard.algolia.com/crawler → 选择 crawler → Editor
// 这里保留一份副本方便 review / 回溯；改完需要同步到后台才会生效。
//
// 本文件由旧的 docsearch.json（legacy docsearch-scraper）迁移而来，
// 键名映射见 https://docsearch.algolia.com/docs/migrating-from-legacy/
//
// appId 不是密钥；apiKey 是写入型密钥，后台已保存真实值，
// 不要把真实 apiKey 提交到仓库，粘贴配置时保留后台里的那一行即可。
new Crawler({
  appId: 'DFG51LWWFT',
  apiKey: '98ea2af90689dc9dec65ee8640227894',

  // 原 js_render: true
  renderJavaScript: true,

  // 原 start_urls / sitemap_urls
  startUrls: ['https://sentibeitaokong.github.io/Python-Docs/'],
  sitemaps: ['https://sentibeitaokong.github.io/Python-Docs/sitemap.xml'],

  actions: [
    {
      // 原 index_name
      indexName: 'Python-Docs',
      pathsToMatch: ['https://sentibeitaokong.github.io/Python-Docs/**'],
      recordExtractor: ({ $, helpers }) => {
        const records = helpers.docsearch({
          // 原 selectors：lvl0 是 global + default_value，其余按标题层级取值
          recordProps: {
            lvl0: {
              selectors: '.VPContent h1',
              defaultValue: 'Documentation',
            },
            lvl1: '.VPContent h2',
            lvl2: '.VPContent h3',
            lvl3: '.VPContent h4',
            lvl4: '.VPContent h5',
            // 原 selectors.text
            content: '.VPContent p, .VPContent li',
          },
          // 按标题聚合正文，避免一页产生过多记录
          aggregateContent: true,
          // VitePress 1.6 内置的是 @docsearch/js v3，记录结构保持 v3
          recordVersion: 'v3',
        })

        // 原 selectors.lang 是 xpath /html/@lang；helper 只能按文本取值，
        // 这里用 Cheerio 读属性，再补到每条记录上（供 attributesForFaceting 使用）
        const lang = $('html').attr('lang')
        if (lang) {
          for (const record of records) record.lang = lang
        }

        return records
      },
    },
  ],

  // 注意：Crawler 只会在“新建索引”时应用这些初始化设置。
  // 现有索引由旧爬虫创建，设置会沿用；若要强制应用，先删索引再重抓。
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
    },
  },
})
