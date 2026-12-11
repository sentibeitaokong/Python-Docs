import type MarkdownIt from 'markdown-it'
import type Token from 'markdown-it/lib/token.mjs'

const QUOTE_SPLIT_RE = /([“”"])/

/**
 * 将正文中英文双引号 `""` 与中文双引号 `“”` 中间的内容自动渲染为加粗（<strong>）。
 *
 * 工作在 markdown-it 的 core 阶段（inline 解析之后），只扫描 `text` token：
 * - 代码块、行内代码、HTML 属性、链接地址等天然不受影响；
 * - 已经在 <strong> 内（如 `**“...”**`）或引号内已含加粗（如 `“**...**”`）的不重复包裹；
 * - 支持引号内夹杂行内代码、链接等行内元素，且保证开闭引号处于同一标签嵌套层级。
 */
export function boldQuotesPlugin(md: MarkdownIt): void {
  md.core.ruler.after('inline', 'bold_quotes', state => {
    for (const blockToken of state.tokens) {
      if (blockToken.type !== 'inline' || !blockToken.children?.length) {
        continue
      }

      // 第一步：把 text token 按引号字符拆开，非 text token 原样保留
      const expanded: Token[] = []
      for (const token of blockToken.children) {
        if (token.type !== 'text' || !QUOTE_SPLIT_RE.test(token.content)) {
          expanded.push(token)
          continue
        }
        for (const part of token.content.split(QUOTE_SPLIT_RE)) {
          if (!part) continue
          const t = new state.Token('text', '', 0)
          t.content = part
          expanded.push(t)
        }
      }

      // 第二步：配对同层级的 “...” 与 "..."，为中间内容包裹 strong_open / strong_close
      const result: Token[] = []
      let strongDepth = 0

      for (let i = 0; i < expanded.length; i++) {
        const token = expanded[i]

        if (token.type === 'strong_open') {
          strongDepth++
          result.push(token)
          continue
        }
        if (token.type === 'strong_close') {
          strongDepth = Math.max(0, strongDepth - 1)
          result.push(token)
          continue
        }

        const isOpenCn = token.type === 'text' && token.content === '“'
        const isOpenEn = token.type === 'text' && token.content === '"'

        if (strongDepth === 0 && (isOpenCn || isOpenEn)) {
          const closeChar = isOpenCn ? '”' : '"'
          let closeIdx = -1
          let relDepth = 0
          let hasStrongInside = false

          for (let j = i + 1; j < expanded.length; j++) {
            const cur = expanded[j]
            if (cur.nesting === 1) {
              relDepth++
              if (cur.type === 'strong_open') hasStrongInside = true
              continue
            }
            if (cur.nesting === -1) {
              relDepth--
              if (relDepth < 0) break
              continue
            }
            if (relDepth === 0 && cur.type === 'text') {
              if (isOpenCn && cur.content === '“') {
                // 未闭合时遇到新的左引号，放弃当前外层，交给后续循环从内层匹配
                break
              }
              if (cur.content === closeChar) {
                closeIdx = j
                break
              }
            }
          }

          if (closeIdx > i + 1 && !hasStrongInside) {
            const innerTokens = expanded.slice(i + 1, closeIdx)
            const hasNonWhitespace = innerTokens.some(
              t => t.type !== 'text' || t.content.trim().length > 0,
            )

            if (hasNonWhitespace) {
              result.push(token)
              result.push(new state.Token('strong_open', 'strong', 1))
              result.push(...innerTokens)
              result.push(new state.Token('strong_close', 'strong', -1))
              result.push(expanded[closeIdx])
              i = closeIdx
              continue
            }
          }
        }

        result.push(token)
      }

      blockToken.children = result
    }
  })
}
