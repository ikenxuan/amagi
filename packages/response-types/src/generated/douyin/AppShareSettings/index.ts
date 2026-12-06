import type { AppShareSettings_V0 } from './AppShareSettings_V0'

export type AppShareSettingsSuccess = AppShareSettings_V0
export type AppShareSettingsError = never
export type AppShareSettings = AppShareSettingsSuccess | AppShareSettingsError
