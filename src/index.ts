/**
 * GitHub Issues Triage Tool
 *
 * Main entry point for the issue triage automation tool.
 * Supports multiple repositories.
 */

import { writeFile, mkdir } from 'fs/promises'
import path from 'path'
import { GitHubClient, checkGhCli } from './github/gh-client.js'
import { GhCliError, GhApiError, GhParseError } from './utils/errors.js'
import { categorizeIssues, CATEGORIES } from './categorize/index.js'
import { findAllDuplicates, createWorkClusters } from './similarity/index.js'
import {
  generateReport,
  setReportRepoContext,
  type ReportData,
} from './reports/index.js'
import {
  REPOS,
  getRepoConfig,
  repoToPath,
  type RepoConfig,
} from './config/index.js'
import type { Issue } from './github/types.js'
import type { CategorizedIssue } from './categorize/types.js'

interface CliOptions {
  useCache: boolean
  repo: string | null // null means all repos
}

function parseCliArgs(): CliOptions {
  const args = process.argv.slice(2)
  const options: CliOptions = {
    useCache: false,
    repo: null,
  }

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--use-cache') {
      options.useCache = true
    } else if (arg === '--repo' && i + 1 < args.length) {
      options.repo = args[i + 1]
      i++ // skip next arg
    } else if (arg.startsWith('--repo=')) {
      options.repo = arg.slice('--repo='.length)
    }
  }

  return options
}

function printUsage(): void {
  console.log('Usage: bun run start [options]')
  console.log('')
  console.log('Options:')
  console.log('  --use-cache           Use cached data if available')
  console.log('  --repo <owner/name>   Process only this repository')
  console.log('')
  console.log('Available repositories:')
  for (const repo of REPOS) {
    console.log(`  ${repo.repo} (${repo.displayName})`)
  }
}

/**
 * Process a single repository
 */
async function processRepo(
  repoConfig: RepoConfig,
  options: { useCache: boolean },
): Promise<{
  repo: string
  items: Issue[]
  categorized: CategorizedIssue[]
}> {
  const { repo, displayName, useDetailedCategories } = repoConfig

  console.log(`\n${'='.repeat(60)}`)
  console.log(`📦 Processing ${displayName} (${repo})`)
  console.log('='.repeat(60))

  // Fetch data
  const client = new GitHubClient(repo)
  const allItems = await client.fetchAll({ useCache: options.useCache })

  // Categorize (use detailed categories only for RTK)
  console.log(`  Categorizing ${allItems.length} items...`)
  const categorizedItems = categorizeIssues(allItems, { useDetailedCategories })

  const issues = categorizedItems.filter((item) => item.type === 'issue')
  const prs = categorizedItems.filter((item) => item.type === 'pr')

  console.log(`  ✓ ${issues.length} issues, ${prs.length} PRs`)

  return { repo, items: allItems, categorized: categorizedItems }
}

/**
 * Generate reports for a single repository
 */
async function generateRepoReports(
  repoConfig: RepoConfig,
  categorizedItems: CategorizedIssue[],
): Promise<void> {
  const { repo, displayName, useDetailedCategories } = repoConfig
  const repoPath = repoToPath(repo)

  // Set repo context for local file links
  setReportRepoContext(repo)

  const issues = categorizedItems.filter((item) => item.type === 'issue')
  const prs = categorizedItems.filter((item) => item.type === 'pr')

  // Only run similarity detection for repos with detailed categories
  let duplicateGroups: ReturnType<typeof findAllDuplicates> = []
  let workClusters: ReturnType<typeof createWorkClusters> = []

  if (useDetailedCategories) {
    console.log(`  Running similarity detection...`)
    duplicateGroups = findAllDuplicates(issues)
    workClusters = createWorkClusters(issues)
    console.log(
      `  ✓ ${duplicateGroups.length} duplicate groups, ${workClusters.length} clusters`,
    )
  }

  // Prepare report data
  const reportData: ReportData = {
    issues: categorizedItems,
    duplicates: duplicateGroups,
    clusters: workClusters,
    metadata: {
      generatedAt: new Date().toISOString(),
      totalIssues: issues.length,
      totalPRs: prs.length,
      categorizedIssues: categorizedItems.filter(
        (i) => i.categorization.primary !== 'uncategorized',
      ).length,
      uncategorizedIssues: categorizedItems.filter(
        (i) => i.categorization.primary === 'uncategorized',
      ).length,
      repo,
      displayName,
    },
  }

  // Create reports directory
  const reportsDir = path.join('cache', 'reports', repoPath)
  await mkdir(reportsDir, { recursive: true })

  // Generate full report
  const fullReport = generateReport(reportData, { variant: 'full' })
  const fullReportPath = path.join(reportsDir, 'triage-report-full.md')
  await writeFile(fullReportPath, fullReport, 'utf-8')
  console.log(`  ✓ Full report: ${fullReportPath}`)

  // Generate priority report
  const priorityReport = generateReport(reportData, {
    variant: 'priority',
    maxIssuesPerSection: 30,
  })
  const priorityReportPath = path.join(reportsDir, 'triage-report-priority.md')
  await writeFile(priorityReportPath, priorityReport, 'utf-8')
  console.log(`  ✓ Priority report: ${priorityReportPath}`)
}

