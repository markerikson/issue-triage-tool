/**
 * Markdown cache for individual issues
 *
 * Writes each issue as a human-readable markdown file for easy browsing
 * and reference. This supplements the JSON cache, not replaces it.
 */

import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import type { Issue, SimplifiedComment } from '../github/types.js'

const MARKDOWN_CACHE_DIR = 'cache/issues-md'

/**
 * Convert a string to a URL-safe slug
 */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '') // remove special chars
    .replace(/\s+/g, '-') // spaces to dashes
    .replace(/-+/g, '-') // collapse multiple dashes
    .slice(0, 50) // limit length
    .replace(/-$/, '') // remove trailing dash
}

/**
 * Format a date for display
 */
function formatDate(date: Date): string {
  return date.toISOString().split('T')[0]
}

/**
 * Generate a filename for an issue
 * Format: {number}-{slugified-title}.md
 */
export function generateFilename(issue: Issue): string {
  const slug = slugify(issue.title)
  return `${issue.number}-${slug}.md`
}

/**
 * Convert an Issue to markdown format
 */
export function issueToMarkdown(issue: Issue): string {
  const lines: string[] = []

  // Header
  const typeLabel = issue.type === 'pr' ? 'PR' : 'Issue'
  lines.push(`# ${typeLabel} #${issue.number}: ${issue.title}`)
  lines.push('')

  // Metadata table
  lines.push(`| Field | Value |`)
  lines.push(`|-------|-------|`)
  lines.push(`| **URL** | ${issue.url} |`)
  lines.push(`| **Author** | @${issue.author} |`)
  lines.push(`| **Type** | ${issue.type} |`)
  lines.push(`| **State** | ${issue.state} |`)
  lines.push(`| **Created** | ${formatDate(issue.created_at)} |`)
  lines.push(`| **Updated** | ${formatDate(issue.updated_at)} |`)

  if (issue.closed_at) {
    lines.push(`| **Closed** | ${formatDate(issue.closed_at)} |`)
  }

  if (issue.type === 'pr') {
    if (issue.is_draft) {
      lines.push(`| **Draft** | Yes |`)
    }
    if (issue.review_decision) {
      lines.push(`| **Review** | ${issue.review_decision} |`)
    }
    if (issue.merged_at) {
      lines.push(`| **Merged** | ${formatDate(issue.merged_at)} |`)
    }
  }

  lines.push(`| **Comments** | ${issue.comment_count} |`)
  lines.push('')

  // Labels
  if (issue.labels.length > 0) {
    lines.push(`## Labels`)
    lines.push('')
    lines.push(issue.labels.map((l) => `\`${l}\``).join(', '))
    lines.push('')
  }

  // Body
  lines.push(`## Description`)
  lines.push('')
  if (issue.body && issue.body.trim()) {
    lines.push(issue.body)
  } else {
    lines.push('_No description provided._')
  }
  lines.push('')

  // Comments
  if (issue.comments && issue.comments.length > 0) {
    lines.push(`## Comments (${issue.comments.length})`)
    lines.push('')

    for (const comment of issue.comments) {
      lines.push(`---`)
      lines.push('')
      lines.push(
        `### @${comment.author} on ${formatDate(new Date(comment.createdAt))}`,
      )
      lines.push('')

      if (comment.authorAssociation && comment.authorAssociation !== 'NONE') {
        lines.push(`_${comment.authorAssociation}_`)
        lines.push('')
      }

      if (comment.body && comment.body.trim()) {
        lines.push(comment.body)
      } else {
        lines.push('_No comment body._')
      }
      lines.push('')
    }
  }

  return lines.join('\n')
}

/**
 * Write a single issue to a markdown file
 */
export async function writeIssueMarkdown(
  issue: Issue,
  cacheDir: string = MARKDOWN_CACHE_DIR,
): Promise<string> {
  const filename = generateFilename(issue)
  const filepath = join(cacheDir, filename)
  const content = issueToMarkdown(issue)

  await fs.writeFile(filepath, content, 'utf8')
  return filepath
}

/**
 * Write all issues to individual markdown files
 */
export async function writeAllIssuesAsMarkdown(
  issues: Issue[],
  cacheDir: string = MARKDOWN_CACHE_DIR,
): Promise<{ written: number; dir: string }> {
  // Ensure directory exists
  await fs.mkdir(cacheDir, { recursive: true })

  // Write all issues in parallel
  await Promise.all(issues.map((issue) => writeIssueMarkdown(issue, cacheDir)))

  return { written: issues.length, dir: cacheDir }
}
