/**
 * Repository configuration for multi-repo support
 */

export interface RepoConfig {
  /** Full repo identifier: owner/name */
  repo: string
  /** Display name for reports */
  displayName: string
  /** Whether to use detailed RTK-specific categorization */
  useDetailedCategories: boolean
}

/**
 * List of repositories to process
 */
export const REPOS: RepoConfig[] = [
  {
    repo: 'reduxjs/redux-toolkit',
    displayName: 'Redux Toolkit',
    useDetailedCategories: true,
  },
  {
    repo: 'reduxjs/react-redux',
    displayName: 'React Redux',
    useDetailedCategories: false,
  },
  {
    repo: 'reduxjs/reselect',
    displayName: 'Reselect',
    useDetailedCategories: false,
  },
  {
    repo: 'reduxjs/redux',
    displayName: 'Redux',
    useDetailedCategories: false,
  },
  {
    repo: 'immerjs/immer',
    displayName: 'Immer',
    useDetailedCategories: false,
  },
]

/**
 * Get repo config by repo identifier
 */
export function getRepoConfig(repo: string): RepoConfig | undefined {
  return REPOS.find((r) => r.repo === repo)
}

/**
 * Parse owner and name from repo string
 */
export function parseRepo(repo: string): { owner: string; name: string } {
  const [owner, name] = repo.split('/')
  return { owner, name }
}

/**
 * Generate a safe directory/file name from repo
 * e.g., "reduxjs/redux-toolkit" -> "reduxjs-redux-toolkit"
 */
export function repoToPath(repo: string): string {
  return repo.replace('/', '-')
}