/**
 * Display summary for a repository
 */
function displayRepoSummary(
  repoConfig: RepoConfig,
  categorizedItems: CategorizedIssue[],
): void {
  const issues = categorizedItems.filter((item) => item.type === 'issue')
  const prs = categorizedItems.filter((item) => item.type === 'pr')

  console.log(`\n📊 ${repoConfig.displayName} Summary`)
  console.log('-'.repeat(40))
  console.log(`  Issues: ${issues.length} | PRs: ${prs.length}`)

  // Count by type
  const typeStats = new Map<string, number>()
  for (const item of categorizedItems) {
    const type = item.categorization.type
    typeStats.set(type, (typeStats.get(type) || 0) + 1)
  }
  console.log(
    `  Types: ${[...typeStats.entries()].map(([t, c]) => `${t}:${c}`).join(' ')}`,
  )

  // Count flags
  let urgentCount = 0
  let easyFixCount = 0
  for (const item of categorizedItems) {
    if (item.flags.isUrgent) urgentCount++
    if (item.flags.isEasyFix) easyFixCount++
  }
  if (urgentCount > 0 || easyFixCount > 0) {
    console.log(
      `  Flags: 🚨 ${urgentCount} urgent, ✅ ${easyFixCount} easy-fix`,
    )
  }
}

async function main() {
  console.log('GitHub Issues Triage Tool v2.0.0 (Multi-Repo)')
  console.log('='.repeat(50) + '\n')

  const options = parseCliArgs()

  // Determine which repos to process
  let reposToProcess: RepoConfig[]

  if (options.repo) {
    const repoConfig = getRepoConfig(options.repo)
    if (!repoConfig) {
      console.error(`❌ Unknown repository: ${options.repo}`)
      console.error('')
      printUsage()
      process.exit(1)
    }
    reposToProcess = [repoConfig]
  } else {
    reposToProcess = REPOS
  }

  try {
    // Step 1: Verify gh CLI is available and authenticated
    console.log('Checking GitHub CLI...')
    await checkGhCli()
    console.log('✓ GitHub CLI is installed and authenticated')

    console.log(`\nProcessing ${reposToProcess.length} repository(s)...`)

    // Step 2: Process each repository
    const results: Array<{
      repoConfig: RepoConfig
      categorized: CategorizedIssue[]
    }> = []

    for (const repoConfig of reposToProcess) {
      const { categorized } = await processRepo(repoConfig, {
        useCache: options.useCache,
      })
      results.push({ repoConfig, categorized })
    }

    // Step 3: Generate reports for each repository
    console.log('\n📝 Generating reports...')
    for (const { repoConfig, categorized } of results) {
      await generateRepoReports(repoConfig, categorized)
    }

    // Step 4: Display summaries
    console.log('\n' + '='.repeat(60))
    console.log('📊 SUMMARY')
    console.log('='.repeat(60))

    for (const { repoConfig, categorized } of results) {
      displayRepoSummary(repoConfig, categorized)
    }

    // Step 5: Print totals
    const totalIssues = results.reduce(
      (sum, r) => sum + r.categorized.filter((i) => i.type === 'issue').length,
      0,
    )
    const totalPRs = results.reduce(
      (sum, r) => sum + r.categorized.filter((i) => i.type === 'pr').length,
      0,
    )

    console.log('\n' + '-'.repeat(40))
    console.log(
      `TOTAL: ${totalIssues} issues, ${totalPRs} PRs across ${results.length} repo(s)`,
    )

    console.log('\n✓ Triage complete!')
    console.log('\nGenerated files in cache/:')
    console.log('  - json/{repo}.json (raw data)')
    console.log('  - issues-md/{repo}/*.md (individual issue files)')
    console.log('  - reports/{repo}/triage-report-*.md (reports)')
  } catch (error) {
    // Handle specific error types with helpful messages
    if (error instanceof GhCliError) {
      console.error('\n❌ GitHub CLI Error:')
      console.error(error.message)
      console.error('\nPlease ensure:')
      console.error('1. GitHub CLI is installed: https://cli.github.com/')
      console.error('2. You are authenticated: gh auth login')
      process.exit(1)
    } else if (error instanceof GhApiError) {
      console.error('\n❌ GitHub API Error:')
      console.error(error.message)
      if (error.statusCode === 429) {
        console.error('\nYou have hit the GitHub API rate limit.')
        console.error('Please wait a while before trying again.')
      }
      process.exit(1)
    } else if (error instanceof GhParseError) {
      console.error('\n❌ Parse Error:')
      console.error(error.message)
      console.error('\nThe GitHub CLI returned unexpected data.')
      process.exit(1)
    } else {
      // Unknown error
      console.error('\n❌ Unexpected Error:')
      console.error(error)
      process.exit(1)
    }
  }
}

// Run the main function
main().catch((error) => {
  console.error('Fatal error:', error)
  process.exit(1)
})

export { main }
