/**
 * Main categorization pipeline
 */

import type { Issue } from '../github/types.js'
import type { CategorizedIssue } from './types.js'
import { categorizeIssue } from './categorizer.js'
import { calculateScores } from './scoring.js'
import { detectFlags } from './flags.js'

/**
 * Categorize a single issue with scores and flags
 */
export function categorizeSingleIssue(issue: Issue): CategorizedIssue {
  // Step 1: Categorize the issue
  const categorization = categorizeIssue(issue)

  // Step 2: Calculate scores
  const scores = calculateScores(issue)

  // Step 3: Detect flags
  const flags = detectFlags(issue, scores, categorization)

  // Step 4: Combine into categorized issue
  return {
    ...issue,
    categorization,
    scores,
    flags,
  }
}

export interface CategorizeOptions {
  /** Use detailed RTK-specific categories (default: true) */
  useDetailedCategories?: boolean
}

/**
 * Categorize multiple issues
 */
export function categorizeIssues(
  issues: Issue[],
  options: CategorizeOptions = {},
): CategorizedIssue[] {
  const { useDetailedCategories = true } = options

  return issues.map((issue) => {
    if (useDetailedCategories) {
      return categorizeSingleIssue(issue)
    }

    // For non-RTK repos, use simplified categorization
    // Just detect basic types without detailed subcategories
    const scores = calculateScores(issue)
    const basicCategorization = categorizeIssue(issue)

    // Override to use generic categories for non-RTK repos
    const simplifiedCategorization = {
      ...basicCategorization,
      // Keep primary if it's a generic category, otherwise use uncategorized
      primary: isGenericCategory(basicCategorization.primary)
        ? basicCategorization.primary
        : 'uncategorized',
      secondary: undefined,
    }

    const flags = detectFlags(issue, scores, simplifiedCategorization)

    return {
      ...issue,
      categorization: simplifiedCategorization,
      scores,
      flags,
    }
  })
}

/**
 * Check if a category is generic (not RTK-specific)
 */
function isGenericCategory(category: string): boolean {
  const genericCategories = [
    'documentation',
    'typescript',
    'build-tooling',
    'migration',
    'uncategorized',
  ]
  return genericCategories.includes(category)
}

// Re-export types for convenience
export type {
  CategorizedIssue,
  Categorization,
  Scores,
  Flags,
} from './types.js'
export { CATEGORIES, getCategoryByName, getAllCategoryNames } from './config.js'
