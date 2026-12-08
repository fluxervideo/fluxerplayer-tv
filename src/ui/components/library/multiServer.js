import * as settings from '../../../state/settings.js'
import { hasCompanions } from '../../../fluxer/fluxerCompanions.js'

export const unifiedMode = async () => {
  if (!settings.get('unifiedLibraryMode')) return false
  return hasCompanions().catch(() => false) // FLUXER
}
