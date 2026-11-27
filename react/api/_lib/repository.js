import { ConfigError } from './auth.js'
import { getDbUrl, getMissingProdEnvVars } from './http.js'
import { createLocalRepo } from './local-repo.js'
import { createPostgresRepo } from './postgres-repo.js'

export function getRepository() {
  const missingVars = getMissingProdEnvVars()
  if (missingVars.length > 0) {
    throw new ConfigError(missingVars)
  }

  const dbUrl = getDbUrl()
  if (dbUrl) {
    return createPostgresRepo(dbUrl)
  }

  return createLocalRepo()
}
