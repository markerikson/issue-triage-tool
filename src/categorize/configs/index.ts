/**
 * Repository-specific category configurations
 */

import type { CategoryConfig } from '../config.js'
import { RTK_CATEGORIES } from './redux-toolkit.js'
import { REACT_REDUX_CATEGORIES } from './react-redux.js'
import { RESELECT_CATEGORIES } from './reselect.js'
import { REDUX_CATEGORIES } from './redux.js'
import { IMMER_CATEGORIES } from './immer.js'

/**
 * Map of repo identifiers to their category configurations
 */
export const REPO_CATEGORIES: Record<string, CategoryConfig[]> = {
  'reduxjs/redux-toolkit': RTK_CATEGORIES,
  'reduxjs/react-redux': REACT_REDUX_CATEGORIES,
  'reduxjs/reselect': RESELECT_CATEGORIES,
  'reduxjs/redux': REDUX_CATEGORIES,
  'immerjs/immer': IMMER_CATEGORIES,
}

/**
 * Get categories for a specific repository
 * Falls back to RTK categories if repo not found
 */
export function getCategoriesForRepo(repo: string): CategoryConfig[] {
  return REPO_CATEGORIES[repo] || RTK_CATEGORIES
}

// Re-export individual configs
export { RTK_CATEGORIES } from './redux-toolkit.js'
export { REACT_REDUX_CATEGORIES } from './react-redux.js'
export { RESELECT_CATEGORIES } from './reselect.js'
export { REDUX_CATEGORIES } from './redux.js'
export { IMMER_CATEGORIES } from './immer.js'
