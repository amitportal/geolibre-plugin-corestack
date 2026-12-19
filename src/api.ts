/**
 * Compatibility re-exports for CoRE Stack settings and optional gazetteer search.
 */

export {
  DEFAULT_CORESTACK_SETTINGS,
  DEFAULT_GAZETTEER_API_URL as DEFAULT_CORESTACK_API_URL,
  LOCAL_GAZETTEER_API_URL as LOCAL_CORESTACK_API_URL,
  DEFAULT_STAC_API_URL,
  DEFAULT_STAC_ROOT_URL,
  MIRROR_STAC_ROOT_URL,
  normalizeCoreStackSettings,
  normalizeHttpUrl,
  searchCoreStackGazetteer,
  type CoreStackSearchScope,
  type CoreStackSettings,
  type GazetteerHit,
} from "./stac-client";
